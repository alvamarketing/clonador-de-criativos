import { orcamentoUsdDia } from "../../ajustes"
import { gastoDoDia } from "../../custos"
import { t } from "../../i18n"
import { statusSegredos } from "../../segredos"
import { USD_POR_PERFIL } from "../pesquisa/providers/apify-instagram"
import type { Estimativa } from "./tipos"

/**
 * O que cada passo pago custa. Todo valor aqui é estimativa até ser medido ao vivo: o Apify cobra por perfil lido (preço publicado do
 * ator, o mesmo da Pesquisa) e o Jev cobra por token de entrada, então o custo por item muda com o tamanho da legenda.
 */

/** Contas por execução do Apify. */
export const PERFIS_POR_EXECUCAO = 50

/** Uma consulta ao Jev com a legenda (até 1.500 caracteres) e as nove perguntas. Medido em 7 de outubro de 2026: US$ 0,0943 para 799 itens (US$ 0,00012 cada); a estimativa fica um pouco acima. */
export const USD_POR_ITEM_CLASSIFICADO = 0.00015

const arredonda = (n: number) => Math.round(n * 10_000) / 10_000

export const custoDeSeguidores = (contas: number) => arredonda(contas * USD_POR_PERFIL)
export const custoDaClassificacao = (itens: number) => arredonda(itens * USD_POR_ITEM_CLASSIFICADO)

/** O teto de gasto de uma execução do Apify: uma vez e meia o preço dos perfis dela, e nunca menos que o mínimo que o Apify aceita. */
export const tetoDoLote = (perfis: number) => Math.max(0.05, Math.round(perfis * USD_POR_PERFIL * 1.5 * 1000) / 1000)

/** A partir de que fração do teto de gasto a execução "pode ter parado no teto" (e então a conta que faltou não prova nada). */
export const FRACAO_DO_TETO_QUE_SUGERE_PARADA = 0.9

/**
 * Uma conta que não veio no resultado só vale como "não encontrada" quando a execução foi um sucesso de verdade: terminou com
 * SUCCEEDED, trouxe ao menos um perfil válido, nenhuma linha de erro sem dono e gastou claramente menos que o teto. Passar do teto
 * faz o Apify parar e ainda terminar como SUCCEEDED com poucos itens; falha passageira devolve resultado vazio ou só com erros; e sem
 * o gasto da execução (o Apify ainda não fechou a conta) não há como saber. Na dúvida, não marca: a conta segue sem leitura e um
 * novo pedido a tenta de novo.
 */
export function ausenteProvaQueNaoExiste(execucao: { status: string; perfisValidos: number; erroSemUsuario: number; usageUsd: number | undefined; tetoUsd: number }): boolean {
  if (execucao.status !== "SUCCEEDED" || execucao.perfisValidos < 1 || execucao.erroSemUsuario > 0) return false
  const gasto = execucao.usageUsd
  return typeof gasto === "number" && gasto > 0 && gasto < execucao.tetoUsd * FRACAO_DO_TETO_QUE_SUGERE_PARADA
}

/** Quais chaves estão configuradas. */
export async function chavesDoGosto(): Promise<{ apify: boolean; jev: boolean }> {
  const status = await statusSegredos()
  const tem = (provedor: string) => status.find((s) => s.provedor === provedor)?.configurada === true
  return { apify: tem("apify"), jev: tem("jev") }
}

async function montar(id: string, rotulo: string, detalhe: string, usd: number, quantidade: number): Promise<Estimativa> {
  return {
    etapas: [{ id, rotulo, usd, detalhe }],
    totalUsd: usd,
    hojeUsd: await gastoDoDia(),
    orcamentoUsdDia: await orcamentoUsdDia(),
    chaves: await chavesDoGosto(),
    quantidade,
  }
}

export const estimativaDeSeguidores = (contas: number) =>
  montar("seguidores", t("gosto.estimativa.seguidores.rotulo"), t("gosto.estimativa.seguidores.detalhe", { n: contas, lote: PERFIS_POR_EXECUCAO }), custoDeSeguidores(contas), contas)

export const estimativaDaClassificacao = (itens: number) =>
  montar("classificacao", t("gosto.estimativa.classificacao.rotulo"), t("gosto.estimativa.classificacao.detalhe", { n: itens }), custoDaClassificacao(itens), itens)

/** O gasto passaria do limite do dia? Devolve o limite e o gasto de hoje quando passa. */
export function passaDoLimite(estimativa: Pick<Estimativa, "totalUsd" | "hojeUsd" | "orcamentoUsdDia">): boolean {
  return estimativa.hojeUsd + estimativa.totalUsd > estimativa.orcamentoUsdDia
}
