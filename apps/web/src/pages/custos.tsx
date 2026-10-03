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
import { StatCard } from "@/components/stat-card"
import { Skeleton } from "@/components/ui/skeleton"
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
        <StatCard rotulo="Este mês" detalhe="Desde o primeiro dia do mês">
          <CountUp valor={dados.mesUsd} formatar={fmtUsdFino} />
        </StatCard>
      </motion.div>

      <Secao titulo="Gasto por dia (últimos 14 dias)">
        <div className="surface p-4 sm:p-5">
          <GraficoCustos porDia={dados.porDia} hoje={hoje} />
        </div>
      </Secao>

      <Secao
        titulo="Onde o dinheiro foi"
        descricao="Total por serviço, desde o início."
      >
        <OndeFoi dados={visiveis} />
      </Secao>

      <Secao titulo="Últimos gastos" descricao="Com o horário da sua tela.">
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
  const { data, isLoading, error, refetch } = useCustos()
  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Ajustes"
        titulo="Quanto o app já gastou"
        descricao="O app só gasta quando você pede uma análise ou autoriza uma geração."
        acao={
          data && (
            <CustoReferenciasDialog orcamentoUsdDia={data.orcamentoUsdDia} />
          )
        }
      />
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
