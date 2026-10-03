import { chamar, type ExecucaoApify } from "../../../providers/apify"
import type { Coletada } from "../coleta"
import type { ColetaNormalizada, Rede } from "./tipos"
import { arredondar, caminho, dataDe, dataParaFiltro, endereco, numero, texto } from "./util"

/** Facebook Posts Scraper (apify). Preço publicado no plano gratuito: US$ 0,005 por post, US$ 0,001 para iniciar e US$ 0,002 por post quando se filtra por data. */
const ATOR = "apify~facebook-posts-scraper"
const USD_POR_POST = 0.005
const USD_INICIO = 0.001
const USD_FILTRO_DE_DATA = 0.002
/** Hipótese para estimar: a maioria dos posts de página é imagem (US$ 0,0055 na leitura). */
const USD_LEITURA_POR_POST = 0.0055
const MAX_LAMINAS = 10

/** Aceita o nome da página ("cern"), "facebook.com/cern" ou o endereço completo. Páginas com id numérico também. */
export function limparUsuarioFacebook(entrada: string): string | null {
  let t = entrada.trim()
  const comId = t.match(/facebook\.com\/profile\.php\?id=(\d{5,})/i)
  if (comId) return comId[1]!
  const doEndereco = t.match(/facebook\.com\/(?:pg\/)?([A-Za-z0-9.-]+)/i)
  if (doEndereco) t = doEndereco[1]!
  t = t.replace(/^@/, "").replace(/\/+$/, "")
  return /^[A-Za-z0-9.-]{3,80}$/.test(t) && !["profile.php", "pages", "groups", "watch", "people"].includes(t.toLowerCase()) ? t : null
}

const imagemDaMidia = (m: unknown): string | null =>
  endereco(caminho(m, "photo_image", "uri")) ?? endereco(caminho(m, "image", "uri")) ?? endereco(caminho(m, "thumbnail")) ?? endereco(caminho(m, "url"))

/** O endereço do arquivo de vídeo, quando o post traz um. Os nomes de campo variam, então tenta os conhecidos. */
const videoDaMidia = (m: unknown): string | null => {
  for (const chave of ["playable_url_quality_hd", "browser_native_hd_url", "playable_url", "browser_native_sd_url", "video_url"]) {
    const v = endereco(caminho(m, chave)) ?? endereco(caminho(m, "video", chave))
    if (v) return v
  }
  return null
}

export function normalizarFacebook(linhas: unknown[]): ColetaNormalizada {
  const publicacoes: Coletada[] = []
  const erros: string[] = []
  const vistos = new Set<string>()
  let nome: string | null = null
  let fotoUrl: string | null = null
  for (const linha of linhas) {
    if (typeof linha !== "object" || linha === null) continue
    const r = linha as Record<string, unknown>
    if (typeof r.error === "string" && r.error) {
      erros.push(r.error)
      continue
    }
    const externoId = String(r.postId ?? "")
    if (!/^[\w-]{1,90}$/.test(externoId) || vistos.has(externoId)) continue
    vistos.add(externoId)
    nome ??= texto(caminho(r, "user", "name")).trim() || texto(r.pageName).trim() || null
    fotoUrl ??= endereco(caminho(r, "user", "profilePic"))
    const midias = Array.isArray(r.media) ? r.media : []
    const ehVideo = midias.some((m) => /video/i.test(texto(caminho(m, "__typename"))) || videoDaMidia(m) !== null)
    const videoUrl = ehVideo ? (midias.map(videoDaMidia).find((v): v is string => v !== null) ?? null) : null
    const imagens = midias.map(imagemDaMidia).filter((u): u is string => u !== null)
    const formato = ehVideo ? "video" : imagens.length > 1 ? "carrossel" : "imagem"
    const laminasUrls = formato === "carrossel" ? imagens.slice(0, MAX_LAMINAS) : []
    const capaUrl = imagens[0] ?? null
    publicacoes.push({
      externoId,
      formato,
      url: endereco(r.url) ?? `https://www.facebook.com/${externoId}`,
      publicadoEm: dataDe(r.time) ?? dataDe(r.timestamp),
      legenda: texto(r.text),
      curtidas: numero(r.likes),
      comentarios: numero(r.comments),
      alcance: formato === "video" ? (numero(r.viewsCount) ?? numero(r.views)) : null,
      duracaoSeg: null,
      slides: formato === "carrossel" ? laminasUrls.length || null : null,
      capaUrl,
      videoUrl,
      laminasUrls,
      nomeDoDono: null,
      lerPossivel: formato === "video" ? videoUrl !== null : capaUrl !== null,
    })
  }
  return { publicacoes, conta: { nome, fotoUrl, seguidores: null }, erros }
}

export const facebook: Rede = {
  id: "facebook",
  limparUsuario: limparUsuarioFacebook,
  urlDoPerfil: (usuario) => (/^\d+$/.test(usuario) ? `https://www.facebook.com/profile.php?id=${usuario}` : `https://www.facebook.com/${usuario}`),
  usdConta: 0,
  leVideos: false,
  estimar(limite, atualizacao) {
    const coletaUsd = arredondar(USD_INICIO + limite * (USD_POR_POST + (atualizacao ? USD_FILTRO_DE_DATA : 0)))
    const leituraUsd = arredondar(limite * USD_LEITURA_POR_POST)
    return { coletaUsd, leituraUsd, totalUsd: arredondar(coletaUsd + leituraUsd) }
  },
  async iniciar(o) {
    const teto = Math.max(0.01, o.tetoUsd)
    const url = /^\d+$/.test(o.usuario) ? `https://www.facebook.com/profile.php?id=${o.usuario}` : `https://www.facebook.com/${o.usuario}`
    const r = await chamar<{ data: ExecucaoApify }>(`/v2/acts/${ATOR}/runs?maxTotalChargeUsd=${teto}`, {
      method: "POST",
      body: JSON.stringify({
        startUrls: [{ url }],
        resultsLimit: o.limite,
        ...(o.desde ? { onlyPostsNewerThan: dataParaFiltro(o.desde) } : {}),
      }),
    })
    return r.data
  },
  normalizar: normalizarFacebook,
}
