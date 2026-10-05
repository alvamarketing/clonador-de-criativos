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

/**
 * Começos do nome que podem valer como chave: as primeiras palavras coladas. Para não confundir o primeiro nome de uma pessoa com
 * um negócio ("Marcelo Silva" não é marcelo.com.br), uma palavra só precisa de 9 letras ou mais, e duas ou mais palavras, de 6 ou mais.
 */
export function prefixosDoNome(nome: string): string[] {
  const saida: string[] = []
  let colado = ""
  palavrasDe(nome).forEach((palavra, i) => {
    colado += palavra
    if ((i === 0 && colado.length >= 9) || (i > 0 && colado.length >= 6)) saida.push(colado)
  })
  return saida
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
])

/** Construtores de página: o nome do negócio é o subdomínio (meunegocio.vercel.app), não o domínio. */
const CONSTRUTORES = ["vercel.app", "netlify.app", "lovable.app", "bolt.host", "replit.app", "pages.dev", "framer.website", "webflow.io", "wixsite.com", "carrd.co", "notion.site", "gamma.site", "github.io", "lowify.com.br"]

/** Segundo nível de domínio nacional (com.br, org.br, co.uk...): o nome fica uma posição antes. */
const SEGUNDO_NIVEL = new Set(["com", "org", "net", "edu", "gov", "co", "ac", "or", "ne", "mil", "art", "blog"])

/** Governo: não é concorrente, nem negócio. */
const GOVERNO = /(^|\.)(gov|jus|leg|mp|mil)\.[a-z]{2}$|\.gov$/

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

  const construtor = CONSTRUTORES.find((c) => host.endsWith(`.${c}`))
  if (construtor) {
    const nome = rotulos[rotulos.length - construtor.split(".").length - 1]
    // `paginas.lowify.com.br`: o rótulo antes do construtor é uma pasta da plataforma, não do negócio.
    if (!nome || nome === "paginas" || nome === "www") return null
    const chave = chaveDe(nome)
    return chave.length >= TAMANHO_MINIMO_DA_CHAVE ? { chave, nome } : null
  }

  const n = rotulos.length
  const ultimo = rotulos[n - 1]!
  const nacional = n >= 3 && ultimo.length === 2 && SEGUNDO_NIVEL.has(rotulos[n - 2]!)
  const registravel = rotulos.slice(nacional ? n - 3 : n - 2).join(".")
  if (PLATAFORMAS.has(registravel)) return null
  const chave = chaveDe(rotulos[nacional ? n - 3 : n - 2]!)
  return chave.length >= TAMANHO_MINIMO_DA_CHAVE ? { chave, nome: registravel } : null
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
  /** Nome legível, se houver (de uma pessoa, de uma página). Entra nos testes de começo do nome. */
  nome?: string
  /** Chaves que identificam o candidato, da mais confiável para a menos. */
  chaves: string[]
}

export interface EtiquetaConhecida {
  id: string
  nome: string
  chaves: string[]
}

/**
 * Qual etiqueta já existente é este candidato? Primeiro chave igual; depois o começo do nome de um lado igual à chave do outro
 * ("grancursosonline" é o começo de "Gran Cursos Online - Concursos Públicos"). Em empate vale a primeira da lista (a mais antiga).
 */
export function acharEtiqueta(candidato: CandidatoDeEtiqueta, etiquetas: EtiquetaConhecida[]): string | null {
  const chaves = candidato.chaves.filter((c) => c.length >= TAMANHO_MINIMO_DA_CHAVE)
  if (chaves.length === 0) return null

  for (const e of etiquetas) if (chaves.some((c) => e.chaves.includes(c))) return e.id

  const prefixosDoCandidato = candidato.nome ? prefixosDoNome(candidato.nome) : []
  for (const e of etiquetas) {
    const prefixosDaEtiqueta = prefixosDoNome(e.nome)
    if (chaves.some((c) => prefixosDaEtiqueta.includes(c))) return e.id
    if (prefixosDoCandidato.some((p) => e.chaves.includes(p))) return e.id
  }
  return null
}
