import type { UseQueryResult } from "@tanstack/react-query"
import { KeyRound, TriangleAlert } from "lucide-react"
import { Link } from "react-router"
import { Aviso } from "@/components/aviso"
import { CustoCompacto } from "@/components/custo-compacto"
import { ErroDeCarga } from "@/components/erro-de-carga"
import { Skeleton } from "@/components/ui/skeleton"
import { Trans } from "@/components/trans"
import { fmtUsd } from "@/lib/analise"
import { t } from "@/lib/i18n"
import type { EstimativaPedido } from "@/modulos/pesquisa/lib/types"
import type { TipoNovo } from "./novo-pedido-validacao"

export interface SituacaoDoCusto {
  /** Chaves que faltam para o pedido rodar. */
  faltam: string[]
  /** Quanto o pedido passa do limite do dia. Zero quando cabe. */
  excesso: number
  /** Falta chave ou o pedido não cabe no limite do dia. */
  bloqueado: boolean
}

/** O que a estimativa diz sobre poder pedir. O servidor confere de novo, mas a tela já avisa. */
export function situacaoDoCusto(
  e: EstimativaPedido | undefined
): SituacaoDoCusto {
  if (!e) return { faltam: [], excesso: 0, bloqueado: true }
  const faltam = [
    !e.chaves.apify && "Apify",
    !e.chaves.openrouter && "OpenRouter",
  ].filter((x): x is string => x !== false)
  const excesso = Math.max(0, e.hojeUsd + e.totalUsd - e.orcamentoUsdDia)
  return {
    faltam,
    excesso,
    bloqueado: faltam.length > 0 || e.hojeUsd + e.totalUsd > e.orcamentoUsdDia,
  }
}

function explicacao(tipo: TipoNovo, incluirVideos: boolean) {
  const base = t("pesquisa.custo.explicacao.base")
  if (tipo === "perfil")
    return `${base} ${t("pesquisa.custo.explicacao.perfil")}`
  const leitura = incluirVideos
    ? t("pesquisa.custo.explicacao.comVideos")
    : t("pesquisa.custo.explicacao.semVideos")
  return `${base} ${leitura}${tipo === "site" ? ` ${t("pesquisa.custo.explicacao.dobro")}` : ""}`
}

/** Linha de custo sempre visível, com o gasto do dia e os avisos que travam o pedido. */
export function NovoPedidoCusto({
  consulta,
  quantidadeOk,
  tipo,
  incluirVideos,
}: {
  consulta: UseQueryResult<EstimativaPedido>
  quantidadeOk: boolean
  tipo: TipoNovo
  incluirVideos: boolean
}) {
  if (consulta.isError)
    return (
      <ErroDeCarga
        erro={consulta.error}
        aoTentar={() => void consulta.refetch()}
      />
    )
  const e = consulta.data
  if (!quantidadeOk) {
    return (
      <div className="rounded-xl border bg-accent/40 p-4 text-sm text-muted-foreground">
        <p className="eyebrow mb-2">{t("pesquisa.custo.titulo")}</p>
        {t("pesquisa.custo.quantidadeInvalida")}
      </div>
    )
  }
  if (!e) return <Skeleton className="h-5 w-48 rounded-md" />

  const { faltam, excesso } = situacaoDoCusto(e)
  const linhas =
    tipo === "perfil"
      ? [
          { rotulo: t("pesquisa.custo.coleta"), usd: e.coletaUsd },
          {
            rotulo: t("pesquisa.custo.leituraConteudo"),
            usd: e.leituraUsd,
          },
        ]
      : [
          { rotulo: t("pesquisa.custo.coleta"), usd: e.coletaUsd },
          { rotulo: t("pesquisa.custo.leitura"), usd: e.leituraUsd },
        ]

  return (
    <div className="space-y-3">
      <CustoCompacto
        totalUsd={e.totalUsd}
        linhas={linhas}
        explicacao={explicacao(tipo, incluirVideos)}
        hojeUsd={e.hojeUsd}
        orcamentoUsdDia={e.orcamentoUsdDia}
        // Mostra o número da quantidade anterior esmaecido enquanto o novo chega, para a linha não piscar.
        desatualizado={consulta.isPlaceholderData}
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
            chave="pesquisa.custo.excesso"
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
    </div>
  )
}
