import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

/** Um pedaço da barra: a largura é uma parte da trilha inteira (0 a 100). `forte` é a cor de destaque, `suave` a mesma com menos força. */
export interface ParteDaBarra {
  pct: number
  tom: "forte" | "suave"
}

/**
 * Uma linha de gráfico em CSS puro: rótulo, barra e o valor escrito. Todo o dado está no texto (a barra é só desenho), então leitor de tela
 * e quem não enxerga cor leem o mesmo que os outros. Em bloco estreito (celular, ou cartão de meia largura) o rótulo e o valor ficam em cima e a barra embaixo; em bloco largo, lado a lado.
 */
export function LinhaDeBarra({
  rotulo,
  valor,
  partes,
  aoLado,
}: {
  rotulo: ReactNode
  valor: ReactNode
  partes: ParteDaBarra[]
  aoLado?: ReactNode
}) {
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 @md:grid-cols-[minmax(7rem,13rem)_minmax(0,1fr)_minmax(3rem,auto)]">
      <span className="min-w-0 text-sm break-words">
        {rotulo}
        {aoLado}
      </span>
      <span className="text-right text-xs text-muted-foreground tabular-nums @md:order-3">
        {valor}
      </span>
      <span
        aria-hidden
        className="col-span-2 flex h-2 overflow-hidden rounded-full bg-accent @md:order-2 @md:col-span-1"
      >
        {partes.map((p, i) => (
          <i
            key={i}
            className={cn(
              "block h-full",
              p.tom === "forte" ? "bg-brand" : "bg-brand/40"
            )}
            style={{ width: `${p.pct}%` }}
          />
        ))}
      </span>
    </li>
  )
}

/** Um bloco do retrato: título, uma frase de apoio e o conteúdo. */
export function CartaoDoBloco({
  titulo,
  apoio,
  acao,
  children,
  className,
}: {
  titulo: string
  apoio?: string
  acao?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section
      className={cn("surface @container space-y-4 p-4 sm:p-5", className)}
    >
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0 space-y-1">
          <h3 className="text-base font-medium">{titulo}</h3>
          {apoio && (
            <p className="text-xs leading-relaxed text-muted-foreground">
              {apoio}
            </p>
          )}
        </div>
        {acao}
      </div>
      {children}
    </section>
  )
}
