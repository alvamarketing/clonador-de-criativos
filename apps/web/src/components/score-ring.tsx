import { motion } from "motion/react"
import { t } from "@/lib/i18n"
import { cn } from "@/lib/utils"

export function corDaNota(nota: number) {
  return nota >= 70
    ? "var(--ok)"
    : nota >= 50
      ? "var(--brand-soft)"
      : "var(--warn)"
}

/** Círculo com a nota. Sem nota, mostra um traço: a nota depende dos números da coleta. */
export function ScoreRing({
  nota,
  tamanho = 40,
  className,
}: {
  nota: number | null
  tamanho?: number
  className?: string
}) {
  const raio = tamanho / 2 - 3
  const circ = 2 * Math.PI * raio
  return (
    <div
      className={cn("relative grid place-items-center", className)}
      style={{ width: tamanho, height: tamanho }}
      title={
        nota === null
          ? t("nucleo.nota.semNota")
          : t("nucleo.nota.titulo", { nota })
      }
    >
      <svg width={tamanho} height={tamanho} className="-rotate-90">
        <circle
          cx={tamanho / 2}
          cy={tamanho / 2}
          r={raio}
          fill="none"
          stroke="color-mix(in oklab, var(--foreground) 14%, transparent)"
          strokeWidth="3"
        />
        {nota !== null && (
          <motion.circle
            cx={tamanho / 2}
            cy={tamanho / 2}
            r={raio}
            fill="none"
            stroke={corDaNota(nota)}
            strokeWidth="3"
            strokeLinecap="round"
            strokeDasharray={circ}
            initial={{ strokeDashoffset: circ }}
            animate={{ strokeDashoffset: circ * (1 - nota / 100) }}
            transition={{
              duration: 0.9,
              ease: [0.22, 1, 0.36, 1],
              delay: 0.15,
            }}
          />
        )}
      </svg>
      <span
        className="absolute font-semibold tabular-nums"
        style={{ fontSize: tamanho * 0.3 }}
      >
        {nota ?? "?"}
      </span>
    </div>
  )
}
