import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

/** Faixa de aviso. Informativa por padrão; "perigo" para o que impede de seguir. */
export function Aviso({
  icone,
  children,
  tom = "info",
}: {
  icone: ReactNode
  children: ReactNode
  tom?: "info" | "atencao" | "perigo"
}) {
  return (
    <div
      role="status"
      className={cn(
        "flex items-start gap-3 rounded-xl border p-3.5 text-sm leading-relaxed",
        tom === "info" && "bg-accent/40 text-muted-foreground",
        tom === "atencao" && "border-warn/40 bg-warn/10 text-foreground",
        tom === "perigo" &&
          "border-destructive/40 bg-destructive/10 text-foreground"
      )}
    >
      <span
        className={cn(
          "mt-0.5 shrink-0",
          tom === "perigo"
            ? "text-destructive"
            : tom === "atencao"
              ? "text-warn"
              : "text-brand-soft"
        )}
      >
        {icone}
      </span>
      <div className="min-w-0">{children}</div>
    </div>
  )
}
