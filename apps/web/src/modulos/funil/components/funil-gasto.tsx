import { CustoCompacto } from "@/components/custo-compacto"
import { ErroDeCarga } from "@/components/erro-de-carga"
import { Skeleton } from "@/components/ui/skeleton"
import { fmtUsd } from "@/lib/analise"
import { t } from "@/lib/i18n"
import { aguardandoEscolha } from "../lib/andamento"
import { custoDoFunilExistente, tetoDoFunil } from "../lib/estimativa"
import { parametrosDoFunil } from "../lib/novo"
import { useEstimativaDoFunil } from "../lib/queries"
import type { FunilDetalhe } from "../lib/types"

type DoFunil = FunilDetalhe["funil"]

/**
 * O custo de um funil que já existe, lido da mesma estimativa do formulário (com as escolhas que o funil guardou): a estimativa por etapa,
 * o gasto de hoje e o que ainda falta gastar. Enquanto a estimativa não chega, `custo` vem nulo e a tela mostra só o gasto.
 */
export function useCustoDoFunil(funil: DoFunil) {
  // O modo do funil vale também dentro das opções: um funil pode não o ter guardado nelas.
  const estimativa = useEstimativaDoFunil(
    parametrosDoFunil({ ...funil.opcoes, modo: funil.modo })
  )
  const e = estimativa.data
  return {
    consulta: estimativa,
    estimativa: e ?? null,
    custo: e ? custoDoFunilExistente(e, funil) : null,
  }
}

/**
 * Quanto o funil já gastou, no jeito do app todo: o número pequeno e o cifrão. A janela mostra a estimativa por etapa (no modo Anúncios,
 * separada em Fase 1 e Fase 2, cada uma com o subtotal), o que já foi gasto e o gasto de hoje. O gasto nunca fica solto na tela: sem a
 * estimativa (carregando ou com erro) não há texto com valor, só o esqueleto ou o erro com "Tentar de novo". Na pausa da escolha a
 * janela mostra só a Fase 1: o custo da Fase 2 depende de quem for marcado e está na faixa da escolha.
 */
export function GastoDoFunil({ funil }: { funil: DoFunil }) {
  const { consulta, estimativa, custo } = useCustoDoFunil(funil)
  if (!estimativa || !custo)
    return consulta.isError ? (
      <ErroDeCarga
        erro={consulta.error}
        aoTentar={() => void consulta.refetch()}
      />
    ) : (
      <Skeleton className="h-4 w-44 rounded-md" />
    )
  const teto =
    funil.estimativaUsd !== null
      ? ` ${t("funil.gasto.teto", { teto: fmtUsd(tetoDoFunil(funil.estimativaUsd)) })}`
      : ""
  const espera = aguardandoEscolha(funil.estado)
    ? ` ${t("funil.gasto.explicacaoEspera")}`
    : ""
  return (
    <CustoCompacto
      rotulo={t("funil.gasto.rotulo")}
      valorUsd={funil.gastoUsd}
      totalUsd={custo.totalUsd}
      linhas={custo.linhas}
      grupos={custo.grupos?.map((g) => ({
        titulo: t(`funil.custo.fase${g.fase}`),
        subtotalUsd: g.subtotalUsd,
        linhas: g.linhas,
      }))}
      extras={[{ rotulo: t("funil.custo.gastoAteAgora"), usd: custo.gastoUsd }]}
      explicacao={`${t("funil.gasto.ressalva")}${teto}${espera}`}
      hojeUsd={estimativa.hojeUsd}
      orcamentoUsdDia={estimativa.orcamentoUsdDia}
      novoUsd={custo.faltaGastarUsd}
    />
  )
}
