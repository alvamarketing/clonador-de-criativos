/**
 * Idiomas do servidor: as mensagens que a pessoa lê (erros da API, avisos, falhas de tarefa) e o idioma do que a IA escreve.
 * O idioma é um ajuste do app inteiro (Configurações, Aparência). Cada módulo traz as próprias mensagens em `mensagens`.
 * Chame `t` na hora de responder, nunca no topo do arquivo: o texto ficaria preso ao idioma de quando o arquivo carregou.
 */
export type Idioma = "pt" | "en" | "es"
export type Dicionario = Record<string, string>
export type Mensagens = Record<Idioma, Dicionario>
export type Params = Record<string, string | number>

export const IDIOMAS: readonly { id: Idioma; nome: string; locale: string }[] = [
  { id: "pt", nome: "Português", locale: "pt-BR" },
  { id: "en", nome: "English", locale: "en-US" },
  { id: "es", nome: "Español", locale: "es-ES" },
]

export const ehIdioma = (v: unknown): v is Idioma => IDIOMAS.some((i) => i.id === v)

const padrao: Idioma = ehIdioma(process.env.IDIOMA) ? process.env.IDIOMA : "pt"
const dicionarios: Record<Idioma, Dicionario> = { pt: {}, en: {}, es: {} }
let atual: Idioma = padrao

export function registrarMensagens(mensagens: Partial<Mensagens>) {
  for (const idioma of Object.keys(mensagens) as Idioma[]) {
    for (const [chave, texto] of Object.entries(mensagens[idioma] ?? {})) {
      const existente = dicionarios[idioma][chave]
      if (existente !== undefined && existente !== texto) throw new Error(`A chave de tradução "${chave}" já existe com outro texto (${idioma}).`)
      dicionarios[idioma][chave] = texto
    }
  }
}

export function definirIdioma(idioma: Idioma) {
  atual = idioma
}

export const idiomaAtual = (): Idioma => atual
export const idiomaPadrao = (): Idioma => padrao
export const localeAtual = (): string => IDIOMAS.find((i) => i.id === atual)!.locale

function categoriaDePlural(idioma: Idioma, n: number): string {
  if (idioma === "pt" && n === 0) return "other"
  return new Intl.PluralRules(IDIOMAS.find((i) => i.id === idioma)!.locale).select(n)
}

/** Traduz uma chave no idioma do app. Com `count`, escolhe chave_one ou chave_other. Falta a chave? Cai para o português, depois para a própria chave. */
export function t(chave: string, params?: Params): string {
  const count = params && typeof params.count === "number" ? params.count : undefined
  const busca = (idioma: Idioma): string | undefined => {
    const d = dicionarios[idioma]
    if (count === undefined) return d[chave]
    if (count === 0 && d[`${chave}_zero`] !== undefined) return d[`${chave}_zero`]
    return d[`${chave}_${categoriaDePlural(idioma, count)}`] ?? d[`${chave}_other`] ?? d[chave]
  }
  const texto = busca(atual) ?? busca("pt")
  if (texto === undefined) return chave
  if (!params) return texto
  return texto.replace(/\{(\w+)\}/g, (_, nome: string) => {
    const v = params[nome]
    if (v === undefined) return `{${nome}}`
    return typeof v === "number" ? new Intl.NumberFormat(localeAtual()).format(v) : v
  })
}

export const temChave = (idioma: Idioma, chave: string) => chave in dicionarios[idioma]

/** Só para os testes. */
export function limparMensagens() {
  for (const i of IDIOMAS) dicionarios[i.id] = {}
  atual = padrao
}

// As mensagens do núcleo entram sempre. As dos módulos entram quando o módulo é carregado (veja modulos.ts).
import en from "./en"
import es from "./es"
import pt from "./pt"
registrarMensagens({ pt, en, es })
