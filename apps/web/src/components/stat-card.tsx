import type { ReactNode } from "react"
import { motion } from "motion/react"

export function StatCard({
  rotulo,
  children,
  detalhe,
}: {
  rotulo: string
  children: ReactNode
  detalhe?: string
}) {
  return (
    <motion.div
      className="surface p-4"
      variants={{
        oculto: { opacity: 0, y: 10 },
        visivel: { opacity: 1, y: 0 },
      }}
    >
      <p className="eyebrow">{rotulo}</p>
      <div className="mt-2 text-3xl font-semibold tracking-tight tabular-nums">
        {children}
      </div>
      {detalhe && (
        <p className="mt-1 text-xs text-muted-foreground">{detalhe}</p>
      )}
    </motion.div>
  )
}
