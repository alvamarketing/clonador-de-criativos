import { and, eq } from "drizzle-orm"
import { db, ESPACO_CONFIG } from "./db"
import { ajustes } from "./db/schema"
import { definirIdioma, ehIdioma, idiomaAtual, idiomaPadrao, type Idioma } from "./i18n"

const CHAVE_IDIOMA = "idioma"
const CHAVE_CONTEUDO = "idioma_conteudo"

/** Em que idioma a IA escreve: no mesmo do app, no que a pessoa escolher, ou no da referência que está sendo estudada. */
export type IdiomaDoConteudo = "app" | "referencia" | Idioma

const ehConteudo = (v: unknown): v is IdiomaDoConteudo => v === "app" || v === "referencia" || ehIdioma(v)

async function ler(chave: string): Promise<string | null> {
  const [linha] = await db
    .select({ valor: ajustes.valor })
    .from(ajustes)
    .where(and(eq(ajustes.espacoId, ESPACO_CONFIG), eq(ajustes.chave, chave)))
  return linha?.valor ?? null
}

async function gravar(chave: string, valor: string) {
  await db
    .insert(ajustes)
    .values({ espacoId: ESPACO_CONFIG, chave, valor })
    .onConflictDoUpdate({ target: [ajustes.espacoId, ajustes.chave], set: { valor, atualizadoEm: new Date() } })
}

/** O idioma que a pessoa escolheu no app, ou null se ainda não escolheu. */
export async function idiomaEscolhido(): Promise<Idioma | null> {
  const v = await ler(CHAVE_IDIOMA)
  return ehIdioma(v) ? v : null
}

/** Põe o idioma salvo (ou o padrão do ambiente) em uso. Chamar ao ligar o servidor. */
export async function carregarIdioma() {
  definirIdioma((await idiomaEscolhido()) ?? idiomaPadrao())
  usarIdiomaDoConteudo(await idiomaDoConteudoEscolhido())
}

export async function definirIdiomaDoApp(idioma: Idioma) {
  await gravar(CHAVE_IDIOMA, idioma)
  definirIdioma(idioma)
}

export async function idiomaDoConteudoEscolhido(): Promise<IdiomaDoConteudo> {
  const v = await ler(CHAVE_CONTEUDO)
  return ehConteudo(v) ? v : "app"
}

/** Guardado na memória, como o idioma do app: os prompts perguntam a toda hora e não devem ir ao banco por isso. */
let conteudoAtual: IdiomaDoConteudo = "app"
export const idiomaDoConteudoAtual = (): IdiomaDoConteudo => conteudoAtual

/** Põe a escolha em uso sem gravar (os testes e o carregamento usam). */
export function usarIdiomaDoConteudo(valor: IdiomaDoConteudo) {
  conteudoAtual = valor
}

export async function definirIdiomaDoConteudo(valor: IdiomaDoConteudo) {
  await gravar(CHAVE_CONTEUDO, valor)
  usarIdiomaDoConteudo(valor)
}

const NOMES_PARA_PROMPT: Record<Idioma, string> = { pt: "português do Brasil", en: "inglês", es: "espanhol" }

/** "en" vira "inglês", "fr" vira "francês": o nome, em português, de qualquer código de idioma que a leitura tenha achado. */
function nomeDoCodigo(codigo: string | null | undefined): string | null {
  const base = (codigo ?? "").trim().toLowerCase().split(/[-_]/)[0] ?? ""
  if (!/^[a-z]{2,3}$/.test(base)) return null
  try {
    return new Intl.DisplayNames(["pt-BR"], { type: "language" }).of(base) ?? null
  } catch {
    return null
  }
}

/**
 * O idioma em que a IA escreve, pelo nome (em português, para entrar no prompt). Segue a escolha em Configurações:
 * o mesmo do app, um idioma fixo, ou o da referência (`codigoDaReferencia` é o que a leitura achou; sem pista, segue o app).
 * Nenhum prompt fixa "português": todos perguntam por aqui.
 */
export function nomeDoIdiomaParaEscrever(codigoDaReferencia?: string | null): string {
  const escolha = idiomaDoConteudoAtual()
  if (escolha === "referencia") return nomeDoCodigo(codigoDaReferencia) ?? NOMES_PARA_PROMPT[idiomaAtual()]
  return NOMES_PARA_PROMPT[escolha === "app" ? idiomaAtual() : escolha]
}

/**
 * Frase que fecha os prompts de leitura. A descrição vai no idioma escolhido; a fala e o texto na tela nunca se traduzem,
 * porque são a transcrição do que o material diz.
 */
export function instrucaoDeLeitura(): string {
  const onde = idiomaDoConteudoAtual() === "referencia" ? "no mesmo idioma da fala ou do texto do material" : `em ${nomeDoIdiomaParaEscrever()}`
  return `Escreva ${onde} os campos "descricaoVisual", "resumo", "gancho", "cta", o "texto" de cada item de "anatomia" e a lista "incerto". Em "fala" e "textoNaTela" não traduza nada: copie no idioma original, exatamente como aparece.`
}
