import { dominioRegistravel, pareceCheckoutOuEncurtado, temMarcaPropria } from "./destino"
import type { EntradaDoFunil, GoogleDoConcorrente, TransparenciaDoGoogle } from "./schema"

/**
 * Modo `pessoa`: os anúncios do Google de cada oferta, pelo Transparency Center do Google. Funções puras, sem rede.
 *
 * A consulta é por DOMÍNIO, nunca por página: o Google devolve todos os anúncios das contas que apontam para aquele domínio, de qualquer
 * página dele. Por isso só entra o domínio de uma página de marca própria (nunca checkout, WhatsApp, encurtador, formulário, marketplace
 * nem rede social, que são de todo mundo), e o resultado vale para o domínio, não para a página exata da oferta.
 */

/** Google Ads Transparency Center Scraper do Apify. Cobra por anúncio devolvido (US$ 0,002) e, com os detalhes ligados, mais US$ 0,003. */
export const ATOR_TRANSPARENCIA = "scrapesage~google-ads-transparency-scraper"
export const USD_TRANSPARENCIA_POR_ANUNCIO = 0.002
/** Quantos anúncios pedir por domínio. É o teto da conta: 20 anúncios custam US$ 0,04 por domínio. */
export const ANUNCIOS_POR_DOMINIO = 20
/** O Brasil, onde os anúncios das ofertas aparecem para o público delas. */
export const REGIAO_DA_TRANSPARENCIA = "BR"

const arredonda = (n: number) => Math.round(n * 10000) / 10000

/** O máximo que a consulta custa para `dominios` domínios (todos chegando ao teto de anúncios). */
export const custoDaTransparencia = (dominios: number) => arredonda(Math.max(0, dominios) * ANUNCIOS_POR_DOMINIO * USD_TRANSPARENCIA_POR_ANUNCIO)

/** O teto que se manda ao Apify: ele para sozinho aí. Nunca menos que US$ 0,05 (a conta mínima de um domínio com folga). */
export const tetoDaTransparencia = (dominios: number) => Math.max(0.05, arredonda(custoDaTransparencia(dominios) * 1.5))

/** A página do Transparency Center do Google para o domínio. É só um link para a pessoa conferir: o funil nunca a abre. */
export const urlDaTransparencia = (dominio: string) => `https://adstransparency.google.com/?region=${REGIAO_DA_TRANSPARENCIA}&domain=${encodeURIComponent(dominio)}`

/** Um domínio a consultar e os concorrentes (ofertas) que apontam para ele. */
export interface AlvoDaTransparencia {
  dominio: string
  concorrenteIds: string[]
}

/**
 * Os domínios a consultar: o registrável de cada oferta cuja entrada é uma página de marca própria. Duas ofertas do mesmo negócio
 * (`lp.marca.com.br` e `marca.com.br`) dividem uma consulta só. Quem entra por WhatsApp ou checkout, ou por um link que parece
 * pagamento ou encurtado, fica de fora: não há domínio de marca para procurar, e o funil nunca abre esses endereços.
 */
export function alvosDaTransparencia(concorrentes: { id: string; entrada: EntradaDoFunil | null }[]): AlvoDaTransparencia[] {
  const porDominio = new Map<string, string[]>()
  for (const c of concorrentes) {
    const entrada = c.entrada
    if (entrada?.tipo !== "pagina") continue
    if (pareceCheckoutOuEncurtado(entrada.url) !== null) continue
    if (!temMarcaPropria(entrada.dominio)) continue
    const dominio = dominioRegistravel(entrada.dominio)
    if (!dominio.includes(".")) continue
    porDominio.set(dominio, [...(porDominio.get(dominio) ?? []), c.id])
  }
  return [...porDominio.entries()].map(([dominio, concorrenteIds]) => ({ dominio, concorrenteIds }))
}

/**
 * Os domínios que ainda não têm resposta do Google: a consulta pede só esses, para nunca pagar duas vezes o mesmo domínio. A resposta
 * `falhou` (o Google não respondeu) conta como resposta no passo do funil, que segue sem ela, e como pendência quando a pessoa pede a
 * consulta de novo (`refazerFalhas`).
 */
export function alvosSemResposta(
  concorrentes: { id: string; entrada: EntradaDoFunil | null; google: GoogleDoConcorrente | null }[],
  refazerFalhas: boolean,
): AlvoDaTransparencia[] {
  const alvos = alvosDaTransparencia(concorrentes.map((c) => ({ id: c.id, entrada: c.entrada })))
  const respondida = new Set(concorrentes.filter((c) => c.google?.transparencia && !(refazerFalhas && c.google.transparencia.status === "falhou")).map((c) => c.id))
  return alvos.filter((a) => a.concorrenteIds.some((id) => !respondida.has(id)))
}

/** Um anúncio do Transparency Center, já limpo. O ator não devolve o texto do anúncio: só quem anuncia, o formato e as datas. */
export interface AnuncioDoGoogle {
  id: string
  /** O domínio a que o anúncio aponta (vazio quando o ator não o disse). */
  dominio: string
  anunciante: string
  formato: "texto" | "imagem" | "video" | "outros"
  dias: number | null
}

const texto = (v: unknown) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim() : typeof v === "number" ? String(v) : "")

function formatoDe(v: unknown): AnuncioDoGoogle["formato"] {
  const f = texto(v).toLowerCase()
  if (f.includes("video")) return "video"
  if (f.includes("image")) return "imagem"
  if (f.includes("text")) return "texto"
  return "outros"
}

const MS_POR_DIA = 86_400_000

/** Quantos dias o anúncio ficou no ar: o número que o ator deu ou, sem ele, a diferença entre a primeira e a última vez que apareceu. */
function diasDe(item: Record<string, unknown>): number | null {
  const dado = Number(item.shownForDays)
  if (item.shownForDays !== null && item.shownForDays !== undefined && item.shownForDays !== "" && Number.isFinite(dado) && dado >= 0) return Math.round(dado)
  const primeira = Date.parse(texto(item.firstShown))
  const ultima = Date.parse(texto(item.lastShown))
  if (Number.isFinite(primeira) && Number.isFinite(ultima) && ultima >= primeira) return Math.round((ultima - primeira) / MS_POR_DIA)
  return null
}

/** Lê o que o ator devolveu. Tolerante de propósito: linha estranha é ignorada, nunca derruba a consulta. Cópias do mesmo criativo contam uma vez. */
export function normalizarTransparencia(itens: unknown[]): AnuncioDoGoogle[] {
  const vistos = new Set<string>()
  const saida: AnuncioDoGoogle[] = []
  for (const bruto of itens) {
    if (!bruto || typeof bruto !== "object") continue
    const item = bruto as Record<string, unknown>
    const id = texto(item.creativeId)
    if (!id) continue
    const dominio = texto(item.domain).toLowerCase().replace(/^www\./, "")
    const chave = `${dominio}|${id}`
    if (vistos.has(chave)) continue
    vistos.add(chave)
    saida.push({ id, dominio, anunciante: texto(item.advertiserName).slice(0, 80), formato: formatoDe(item.format), dias: diasDe(item) })
  }
  return saida
}

const ANUNCIANTES_NO_RESUMO = 5

/**
 * O que o Google mostrou de UM domínio. O anúncio é dele quando o domínio que o ator devolveu tem o mesmo registrável; sem domínio no
 * anúncio, só vale quando a consulta foi de um domínio só (senão não há como saber de qual).
 */
export function resumirTransparencia(anuncios: AnuncioDoGoogle[], dominio: string, consultados: number): TransparenciaDoGoogle {
  const dele = anuncios.filter((a) => (a.dominio ? dominioRegistravel(a.dominio) === dominio : consultados === 1))
  const dias = dele.map((a) => a.dias).filter((d): d is number => d !== null)
  const formatos = { texto: 0, imagem: 0, video: 0, outros: 0 }
  const porAnunciante = new Map<string, number>()
  for (const a of dele) {
    formatos[a.formato] += 1
    if (a.anunciante) porAnunciante.set(a.anunciante, (porAnunciante.get(a.anunciante) ?? 0) + 1)
  }
  const anunciantes = [...porAnunciante.entries()]
    .sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0]))
    .slice(0, ANUNCIANTES_NO_RESUMO)
    .map(([nome, quantidade]) => ({ nome, anuncios: quantidade }))
  return {
    status: dele.length > 0 ? "ok" : "sem_anuncios",
    dominio,
    anuncios: dele.length,
    maisAntigoDias: dias.length > 0 ? Math.max(...dias) : null,
    formatos,
    anunciantes,
    url: urlDaTransparencia(dominio),
  }
}

/** A consulta não respondeu (o Apify falhou ou foi interrompido): o domínio fica marcado como não consultado, nunca como "sem anúncios". */
export function transparenciaQueFalhou(dominio: string): TransparenciaDoGoogle {
  return { status: "falhou", dominio, anuncios: 0, maisAntigoDias: null, formatos: { texto: 0, imagem: 0, video: 0, outros: 0 }, anunciantes: [], url: urlDaTransparencia(dominio) }
}
