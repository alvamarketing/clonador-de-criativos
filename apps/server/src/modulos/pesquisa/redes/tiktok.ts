import { chamar, type ExecucaoApify } from "../../../providers/apify"
import type { Coletada } from "../coleta"
import type { ColetaNormalizada, Rede } from "./tipos"
import { arredondar, caminho, dataDe, dataParaFiltro, duracaoEmSegundos, endereco, numero, texto } from "./util"

/** TikTok Profile Scraper (clockworks). Preço publicado no plano gratuito: US$ 0,003 por vídeo, mais US$ 0,0013 por vídeo para baixar o arquivo e mais US$ 0,0013 quando se filtra por data. */
const ATOR = "clockworks~tiktok-profile-scraper"
export const USD_POR_VIDEO = 0.003
const USD_DOWNLOAD = 0.0013
const USD_FILTRO_DE_DATA = 0.0013
const USD_LEITURA_POR_VIDEO = 0.011

/** Aceita "@conta", "conta" ou o endereço do perfil no TikTok. */
export function limparUsuarioTiktok(entrada: string): string | null {
  let t = entrada.trim()
  const doEndereco = t.match(/tiktok\.com\/@([A-Za-z0-9_.]+)/i)
  if (doEndereco) t = doEndereco[1]!
  t = t.replace(/^@/, "").replace(/\/+$/, "")
  return /^[A-Za-z0-9_.]{2,24}$/.test(t) ? t : null
}

export function normalizarTiktok(linhas: unknown[]): ColetaNormalizada {
  const publicacoes: Coletada[] = []
  const erros: string[] = []
  const vistos = new Set<string>()
  let nome: string | null = null
  let fotoUrl: string | null = null
  let seguidores: number | null = null
  for (const linha of linhas) {
    if (typeof linha !== "object" || linha === null) continue
    const r = linha as Record<string, unknown>
    if (typeof r.error === "string" && r.error) {
      erros.push(r.error)
      continue
    }
    const externoId = String(r.id ?? "")
    if (!/^[\w-]{1,90}$/.test(externoId) || vistos.has(externoId)) continue
    vistos.add(externoId)
    nome ??= texto(caminho(r, "authorMeta", "nickName")).trim() || texto(caminho(r, "authorMeta", "name")).trim() || null
    fotoUrl ??= endereco(caminho(r, "authorMeta", "avatar"))
    seguidores ??= numero(caminho(r, "authorMeta", "fans"))
    const midias = Array.isArray(r.mediaUrls) ? r.mediaUrls.map(endereco).filter((u): u is string => u !== null) : []
    const apresentacao = r.isSlideShow === true || r.isSlideshow === true
    const videoUrl = apresentacao ? null : (midias[0] ?? null)
    publicacoes.push({
      externoId,
      formato: apresentacao ? "carrossel" : "video",
      url: endereco(r.webVideoUrl) ?? `https://www.tiktok.com/video/${externoId}`,
      publicadoEm: dataDe(r.createTimeISO) ?? dataDe(r.createTime),
      legenda: texto(r.text),
      curtidas: numero(r.diggCount),
      comentarios: numero(r.commentCount),
      alcance: numero(r.playCount),
      duracaoSeg: apresentacao ? null : duracaoEmSegundos(caminho(r, "videoMeta", "duration")),
      slides: null,
      capaUrl: endereco(caminho(r, "videoMeta", "coverUrl")) ?? endereco(caminho(r, "videoMeta", "originalCoverUrl")),
      videoUrl,
      laminasUrls: [],
      nomeDoDono: null,
      lerPossivel: apresentacao ? false : videoUrl !== null,
    })
  }
  return { publicacoes, conta: { nome, fotoUrl, seguidores }, erros }
}

export const tiktok: Rede = {
  id: "tiktok",
  limparUsuario: limparUsuarioTiktok,
  urlDoPerfil: (usuario) => `https://www.tiktok.com/@${usuario}`,
  usdConta: 0,
  leVideos: true,
  estimar(limite, atualizacao) {
    const coletaUsd = arredondar(limite * (USD_POR_VIDEO + USD_DOWNLOAD + (atualizacao ? USD_FILTRO_DE_DATA : 0)))
    const leituraUsd = arredondar(limite * USD_LEITURA_POR_VIDEO)
    return { coletaUsd, leituraUsd, totalUsd: arredondar(coletaUsd + leituraUsd) }
  },
  async iniciar(o) {
    const teto = Math.max(0.01, o.tetoUsd)
    const r = await chamar<{ data: ExecucaoApify }>(`/v2/acts/${ATOR}/runs?maxTotalChargeUsd=${teto}`, {
      method: "POST",
      body: JSON.stringify({
        profiles: [o.usuario],
        profileScrapeSections: ["videos"],
        profileSorting: "latest",
        resultsPerPage: o.limite,
        excludePinnedPosts: false,
        // O arquivo do vídeo vem junto (mediaUrls): é ele que a leitura por IA recebe.
        shouldDownloadVideos: true,
        shouldDownloadCovers: false,
        shouldDownloadSlideshowImages: false,
        shouldDownloadAvatars: false,
        ...(o.desde ? { oldestPostDateUnified: dataParaFiltro(o.desde) } : {}),
      }),
    })
    return r.data
  },
  normalizar: normalizarTiktok,
}
