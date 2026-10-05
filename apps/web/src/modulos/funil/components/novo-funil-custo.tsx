import type { UseQueryResult } from "@tanstack/react-query"
import { Info, KeyRound, TriangleAlert } from "lucide-react"
import { Link } from "react-router"
import { Aviso } from "@/components/aviso"
import { CustoCompacto } from "@/components/custo-compacto"
import { ErroDeCarga } from "@/components/erro-de-carga"
import { Trans } from "@/components/trans"
import { Skeleton } from "@/components/ui/skeleton"
import { fmtUsd } from "@/lib/analise"
import { t } from "@/lib/i18n"
import { linhasDoCusto, situacaoDoFunil } from "../lib/estimativa"
import type { EstimativaDoFunil, OpcoesDoFunil } from "../lib/types"

/**
 * O custo do funil, sempre à vista antes do clique, no jeito do app todo: o total pequeno e o cifrão, que abre a janela com uma linha por
 * etapa e o gasto de hoje. Aqui ficam também os avisos que travam o pedido (chave faltando, limite do dia) ou só informam (os que o
 * servidor manda, o Jev que não está configurado).
 */
export function NovoFunilCusto({
  consulta,
  opcoes,
  avisoNoTopo = false,
}: {
  consulta: UseQueryResult<EstimativaDoFunil>
  opcoes: Pick<OpcoesDoFunil, "lerPaginas" | "sintese">
  /** A página já avisou, no topo, que há um funil andando: o aviso do servidor sobre isso não se repete aqui. */
  avisoNoTopo?: boolean
}) {
  if (consulta.isError)
    return (
      <ErroDeCarga
        erro={consulta.error}
        aoTentar={() => void consulta.refetch()}
      />
    )
  const e = consulta.data
  if (!e) return <Skeleton className="h-28 w-full rounded-xl" />

  const { faltam, semJev, excesso } = situacaoDoFunil(e, opcoes)
  const temAvisoProprio =
    faltam.length > 0 || excesso > 0 || semJev || avisoNoTopo
  // O número da escolha anterior fica esmaecido enquanto o novo chega, para a conta não piscar.
  const desatualizado = consulta.isPlaceholderData

  return (
    <div className="space-y-3">
      <CustoCompacto
        totalUsd={e.totalUsd}
        linhas={linhasDoCusto(e)}
        explicacao={t("funil.custo.explicacao")}
        hojeUsd={e.hojeUsd}
        orcamentoUsdDia={e.orcamentoUsdDia}
        desatualizado={desatualizado}
      />

      {faltam.length > 0 && (
        <Aviso tom="perigo" icone={<KeyRound className="size-4" />}>
          <Trans
            chave="pesquisa.chaves.falta"
            params={{
              count: faltam.length,
              um: faltam[0] ?? "",
              dois: faltam[1] ?? "",
            }}
            componentes={{
              b: <b className="font-medium" />,
              link: (
                <Link to="/config" className="underline underline-offset-4" />
              ),
            }}
          />
        </Aviso>
      )}
      {excesso > 0 && (
        <Aviso tom="atencao" icone={<TriangleAlert className="size-4" />}>
          <Trans
            chave="funil.custo.passaLimite"
            params={{ valor: fmtUsd(excesso) }}
            componentes={{
              b: <b className="font-medium" />,
              link: (
                <Link to="/custos" className="underline underline-offset-4" />
              ),
            }}
          />
        </Aviso>
      )}
      {semJev && (
        <Aviso icone={<Info className="size-4" />}>
          {t("funil.custo.semJev")}
        </Aviso>
      )}
      {/* Os avisos do servidor repetem os de cima (chave, limite do dia, Jev), que aqui têm link: só aparecem quando a tela não tem texto próprio. */}
      {!temAvisoProprio &&
        e.avisos.map((aviso, i) => (
          <Aviso key={i} icone={<Info className="size-4" />}>
            {aviso}
          </Aviso>
        ))}
    </div>
  )
}
