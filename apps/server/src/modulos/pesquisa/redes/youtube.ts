import { chamar, type ExecucaoApify } from "../../../providers/apify"
import type { Coletada } from "../coleta"
import type { ColetaNormalizada, Rede } from "./tipos"
import { arredondar, caminho, contagemTexto, dataDe, dataParaFiltro, dataRelativa, duracaoEmSegundos, endereco, numero, texto } from "./util"

/** Fast YouTube Channel Scraper (streamers). Preço publicado no plano gratuito: US$ 0,0013 por vídeo. O ator não entrega o arquivo do vídeo, então não há leitura por IA. */
const ATOR = "streamers~youtube-channel-scraper"
const USD_POR_VIDEO = 0.0013

/** Aceita "@canal", "canal", o endereço do canal (@nome, /channel/UC..., /c/nome) ou o id do canal (UC...). */
export function limparUsuarioYoutube(entrada: string): string | null {
  let t = entrada.trim()
  const id = t.match(/youtube\.com\/channel\/(UC[\w-]{22})/i) ?? t.match(/^(UC[\w-]{22})$/)
  if (id) return id[1]!
  const doEndereco = t.match(/youtube\.com\/(?:@|c\/|user\/)([A-Za-z0-9_.-]+)/i)
  if (doEndereco) t = doEndereco[1]!
  t = t.replace(/^@/, "").replace(/\/+$/, "")
  return /^[A-Za-z0-9_.-]{3,60}$/.test(t) ? t : null
}

const urlDoCanal = (usuario: string) => (/^UC[\w-]{22}$/.test(usuario) ? `https://www.youtube.com/channel/${usuario}` : `https://www.youtube.com/@${usuario}`)

export function normalizarYoutube(linhas: unknown[], agora = new Date()): ColetaNormalizada {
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
      erros.push(typeof r.note === "string" && r.note ? `${r.error}: ${r.note}` : r.error)
      continue
    }
    const externoId = String(r.id ?? "")
    if (!/^[\w-]{5,90}$/.test(externoId) || vistos.has(externoId)) continue
    vistos.add(externoId)
    nome ??= texto(r.channelName).trim() || null
    fotoUrl ??= endereco(caminho(r, "aboutChannelInfo", "channelAvatarUrl")) ?? endereco(r.channelAvatarUrl)
    seguidores ??= contagemTexto(r.numberOfSubscribers)
    const data = typeof r.date === "string" ? (dataDe(r.date) && /\d{4}-\d{2}-\d{2}/.test(r.date) ? dataDe(r.date) : dataRelativa(r.date, agora)) : dataDe(r.date)
    publicacoes.push({
      externoId,
      formato: "video",
      url: endereco(r.url) ?? `https://www.youtube.com/watch?v=${externoId}`,
      publicadoEm: data,
      legenda: texto(r.title),
      curtidas: numero(r.likes),
      comentarios: numero(r.commentsCount) ?? numero(r.comments),
      alcance: numero(r.viewCount),
      duracaoSeg: duracaoEmSegundos(r.duration),
      slides: null,
      capaUrl: endereco(r.thumbnailUrl),
      videoUrl: null,
      laminasUrls: [],
      nomeDoDono: null,
      lerPossivel: false,
    })
  }
  return { publicacoes, conta: { nome, fotoUrl, seguidores }, erros }
}

export const youtube: Rede = {
  id: "youtube",
  limparUsuario: limparUsuarioYoutube,
  urlDoPerfil: urlDoCanal,
  usdConta: 0,
  leVideos: false,
  estimar(limite) {
    const coletaUsd = arredondar(limite * USD_POR_VIDEO)
    return { coletaUsd, leituraUsd: 0, totalUsd: coletaUsd }
  },
  async iniciar(o) {
    const teto = Math.max(0.01, o.tetoUsd)
    // Metade vídeos longos, metade Shorts: o formato curto é o que mais se parece com os outros canais.
    const shorts = Math.floor(o.limite / 2)
    const r = await chamar<{ data: ExecucaoApify }>(`/v2/acts/${ATOR}/runs?maxTotalChargeUsd=${teto}`, {
      method: "POST",
      body: JSON.stringify({
        startUrls: [{ url: urlDoCanal(o.usuario), method: "GET" }],
        maxResults: o.limite - shorts,
        maxResultsShorts: shorts,
        maxResultStreams: 0,
        sortVideosBy: "NEWEST",
        ...(o.desde ? { oldestPostDate: dataParaFiltro(o.desde) } : {}),
      }),
    })
    return r.data
  },
  normalizar: (linhas) => normalizarYoutube(linhas),
}
