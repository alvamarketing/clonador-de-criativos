import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

/**
 * Rótulo, campo, dica e erro. `destaque` usa o rótulo em caixa alta pequena (como nos diálogos);
 * sem ele, o rótulo é discreto (como no formulário de marca).
 * Quem usa liga o campo à dica e ao erro com aria-describedby: `${id}-dica` e `${id}-erro`.
 */
export function Campo({
  id,
  rotulo,
  dica,
  erro,
  destaque = false,
  children,
}: {
  id: string
  rotulo: string
  dica?: string
  erro?: string | null
  destaque?: boolean
  children: ReactNode
}) {
  return (
    <div className="space-y-1.5">
      <label
        htmlFor={id}
        className={cn(destaque ? "eyebrow" : "text-xs text-muted-foreground")}
      >
        {rotulo}
      </label>
      {children}
      {dica && (
        <p
          id={`${id}-dica`}
          className="text-xs leading-relaxed text-muted-foreground"
        >
          {dica}
        </p>
      )}
      {erro && (
        <p id={`${id}-erro`} role="alert" className="text-xs text-destructive">
          {erro}
        </p>
      )}
    </div>
  )
}
