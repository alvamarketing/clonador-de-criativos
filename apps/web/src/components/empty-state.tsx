import type { ReactNode } from "react"

export function EmptyState({
  icone,
  titulo,
  texto,
}: {
  icone: ReactNode
  titulo: string
  texto: string
}) {
  return (
    <div className="surface grid place-items-center gap-3 px-6 py-16 text-center">
      <div className="grid size-12 place-items-center rounded-full border bg-accent text-brand-soft">
        {icone}
      </div>
      <h3 className="text-lg font-medium">{titulo}</h3>
      <p className="max-w-sm text-sm text-muted-foreground">{texto}</p>
    </div>
  )
}
