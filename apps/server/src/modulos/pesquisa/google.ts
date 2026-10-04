import {
  TIPOS_QUE_VENDEM,
  type AnuncioPagoGoogle,
  type LinksDaPagina,
  type TipoDePagina,
} from "./google-tipos"

/** Países da busca. O idioma da página do Google segue o país. */
export const PAISES_BUSCA = ["br", "pt", "us", "gb", "es", "mx", "ar", "co", "cl", "fr", "de", "it"] as const
export type PaisBusca = (typeof PAISES_BUSCA)[number]

const IDIOMA_DO_PAIS: Record<PaisBusca, string> = {
  br: "pt",
  pt: "pt",
  us: "en",
  gb: "en",
  es: "es",
  mx: "es",
  ar: "es",
  co: "es",
  cl: "es",
  fr: "fr",
  de: "de",
  it: "it",
}

/**
 * Código de idioma da página do Google, como o Apify aceita (conferido em 4 de outubro de 2026): o português precisa de região
 * ("pt-BR", "pt-PT"); "pt" sozinho é recusado com HTTP 400. Os outros idiomas da lista valem como estão.
 */
export function idiomaDaPaginaDoGoogle(pais: PaisBusca): string {
  if (pais === "br") return "pt-BR"
  if (pais === "pt") return "pt-PT"
  return IDIOMA_DO_PAIS[pais]
}

export const ehPaisBusca = (v: unknown): v is PaisBusca => typeof v === "string" && (PAISES_BUSCA as readonly string[]).includes(v)
export const idiomaDoPais = (pais: PaisBusca) => IDIOMA_DO_PAIS[pais]

export const RESULTADOS_MIN = 10
export const RESULTADOS_MAX = 50
/** Quantas páginas se pode mandar ler de uma vez. A leitura é a parte cara. */
export const PAGINAS_POR_LEITURA_MAX = 15
/** Quantas vêm marcadas para ler assim que a busca termina. */
export const PAGINAS_ESCOLHIDAS_PADRAO = 10

/**
 * Preços em dólares. Busca e anúncios pagos vêm da tabela pública do Apify (outubro de 2026, plano gratuito) e foram conferidos
 * numa busca real. Leitura de página, descrição, classificação e síntese foram MEDIDOS em 12 páginas reais em 4 de outubro de 2026
 * (Apify US$ 0,0025 por página, modelo US$ 0,0016, Jev US$ 0,00013, síntese US$ 0,043) e arredondados para cima. Servem para a
 * estimativa à vista; o gasto real entra em Custos quando a coleta termina.
 */
export const USD = {
  inicioBusca: 0.001,
  paginaDeResultados: 0.0045,
  anunciosPagosPorPagina: 0.0065,
  leituraDePagina: 0.003,
  descricaoDePagina: 0.002,
  classificacaoDePagina: 0.00015,
  sintese: 0.045,
} as const

const arredonda = (n: number) => Math.round(n * 10_000) / 10_000

/** A busca no Google traz cerca de 10 resultados por página. */
export const paginasDeResultados = (resultados: number) => Math.ceil(resultados / 10)

export function estimarBuscaGoogle(resultados: number, comAnuncios: boolean) {
  const paginasSerp = paginasDeResultados(resultados)
  const buscaUsd = arredonda(USD.inicioBusca + paginasSerp * USD.paginaDeResultados)
  const anunciosUsd = comAnuncios ? arredonda(paginasSerp * USD.anunciosPagosPorPagina) : 0
  return { paginasSerp, buscaUsd, anunciosUsd, totalUsd: arredonda(buscaUsd + anunciosUsd) }
}

export function estimarLeituraDePaginas(paginas: number, comSintese = true) {
  const coletaUsd = arredonda(paginas * USD.leituraDePagina)
  const leituraUsd = arredonda(paginas * (USD.descricaoDePagina + USD.classificacaoDePagina))
  const sinteseUsd = comSintese && paginas > 0 ? USD.sintese : 0
  return { coletaUsd, leituraUsd, sinteseUsd, totalUsd: arredonda(coletaUsd + leituraUsd + sinteseUsd) }
}

/** Palavra de busca limpa: sem espaços sobrando e com no máximo 32 palavras (o limite do Google). */
export function limparTermo(bruto: string): string | null {
  const termo = bruto.replace(/\s+/g, " ").trim()
  if (termo.length < 2 || termo.length > 200) return null
  if (termo.split(" ").length > 32) return null
  return termo
}

/** Domínio do endereço, sem "www". Nulo se não for http ou https. */
export function dominioDe(endereco: string): string | null {
  try {
    const u = new URL(endereco)
    if (u.protocol !== "https:" && u.protocol !== "http:") return null
    return u.hostname.toLowerCase().replace(/^www\./, "")
  } catch {
    return null
  }
}

const PARAMETROS_DE_RASTREIO = /^(utm_|fbclid$|gclid$|gbraid$|wbraid$|msclkid$|ref$|ref_|_hs|mc_|igshid$)/i

/** Chave para saber se dois endereços são a mesma página: sem rastreio, sem #, sem barra final e sem "www". */
export function chaveDaUrl(endereco: string): string {
  try {
    const u = new URL(endereco)
    const caminho = u.pathname.replace(/\/+$/, "")
    const consulta = [...u.searchParams.entries()]
      .filter(([k]) => !PARAMETROS_DE_RASTREIO.test(k))
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => `${k}=${v}`)
      .join("&")
    return `${u.hostname.toLowerCase().replace(/^www\./, "")}${caminho}${consulta ? `?${consulta}` : ""}`
  } catch {
    return endereco.trim().toLowerCase()
  }
}

const REDES_SOCIAIS = ["instagram.com", "facebook.com", "tiktok.com", "youtube.com", "youtu.be", "linkedin.com", "x.com", "twitter.com", "pinterest.com", "threads.net", "kwai.com"]

/** Domínios de rede social não precisam de IA para serem classificados. */
export function ehRedeSocial(dominio: string): boolean {
  return REDES_SOCIAIS.some((d) => dominio === d || dominio.endsWith(`.${d}`))
}

const FIM_DO_SCRIPT = "}).call(this);"
const ENDERECO_NO_TEXTO = /https?:\/\/[^\s›]+/i

/**
 * O endereço público do anunciante, como o Google mostra. O `url` do anúncio é um link de rastreio do Google (clicar nele cobra o
 * anunciante e marca quem clicou), então nunca é usado. O texto às vezes traz dois endereços colados e "›" com o caminho.
 */
export function enderecoDoAnuncio(exibido: string): string | null {
  const achado = ENDERECO_NO_TEXTO.exec(exibido)
  if (!achado) return null
  // Dois endereços colados ("https://a.comhttps://b.com"): fica o primeiro.
  const corte = achado[0].slice(8).search(/https?:\/\//i)
  const endereco = corte >= 0 ? achado[0].slice(0, corte + 8) : achado[0]
  return dominioDe(endereco) ? endereco : null
}

/**
 * Texto do anúncio pago, limpo. Na saída do Apify o texto vem com o título, o nome do anunciante e o endereço colados na frente
 * (separados do texto de verdade por vários espaços) e, às vezes, com um bloco de JavaScript da página do Google no meio, com os
 * títulos dos links extras do anúncio colados no fim ou com o começo de outro anúncio colado no fim.
 * Fica o texto de verdade. `linksExtras` são os títulos dos links extras do próprio anúncio: saem do fim do texto.
 * `vizinhos` são os títulos dos outros anúncios da mesma busca: se o começo de um deles ficou colado na última palavra, sai.
 */
export function limparTextoDeAnuncio(bruto: string, max = 400, { linksExtras = [], vizinhos = [] }: { linksExtras?: string[]; vizinhos?: string[] } = {}): string {
  let s = bruto
  const script = s.lastIndexOf(FIM_DO_SCRIPT)
  if (script >= 0) s = s.slice(script + FIM_DO_SCRIPT.length)
  const partes = s
    .split(/\s{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
  let corpo = partes.length > 1 ? partes.slice(1).join(" ") : (partes[0] ?? "")
  const outro = corpo.search(/\S*https?:\/\//i)
  if (outro > 0) corpo = corpo.slice(0, outro)
  else if (outro === 0) corpo = ""
  corpo = corpo.replace(/\u200e/g, " ").replace(/\s+/g, " ").trim()
  // Os links extras do anúncio vêm no fim do texto, às vezes separados por " · " e às vezes colados. Sai um por vez, só do fim: um
  // título de link extra pode ser igual a palavras do meio da frase ("Harmonização Orofacial") e essas ficam.
  const extras = linksExtras.map((m) => m.replace(/\s+/g, " ").trim()).filter((m) => m.length >= 6)
  for (let mudou = true; mudou; ) {
    mudou = false
    corpo = corpo.replace(/[\s·]+$/, "")
    for (const marca of extras) {
      if (corpo.endsWith(marca) && corpo.length > marca.length + 15) {
        corpo = corpo.slice(0, corpo.length - marca.length)
        mudou = true
        break
      }
    }
  }
  // O começo do título do próximo anúncio pode ter ficado colado na última palavra ("Matricule-se AgoraHarmonização").
  for (const marca of vizinhos.map((m) => m.trim()).filter((m) => m.length >= 12)) {
    for (let k = marca.length - 1; k >= 6; k--) {
      if (corpo.endsWith(marca.slice(0, k)) && corpo.length > k + 10) {
        corpo = corpo.slice(0, corpo.length - k).trim()
        break
      }
    }
  }
  return corpo.slice(0, max).trim()
}

/**
 * Um título que veio com o título de outro anúncio da mesma busca colado no fim volta a ser só o dele. "Colado" quer dizer sem
 * espaço antes ("JaneiroHarmonização"): um título que só termina igual ("Curso de Harmonização Orofacial") fica como está.
 */
export function separarTitulo(titulo: string, outros: string[]): string {
  for (const outro of outros) {
    if (outro === titulo || outro.length < 8 || !titulo.endsWith(outro)) continue
    const antes = titulo[titulo.length - outro.length - 1]
    if (antes !== undefined && !/\s/.test(antes)) return titulo.slice(0, titulo.length - outro.length).trim()
  }
  return titulo
}

export interface PaginaDaBusca {
  posicao: number
  url: string
  dominio: string
  titulo: string
  trecho: string
}

const texto = (v: unknown, max = 600) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "")
const lista = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter((x): x is Record<string, unknown> => Boolean(x) && typeof x === "object") : [])

/**
 * Transforma o que o Apify devolve (uma linha por página de resultados do Google) nas páginas orgânicas e nos anúncios pagos.
 * Repetidas somem; a posição é a ordem em que o Google mostrou, contando as páginas de resultado em sequência.
 */
export function normalizarBusca(linhas: unknown[], limite: number): { paginas: PaginaDaBusca[]; anuncios: AnuncioPagoGoogle[] } {
  const ordenadas = lista(linhas)
    .map((l, i) => ({ l, i, pagina: Number((l.searchQuery as { page?: unknown } | undefined)?.page ?? 0) }))
    .sort((a, b) => a.pagina - b.pagina || a.i - b.i)
    .map((x) => x.l)

  const paginas: PaginaDaBusca[] = []
  const vistas = new Set<string>()
  const anuncios: AnuncioPagoGoogle[] = []
  const anunciosVistos = new Set<string>()
  const pagos: Record<string, unknown>[] = []

  for (const linha of ordenadas) {
    for (const r of lista(linha.organicResults)) {
      const url = texto(r.url, 2000)
      const dominio = dominioDe(url)
      if (!dominio) continue
      const chave = chaveDaUrl(url)
      if (vistas.has(chave) || paginas.length >= limite) continue
      vistas.add(chave)
      paginas.push({ posicao: paginas.length + 1, url, dominio, titulo: texto(r.title, 300), trecho: texto(r.description, 600) })
    }
    pagos.push(...lista(linha.paidResults))
  }

  // Anúncios que o Google agrupa chegam colados uns nos outros: os títulos dos outros e dos links extras servem de ponto de corte.
  const titulosDosPagos = pagos.map((r) => texto(r.title, 300)).filter(Boolean)
  for (const r of pagos) {
    const exibido = enderecoDoAnuncio(typeof r.displayedUrl === "string" ? r.displayedUrl : "")
    const dominio = exibido ? dominioDe(exibido) : null
    const titulo = separarTitulo(texto(r.title, 300), titulosDosPagos)
    if (!exibido || !dominio || !titulo) continue
    const chave = `${dominio}|${titulo.toLowerCase()}`
    if (anunciosVistos.has(chave)) continue
    anunciosVistos.add(chave)
    const extras = lista(r.siteLinks).map((l) => texto(l.title, 200))
    const descricao = limparTextoDeAnuncio(typeof r.description === "string" ? r.description : "", 400, { linksExtras: extras, vizinhos: titulosDosPagos.filter((x) => x !== titulo) })
    anuncios.push({ posicao: anuncios.length + 1, titulo, descricao, url: exibido, dominio })
  }
  return { paginas, anuncios }
}

/** Ids das páginas que vendem, na ordem do Google, até o máximo. É a escolha inicial; a pessoa ajusta. */
export function escolhaInicial(paginas: { id: string; posicao: number; tipo: TipoDePagina | null }[], max = PAGINAS_ESCOLHIDAS_PADRAO): string[] {
  return paginas
    .filter((p) => p.tipo !== null && TIPOS_QUE_VENDEM.includes(p.tipo))
    .sort((a, b) => a.posicao - b.posicao)
    .slice(0, max)
    .map((p) => p.id)
}

/** Texto da página no tamanho que cabe no modelo: fica o começo (promessa, oferta) e o fim (garantia, perguntas). */
export function recortarTexto(conteudo: string, max = 14_000): string {
  const limpo = conteudo.replace(/\n{3,}/g, "\n\n").trim()
  if (limpo.length <= max) return limpo
  const comeco = Math.floor(max * 0.65)
  const fim = max - comeco
  return `${limpo.slice(0, comeco)}\n\n[... trecho do meio omitido ...]\n\n${limpo.slice(limpo.length - fim)}`
}

// ---- links que a página mostra --------------------------------------------------------------------------------------

const ENDERECO = /https?:\/\/[^\s)\]>"'<\\]+/gi

const CHECKOUTS: [RegExp, string][] = [
  [/(^|\.)hotmart\.com$/, "Hotmart"],
  [/(^|\.)kiwify\.(com\.br|app)$/, "Kiwify"],
  [/(^|\.)eduzz\.com$/, "Eduzz"],
  [/(^|\.)monetizze\.com\.br$/, "Monetizze"],
  [/(^|\.)braip\.com$/, "Braip"],
  [/(^|\.)perfectpay\.com\.br$/, "PerfectPay"],
  [/(^|\.)greenn\.com\.br$/, "Greenn"],
  [/(^|\.)ticto\.(app|com\.br)$/, "Ticto"],
  [/(^|\.)yampi\.(io|com\.br)$/, "Yampi"],
  [/(^|\.)hub\.la$/, "Hubla"],
  [/(^|\.)cakto\.com\.br$/, "Cakto"],
  [/(^|\.)stripe\.com$/, "Stripe"],
  [/(^|\.)pagar\.me$/, "Pagar.me"],
  [/(^|\.)mercadopago\.com(\.br)?$/, "Mercado Pago"],
  [/(^|\.)pay\.google\.com$/, "Google Pay"],
]

// Só conta como checkout quando o endereço é de pagamento, e não a página institucional da plataforma.
const CAMINHO_DE_CHECKOUT = /(checkout|pay|payment|buy|compra|comprar|order|cart|carrinho|pagamento|oferta|offer|go\/|ev\/|\/p\/)/i
const HOST_DE_CHECKOUT = /^(pay|go|checkout|payment|buy|app|sun|ev|payfast|secure|pagamento)\./i

function redeDoEndereco(u: URL): { rede: NonNullable<LinksDaPagina["redes"]>[number]["rede"]; perfil: string } | null {
  const host = u.hostname.toLowerCase().replace(/^www\./, "")
  const partes = u.pathname.split("/").filter(Boolean)
  const primeira = partes[0]?.toLowerCase() ?? ""
  const naoPerfil = new Set(["p", "reel", "reels", "explore", "accounts", "share", "sharer", "sharer.php", "tr", "plugins", "dialog", "intent", "home", "hashtag", "watch", "playlist", "results", "feed", "login", "about", "legal", "privacy", "policies", "help", "events", "groups", "marketplace", "stories", "video", "videos", "embed", "s", "i", "search"])
  if (!primeira || naoPerfil.has(primeira)) return null
  if (host === "instagram.com") return { rede: "instagram", perfil: primeira }
  if (host === "facebook.com" || host === "fb.com" || host === "m.facebook.com") return { rede: "facebook", perfil: primeira }
  if (host === "tiktok.com") return primeira.startsWith("@") ? { rede: "tiktok", perfil: primeira } : null
  if (host === "youtube.com" || host === "m.youtube.com") {
    if (primeira.startsWith("@")) return { rede: "youtube", perfil: primeira }
    if (["channel", "c", "user"].includes(primeira) && partes[1]) return { rede: "youtube", perfil: `${primeira}/${partes[1].toLowerCase()}` }
    return null
  }
  if (host === "linkedin.com" || host.endsWith(".linkedin.com")) return ["company", "in", "school"].includes(primeira) && partes[1] ? { rede: "linkedin", perfil: `${primeira}/${partes[1].toLowerCase()}` } : null
  if (host === "x.com" || host === "twitter.com") return { rede: "x", perfil: primeira }
  return null
}

/**
 * Procura no texto da página os endereços de rede social, WhatsApp e checkout. Lê só o que está escrito, sem IA.
 * Perfil repetido conta uma vez; endereço de compartilhamento ou de post não é perfil e fica de fora.
 */
export function extrairLinks(conteudo: string): LinksDaPagina {
  const redes = new Map<string, NonNullable<LinksDaPagina["redes"]>[number]>()
  const whatsapp = new Set<string>()
  const checkout = new Map<string, { plataforma: string; url: string }>()

  for (const bruto of conteudo.match(ENDERECO) ?? []) {
    const limpo = bruto.replace(/[.,;:!?]+$/, "")
    let u: URL
    try {
      u = new URL(limpo)
    } catch {
      continue
    }
    const host = u.hostname.toLowerCase().replace(/^www\./, "")

    if (host === "wa.me" || host === "api.whatsapp.com" || host === "web.whatsapp.com" || host === "chat.whatsapp.com" || host === "whatsapp.com") {
      const numero = host === "wa.me" ? u.pathname.replace(/\D/g, "") : (u.searchParams.get("phone") ?? u.pathname.replace(/\D/g, ""))
      if (host === "chat.whatsapp.com") whatsapp.add(`${u.origin}${u.pathname}`)
      else if (numero.length >= 8) whatsapp.add(`https://wa.me/${numero.replace(/\D/g, "")}`)
      continue
    }

    const rede = redeDoEndereco(u)
    if (rede) {
      const chave = `${rede.rede}:${rede.perfil}`
      if (!redes.has(chave)) redes.set(chave, { rede: rede.rede, url: `${u.origin}/${rede.perfil}` })
      continue
    }

    for (const [padrao, plataforma] of CHECKOUTS) {
      if (!padrao.test(host)) continue
      const compra = HOST_DE_CHECKOUT.test(host) || CAMINHO_DE_CHECKOUT.test(u.pathname)
      // A Stripe e o Mercado Pago aparecem em rodapé e selos: só valem com cara de checkout.
      if (!compra) break
      const chave = `${plataforma}:${host}${u.pathname}`
      if (!checkout.has(chave)) checkout.set(chave, { plataforma, url: `${u.origin}${u.pathname}` })
      break
    }
  }

  const resultado: LinksDaPagina = {}
  if (redes.size) resultado.redes = [...redes.values()].slice(0, 12)
  if (whatsapp.size) resultado.whatsapp = [...whatsapp].slice(0, 5)
  if (checkout.size) resultado.checkout = [...checkout.values()].slice(0, 8)
  return resultado
}

// ---- padrões ---------------------------------------------------------------------------------------------------------

export interface ClassificacaoDaPagina {
  /** Cada pergunta do Jev com a resposta e a confiança. */
  labels: Record<string, { valor: string; confianca: number }>
}

export interface ContagemDePadrao {
  valor: string
  /** Em quantas das páginas lidas o valor aparece. */
  paginas: number
  /** E quantas delas estão entre as 5 primeiras do Google. */
  nasCinco: number
}

export const CONFIANCA_MINIMA_DE_PADRAO = 0.6

/**
 * Conta, por pergunta, quantas páginas lidas têm cada resposta. É contagem simples, feita aqui e não pela IA.
 * Resposta incerta ou de baixa confiança não entra na conta.
 */
export function contarPadroes(paginas: { posicao: number; classificacao: ClassificacaoDaPagina | null }[]): Record<string, ContagemDePadrao[]> {
  const mapa = new Map<string, Map<string, ContagemDePadrao>>()
  for (const p of paginas) {
    for (const [dimensao, l] of Object.entries(p.classificacao?.labels ?? {})) {
      if (l.valor === "incerto" || l.confianca < CONFIANCA_MINIMA_DE_PADRAO) continue
      const porValor = mapa.get(dimensao) ?? new Map<string, ContagemDePadrao>()
      const c = porValor.get(l.valor) ?? { valor: l.valor, paginas: 0, nasCinco: 0 }
      c.paginas += 1
      if (p.posicao <= 5) c.nasCinco += 1
      porValor.set(l.valor, c)
      mapa.set(dimensao, porValor)
    }
  }
  return Object.fromEntries(
    [...mapa.entries()].map(([dimensao, porValor]) => [dimensao, [...porValor.values()].sort((a, b) => b.paginas - a.paginas || b.nasCinco - a.nasCinco)]),
  )
}
