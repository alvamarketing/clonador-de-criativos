import { motion } from "motion/react"
import { CountUp } from "@/components/count-up"
import { cn } from "@/lib/utils"
import { fmtUsdFino } from "./custo-formato"
import { LimiteDoDia } from "./custo-limite"

/** Gasto de hoje contra o limite do dia: a barra muda de cor acima de 80% (atenção) e ao estourar (perigo). */
export function CartaoHoje({
  hojeUsd,
  orcamento,
}: {
  hojeUsd: number
  orcamento: number
}) {
  const uso = orcamento > 0 ? hojeUsd / orcamento : hojeUsd > 0 ? 1 : 0
  const estourou = uso >= 1
  const atencao = uso > 0.8
  const pct =
    uso > 0 && uso < 0.01 ? "menos de 1%" : `${Math.round(uso * 100)}%`
  return (
    <motion.div
      className="surface space-y-4 p-4"
      variants={{
        oculto: { opacity: 0, y: 10 },
        visivel: { opacity: 1, y: 0 },
      }}
    >
      <div>
        <p className="eyebrow">Hoje</p>
        <div className="mt-2 text-3xl font-semibold tracking-tight tabular-nums">
          <CountUp valor={hojeUsd} formatar={fmtUsdFino} />
        </div>
        <div
          role="progressbar"
          aria-label="Quanto do limite de hoje já foi gasto"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.min(100, Math.round(uso * 100))}
          className="mt-3 h-2 overflow-hidden rounded-full bg-white/[0.06]"
        >
          <div
            className={cn(
              "h-full rounded-full transition-[width] duration-500",
              estourou ? "bg-destructive" : atencao ? "bg-warn" : "bg-brand"
            )}
            style={{
              width: `${Math.min(100, Math.max(uso > 0 ? 2 : 0, uso * 100))}%`,
            }}
          />
        </div>
        <p className="mt-2 text-xs text-muted-foreground tabular-nums">
          {pct} do limite usado
        </p>
        {estourou ? (
          <p
            role="status"
            className="mt-1 text-xs font-medium text-destructive"
          >
            Limite do dia atingido. O app para de gastar até amanhã, ou até você
            aumentar o limite.
          </p>
        ) : (
          atencao && (
            <p role="status" className="mt-1 text-xs font-medium text-warn">
              Perto do limite do dia.
            </p>
          )
        )}
      </div>
      <div className="border-t pt-3">
        <LimiteDoDia orcamento={orcamento} chamaAtencao={atencao} />
      </div>
    </motion.div>
  )
}
