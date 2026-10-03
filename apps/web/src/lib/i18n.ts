/**
 * Idiomas do app: português (o texto de origem), inglês e espanhol.
 *
 * Cada texto da tela vive num dicionário, com uma chave. O núcleo tem o dele (src/i18n) e cada módulo traz o seu
 * (src/modulos/<id>/i18n), que viaja no zip do módulo. Use `t("chave")` em qualquer lugar, na hora de desenhar a tela.
 * Nunca chame `t` no topo de um arquivo (fora de função): o texto ficaria preso ao idioma de quando o arquivo carregou.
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

export const IDIOMA_PADRAO: Idioma = "pt"

export const ehIdioma = (v: unknown): v is Idioma => IDIOMAS.some((i) => i.id === v)

const dicionarios: Record<Idioma, Dicionario> = { pt: {}, en: {}, es: {} }
let atual: Idioma = IDIOMA_PADRAO

/** Soma os textos de um módulo (ou do núcleo) aos que já existem. Chave repetida com outro texto é erro de quem escreveu o módulo. */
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

export const localeAtual = (): string => IDIOMAS.find((i) => i.id === atual)!.locale

/** O idioma do navegador, quando é um dos três. Serve de ponto de partida na primeira vez que o app abre. */
export function idiomaDoNavegador(linguagens: readonly string[] = typeof navigator === "undefined" ? [] : navigator.languages): Idioma | null {
  for (const l of linguagens) {
    const base = l.toLowerCase().split("-")[0]
    if (ehIdioma(base)) return base
  }
  return null
}

/** "um" ou "outros": em português, zero conta como plural ("0 anúncios"). */
function categoriaDePlural(idioma: Idioma, n: number): string {
  if (idioma === "pt" && n === 0) return "other"
  return new Intl.PluralRules(IDIOMAS.find((i) => i.id === idioma)!.locale).select(n)
}

const MARCADOR = /\{(\w+)\}/g

/**
 * Traduz uma chave. Com `count`, escolhe a forma de plural: chave_one, chave_other (e chave_zero, se existir).
 * Valores entram nos lugares {nome} do texto; números saem formatados no idioma atual.
 * Falta a chave no idioma? Cai para o português. Falta lá também? Devolve a própria chave, para o erro aparecer na tela.
 */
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
  return texto.replace(MARCADOR, (_, nome: string) => {
    const v = params[nome]
    if (v === undefined) return `{${nome}}`
    return typeof v === "number" ? new Intl.NumberFormat(localeAtual()).format(v) : v
  })
}

/** Existe texto para esta chave no idioma dado? Os testes usam. */
export const temChave = (idioma: Idioma, chave: string) => chave in dicionarios[idioma]

/** Só para os testes. */
export function limparMensagens() {
  for (const i of IDIOMAS) dicionarios[i.id] = {}
  atual = IDIOMA_PADRAO
}
