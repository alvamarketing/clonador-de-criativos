import { useMemo, useState, type ReactNode } from "react"
import { motion } from "motion/react"
import { CountUp } from "@/components/count-up"
import { CartaoHoje } from "@/components/custo-hoje"
import { fmtUsdFino, semEscondidos } from "@/components/custo-formato"
import { CustoReferenciasDialog } from "@/components/custo-referencias-dialog"
import { OndeFoi } from "@/components/custo-onde-foi"
import { UltimosGastos } from "@/components/custo-ultimos"
import { ErroDeCarga } from "@/components/erro-de-carga"
import { GraficoCustos } from "@/components/grafico-custos"
import { PageHeader } from "@/components/page-header"
import { useProjetos } from "@/components/projeto-provider"
import { Segmentado } from "@/components/segmentado"
import { StatCard } from "@/components/stat-card"
import { Skeleton } from "@/components/ui/skeleton"
import { t } from "@/lib/i18n"
import { useCustos } from "@/lib/queries"
import type { CustosResposta } from "@/lib/types"

const grade = {
  oculto: {},
  visivel: { transition: { staggerChildren: 0.07 } },
}

/** Dia de hoje em UTC (AAAA-MM-DD), o mesmo relógio que o servidor usa para fechar o dia. */
const hojeEmUtc = () => new Date().toISOString().slice(0, 10)

function Secao({
  titulo,
  descricao,
  children,
}: {
  titulo: string
  descricao?: string
  children: ReactNode
}) {
  return (
    <section className="space-y-4">
      <div className="space-y-1">
        <h2 className="text-xl font-semibold tracking-tight">{titulo}</h2>
        {descricao && (
          <p className="max-w-3xl text-sm text-muted-foreground">{descricao}</p>
        )}
      </div>
      {children}
    </section>
  )
}

function Conteudo({ dados }: { dados: CustosResposta }) {
  const [hoje] = useState(hojeEmUtc)
  // O serviço escondido não aparece em nenhuma lista (ver lib/escondidos).
  const visiveis = useMemo(() => semEscondidos(dados), [dados])
  return (
    <>
      <motion.div
        className="grid gap-3 sm:grid-cols-2"
        variants={grade}
        initial="oculto"
        animate="visivel"
      >
        <CartaoHoje hojeUsd={dados.hojeUsd} orcamento={dados.orcamentoUsdDia} />
        <StatCard
          rotulo={t("nucleo.paginaCustos.mes")}
          detalhe={t("nucleo.paginaCustos.mesDetalhe")}
        >
          <CountUp valor={dados.mesUsd} formatar={fmtUsdFino} />
        </StatCard>
      </motion.div>

      <Secao titulo={t("nucleo.paginaCustos.porDia")}>
        <div className="surface p-4 sm:p-5">
          <GraficoCustos porDia={dados.porDia} hoje={hoje} />
        </div>
      </Secao>

      <Secao
        titulo={t("nucleo.paginaCustos.ondeFoi")}
        descricao={t("nucleo.paginaCustos.ondeFoiDescricao")}
      >
        <OndeFoi dados={visiveis} />
      </Secao>

      <Secao
        titulo={t("nucleo.paginaCustos.ultimos")}
        descricao={t("nucleo.paginaCustos.ultimosDescricao")}
      >
        <UltimosGastos recentes={visiveis.recentes} />
      </Secao>
    </>
  )
}

function Esqueleto() {
  return (
    <div className="space-y-8">
      <div className="grid gap-3 sm:grid-cols-2">
        <Skeleton className="h-52 rounded-xl" />
        <Skeleton className="h-32 rounded-xl" />
      </div>
      <Skeleton className="h-72 rounded-xl" />
      <Skeleton className="h-48 rounded-xl" />
    </div>
  )
}

export function CustosPage() {
  const [escopo, setEscopo] = useState<"projeto" | "todos">("projeto")
  const { data, isLoading, error, refetch } = useCustos(escopo)
  const { atual } = useProjetos()
  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow={t("nucleo.menu.ajustes")}
        titulo={t("nucleo.paginaCustos.titulo")}
        descricao={t("nucleo.paginaCustos.descricao")}
        acao={
          data && (
            <CustoReferenciasDialog orcamentoUsdDia={data.orcamentoUsdDia} />
          )
        }
      />
      <div className="space-y-1.5">
        <Segmentado
          rotulo={t("nucleo.paginaCustos.escopoRotulo")}
          valor={escopo}
          opcoes={[
            { valor: "projeto", texto: atual ? `${t("nucleo.paginaCustos.escopoProjeto")} (${atual.nome})` : t("nucleo.paginaCustos.escopoProjeto") },
            { valor: "todos", texto: t("nucleo.paginaCustos.escopoTodos") },
          ]}
          aoMudar={setEscopo}
        />
        <p className="text-xs text-muted-foreground">{t("nucleo.paginaCustos.escopoNota")}</p>
      </div>
      {error ? (
        <ErroDeCarga erro={error} aoTentar={() => void refetch()} />
      ) : isLoading || !data ? (
        <Esqueleto />
      ) : (
        <Conteudo dados={data} />
      )}
    </div>
  )
}
