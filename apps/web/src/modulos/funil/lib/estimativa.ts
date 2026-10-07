import type {
  EstadoDoFunil,
  EstimativaDoFunil,
  EtapaDaEstimativa,
  FaseDoFunil,
  Fase2DoFunil,
  ModoDoFunil,
  OpcoesDoFunil,
} from "./types"
import { estadoFinal } from "./andamento"

/**
 * Regras puras do pedido de funil: as escolhas permitidas, o custo por etapa e o que a estimativa diz sobre poder pedir.
 * O servidor confere tudo de novo, mas a tela já avisa.
 */

/** Até quantos concorrentes o funil mapeia (a busca pode achar menos: o funil segue com os que achar). */
export const CONCORRENTES = [3, 5, 8, 20] as const
/** Quantos anúncios da Meta se coletam por concorrente (modo Google). */
export const ANUNCIOS_POR_CONCORRENTE = [5, 10, 15, 30] as const
/** Quantos anúncios da Meta a Fase 1 busca pela palavra (modo Anúncios). */
export const ANUNCIOS_NA_BUSCA = [50, 100, 200] as const
/** Quantos anúncios a Fase 1 puxa da página escolhida (modo Pessoa). */
export const ANUNCIOS_DA_PAGINA = [30, 50, 100] as const
/** O padrão de anúncios a buscar em cada modo que busca anúncios: 100 por palavra, 50 da página. */
export const ANUNCIOS_NA_BUSCA_PADRAO = { anuncios: 100, pessoa: 50 } as const

/** Os modos em que a Fase 1 busca anúncios. */
export type ModoQueBuscaAnuncios = keyof typeof ANUNCIOS_NA_BUSCA_PADRAO

/** O funil se paga em duas fases (busca de anúncios, pausa para escolher, o resto) nos modos Pessoa e Anúncios; o Google não tem fases. */
export const modoComFases = (modo: ModoDoFunil | undefined): boolean =>
  modo === "pessoa" || modo === "anuncios"

/** As escolhas completas, sem a página escolhida: ela não muda o custo e vai à parte, só no pedido. */
export type OpcoesCompletas = Required<Omit<OpcoesDoFunil, "anunciante">>

/** O padrão de anúncios a buscar no modo dado (o Google não busca por palavra nem por página: vale o do modo Anúncios). */
export const anunciosNaBuscaPadraoDoModo = (
  modo: ModoDoFunil | undefined
): number =>
  modo === "pessoa"
    ? ANUNCIOS_NA_BUSCA_PADRAO.pessoa
    : ANUNCIOS_NA_BUSCA_PADRAO.anuncios

/** O funil começa pela pessoa ou empresa, o padrão da tela. */
export const OPCOES_PADRAO: OpcoesCompletas = {
  concorrentes: 5,
  anuncios: true,
  anunciosPorConcorrente: 10,
  lerPaginas: true,
  sintese: true,
  modo: "pessoa",
  anunciosNaBusca: ANUNCIOS_NA_BUSCA_PADRAO.pessoa,
  cruzarComGoogle: true,
}

/** O funil para sozinho quando o gasto passa de 1,5 vez a estimativa... */
export const TETO_DO_GASTO = 1.5

/** ...ou da estimativa mais esta folga, o que for maior: o funil pequeno também tem margem. A mesma regra do servidor. */
export const FOLGA_DO_TETO_USD = 0.3

/**
 * O gasto máximo antes de o funil parar sozinho: o maior entre 1,5 vez a estimativa e a estimativa mais US$ 0,30. É a conta do servidor,
 * escrita num lugar só da tela.
 */
export const tetoDoFunil = (estimativaUsd: number) =>
  Math.max(estimativaUsd * TETO_DO_GASTO, estimativaUsd + FOLGA_DO_TETO_USD)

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

/** Cada modo tem a sua lista: 50, 100 ou 200 por palavra; 30, 50 ou 100 da página. Número fora da lista do modo vira o padrão dele. */
export function anunciosNaBuscaValidos(
  n: number,
  modo: ModoQueBuscaAnuncios = "anuncios"
): number {
  const lista: readonly number[] =
    modo === "pessoa" ? ANUNCIOS_DA_PAGINA : ANUNCIOS_NA_BUSCA
  return lista.includes(n) ? n : ANUNCIOS_NA_BUSCA_PADRAO[modo]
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

/** `usd` ausente: a linha só diz o que a etapa cobre, e o valor está no subtotal da fase. */
export interface LinhaDoCusto {
  rotulo: string
  usd?: number
  detalhe?: string
}

/** Uma fase do custo: o subtotal e as etapas que o formam. */
export interface GrupoDoCusto {
  fase: FaseDoFunil
  subtotalUsd: number
  linhas: LinhaDoCusto[]
}

/**
 * As etapas separadas em Fase 1 (a busca de anúncios, antes da escolha) e Fase 2 (o resto), cada uma com o subtotal que o servidor
 * mandou, nos modos Pessoa e Anúncios. Nulo no modo Google (sem fase nem subtotal): a janela do custo mostra uma lista só.
 */
export function gruposDoCusto(
  e: Pick<EstimativaDoFunil, "etapas" | "fase1Usd" | "fase2Usd">
): GrupoDoCusto[] | null {
  const { fase1Usd, fase2Usd } = e
  if (fase1Usd == null || fase2Usd == null) return null
  const doGrupo = (fase: FaseDoFunil, subtotalUsd: number): GrupoDoCusto => ({
    fase,
    subtotalUsd,
    linhas: linhasDoCusto({ etapas: e.etapas.filter((x) => x.fase === fase) }),
  })
  return [doGrupo(1, fase1Usd), doGrupo(2, fase2Usd)]
}

export interface CustoDoFunilExistente {
  totalUsd: number
  grupos: GrupoDoCusto[] | null
  linhas: LinhaDoCusto[]
  /** O que o funil já gastou. */
  gastoUsd: number
  /**
   * O que ainda vai gastar, e por isso entra na conta do limite do dia: o que falta da estimativa enquanto o funil anda, e nada quando
   * terminou ou quando espera a escolha (a Fase 2 depende de quem a pessoa marcar: o custo dela vem da faixa da escolha).
   */
  faltaGastarUsd: number
}

/**
 * O custo de um funil que já existe: a estimativa, o que ele já gastou e o que ainda falta gastar. Na pausa da escolha só a Fase 1 entra:
 * a Fase 2 ainda não tem custo, porque depende de quem for marcado, e quem o mostra é a faixa da escolha.
 */
export function custoDoFunilExistente(
  e: Pick<EstimativaDoFunil, "etapas" | "totalUsd" | "fase1Usd" | "fase2Usd">,
  funil: { estado: EstadoDoFunil; gastoUsd: number }
): CustoDoFunilExistente {
  const grupos = gruposDoCusto(e)
  if (funil.estado === "aguardando" && grupos) {
    const fase1 = grupos.filter((g) => g.fase === 1)
    return {
      totalUsd: fase1.reduce((soma, g) => soma + g.subtotalUsd, 0),
      grupos: fase1,
      linhas: fase1.flatMap((g) => g.linhas),
      gastoUsd: funil.gastoUsd,
      faltaGastarUsd: 0,
    }
  }
  return {
    totalUsd: e.totalUsd,
    grupos,
    linhas: linhasDoCusto(e),
    gastoUsd: funil.gastoUsd,
    faltaGastarUsd: estadoFinal(funil.estado)
      ? 0
      : Math.max(0, e.totalUsd - funil.gastoUsd),
  }
}

export interface CustoDaEscolha {
  /** O que o funil terá custado ao fim da Fase 2: a Fase 1 da estimativa mais a Fase 2 dos marcados. */
  totalUsd: number
  /** Fase 1 com as etapas e os valores; Fase 2 com o que cada etapa cobre e só o subtotal (o valor vale para os marcados). */
  grupos: GrupoDoCusto[] | null
  linhas: LinhaDoCusto[]
  gastoUsd: number
  /** A Fase 2 dos marcados, como o servidor a calculou. */
  fase2Usd: number
  hojeUsd: number
  orcamentoUsdDia: number
  /** A Fase 2 dos marcados não cabe no limite do dia (a conta é do servidor). */
  passaLimite: boolean
}

/**
 * O custo na pausa da escolha. O subtotal e o total vêm do servidor, calculados para quem está marcado; as etapas da Fase 2 só dizem
 * o que cobrem, porque o valor de cada uma na estimativa é o do número de concorrentes pedido, e não o dos marcados.
 */
export function custoDaEscolha(
  e: Pick<EstimativaDoFunil, "etapas" | "fase1Usd" | "fase2Usd"> | null,
  funil: { gastoUsd: number },
  fase2: Fase2DoFunil
): CustoDaEscolha {
  const grupos = e ? gruposDoCusto(e) : null
  const fase1Usd = e?.fase1Usd ?? funil.gastoUsd
  return {
    totalUsd: fase1Usd + fase2.fase2Usd,
    grupos: grupos
      ? grupos.map((g) =>
          g.fase === 2
            ? {
                fase: 2,
                subtotalUsd: fase2.fase2Usd,
                linhas: g.linhas.map(({ rotulo, detalhe }) => ({
                  rotulo,
                  ...(detalhe ? { detalhe } : {}),
                })),
              }
            : g
        )
      : null,
    linhas: e ? linhasDoCusto(e) : [],
    gastoUsd: funil.gastoUsd,
    fase2Usd: fase2.fase2Usd,
    hojeUsd: fase2.hojeUsd,
    orcamentoUsdDia: fase2.orcamentoUsdDia,
    passaLimite: fase2.passaLimite,
  }
}

/**
 * Quanto o que vai ser gasto passa do limite do dia, ou zero quando cabe. Arredonda na sexta casa: 0,1 + 0,2 contra um limite de 0,3
 * cabe, e a conta de ponto flutuante não pode dizer que passou.
 */
export const excessoDoDia = (
  hojeUsd: number,
  novoUsd: number,
  orcamentoUsdDia: number
): number =>
  Math.max(0, Math.round((hojeUsd + novoUsd - orcamentoUsdDia) * 1e6) / 1e6)

export interface SituacaoDoFunil {
  /** Chaves que faltam para o funil rodar: o Apify sempre, o OpenRouter quando há leitura ou comparação. */
  faltam: string[]
  /** Quanto o que se autoriza ao clicar passa do limite do dia. Zero quando cabe. */
  excesso: number
  /** Falta chave ou o que se autoriza ao clicar não cabe no limite do dia. */
  bloqueado: boolean
  /**
   * Modos Pessoa e Anúncios: a Fase 1 cabe, mas o funil inteiro não caberia hoje. Só aviso: o clique autoriza a Fase 1, e a Fase 2 pede
   * outra confirmação, com o custo dela à vista.
   */
  fase2PassaLimite: boolean
}

/**
 * O que a estimativa diz sobre poder pedir, dadas as opções escolhidas. Sem estimativa ainda, o pedido fica bloqueado. O clique dos modos
 * Pessoa e Anúncios autoriza só a Fase 1, então é ela que o limite do dia confere (como o servidor faz); o modo Google confere o total.
 */
export function situacaoDoFunil(
  e:
    | Pick<
        EstimativaDoFunil,
        "totalUsd" | "fase1Usd" | "hojeUsd" | "orcamentoUsdDia" | "chaves"
      >
    | undefined,
  opcoes: Pick<OpcoesDoFunil, "lerPaginas" | "sintese" | "modo">
): SituacaoDoFunil {
  if (!e)
    return { faltam: [], excesso: 0, bloqueado: true, fase2PassaLimite: false }
  const precisaDeIA = opcoes.lerPaginas || opcoes.sintese
  const faltam = [
    !e.chaves.apify && "Apify",
    precisaDeIA && !e.chaves.openrouter && "OpenRouter",
  ].filter((x): x is string => x !== false)
  const porFases = modoComFases(opcoes.modo) && e.fase1Usd != null
  const autorizado = porFases ? e.fase1Usd! : e.totalUsd
  const excesso = excessoDoDia(e.hojeUsd, autorizado, e.orcamentoUsdDia)
  return {
    faltam,
    excesso,
    bloqueado: faltam.length > 0 || excesso > 0,
    fase2PassaLimite:
      porFases &&
      excesso === 0 &&
      excessoDoDia(e.hojeUsd, e.totalUsd, e.orcamentoUsdDia) > 0,
  }
}
