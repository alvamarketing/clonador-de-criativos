import type {
  EstimativaDoFunil,
  EtapaDaEstimativa,
  OpcoesDoFunil,
} from "./types"

/**
 * Regras puras do pedido de funil: as escolhas permitidas, o custo por etapa e o que a estimativa diz sobre poder pedir.
 * O servidor confere tudo de novo, mas a tela já avisa.
 */

/** Até quantos concorrentes o funil mapeia (a busca pode achar menos: o funil segue com os que achar). */
export const CONCORRENTES = [3, 5, 8, 20] as const
/** Quantos anúncios da Meta se coletam por concorrente. */
export const ANUNCIOS_POR_CONCORRENTE = [5, 10, 15, 30] as const

export const OPCOES_PADRAO: OpcoesDoFunil = {
  concorrentes: 5,
  anuncios: true,
  anunciosPorConcorrente: 10,
  lerPaginas: true,
  sintese: true,
}

/** O funil para sozinho quando o gasto passa de 1,5 vez a estimativa. A mesma regra do servidor. */
export const TETO_DO_GASTO = 1.5

/** O gasto máximo antes de o funil parar sozinho. */
export const tetoDoFunil = (estimativaUsd: number) =>
  estimativaUsd * TETO_DO_GASTO

/** Escolha que o servidor não aceitaria vira o padrão: a tela nunca manda um número fora das listas. */
export function concorrentesValidos(n: number): number {
  return (CONCORRENTES as readonly number[]).includes(n)
    ? n
    : OPCOES_PADRAO.concorrentes
}

export function anunciosPorConcorrenteValidos(n: number): number {
  return (ANUNCIOS_POR_CONCORRENTE as readonly number[]).includes(n)
    ? n
    : OPCOES_PADRAO.anunciosPorConcorrente
}

/** As etapas que custam alguma coisa. Etapa de custo zero (sem Apify, sem IA) não precisa de linha na conta. */
export function etapasComCusto(
  etapas: readonly EtapaDaEstimativa[]
): EtapaDaEstimativa[] {
  return etapas.filter((e) => e.usd > 0)
}

/** As linhas do detalhe de custo (o cifrão): uma por etapa que custa. */
export function linhasDoCusto(
  e: Pick<EstimativaDoFunil, "etapas">
): { rotulo: string; usd: number; detalhe?: string }[] {
  return etapasComCusto(e.etapas).map((x) => ({
    rotulo: x.rotulo,
    usd: x.usd,
    ...(x.detalhe ? { detalhe: x.detalhe } : {}),
  }))
}

export interface SituacaoDoFunil {
  /** Chaves que faltam para o funil rodar: o Apify sempre, o OpenRouter quando há leitura ou comparação. */
  faltam: string[]
  /** Sem o Jev as páginas não são separadas por tipo: avisa, mas não impede. */
  semJev: boolean
  /** Quanto o funil passa do limite do dia. Zero quando cabe. */
  excesso: number
  /** Falta chave ou o funil não cabe no limite do dia. */
  bloqueado: boolean
}

/** O que a estimativa diz sobre poder pedir, dadas as opções escolhidas. Sem estimativa ainda, o pedido fica bloqueado. */
export function situacaoDoFunil(
  e:
    | Pick<
        EstimativaDoFunil,
        "totalUsd" | "hojeUsd" | "orcamentoUsdDia" | "chaves"
      >
    | undefined,
  opcoes: Pick<OpcoesDoFunil, "lerPaginas" | "sintese">
): SituacaoDoFunil {
  if (!e) return { faltam: [], semJev: false, excesso: 0, bloqueado: true }
  const precisaDeIA = opcoes.lerPaginas || opcoes.sintese
  const faltam = [
    !e.chaves.apify && "Apify",
    precisaDeIA && !e.chaves.openrouter && "OpenRouter",
  ].filter((x): x is string => x !== false)
  // Arredonda na sexta casa: 0,1 + 0,2 contra um limite de 0,3 cabe, e a conta de ponto flutuante não pode dizer que passou.
  const excesso = Math.max(
    0,
    Math.round((e.hojeUsd + e.totalUsd - e.orcamentoUsdDia) * 1e6) / 1e6
  )
  return {
    faltam,
    semJev: !e.chaves.jev,
    excesso,
    bloqueado: faltam.length > 0 || excesso > 0,
  }
}
