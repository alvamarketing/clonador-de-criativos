import type { AchadoDaSintese } from "@/modulos/pesquisa/lib/google"
import type { ConcorrenteDoFunil, SinteseDoFunil } from "./types"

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
