import { cn } from "@/lib/utils"
import { redeDe } from "@/modulos/pesquisa/lib/redes"

/** O ícone de uma rede e, se pedido, o nome ao lado. */
export function RedeIcone({ rede, comNome = false, className }: { rede: string; comNome?: boolean; className?: string }) {
  const r = redeDe(rede)
  return (
    <span className={cn("inline-flex items-center gap-1.5", className)}>
      <r.icone className="size-4 shrink-0 text-brand-soft" aria-hidden />
      {comNome ? <span>{r.nome}</span> : <span className="sr-only">{r.nome}</span>}
    </span>
  )
}
