import {
  TIPOS_QUE_VENDEM,
  type AnuncioPagoGoogle,
  type DescricaoPagina,
  type LinksDaPagina,
  type PrecoDaPagina,
  type StatusLeituraPagina,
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
 *
 * A leitura v2 (seções, perguntas, bônus e frases copiadas) devolve bem mais texto que a v1: `descricaoDePagina` subiu de 0,002 para
 * 0,004 e o Modelo de página (`modelo`, uma chamada ao modelo forte sobre as descrições das páginas lidas) começou em 0,06. Os dois
 * são PALPITES arredondados para cima, de 5 de outubro de 2026, a corrigir com o gasto real do primeiro teste.
 *
 * A coleta de página é cobrada por uso do navegador, não por página: 12 páginas custaram US$ 0,0025 cada (4 de outubro de 2026), mas a
 * primeira varredura real, de 5 páginas (uma delas pesada, de 19 mil caracteres, e uma que não abriu), custou US$ 0,0367 (US$ 0,0073
 * cada). A estimativa usa US$ 0,008 por página para não ficar abaixo do que se paga. Com o Firefox e o print (parte B da leitura
 * funda, medida em 5 de outubro de 2026) a coleta fechou em US$ 0,0133 por 2 páginas, US$ 0,0066 cada, já com a conta final do Apify:
 * o US$ 0,008 segue cobrindo isso.
 *
 * A descrição de uma página com print lê texto e imagem na mesma chamada. No teste de visão de 5 de outubro de 2026, uma página inteira
 * (1376 por 7865 pixels, cerca de 1.300 tokens de entrada) custou perto de US$ 0,0017 por página; somando o texto da página e a resposta
 * longa da leitura v2, `descricaoDePagina` subiu de 0,004 para 0,005. É o mesmo tipo de palpite arredondado para cima, a corrigir com o
 * gasto real da primeira leitura com imagem.
 */
export const USD = {
  inicioBusca: 0.001,
  paginaDeResultados: 0.0045,
  anunciosPagosPorPagina: 0.0065,
  leituraDePagina: 0.008,
  descricaoDePagina: 0.005,
  classificacaoDePagina: 0.00015,
  sintese: 0.045,
  modelo: 0.06,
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

/**
 * `jaAbertas` são as páginas que a varredura já abriu: a leitura funda usa o texto guardado e não cobra a coleta delas.
 */
export function estimarLeituraDePaginas(paginas: number, comSintese = true, jaAbertas = 0) {
  const coletaUsd = arredonda(Math.max(0, paginas - jaAbertas) * USD.leituraDePagina)
  const leituraUsd = arredonda(paginas * (USD.descricaoDePagina + USD.classificacaoDePagina))
  const sinteseUsd = comSintese && paginas > 0 ? USD.sintese : 0
  return { coletaUsd, leituraUsd, sinteseUsd, totalUsd: arredonda(coletaUsd + leituraUsd + sinteseUsd) }
}

/** A varredura só paga a coleta: não há modelo nem síntese. */
export function estimarVarredura(paginas: number) {
  const coletaUsd = arredonda(paginas * USD.leituraDePagina)
  return { coletaUsd, totalUsd: coletaUsd }
}

/** A releitura usa o texto que já está guardado: só paga o modelo de leitura. Sem Apify, sem Jev, sem síntese e sem Modelo. */
export function estimarReleitura(paginas: number) {
  const leituraUsd = arredonda(paginas * USD.descricaoDePagina)
  return { leituraUsd, totalUsd: leituraUsd }
}

/** O Modelo de página precisa de ao menos 2 páginas lidas: com uma só, não há o que comparar. */
export const PAGINAS_MINIMAS_DO_MODELO = 2

/** Uma chamada ao modelo forte, de preço fixo (palpite, ver `USD`). Sem páginas suficientes não há o que gerar, então não custa nada. */
export function estimarModelo(paginasLidas: number) {
  const modeloUsd = paginasLidas >= PAGINAS_MINIMAS_DO_MODELO ? USD.modelo : 0
  return { modeloUsd, totalUsd: modeloUsd }
}

/** Palavra de busca limpa: sem espaços sobrando e com no máximo 32 palavras (o limite do Google). */
export function limparTermo(bruto: string): string | null {
  const termo = bruto.replace(/\s+/g, " ").trim()
  if (termo.length < 2 || termo.length > 200) return null
  if (termo.split(" ").length > 32) return null
  return termo
}

/** Sufixos de sites que poluem a busca de quem vende curso: governo, faculdade e tribunal. */
const SITES_DE_RUIDO = ["gov.br", "edu.br", "jus.br"] as const

/**
 * A consulta de fato ganha os `-site:`? Só com a opção ligada, no Brasil (os sufixos são brasileiros) e se ainda couber nas 32
 * palavras que o Google aceita. É este valor, e não o que a pessoa pediu, que se guarda em `buscas_google.tira_ruido`.
 */
export function aplicaTiraRuido(termo: string, pais: string, tiraRuido: boolean): boolean {
  return tiraRuido && pais === "br" && termo.split(" ").length + SITES_DE_RUIDO.length <= 32
}

/**
 * O que vai ao Google: o termo e, quando `aplicaTiraRuido`, um `-site:` para cada sufixo.
 * Só a consulta muda: o termo guardado e mostrado em `buscas_google.termo` continua o digitado, e é ele que o Jev recebe.
 */
export function consultaParaOGoogle(termo: string, pais: string, tiraRuido: boolean): string {
  return aplicaTiraRuido(termo, pais, tiraRuido) ? `${termo} ${SITES_DE_RUIDO.map((s) => `-site:${s}`).join(" ")}` : termo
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

/**
 * O endereço sem os parâmetros de rastreio (utm_*, fbclid, gclid...) e sem o #. Os outros parâmetros ficam, porque podem decidir qual
 * página abre. Nulo se não for http ou https.
 */
export function urlSemRastreio(endereco: string): string | null {
  try {
    const u = new URL(endereco)
    if (u.protocol !== "https:" && u.protocol !== "http:") return null
    for (const chave of [...u.searchParams.keys()]) if (PARAMETROS_DE_RASTREIO.test(chave)) u.searchParams.delete(chave)
    u.hash = ""
    return u.toString()
  } catch {
    return null
  }
}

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

// ---- varredura barata --------------------------------------------------------------------------------------------------

/** A varredura não abre rede social, página fora do assunto nem marketplace. Tipo em branco entra: ainda ninguém sabe o que é. */
export const TIPOS_QUE_NAO_SE_VARREM: readonly TipoDePagina[] = ["rede_social", "fora_do_assunto", "marketplace"]
/** Página que ainda não foi aberta, ou que falhou (chave do Apify sem crédito, rede): a pessoa vê o custo antes e decide tentar de novo. Varrida, lida ou em andamento ficam de fora. */
export const STATUS_QUE_SE_VARREM: readonly StatusLeituraPagina[] = ["nao_lida", "falhou"]

/**
 * Ids das páginas que a varredura abre, na ordem em que vieram. `paginaIds` restringe a escolha: id que não esteja entre as
 * que valem (outro tipo, outro estado, outra busca) é ignorado em silêncio.
 * Página com o texto já guardado nunca entra, mesmo `falhou` (caiu na descrição, não na coleta): abri-la de novo no Apify seria pagar
 * outra vez por um texto que já está no banco. O banco confere o mesmo na reserva (`texto is null`).
 */
export function paginasAVarrer(paginas: { id: string; tipo: TipoDePagina | null; statusLeitura: StatusLeituraPagina; temTexto: boolean }[], paginaIds?: string[]): string[] {
  const pedidas = paginaIds ? new Set(paginaIds) : null
  return paginas
    .filter((p) => (p.tipo === null || !TIPOS_QUE_NAO_SE_VARREM.includes(p.tipo)) && STATUS_QUE_SE_VARREM.includes(p.statusLeitura) && !p.temTexto && (!pedidas || pedidas.has(p.id)))
    .map((p) => p.id)
}

/**
 * Ids das páginas que a releitura refaz. Só vale página `lida` com o texto guardado (é dele que a releitura parte, sem abrir nada).
 * Sem `paginaIds`, são as que ainda não têm a leitura v2: a v2 sempre grava a chave `secoes` (mesmo vazia), então uma página relida
 * nunca volta a ser escolhida sozinha. Com `paginaIds`, a pessoa pediu: vale até para quem já tem `secoes`, e id que não valha
 * (outra busca, outro estado, sem texto) é ignorado em silêncio.
 */
export function paginasAReler(paginas: { id: string; statusLeitura: StatusLeituraPagina; temTexto: boolean; leitura: object | null }[], paginaIds?: string[]): string[] {
  const pedidas = paginaIds ? new Set(paginaIds) : null
  return paginas
    .filter((p) => p.statusLeitura === "lida" && p.temTexto && (pedidas ? pedidas.has(p.id) : p.leitura !== null && !("secoes" in p.leitura)))
    .map((p) => p.id)
}

/** Texto da página sem acento e em minúsculas, para casar palavras sem depender de como a página escreveu. */
const semAcento = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()

const MAX_PRECOS = 8
/** Preço fora desta faixa é número que não é preço de curso (faturamento, prêmio, zero de frete grátis). */
const PRECO_MAXIMO_CENTAVOS = 10_000_000

/** "1.497,00", "1.497", "97,50", "9.70" e "97". Com ponto e três dígitos depois é milhar; com um ou dois, é decimal. */
const NUMERO = String.raw`\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?`
/**
 * "R$ 97", "R$97", "R$ 1.497,00" e, com o prefixo, "12x de R$ 9,70", "12 parcelas sem juros de R$ 9,70". O `R\$` aceita a barra
 * que o markdown às vezes põe antes do cifrão, e o negrito ou itálico entre o cifrão e o número ("R$ **97**").
 * O `(?![.,]?\d)` impede de ler "R$1.99700" ou "R$ 12.3456" como "R$ 1" ou "R$ 12": número que continua não é preço.
 */
const PRECO = new RegExp(String.raw`(?:(?<!\d)(\d{1,2})\s*(?:x|vezes|parcelas?)\s*(?:sem\s+juros\s*)?(?:de\s*)?)?R\\?\$[\s*_~]*(${NUMERO})(?![.,]?\d)`, "giu")
/** "R$ 10 mil", "R$ 2 milhões": é promessa de faturamento, não preço. */
const ABREVIADO_DEPOIS = /^\s*(?:mil(?:h\p{L}*)?|mi|bi|k)(?!\p{L})/iu
const A_VISTA_DEPOIS = /^[\s,.;:|)\]*-]{0,6}[àa]\s+vista(?!\p{L})/iu
/** Renda por extenso na mesma frase, até ~30 caracteres antes: "faturei R$ 50.000", "ganhe até R$ 3.000". É promessa, não preço. */
const RENDA_ANTES = /(?<!\p{L})(?:fatur|ganh|sal[aá]ri|renda|rende|lucr|receita)/iu
/** Faixa de valores ("entre R$ 5.000 e R$ 20.000"): nenhum dos dois é o preço de uma coisa. */
const FAIXA_ANTES = /(?<!\p{L})entre\s+(?:R\\?\$[\s*_~]*[\d.,]+\s+(?:e|a)\s+)?$/iu
const A_VISTA_ANTES = /(?<!\p{L})[àa]\s+vista[\s:,-]*(?:por\s+|de\s+)?(?:apenas\s+|somente\s+|só\s+)?$/iu

function centavosDe(numero: string): number | null {
  const milhar = /^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(numero)
  const reais = Number(milhar ? numero.replace(/\./g, "").replace(",", ".") : numero.replace(",", "."))
  const centavos = Math.round(reais * 100)
  return Number.isFinite(centavos) && centavos > 0 && centavos <= PRECO_MAXIMO_CENTAVOS ? centavos : null
}

/** O trecho como a pessoa o lê: sem a barra do cifrão e sem os asteriscos, sublinhados e til do markdown (negrito, itálico, riscado). */
const compacto = (s: string) => s.replace(/\\\$/g, "$").replace(/[*_~]/g, "").replace(/\s+/g, " ").trim()

/**
 * Procura no texto da página os preços em reais, sem IA: preço cheio, parcela ("12x de R$ 9,70") e preço à vista. O valor de uma
 * parcela é o de uma só. Repetidos somem e ficam no máximo 8, na ordem em que a página os escreve.
 */
export function extrairPrecos(conteudo: string): PrecoDaPagina[] {
  const achados = new Map<string, PrecoDaPagina>()
  for (const m of conteudo.matchAll(PRECO)) {
    const inicio = m.index
    const fim = inicio + m[0].length
    const valorCentavos = centavosDe(m[2]!)
    if (valorCentavos === null || ABREVIADO_DEPOIS.test(conteudo.slice(fim, fim + 12))) continue
    // Só vale a frase do preço: o que veio antes do último ponto final, interrogação, exclamação ou quebra de linha fica de fora.
    const frase = conteudo.slice(Math.max(0, inicio - 30), inicio).split(/[!?\n]|\.\s/).pop()!
    if (RENDA_ANTES.test(frase) || FAIXA_ANTES.test(conteudo.slice(Math.max(0, inicio - 40), inicio))) continue

    let tipo: PrecoDaPagina["tipo"] = "preco"
    let trecho = m[0]
    if (m[1]) tipo = "parcela"
    else {
      const depois = A_VISTA_DEPOIS.exec(conteudo.slice(fim, fim + 30))
      const antesTexto = conteudo.slice(Math.max(0, inicio - 40), inicio)
      const antes = A_VISTA_ANTES.exec(antesTexto)
      if (depois) {
        tipo = "avista"
        trecho = conteudo.slice(inicio, fim + depois[0].length)
      } else if (antes) {
        tipo = "avista"
        trecho = antesTexto.slice(antes.index) + m[0]
      }
    }
    const chave = `${tipo}|${valorCentavos}`
    if (!achados.has(chave)) achados.set(chave, { texto: compacto(trecho), valorCentavos, tipo })
    if (achados.size >= MAX_PRECOS) break
  }
  return [...achados.values()]
}

/**
 * Junta os preços novos aos que a página já tinha, sem repetir (mesmo tipo e mesmo valor) e no máximo 8. Os que já estavam
 * (lidos do texto na varredura) ficam primeiro, na ordem em que estavam; os novos entram atrás, na ordem em que vieram.
 */
export function juntarPrecos(existentes: PrecoDaPagina[], novos: PrecoDaPagina[]): PrecoDaPagina[] {
  const juntos = new Map<string, PrecoDaPagina>()
  for (const p of [...existentes, ...novos]) {
    const chave = `${p.tipo}|${p.valorCentavos ?? p.texto}`
    if (!juntos.has(chave)) juntos.set(chave, p)
  }
  return [...juntos.values()].slice(0, MAX_PRECOS)
}

/**
 * Os preços que a leitura escreveu na oferta, na âncora ("de X por Y") e nas condições. Cada campo é lido sozinho, e não todos
 * colados num texto só: `extrairPrecos` olha o que vem logo antes de cada preço, e com os campos colados o "à vista" no fim de um
 * deles marcaria como à vista o preço que abre o seguinte.
 */
export function precosDaLeitura(leitura: Pick<DescricaoPagina, "oferta" | "ancoraDePreco">): PrecoDaPagina[] {
  return [leitura.oferta.preco, leitura.ancoraDePreco ?? "", ...leitura.oferta.condicoes].flatMap((campo) => extrairPrecos(campo))
}

/** A leitura achou um botão ou uma chamada que leva à compra? */
export const leituraTemChamadaDeCompra = (leitura: Pick<DescricaoPagina, "chamadas">): boolean => leitura.chamadas.some((c) => c.destino.trim().toLowerCase() === "compra")

const VERBO_DE_COMPRA = String.raw`(?:comprar|compre|garant(?:a|ir)|matricul[a-z]*|inscrev[a-z]*|inscric[a-z]*|quero|adquir[a-z]*)(?![a-z])`
const COMPRA_NO_ROTULO = new RegExp(String.raw`(?<![a-z])${VERBO_DE_COMPRA}`)
const COMPRA_NO_COMECO = new RegExp(String.raw`^${VERBO_DE_COMPRA}`)
/** "Assinar" também é login, newsletter e plano de site: só conta quando o link do próprio rótulo vai para um checkout conhecido. */
const ASSINAR_NO_ROTULO = /(?<![a-z])(?:assinar|assine)(?![a-z])/
/** O verbo está lá, mas o botão não compra nada: newsletter, canal, inscrição encerrada, "saber mais", "falar" com alguém, "como comprar". */
const NAO_E_COMPRA = /newsletter|canal|encerrad|saber mais|falar|como comprar/
const LINK_EM_MARKDOWN = /\[([^\]\n]{1,120})\]\(([^)\s]*)[^)\n]*\)/g

function ehCheckout(endereco: string): boolean {
  try {
    return plataformaDeCheckout(new URL(endereco)) !== null
  } catch {
    return false
  }
}

/**
 * A página chama para comprar? Sim quando um verbo de compra ("comprar", "garanta", "matricule-se", "inscreva-se", "quero",
 * "adquirir") é o rótulo de um link, que é como o texto da página traz um botão, ou quando é uma linha curta que só tem isso, sem
 * pontuação de frase. "Assinar" e "assine" só valem se o link vai para um checkout conhecido. Verbo solto no meio de um parágrafo
 * não conta: "como comprar um carro" é conteúdo, não botão.
 */
export function temSinalDeCompra(conteudo: string): boolean {
  for (const m of conteudo.matchAll(LINK_EM_MARKDOWN)) {
    const rotulo = semAcento(m[1]!)
    if (NAO_E_COMPRA.test(rotulo)) continue
    if (COMPRA_NO_ROTULO.test(rotulo) || (ASSINAR_NO_ROTULO.test(rotulo) && ehCheckout(m[2]!))) return true
  }
  for (const bruta of conteudo.split("\n")) {
    const linha = bruta.trim()
    if (!linha || /^(#|[-+>]\s|\d+[.)]\s)/.test(linha)) continue
    const botao = semAcento(linha.replace(/[*_`[\]()]/g, " ")).replace(/\s+/g, " ").trim()
    if (botao.length <= 50 && botao.split(" ").length <= 6 && !/[.,;:?]/.test(botao) && COMPRA_NO_COMECO.test(botao) && !NAO_E_COMPRA.test(botao)) return true
  }
  return false
}

/** Texto da página no tamanho que cabe no modelo: fica o começo (promessa, oferta) e o fim (garantia, perguntas). */
export function recortarTexto(conteudo: string, max = 14_000): string {
  const limpo = conteudo.replace(/\n{3,}/g, "\n\n").trim()
  if (limpo.length <= max) return limpo
  const comeco = Math.floor(max * 0.65)
  const fim = max - comeco
  return `${limpo.slice(0, comeco)}\n\n[... trecho do meio omitido ...]\n\n${limpo.slice(limpo.length - fim)}`
}

const IMAGEM_EM_MARKDOWN = /!\[([^\]\n]{0,500})\]\(([^)\n]*)\)/g
/** Um link do markdown, com ou sem rótulo (os ícones de rede social vêm sem). O que vem depois do endereço (o título do link) fica de fora. */
const LINK_DO_MARKDOWN = /\[([^\]\n]{0,120})\]\(([^)\s]*)[^)\n]*\)/g
const MAX_ENDERECO_NO_PROMPT = 80

/**
 * O markdown da página, enxuto para o modelo ler. Sem o limpador do Readability, o markdown traz o endereço inteiro de cada imagem e de
 * cada link: o do WhatsApp da Facial Academy, por exemplo, passa de 120 caracteres. Numa página de 29 mil caracteres com 95 links (medida em
 * 5 de outubro de 2026), o recorte de `recortarTexto` (14 mil) joga fora mais da metade, e parte do que sobra é endereço em vez de texto.
 * Aqui a imagem vira `{imagem: texto alternativo}` e o endereço de um link perde o protocolo e passa a ter no máximo 80 caracteres: o que
 * importa dele (o servidor, o número do WhatsApp, o caminho do checkout) vem logo no começo. O texto guardado no banco continua inteiro:
 * só o que vai ao modelo encurta.
 */
export function compactarMarkdown(conteudo: string): string {
  return conteudo
    .replace(IMAGEM_EM_MARKDOWN, (_inteiro, alt: string) => {
      const descricao = alt.replace(/\s+/g, " ").trim().slice(0, 80)
      return descricao ? `{imagem: ${descricao}}` : "{imagem}"
    })
    .replace(LINK_DO_MARKDOWN, (_inteiro, rotulo: string, endereco: string) => {
      const curto = endereco.replace(/^https?:\/\/(?:www\.)?/i, "")
      return `[${rotulo}](${curto.length > MAX_ENDERECO_NO_PROMPT ? `${curto.slice(0, MAX_ENDERECO_NO_PROMPT)}…` : curto})`
    })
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
  [/(^|\.)mpago\.la$/, "Mercado Pago"],
  [/(^|\.)pay\.google\.com$/, "Google Pay"],
]

/**
 * O host é de uma plataforma de pagamento da lista acima (`pay.hotmart.com`, `payfast.greenn.com.br`, `checkout.stripe.com`)? Olha só o
 * host, nunca o caminho: serve a quem precisa recusar a página inteira (o Funil nunca escolhe nem abre uma página de checkout), e não
 * a quem decide se um link de uma página de venda é checkout (isso é `extrairLinks`, que também olha o caminho).
 */
export function ehHostDeCheckout(host: string): boolean {
  return plataformaDoHostDeCheckout(host) !== null
}

/** O nome da plataforma de pagamento do host (`pay.hotmart.com` dá "Hotmart"), pela mesma lista e pela mesma regra de `ehHostDeCheckout`. Nulo quando o host não é de uma. */
export function plataformaDoHostDeCheckout(host: string): string | null {
  const limpo = host.toLowerCase().trim().replace(/^www\./, "")
  return CHECKOUTS.find(([padrao]) => padrao.test(limpo))?.[1] ?? null
}

// Só conta como checkout quando o endereço é de pagamento, e não a página institucional da plataforma.
const CAMINHO_DE_CHECKOUT = /(checkout|pay|payment|buy|compra|comprar|order|cart|carrinho|pagamento|oferta|offer|go\/|ev\/|\/p\/)/i
const HOST_DE_CHECKOUT = /^(pay|go|checkout|payment|buy|app|sun|ev|payfast|secure|pagamento)\./i

/**
 * A plataforma de pagamento do endereço, ou nulo se não for de uma ou se for só a página institucional dela. A Stripe e o Mercado
 * Pago aparecem em rodapé e selos: só valem com cara de checkout.
 */
function plataformaDeCheckout(u: URL): string | null {
  const host = u.hostname.toLowerCase().replace(/^www\./, "")
  for (const [padrao, plataforma] of CHECKOUTS) {
    if (!padrao.test(host)) continue
    return HOST_DE_CHECKOUT.test(host) || CAMINHO_DE_CHECKOUT.test(u.pathname) ? plataforma : null
  }
  return null
}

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
      // `wa.me/message/CODIGO` (e `/qr/`) é o link curto de uma conta do WhatsApp Business: não traz o número, e é o contato da página.
      // O código distingue maiúscula de minúscula. Sem este caso, os dígitos soltos do código nunca chegam a oito e o link se perdia.
      if (host === "wa.me" && /^\/(?:message|qr)\/[\w-]+\/?$/i.test(u.pathname)) {
        whatsapp.add(`${u.origin}${u.pathname.replace(/\/$/, "")}`)
        continue
      }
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

    const plataforma = plataformaDeCheckout(u)
    if (plataforma) {
      const chave = `${plataforma}:${host}${u.pathname}`
      if (!checkout.has(chave)) checkout.set(chave, { plataforma, url: `${u.origin}${u.pathname}` })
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
