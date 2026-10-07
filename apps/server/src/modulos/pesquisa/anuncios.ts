import { ehPaisBusca, type PaisBusca } from "./google"
import type { DadosAnuncio, Formato, TipoPedido } from "./schema"

/** Um anúncio já limpo, pronto para entrar no banco como publicação. */
export interface AnuncioColetado {
  externoId: string
  formato: Formato
  /** Página do anúncio na Ad Library. */
  url: string
  publicadoEm: Date | null
  /** Título e texto juntos: é o que a classificação lê como legenda. */
  legenda: string
  slides: number | null
  capaUrl: string | null
  videoUrl: string | null
  laminasUrls: string[]
  dados: DadosAnuncio
}

const MAX_LAMINAS = 10

type Mapa = Record<string, unknown>

const mapa = (v: unknown): Mapa => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Mapa) : {})
const lista = (v: unknown): Mapa[] => (Array.isArray(v) ? v.filter((x) => typeof x === "object" && x !== null).map((x) => x as Mapa) : [])
const https = (v: unknown) => (typeof v === "string" && v.startsWith("https://") ? v : null)
const numero = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null)

/** Texto de fora é dado. A Meta às vezes manda o molde do anúncio dinâmico ({{product.name}}) no lugar do texto: isso vira vazio. */
function texto(v: unknown, max = 2000): string {
  if (typeof v !== "string") return ""
  const limpo = v.replace(/\{\{[^}]*\}\}/g, "").trim()
  return limpo.slice(0, max)
}

/** A Meta manda tempo em segundos (às vezes em milissegundos) ou já como texto ISO. */
function data(v: unknown): Date | null {
  if (typeof v === "number" && Number.isFinite(v) && v > 0) return new Date(v > 1e12 ? v : v * 1000)
  if (typeof v === "string" && v) {
    const d = new Date(v)
    return Number.isNaN(d.getTime()) ? null : d
  }
  return null
}

/** Tira o redirecionador da Meta (l.facebook.com/l.php?u=...) e devolve o endereço de verdade. Só http e https. */
export function destinoLimpo(bruto: unknown): string | null {
  if (typeof bruto !== "string" || !bruto) return null
  try {
    let u = new URL(bruto)
    if (/(^|\.)facebook\.com$/i.test(u.hostname) && u.pathname.startsWith("/l.php")) {
      const alvo = u.searchParams.get("u")
      if (!alvo) return null
      u = new URL(alvo)
    }
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null
  } catch {
    return null
  }
}

/** Domínio sem "www", em minúsculas. */
export function dominioDe(endereco: string | null): string | null {
  if (!endereco) return null
  try {
    return new URL(endereco).hostname.toLowerCase().replace(/^www\./, "") || null
  } catch {
    return null
  }
}

/** Chave para agrupar por página de destino: domínio mais caminho, sem parâmetros de rastreio e sem barra no fim. */
export function chaveDeDestino(endereco: string | null): string | null {
  const dominio = dominioDe(endereco)
  if (!dominio || !endereco) return null
  try {
    const caminho = new URL(endereco).pathname.replace(/\/+$/, "").toLowerCase()
    return `${dominio}${caminho}`
  } catch {
    return null
  }
}

const imagemDoCard = (c: Mapa) => https(c.originalImageUrl) ?? https(c.resizedImageUrl)
/** A leitura só precisa de fala e texto na tela: prefere a versão menor (SD), que cabe no limite de envio. */
const videoDoCard = (c: Mapa) => https(c.videoSdUrl) ?? https(c.videoHdUrl)

/**
 * Limpa uma linha do Facebook Ads Library Scraper do Apify. O conteúdo vem de fora: é tratado como dado, nunca como instrução.
 * Anúncio sem imagem nem vídeo (só texto) não tem o que ler e fica de fora.
 */
export function normalizarAnuncio(linha: unknown): AnuncioColetado | null {
  const r = mapa(linha)
  const snap = mapa(r.snapshot)
  const externoId = String(r.adArchiveID ?? r.adArchiveId ?? "")
  if (!/^\d{5,25}$/.test(externoId)) return null
  const pageId = String(r.pageID ?? r.pageId ?? snap.pageId ?? "")
  if (!/^\d{3,25}$/.test(pageId)) return null

  const cards = lista(snap.cards)
  const imagens = lista(snap.images)
  const videos = lista(snap.videos)
  const imagensDosCards = cards.map(imagemDoCard).filter((u): u is string => u !== null)
  const imagensSoltas = imagens.map(imagemDoCard).filter((u): u is string => u !== null)
  const cardsSoVideo = cards.length > 0 && imagensDosCards.length === 0 && cards.some((c) => videoDoCard(c))

  let formato: Formato
  let capaUrl: string | null = null
  let videoUrl: string | null = null
  let laminasUrls: string[] = []
  if (videos.length > 0 && cards.length <= 1) {
    formato = "video"
    videoUrl = videoDoCard(videos[0]!)
    capaUrl = https(videos[0]!.videoPreviewImageUrl)
  } else if (imagensDosCards.length >= 2) {
    formato = "carrossel"
    laminasUrls = imagensDosCards.slice(0, MAX_LAMINAS)
    capaUrl = laminasUrls[0] ?? null
  } else if (cardsSoVideo) {
    // Anúncio dinâmico só com vídeos: lê o primeiro.
    const primeiro = cards.find((c) => videoDoCard(c))!
    formato = "video"
    videoUrl = videoDoCard(primeiro)
    capaUrl = https(primeiro.videoPreviewImageUrl)
  } else if (imagensSoltas.length >= 2) {
    formato = "carrossel"
    laminasUrls = imagensSoltas.slice(0, MAX_LAMINAS)
    capaUrl = laminasUrls[0] ?? null
  } else if (imagensSoltas.length === 1 || imagensDosCards.length === 1) {
    formato = "imagem"
    capaUrl = imagensSoltas[0] ?? imagensDosCards[0] ?? null
  } else if (videos.length > 0) {
    formato = "video"
    videoUrl = videoDoCard(videos[0]!)
    capaUrl = https(videos[0]!.videoPreviewImageUrl)
  } else {
    return null
  }
  if (formato === "video" && !videoUrl) return null
  if (formato !== "video" && !capaUrl) return null

  const primeiroCard = cards[0] ?? {}
  const corpo = mapa(snap.body)
  const textoDoAnuncio = texto(corpo.text) || texto(primeiroCard.body)
  const titulo = texto(snap.title, 300) || texto(primeiroCard.title, 300)
  const destino = destinoLimpo(snap.linkUrl) ?? destinoLimpo(primeiroCard.linkUrl)
  const exibido = typeof snap.caption === "string" ? snap.caption.trim().toLowerCase().slice(0, 120) : ""
  const inicio = data(r.startDate) ?? data(r.startDateFormatted)
  const fim = data(r.endDate) ?? data(r.endDateFormatted)
  const plataformas = Array.isArray(r.publisherPlatform)
    ? r.publisherPlatform.filter((p): p is string => typeof p === "string").map((p) => p.toLowerCase())
    : []

  return {
    externoId,
    formato,
    url: `https://www.facebook.com/ads/library/?id=${externoId}`,
    publicadoEm: inicio,
    legenda: [titulo, textoDoAnuncio].filter(Boolean).join("\n\n").slice(0, 3000),
    slides: formato === "carrossel" ? laminasUrls.length : null,
    capaUrl,
    videoUrl,
    laminasUrls,
    dados: {
      pageId,
      pageName: texto(r.pageName ?? snap.pageName, 200) || null,
      pageUrl: https(snap.pageProfileUri),
      inicio: inicio?.toISOString() ?? null,
      fim: fim?.toISOString() ?? null,
      ativo: r.isActive === true,
      plataformas,
      destino,
      dominio: dominioDe(destino),
      dominioExibido: exibido && /^[a-z0-9.-]+\.[a-z]{2,}/.test(exibido) ? exibido : null,
      titulo,
      texto: textoDoAnuncio,
      cta: texto(snap.ctaText ?? primeiroCard.ctaText, 80),
      formatoMeta: typeof snap.displayFormat === "string" ? snap.displayFormat.slice(0, 40) : null,
      duplicados: Math.max(1, numero(r.collationCount) ?? 1),
      grupoId: r.collationId ? String(r.collationId).slice(0, 40) : null,
    },
  }
}

export function normalizarAnuncios(linhas: unknown[]): AnuncioColetado[] {
  const vistos = new Set<string>()
  const saida: AnuncioColetado[] = []
  for (const l of linhas) {
    const a = normalizarAnuncio(l)
    if (a && !vistos.has(a.externoId)) {
      vistos.add(a.externoId)
      saida.push(a)
    }
  }
  return saida
}

/** Dias que o anúncio ficou (ou está) no ar. Sem data de início, não há como dizer. */
export function diasNoAr(d: Pick<DadosAnuncio, "inicio" | "fim" | "ativo">, agora = new Date()): number | null {
  if (!d.inicio) return null
  const ini = new Date(d.inicio).getTime()
  const fim = d.ativo || !d.fim ? agora.getTime() : new Date(d.fim).getTime()
  return Math.max(0, Math.floor((fim - ini) / 86_400_000))
}

/** "https://www.Loja.com.br/oferta?x=1", "loja.com.br/oferta" ou "loja.com.br" viram "loja.com.br". Inválido vira null. */
export function limparDominio(bruto: string): string | null {
  const sem = bruto.trim().toLowerCase().replace(/^[a-z]+:\/\//, "").replace(/^www\./, "").split(/[/?#]/)[0] ?? ""
  return /^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(sem) ? sem : null
}

/** Palavras do pedido: separadas por vírgula ou ponto e vírgula, no máximo 3. */
export function palavrasDoPedido(termo: string): string[] {
  return termo
    .split(/[,;]/)
    .map((p) => p.trim().replace(/\s+/g, " "))
    .filter((p) => p.length >= 2)
    .slice(0, 3)
}

/** País do pedido de anúncios. Pedido sem país (os de antes do país existir) vale Brasil. */
export const paisDoPedido = (pais: string | null | undefined): PaisBusca => (ehPaisBusca(pais) ? pais : "br")

export interface OpcoesBusca {
  /** Código do país (de `PAISES_BUSCA`, em qualquer caixa): a Ad Library recebe em maiúsculas. Sem ele, Brasil. */
  pais?: string
  apenasAtivos: boolean
  incluirVideos: boolean
}

/** O número de uma página da Meta: só dígitos, de 5 a 25 (os `pageId` que a Ad Library devolve têm de 3 a 25, mas buscar uma página exige um número de verdade). */
export const ehNumeroDePagina = (texto: string) => /^\d{5,25}$/.test(texto)

/**
 * Todos os anúncios de UMA página, na Ad Library, pelo número dela. O país é sempre `ALL`: a página anuncia onde quiser, e o app quer o
 * funil dela inteiro. Este é o endereço que o ator `apify~facebook-ads-scraper` aceitou no teste real (7 de outubro de 2026, 10 anúncios
 * da página 738424242687707, todos dela e todos ativos) e é também o link "ver na Biblioteca" que a tela mostra.
 */
export function urlDaBibliotecaDaPagina(paginaId: string, opcoes: Pick<OpcoesBusca, "apenasAtivos" | "incluirVideos"> = { apenasAtivos: true, incluirVideos: true }): string {
  const p = new URLSearchParams({
    active_status: opcoes.apenasAtivos ? "active" : "all",
    ad_type: "all",
    country: "ALL",
    view_all_page_id: paginaId,
    search_type: "page",
    media_type: opcoes.incluirVideos ? "all" : "image",
  })
  return `https://www.facebook.com/ads/library/?${p.toString()}`
}

/**
 * Endereços da Ad Library que o Apify abre. Palavra: uma busca por palavra. Site: uma busca pelo domínio (filtrada depois). Página: um só
 * endereço, o da página (nunca dobrado, nunca filtrado por domínio); termo que não é um número de página não monta busca.
 */
export function urlsDaBusca(tipo: TipoPedido, termo: string, opcoes: OpcoesBusca): string[] {
  if (tipo === "pagina") return ehNumeroDePagina(termo.trim()) ? [urlDaBibliotecaDaPagina(termo.trim(), opcoes)] : []
  const consultas = tipo === "site" ? [limparDominio(termo)].filter((d): d is string => d !== null) : palavrasDoPedido(termo)
  return consultas.map((q) => {
    const p = new URLSearchParams({
      active_status: opcoes.apenasAtivos ? "active" : "all",
      ad_type: "all",
      country: (opcoes.pais ?? "BR").toUpperCase(),
      is_targeted_country: "false",
      media_type: opcoes.incluirVideos ? "all" : "image",
      q,
      search_type: "keyword_unordered",
    })
    return `https://www.facebook.com/ads/library/?${p.toString()}`
  })
}

/** O anúncio leva ao site? Vale o domínio de destino ou o domínio que a Meta mostra no anúncio. */
export function levaAoSite(d: Pick<DadosAnuncio, "dominio" | "dominioExibido">, dominio: string): boolean {
  const alvo = dominio.toLowerCase()
  const bate = (x: string | null) => x !== null && (x === alvo || x.endsWith(`.${alvo}`))
  return bate(d.dominio) || bate(d.dominioExibido)
}

/** Preço por anúncio no plano gratuito do Apify (Facebook Ads Library Scraper, cobrança por evento). Conferido em 3 de outubro de 2026. */
export const USD_POR_ANUNCIO = 0.0058
/** Leitura medida em 2 de outubro de 2026: Reel de 30 s e imagem ou carrossel pelo OpenRouter e pelo Jev. */
export const USD_LEITURA_POR_VIDEO = 0.011
export const USD_LEITURA_POR_IMAGEM = 0.0055

/** O que custa estudar estes anúncios depois de coletados (baixar a mídia e ler por IA): US$ 0,011 o vídeo, US$ 0,0055 a imagem ou o carrossel. */
export const estimarLeituraDeAnuncios = (formatos: readonly string[]) =>
  Math.round(formatos.reduce((soma, f) => soma + (f === "video" ? USD_LEITURA_POR_VIDEO : USD_LEITURA_POR_IMAGEM), 0) * 10_000) / 10_000
/** Hipótese de estimativa: se vídeos entram, 40% dos anúncios são vídeo. */
const FRACAO_DE_VIDEOS = 0.4

/** Na busca por site, vem muita coisa que não leva ao site: o app pede o dobro para sobrar o que serve. A busca por página traz só os anúncios dela, então pede o que precisa. */
export const FATOR_BUSCA_POR_SITE = 2
export const MAX_BUSCADOS = 200

export const anunciosBuscados = (tipo: TipoPedido, limite: number) =>
  tipo === "site" ? Math.min(limite * FATOR_BUSCA_POR_SITE, MAX_BUSCADOS) : limite

/** `semLeitura`: o pedido só guarda o que a Meta devolve, sem baixar a mídia nem ler cada anúncio por IA, então a leitura não custa nada. */
export function estimarPedidoUsd(tipo: TipoPedido, limite: number, incluirVideos: boolean, semLeitura = false) {
  const arredonda = (n: number) => Math.round(n * 10_000) / 10_000
  const coletaUsd = arredonda(anunciosBuscados(tipo, limite) * USD_POR_ANUNCIO)
  const fracao = incluirVideos ? FRACAO_DE_VIDEOS : 0
  const leituraUsd = semLeitura ? 0 : arredonda(limite * (fracao * USD_LEITURA_POR_VIDEO + (1 - fracao) * USD_LEITURA_POR_IMAGEM))
  return { coletaUsd, leituraUsd, totalUsd: arredonda(coletaUsd + leituraUsd) }
}
