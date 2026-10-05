import { and, gte, lte, sql } from "drizzle-orm"
import { db } from "../../db"
import { custos } from "../../db/schema"
import { t } from "../../i18n"
import { doProjeto } from "../../projeto-atual"
import { estimarPedidoUsd } from "../pesquisa/anuncios"
import { estimarBuscaGoogle, estimarLeituraDePaginas, estimarVarredura, RESULTADOS_MAX, USD } from "../pesquisa/google"
import type { EtapaDoFunil, OpcoesDoFunil } from "./schema"

/** Até este número de concorrentes, a busca pede 30 resultados (3 páginas de 10), o mesmo padrão da Pesquisa, e dá domínios de sobra. */
export const CONCORRENTES_COM_BUSCA_PADRAO = 8
export const RESULTADOS_DA_BUSCA_PADRAO = 30
export const CONCORRENTES_MIN = 1
export const CONCORRENTES_MAX = 20

/**
 * Quantos resultados a busca no Google pede para mapear até `concorrentes`: 30 até 8 concorrentes e 50 (o máximo da Pesquisa) acima disso.
 * A escolha é "até N": a busca traz vários resultados por negócio (e redes sociais, marketplaces e checkouts, que não entram), então
 * pode haver menos de N negócios distintos, e o funil segue com os que existirem.
 */
export const resultadosDaBusca = (concorrentes: number) => (concorrentes <= CONCORRENTES_COM_BUSCA_PADRAO ? RESULTADOS_DA_BUSCA_PADRAO : RESULTADOS_MAX)
export const CONCORRENTES_PADRAO = 5
export const ANUNCIOS_POR_CONCORRENTE_MIN = 5
export const ANUNCIOS_POR_CONCORRENTE_MAX = 30
/** Dez anúncios por concorrente: com cinco concorrentes e tudo ligado o funil custa cerca de US$ 0,75, abaixo do limite diário padrão (US$ 1). */
export const ANUNCIOS_POR_CONCORRENTE_PADRAO = 10

/** O funil não começa um passo pago quando o gasto desde que ele começou já passou de tantas vezes a estimativa... */
export const TETO_DO_FUNIL = 1.5
/** ...ou da estimativa mais esta folga, o que for maior: um funil pequeno também precisa de margem (o Apify fecha a conta do navegador por execução, quase sem depender do número de páginas). */
export const FOLGA_DO_TETO_USD = 0.3

/** O gasto acima do qual o funil não começa um passo pago novo: o maior entre 1,5 vez a estimativa e a estimativa mais US$ 0,30. */
export const tetoDoFunil = (estimativaUsd: number) => Math.max(estimativaUsd * TETO_DO_FUNIL, estimativaUsd + FOLGA_DO_TETO_USD)

/**
 * Piso do custo do navegador do Apify numa varredura. A conta fecha por uso do navegador, não por página: 2 páginas custaram US$ 0,0133,
 * mas 5 páginas (uma pesada e uma que não abriu) custaram US$ 0,0485 e 12 páginas US$ 0,0400 (5 de outubro de 2026, docs/DECISOES.md).
 * US$ 0,008 por página subestimava a varredura pequena; com este piso, de 1 a 6 páginas a estimativa cobre o maior valor medido.
 */
export const PISO_DA_VARREDURA_USD = 0.05

const arredonda = (n: number) => Math.round(n * 10_000) / 10_000

// O que cada etapa custa. É a mesma conta que a Pesquisa faz nas rotas dela, com as quantidades do funil.

/**
 * A busca no Google, com os anúncios pagos que o Google mostra (a mesma busca da Pesquisa), mais a classificação do tipo de cada
 * resultado pelo Jev (30 resultados dão cerca de US$ 0,0045), que a rota da Pesquisa não soma mas o funil paga junto.
 */
export const custoDaBusca = (resultados: number = RESULTADOS_DA_BUSCA_PADRAO) => arredonda(estimarBuscaGoogle(resultados, true).totalUsd + resultados * USD.classificacaoDePagina)
/** Abrir as páginas só pelo Apify: texto, links e print. Nunca menos que o piso da execução. */
export const custoDaVarredura = (paginas: number) => Math.max(PISO_DA_VARREDURA_USD, estimarVarredura(paginas).totalUsd)
/** A leitura funda de páginas que a varredura já abriu: só o modelo, sem coleta e sem a síntese da Pesquisa. */
export const custoDaLeitura = (paginas: number) => estimarLeituraDePaginas(paginas, false, paginas).totalUsd
/** Um pedido de anúncios por site, sem a leitura por IA de cada anúncio. */
export const custoDosAnuncios = (concorrentes: number, anunciosPorConcorrente: number) =>
  arredonda(concorrentes * estimarPedidoUsd("site", anunciosPorConcorrente, true, true).totalUsd)
/** Acima de tantos concorrentes, a comparação lê mais texto e escreve um pouco mais: o custo cresce por concorrente a mais. */
export const CONCORRENTES_DA_SINTESE_COM_PRECO_FIXO = 8
export const USD_POR_CONCORRENTE_A_MAIS_NA_SINTESE = 0.003

/**
 * Uma chamada ao modelo forte. Até 8 concorrentes é o preço fixo da síntese e do Modelo de página da Pesquisa (US$ 0,06). Acima disso o
 * prompt cresce (cada funil é um resumo de 700 a 2.200 caracteres, compactado a partir de 9 funis: 20 funis ficam em cerca de
 * 26 mil caracteres, menos de 8 mil tokens) e a resposta também: cada concorrente a mais soma US$ 0,003, e 20 concorrentes ficam em US$ 0,096.
 */
export const custoDaSintese = (concorrentes = 0) => arredonda(USD.modelo + Math.max(0, concorrentes - CONCORRENTES_DA_SINTESE_COM_PRECO_FIXO) * USD_POR_CONCORRENTE_A_MAIS_NA_SINTESE)

export interface EtapaEstimada {
  id: EtapaDoFunil
  rotulo: string
  usd: number
  detalhe: string
}

/** O custo de cada etapa e o total, com as opções escolhidas. Etapa desligada custa zero e diz que está desligada. */
export function estimarFunil(opcoes: OpcoesDoFunil): { etapas: EtapaEstimada[]; totalUsd: number } {
  const n = opcoes.concorrentes
  const resultados = resultadosDaBusca(n)
  const desligada = t("funil.estimativa.desligada")
  const etapas: EtapaEstimada[] = [
    { id: "buscando", rotulo: t("funil.etapa.buscando"), usd: custoDaBusca(resultados), detalhe: t("funil.estimativa.buscando", { resultados, concorrentes: n }) },
    { id: "varrendo", rotulo: t("funil.etapa.varrendo"), usd: custoDaVarredura(n), detalhe: t("funil.estimativa.varrendo", { paginas: n }) },
    {
      id: "lendo",
      rotulo: t("funil.etapa.lendo"),
      usd: opcoes.lerPaginas ? custoDaLeitura(n) : 0,
      detalhe: opcoes.lerPaginas ? t("funil.estimativa.lendo", { paginas: n }) : desligada,
    },
    {
      id: "anuncios",
      rotulo: t("funil.etapa.anuncios"),
      usd: opcoes.anuncios ? custoDosAnuncios(n, opcoes.anunciosPorConcorrente) : 0,
      detalhe: opcoes.anuncios ? t("funil.estimativa.anuncios", { concorrentes: n, anuncios: opcoes.anunciosPorConcorrente }) : desligada,
    },
    {
      id: "sintetizando",
      rotulo: t("funil.etapa.sintetizando"),
      usd: opcoes.sintese ? custoDaSintese(n) : 0,
      detalhe: opcoes.sintese ? t("funil.estimativa.sintese", { concorrentes: n }) : desligada,
    },
  ]
  return { etapas, totalUsd: arredonda(etapas.reduce((soma, e) => soma + e.usd, 0)) }
}

/**
 * Quanto o projeto gastou entre `inicio` e `ate` (agora, por padrão). O livro de custos não sabe de funil: a conta inclui qualquer
 * outro gasto do projeto nesse período, e a tela avisa disso.
 */
export async function gastoDesde(inicio: Date, ate?: Date | null): Promise<number> {
  const [linha] = await db
    .select({ total: sql<string>`coalesce(sum(${custos.usd}), 0)` })
    .from(custos)
    .where(and(doProjeto(custos.espacoId), gte(custos.criadoEm, inicio), ate ? lte(custos.criadoEm, ate) : undefined))
  return Number(linha?.total ?? 0)
}

/**
 * O gasto do funil: o do projeto desde que ele começou até `ate` (agora, por padrão), menos o que o app gastou fora do funil enquanto
 * ele esteve parado (`gasto_fora_usd`, somado a cada "Continuar"). Serve ao teto e à tela.
 */
export async function gastoDoFunil(funil: { criadoEm: Date; gastoForaUsd: string }, ate?: Date | null): Promise<number> {
  return Math.max(0, (await gastoDesde(funil.criadoEm, ate)) - Number(funil.gastoForaUsd))
}
