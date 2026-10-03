import type { ReactNode } from "react"

export function PageHeader({
  eyebrow,
  titulo,
  descricao,
  acao,
}: {
  eyebrow?: string
  titulo: string
  descricao?: string
  acao?: ReactNode
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="space-y-2">
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
          {titulo}
        </h1>
        {descricao && (
          <p className="max-w-2xl text-pretty text-muted-foreground">
            {descricao}
          </p>
        )}
      </div>
      {acao}
    </div>
  )
}
