import { t } from "@/lib/i18n"
import type { AchadoDaSintese } from "@/modulos/pesquisa/lib/google"
import type {
  ConcorrenteDoFunil,
  ResumoExecutivo,
  SinteseDoFunil,
} from "./types"

/**
 * A comparação dos funis cita os concorrentes pelo número (1 em diante). Aqui o número vira o concorrente, e o concorrente vira a coluna
 * da tela. Lógica pura, sem React.
 */

export interface Citado {
  indice: number
  dominio: string
}

/** Os concorrentes que sustentam um achado, na ordem em que o achado os cita. Número que a síntese não conhece fica de fora, e número repetido conta uma vez. */
export function citadosDoAchado(
  achado: Pick<AchadoDaSintese, "paginas">,
  sintese: Pick<SinteseDoFunil, "concorrentes">
): Citado[] {
  const vistos = new Set<number>()
  const saida: Citado[] = []
  for (const n of achado.paginas ?? []) {
    if (vistos.has(n)) continue
    const c = sintese.concorrentes.find((x) => x.indice === n)
    if (!c) continue
    vistos.add(n)
    saida.push({ indice: c.indice, dominio: c.dominio })
  }
  return saida
}

/**
 * Qual coluna é o concorrente citado: o número que ele tem hoje (`indice`). Acha pelo domínio, que o texto da comparação também mostra
 * e não muda, e, sem ele, pelo número que a comparação citou. Devolve nulo quando não há coluna para o citado.
 */
export function colunaDoCitado(
  citado: Citado,
  concorrentes: readonly Pick<ConcorrenteDoFunil, "dominio" | "indice">[]
): number | null {
  const achado =
    concorrentes.find((c) => c.dominio === citado.dominio) ??
    concorrentes.find((c) => c.indice === citado.indice)
  return achado?.indice ?? null
}

/**
 * O que `comCitacoes` (da Pesquisa) precisa para trocar "[3]" por "(#3)" no texto do achado. Na Pesquisa a posição é a do Google;
 * aqui o número que a pessoa vê é o do concorrente, o mesmo do chip e da coluna.
 */
export const numerosCitaveis = (
  sintese: Pick<SinteseDoFunil, "concorrentes">
): { indice: number; posicao: number }[] =>
  sintese.concorrentes.map((c) => ({ indice: c.indice, posicao: c.indice }))

/** O id do elemento da coluna do concorrente, para o chip rolar até ela. */
export const idDaColuna = (coluna: number): string => `concorrente-${coluna}`

/** Os blocos de achados do resumo executivo, na ordem em que a tela e o texto copiado os escrevem. O lead tem forma própria e vem antes. */
export const BLOCOS_DO_RESUMO = [
  "argumentos",
  "objecoes",
  "estruturasDeAnuncio",
  "estruturasDePagina",
  "caminho",
] as const

export type BlocoDoResumo = (typeof BLOCOS_DO_RESUMO)[number]

/** O título do bloco, no idioma da tela. */
export const tituloDoBlocoDoResumo = (id: BlocoDoResumo): string =>
  t(`funil.resumo.${id}`)

/** O que o bloco diz, em uma frase (o jargão com tradução colada), no idioma da tela. */
export const notaDoBlocoDoResumo = (id: BlocoDoResumo): string =>
  t(`funil.resumo.${id}Nota`)

/** Os blocos do resumo que têm achado, com o título e a nota já traduzidos. Bloco sem achado não aparece. */
export function blocosDoResumo(resumo: ResumoExecutivo): {
  id: BlocoDoResumo
  titulo: string
  nota: string
  achados: AchadoDaSintese[]
}[] {
  return BLOCOS_DO_RESUMO.flatMap((id) => {
    const achados = resumo[id] ?? []
    return achados.length > 0
      ? [
          {
            id,
            titulo: tituloDoBlocoDoResumo(id),
            nota: notaDoBlocoDoResumo(id),
            achados,
          },
        ]
      : []
  })
}

/** O lead que o resumo descreveu tem ao menos uma resposta escrita: sem nenhuma, o cartão do lead não aparece. */
export const leadTemConteudo = (
  lead: ResumoExecutivo["lead"] | undefined
): boolean =>
  !!lead &&
  [lead.quem, lead.nivel, lead.consciencia, lead.dor].some(
    (x) => typeof x === "string" && x.trim() !== ""
  )

/** A síntese não trouxe nada para mostrar: nem padrões, nem lacunas, nem resumo. */
export function sinteseVazia(sintese: SinteseDoFunil): boolean {
  const resumo = sintese.resumo
  const doResumo =
    resumo !== undefined &&
    (leadTemConteudo(resumo.lead) || blocosDoResumo(resumo).length > 0)
  return sintese.padroes.length + sintese.diferenciais.length === 0 && !doResumo
}
