import { marcaDoDominio } from "../pesquisa/etiquetas-chaves"
import { limparDominio } from "../pesquisa/anuncios"
import { ehHostDeCheckout } from "../pesquisa/google"

/**
 * O que o Funil sabe, só pelo endereço, de para onde um link leva. Funções puras, sem rede: o funil nunca segue redirecionamento nem
 * abre página de pagamento, então um endereço que PARECE checkout ou link encurtado nunca vai para o Apify, em nenhum dos dois modos.
 */

/** Encurtadores e "links na bio": não há como saber para onde levam sem seguir o redirecionamento, que o funil nunca faz. */
const ENCURTADORES = [
  "abre.ai", "bit.ly", "tinyurl.com", "cutt.ly", "hotm.art", "wa.link", "rebrand.ly", "is.gd", "t.ly", "shorturl.at", "ow.ly", "encurtador.com.br",
  "linktr.ee", "lnk.bio", "beacons.ai", "bio.link", "goo.gl", "buff.ly", "t.co", "lnkd.in", "tiny.cc", "v.gd", "bl.ink", "rb.gy", "s.id", "shre.ink",
  "migre.me", "bit.do", "encurta.net", "lnk.pw", "tiny.one", "lnk.to", "solo.to", "campsite.bio", "bio.site", "linkin.bio", "taplink.cc",
  "allmylinks.com", "direct.me", "l.instagram.com", "l.messenger.com", "ig.me", "zez.io", "lnk.be", "clk.sh", "urlzs.com", "kutt.it",
]

/** Plataformas de pagamento que a lista da Pesquisa (usada para ler os links de uma página) não tem. */
const GATEWAYS_DE_PAGAMENTO = [
  "paypal.com", "paypal.me", "pagseguro.uol.com.br", "pagseguro.com.br", "pagbank.com.br", "pag.ae", "asaas.com", "iugu.com", "vindi.com.br",
  "appmax.com.br", "cielolink.com.br", "picpay.me", "lastlink.com", "digitalmanager.guru", "doppus.app", "vegacheckout.com.br",
]

/**
 * Plataformas que muita gente usa ao mesmo tempo: formulário, marketplace e vitrine de curso. Quem é o dono da página está no CAMINHO
 * (`form.typeform.com/to/AAA`), não no domínio. Elas continuam sendo uma página que o funil pode ler, mas juntar anunciantes pelo domínio
 * delas somaria negócios que não têm relação.
 */
const PLATAFORMAS_COMPARTILHADAS = [
  "typeform.com", "forms.gle", "jotform.com", "tally.so", "forms.office.com", "forms.zohopublic.com", "forms.monday.com", "airtable.com",
  "hsforms.com", "surveymonkey.com", "cognitoforms.com", "udemy.com", "magazineluiza.com.br", "americanas.com.br", "casasbahia.com.br",
  "submarino.com.br", "aliexpress.com", "shein.com", "olx.com.br", "enjoei.com.br", "elo7.com.br", "etsy.com", "ebay.com", "mercadolibre.com",
]

/** Um subdomínio com um destes nomes (`pay.marca.com.br`, `checkout.loja.com.br`) é a página de pagamento da marca, não a página de venda. */
const ROTULOS_DE_CHECKOUT = new Set(["pay", "pagar", "pagamento", "payment", "payments", "checkout", "comprar", "compra", "secure", "sales"])

/** O primeiro pedaço do caminho (`/checkout/abc`, `/pagamento`, `/pay-now`) é de pagamento. */
const PRIMEIRO_PEDACO_DE_CHECKOUT = /^(checkout|pay|payment|pagamento|comprar|cart|carrinho)s?([-_.].*)?$/i

/** Parâmetros que só existem num link de pagamento (Mercado Pago, PagSeguro, Stripe, PayPal). */
const PARAMETROS_DE_CHECKOUT = new Set(["pref_id", "preference_id", "checkout_id", "checkoutid", "payment_intent", "payerid", "ba_token"])

export type ClasseDoEndereco = "checkout" | "encurtador"

const ehHostDe = (host: string, lista: readonly string[]) => lista.some((d) => host === d || host.endsWith(`.${d}`))

function comoUrl(endereco: string): URL | null {
  const texto = endereco.trim()
  if (!texto) return null
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(texto) ? texto : `https://${texto}`)
    return url.protocol === "https:" || url.protocol === "http:" ? url : null
  } catch {
    return null
  }
}

/**
 * O domínio de um negócio: o registrável (`lp.cursohof.com.br` vira `cursohof.com.br`). Quando não há domínio registrável (host de
 * construtor de páginas, em que o negócio é o subdomínio: `joao.lowify.com.br`), vale o próprio host.
 */
export function dominioRegistravel(host: string): string {
  const limpo = host.toLowerCase().replace(/^www\./, "")
  const marca = marcaDoDominio(limpo)
  return marca && marca.nome.includes(".") ? marca.nome : limpo
}

/** O host é de um encurtador ou de um link na bio? */
export const ehEncurtador = (host: string) => ehHostDe(host.toLowerCase().replace(/^www\./, ""), ENCURTADORES)

/**
 * O endereço parece uma página de pagamento (`checkout`) ou um link encurtado (`encurtador`)? Só olha o endereço, nunca abre nada:
 * - `encurtador`: abre.ai, bit.ly, hotm.art, linktr.ee e afins. Não se sabe para onde levam;
 * - `checkout`: a lista de plataformas de pagamento da Pesquisa, outros gateways, um subdomínio `pay.`, `checkout.`, `comprar.`..., um caminho
 *   que começa por `/checkout`, `/pay`, `/pagamento`, `/comprar`, `/cart`, `/carrinho` ou um parâmetro que só existe em link de pagamento
 *   (`pref_id`, `preference_id`, `checkout_id`).
 * Aceita um endereço inteiro ou só o host (então só vale o que o host mostra). Uma página de venda comum (`marca.com.br/aula-gratis`,
 * `lp.marca.com.br/oferta`) dá nulo.
 */
export function pareceCheckoutOuEncurtado(endereco: string): ClasseDoEndereco | null {
  const url = comoUrl(endereco)
  if (!url) return null
  const host = url.hostname.toLowerCase().replace(/^www\./, "")
  if (ehHostDe(host, ENCURTADORES)) return "encurtador"
  if (ehHostDeCheckout(host) || ehHostDe(host, GATEWAYS_DE_PAGAMENTO)) return "checkout"

  const registravel = dominioRegistravel(host)
  if (registravel !== host && host.endsWith(`.${registravel}`)) {
    const subdominio = host.slice(0, host.length - registravel.length - 1).split(".")
    if (subdominio.some((rotulo) => ROTULOS_DE_CHECKOUT.has(rotulo))) return "checkout"
  }
  const primeiro = url.pathname.split("/").filter(Boolean)[0]
  if (primeiro && PRIMEIRO_PEDACO_DE_CHECKOUT.test(primeiro)) return "checkout"
  for (const [nome, valor] of url.searchParams) {
    const chave = nome.toLowerCase()
    if (PARAMETROS_DE_CHECKOUT.has(chave) || (chave === "session_id" && valor.startsWith("cs_")) || (chave === "token" && /^EC-/i.test(valor))) return "checkout"
  }
  return null
}

/** O domínio é de um negócio com marca própria (e não de uma plataforma que muita gente usa ao mesmo tempo)? Só assim dois anunciantes podem ser o mesmo negócio. */
export function temMarcaPropria(host: string): boolean {
  const limpo = host.toLowerCase().replace(/^www\./, "")
  return limparDominio(limpo) !== null && marcaDoDominio(limpo) !== null && !ehHostDe(limpo, PLATAFORMAS_COMPARTILHADAS)
}
