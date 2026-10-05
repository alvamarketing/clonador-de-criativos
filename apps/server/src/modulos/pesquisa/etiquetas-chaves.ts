import { ehRedeSocial } from "./google"

/**
 * Regras que decidem quando dois nomes são a mesma pessoa ou o mesmo negócio. Funções puras, sem banco.
 * O desenho está em docs/superpowers/specs/2026-10-04-etiquetas-design.md.
 */

/** Chaves com menos letras que isto não identificam ninguém ("sp", "ab"). */
export const TAMANHO_MINIMO_DA_CHAVE = 3

const SEM_ACENTO = /[̀-ͯ]/g

const minusculasSemAcento = (texto: string) => texto.normalize("NFD").replace(SEM_ACENTO, "").toLowerCase()

/** Chave de comparação: minúsculas, sem acento, só letras e números. "Pedro Sobral" e "pedro_sobral" dão `pedrosobral`. */
export const chaveDe = (texto: string): string => minusculasSemAcento(texto).replace(/[^a-z0-9]/g, "")

/** Palavras do nome, sem acento e em minúsculas: "Gran Cursos Online - Concursos" dá [gran, cursos, online, concursos]. */
export const palavrasDe = (texto: string): string[] => minusculasSemAcento(texto).split(/[^a-z0-9]+/).filter(Boolean)

/** Separa o título do resto: "Thiago Nigro | O Primo Rico", "Gran Cursos Online - Concursos", "Nome: algo", "Nome (algo)", "Nome / algo". */
const SEPARADOR_DE_TITULO = /\s+[|\u2022\u2013\u2014\/-]\s+|:\s+|\s+\(/

/** Palavras que só descrevem o negócio no fim do nome ("Pedro Sobral Oficial", "EnglishCentral Brasil") e não fazem parte do nome dele. */
const PALAVRAS_DESCRITIVAS = new Set(["oficial", "official", "brasil", "brazil", "br", "online"])

/** Uma chave tirada de pedaço de nome só vale com duas palavras ou mais, ou com nove letras ou mais: "Studio | Maria" não vira "studio". */
const chaveDerivadaVale = (palavras: string[]) => palavras.length >= 2 || palavras.join("").length >= 9

/**
 * As chaves de um nome: a do nome inteiro e, quando o nome tem título ou palavra descritiva no fim, a do que sobra.
 * "Thiago Nigro | O Primo Rico" dá `thiagonigroprimorico` e `thiagonigro`; "Gran Cursos Online - Concursos Públicos" dá a inteira e
 * `grancursosonline`; "EnglishCentral Brasil" dá `englishcentralbrasil` e `englishcentral`; "Pedro Sobral Oficial" dá `pedrosobral`.
 * Só chaves iguais ligam duas coisas: não existe "começa igual", porque "João Pedro" começa o nome de muita gente diferente.
 */
export function chavesDoNome(nome: string): string[] {
  const chaves = [chaveDe(nome)]
  const titulo = nome.split(SEPARADOR_DE_TITULO)[0] ?? ""
  if (titulo !== nome) {
    const palavras = palavrasDe(titulo)
    if (chaveDerivadaVale(palavras)) chaves.push(palavras.join(""))
  }
  const palavras = palavrasDe(nome)
  let fim = palavras.length
  while (fim > 1 && PALAVRAS_DESCRITIVAS.has(palavras[fim - 1]!)) fim--
  if (fim < palavras.length && chaveDerivadaVale(palavras.slice(0, fim))) chaves.push(palavras.slice(0, fim).join(""))
  return [...new Set(chaves.filter(Boolean))]
}

/** Domínios que são plataforma, não pessoa nem negócio: ninguém "é" o hotmart.com. Comparados pelo domínio registrável. */
const PLATAFORMAS = new Set([
  "whatsapp.com",
  "wa.me",
  "linktr.ee",
  "hotmart.com",
  "kiwify.com.br",
  "eduzz.com",
  "monetizze.com.br",
  "braip.com",
  "ticto.com.br",
  "perfectpay.com.br",
  "mercadolivre.com.br",
  "amazon.com",
  "amazon.com.br",
  "shopee.com.br",
  "google.com",
  "wikipedia.org",
  "reclameaqui.com.br",
  "medium.com",
  "blogspot.com",
  "wordpress.com",
  "bit.ly",
  "canva.com",
  "sympla.com.br",
  "cakto.com.br",
  "greenn.com.br",
  "kiwify.app",
  "ticto.app",
  "yampi.io",
  "yampi.com.br",
  "hub.la",
  "stripe.com",
  "pagar.me",
  "mercadopago.com",
  "mercadopago.com.br",
  "mpago.la",
  "lastlink.com",
  "calendly.com",
  "beacons.ai",
])

/**
 * Construtores e hospedagens de página: o nome do negócio é o subdomínio (meunegocio.vercel.app), não o domínio. Sem estar aqui, todo
 * mundo que usa a mesma plataforma viraria a mesma marca.
 */
const CONSTRUTORES = [
  "vercel.app",
  "netlify.app",
  "lovable.app",
  "bolt.host",
  "replit.app",
  "pages.dev",
  "framer.website",
  "webflow.io",
  "wixsite.com",
  "carrd.co",
  "notion.site",
  "gamma.site",
  "github.io",
  "lowify.com.br",
  "rds.land",
  "myshopify.com",
  "nuvemshop.com.br",
  "greatpages.com.br",
  "klickpages.com.br",
  "lojaintegrada.com.br",
  "hotmart.host",
  "web.app",
  "firebaseapp.com",
  "herokuapp.com",
  "onrender.com",
  "lojavirtualnuvem.com.br",
  "mitiendanube.com",
  "my.canva.site",
  "canva.site",
  "webnode.com.br",
  "webnode.page",
  "systeme.io",
  "godaddysites.com",
  "substack.com",
  "typeform.com",
  "blogspot.com.br",
]

/**
 * Segundo nível de domínio nacional (com.br, adv.br, vet.br, co.uk...): o nome fica uma posição antes. Ficar de fora daqui faz todo mundo
 * do mesmo setor virar a mesma marca (silvaadvogados.adv.br e souzaadvocacia.adv.br dariam "adv.br"). Um segundo nível que não está aqui e
 * tem 3 letras ou menos é tratado como sufixo de categoria desconhecido, e o domínio fica sem marca (veja `marcaDoDominio`).
 */
const SEGUNDO_NIVEL = new Set([
  "com", "org", "net", "edu", "gov", "co", "ac", "or", "ne", "mil", "art", "blog",
  "adv", "med", "psi", "odo", "eng", "arq", "ind", "inf", "tur", "gob", "jus", "leg", "mp", "nom",
  "vet", "imb", "cnt", "pro", "ong", "far", "eti", "agr", "mus", "jor",
  "coop", "gouv", "wiki",
])

/** Governo: não é concorrente, nem negócio. */
const GOVERNO = /(^|\.)(gov|gob|gouv|govt|gub|jus|leg|mp|mil)\.[a-z]{2}$|\.gov$/

/**
 * Rede de segurança: sufixo ou plataforma nunca é o nome de um negócio. Se uma lista acima não previu um domínio e a "marca" calculada
 * sai uma destas palavras, é melhor não criar etiqueta do que juntar todo mundo numa só.
 */
const NAO_E_MARCA = new Set(["adv", "med", "psi", "odo", "eng", "arq", "gob", "gov", "edu", "com", "org", "net", "land", "app", "host", "site", "web", "online", "store", "shop", "page", "pages", "link", "dev", "io", "tech", "cloud"])

export interface MarcaDoDominio {
  /** Chave de comparação do nome do domínio (`vivadehof`). */
  chave: string
  /** O que se mostra como nome da etiqueta: o domínio registrável (`vivadehof.com.br`) ou o subdomínio de um construtor (`meunegocio`). */
  nome: string
}

/** O nome de um negócio, tirado do endereço do site. Nulo para plataforma, rede social, governo e nome curto demais. */
export function marcaDoDominio(dominio: string): MarcaDoDominio | null {
  const host = dominio.toLowerCase().trim().replace(/^www\./, "")
  if (!host.includes(".") || GOVERNO.test(host) || ehRedeSocial(host)) return null
  if (CONSTRUTORES.includes(host)) return null
  const rotulos = host.split(".")

  // O construtor mais específico vence: `x.my.canva.site` é de `my.canva.site`, e não de `canva.site`.
  const construtor = CONSTRUTORES.filter((c) => host.endsWith(`.${c}`)).sort((a, b) => b.split(".").length - a.split(".").length)[0]
  if (construtor) {
    const nome = rotulos[rotulos.length - construtor.split(".").length - 1]
    // `paginas.lowify.com.br`: o rótulo antes do construtor é uma pasta da plataforma, não do negócio.
    if (!nome || nome === "paginas" || nome === "www") return null
    const chave = chaveDe(nome)
    return chave.length >= TAMANHO_MINIMO_DA_CHAVE && !NAO_E_MARCA.has(chave) ? { chave, nome } : null
  }

  const n = rotulos.length
  // Onde está o nome do negócio. Com 2 rótulos (`cna.br`, `esri.com`) é o primeiro. Com domínio de país (2 letras) e 3 rótulos ou mais, é o
  // anterior ao segundo nível conhecido (`silva.adv.br`); um segundo nível que não conhecemos e tem 3 letras ou menos é provável sufixo de
  // categoria (`x.vet.br`, `x.foo.br`): sem marca, em vez de arriscar juntar um setor inteiro.
  let posicao = n - 2
  if (n >= 3 && rotulos[n - 1]!.length === 2) {
    const segundo = rotulos[n - 2]!
    if (SEGUNDO_NIVEL.has(segundo)) posicao = n - 3
    else if (segundo.length <= 3) return null
  }
  const registravel = rotulos.slice(posicao).join(".")
  if (PLATAFORMAS.has(registravel)) return null
  const chave = chaveDe(rotulos[posicao]!)
  return chave.length >= TAMANHO_MINIMO_DA_CHAVE && !NAO_E_MARCA.has(chave) ? { chave, nome: registravel } : null
}

/** Pedaços de endereço de rede social que não são conta de ninguém. */
const NAO_E_CONTA = new Set(["p", "reel", "reels", "explore", "stories", "tv", "accounts", "direct", "watch", "groups", "events", "marketplace", "pages", "people", "share", "photo", "story.php", "profile.php", "hashtag", "search", "i", "intent", "channel", "playlist", "results", "shorts", "feed", "login", "sharer"])

/** A conta de um endereço de rede social (`instagram.com/pedrosobral/` dá `pedrosobral`), como chave. Nulo se não achar uma conta. */
export function identificadorDeRede(endereco: string): string | null {
  let url: URL
  try {
    url = new URL(endereco)
  } catch {
    return null
  }
  const host = url.hostname.toLowerCase().replace(/^www\./, "")
  if (!ehRedeSocial(host)) return null
  const partes = url.pathname.split("/").filter(Boolean)
  let conta: string | undefined
  if (/(^|\.)linkedin\.com$/.test(host)) conta = partes[0] === "company" || partes[0] === "in" ? partes[1] : undefined
  else if (/(^|\.)youtube\.com$/.test(host)) conta = partes[0]?.startsWith("@") ? partes[0] : partes[0] === "c" || partes[0] === "user" ? partes[1] : undefined
  else conta = partes[0]
  if (!conta) return null
  const limpa = conta.replace(/^@/, "")
  if (NAO_E_CONTA.has(limpa.toLowerCase())) return null
  const chave = chaveDe(limpa)
  return chave.length >= TAMANHO_MINIMO_DA_CHAVE ? chave : null
}

export interface CandidatoDeEtiqueta {
  /** Chaves que identificam o candidato: a do nome (e as derivadas dele), a do usuário de uma conta, a do domínio, a do endereço de rede. */
  chaves: string[]
}

export interface EtiquetaConhecida {
  id: string
  chaves: string[]
}

/**
 * Qual etiqueta já existente é este candidato? Só chave IGUAL liga: nada de "começa igual" ou "parece com". Em empate vale a primeira da
 * lista (a mais antiga). Prefere-se duas etiquetas da mesma pessoa (a pessoa junta à mão) a duas pessoas numa etiqueta só (não há como separar).
 */
export function acharEtiqueta(candidato: CandidatoDeEtiqueta, etiquetas: EtiquetaConhecida[]): string | null {
  const chaves = candidato.chaves.filter((c) => c.length >= TAMANHO_MINIMO_DA_CHAVE)
  if (chaves.length === 0) return null
  for (const e of etiquetas) if (chaves.some((c) => e.chaves.includes(c))) return e.id
  return null
}
