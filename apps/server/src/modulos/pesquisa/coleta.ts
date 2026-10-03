import type { Formato } from "./schema"

/** Uma publicação já limpa, pronta para entrar no banco. */
export interface Coletada {
  externoId: string
  formato: Formato
  url: string
  publicadoEm: Date | null
  legenda: string
  curtidas: number | null
  comentarios: number | null
  /** Só vídeo tem alcance (visualizações). */
  alcance: number | null
  duracaoSeg: number | null
  slides: number | null
  capaUrl: string | null
  videoUrl: string | null
  /** Lâminas do carrossel, em ordem (até 10). */
  laminasUrls: string[]
  nomeDoDono: string | null
  /** Há arquivo para a IA ler (vídeo com arquivo, imagem ou lâminas)? Sem ele, a publicação fica com números e capa, sem leitura. */
  lerPossivel: boolean
  /** Seguidores da conta que a própria linha traz (TikTok e YouTube). */
  seguidoresDaConta?: number | null
  fotoDaConta?: string | null
}

const MAX_LAMINAS = 10

const numero = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null)
const endereco = (v: unknown) => (typeof v === "string" && v.startsWith("https://") ? v : null)

/**
 * Limpa uma linha devolvida pelo Apify. O conteúdo vem de fora: é tratado como dado, nunca como instrução.
 * Contagem escondida pelo Instagram (curtidas -1) vira "sem número", não zero.
 */
export function normalizarLinha(linha: unknown): Coletada | null {
  if (typeof linha !== "object" || linha === null) return null
  const r = linha as Record<string, unknown>
  const externoId = String(r.shortCode ?? r.id ?? "")
  if (!/^[\w-]{1,90}$/.test(externoId)) return null

  const videoUrl = endereco(r.videoUrl)
  const formato: Formato =
    r.type === "Sidecar" ? "carrossel" : r.type === "Image" ? "imagem" : r.type === "Video" ? "video" : videoUrl ? "video" : "imagem"

  const imagens = Array.isArray(r.images) ? r.images : Array.isArray(r.slides) ? r.slides : []
  const filhas = Array.isArray(r.childPosts)
    ? r.childPosts.map((f) => (typeof f === "object" && f !== null ? (f as Record<string, unknown>).displayUrl : null))
    : []
  const laminasUrls =
    formato === "carrossel"
      ? [...(imagens.length ? imagens : filhas)].map(endereco).filter((u): u is string => u !== null).slice(0, MAX_LAMINAS)
      : []
  const slides = formato === "carrossel" ? numero(r.slidesTotal) || laminasUrls.length || null : null

  const plays = numero(r.videoPlayCount)
  const views = numero(r.videoViewCount)
  const publicado = typeof r.timestamp === "string" ? new Date(r.timestamp) : null
  const duracao = numero(r.videoDuration)

  return {
    externoId,
    formato,
    url: endereco(r.url) ?? `https://www.instagram.com/p/${externoId}/`,
    publicadoEm: publicado && !Number.isNaN(publicado.getTime()) ? publicado : null,
    legenda: typeof r.caption === "string" ? r.caption : "",
    curtidas: numero(r.likesCount),
    comentarios: numero(r.commentsCount),
    alcance: formato === "video" ? (plays || views || null) : null,
    duracaoSeg: formato === "video" && duracao !== null ? Math.round(duracao) : null,
    slides,
    capaUrl: endereco(r.displayUrl),
    videoUrl: formato === "video" ? videoUrl : null,
    laminasUrls,
    nomeDoDono: typeof r.ownerFullName === "string" && r.ownerFullName.trim() ? r.ownerFullName.trim() : null,
    lerPossivel: true,
  }
}

/** Limpa a lista inteira e tira repetidos. */
export function normalizarLinhas(linhas: unknown[]): Coletada[] {
  const vistos = new Set<string>()
  const saida: Coletada[] = []
  for (const linha of linhas) {
    const c = normalizarLinha(linha)
    if (c && !vistos.has(c.externoId)) {
      vistos.add(c.externoId)
      saida.push(c)
    }
  }
  return saida
}

/** Aceita "@perfil", "perfil" ou o endereço do perfil no Instagram. Devolve null se não for um nome válido. */
export function limparUsuario(texto: string): string | null {
  let t = texto.trim()
  const doEndereco = t.match(/instagram\.com\/([A-Za-z0-9_.]+)/i)
  if (doEndereco) t = doEndereco[1]!
  t = t.replace(/^@/, "").replace(/\/+$/, "")
  return /^[A-Za-z0-9_.]{1,30}$/.test(t) ? t : null
}
