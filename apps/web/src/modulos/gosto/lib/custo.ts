import type { Estimativa } from "./types"

/** Custo dos dois trabalhos pagos (ler seguidores, classificar o conteúdo): as linhas do cifrão e o que a estimativa diz sobre poder pedir. */

/** As linhas do detalhe do custo (o cifrão): uma por etapa que custa, na ordem da estimativa. */
export function linhasDaEstimativa(
  e: Pick<Estimativa, "etapas">
): { rotulo: string; usd: number; detalhe?: string }[] {
  return e.etapas
    .filter((x) => x.usd > 0)
    .map((x) => ({
      rotulo: x.rotulo,
      usd: x.usd,
      ...(x.detalhe ? { detalhe: x.detalhe } : {}),
    }))
}

/** De quem é a chave que o trabalho usa: o Apify lê os perfis, o Jev classifica a legenda. */
export type ChaveDoTrabalho = "apify" | "jev"

export const NOME_DA_CHAVE: Record<ChaveDoTrabalho, string> = {
  apify: "Apify",
  jev: "Jev",
}

export interface SituacaoDoPasso {
  /** O trabalho precisa de uma chave que não está configurada. */
  faltaChave: boolean
  /** Quanto o pedido passa do limite do dia. Zero quando cabe. */
  excesso: number
  /** Não há nada a fazer (nenhuma conta ou item alcançado). */
  semNada: boolean
  /** Sem estimativa ainda, sem chave, acima do limite do dia ou sem nada a fazer: o botão fica desligado. */
  bloqueado: boolean
}

/** O que a estimativa diz sobre poder pedir. Sem estimativa ainda, o botão fica bloqueado e nada é dito. */
export function situacaoDoPasso(
  e:
    | Pick<
        Estimativa,
        "totalUsd" | "hojeUsd" | "orcamentoUsdDia" | "chaves" | "quantidade"
      >
    | undefined,
  chave: ChaveDoTrabalho
): SituacaoDoPasso {
  if (!e)
    return { faltaChave: false, excesso: 0, semNada: false, bloqueado: true }
  const faltaChave = !e.chaves[chave]
  // Arredonda na sexta casa: 0,1 + 0,2 contra um limite de 0,3 cabe, e a conta de ponto flutuante não pode dizer que passou.
  const excesso = Math.max(
    0,
    Math.round((e.hojeUsd + e.totalUsd - e.orcamentoUsdDia) * 1e6) / 1e6
  )
  const semNada = e.quantidade <= 0
  return {
    faltaChave,
    excesso,
    semNada,
    bloqueado: faltaChave || excesso > 0 || semNada,
  }
}

/**
 * A estimativa que a tela pode mostrar e usar: a última consulta que falhou não deixa o número antigo na tela
 * (o botão fica desligado e a tela mostra o erro), mesmo que o TanStack ainda guarde o dado anterior.
 */
export function estimativaUsavel<T>(consulta: {
  data: T | undefined
  isError: boolean
}): T | undefined {
  return consulta.isError ? undefined : consulta.data
}
