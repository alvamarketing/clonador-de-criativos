import { Megaphone, Radar, Sprout, type LucideIcon } from "lucide-react"
import { cn } from "@/lib/utils"
import type { TipoNovo } from "./novo-pedido-validacao"

const OPCOES: {
  id: TipoNovo
  titulo: string
  texto: string
  icone: LucideIcon
}[] = [
  {
    id: "palavra",
    titulo: "Anúncios por palavra",
    texto: "Anúncios no ar sobre um assunto.",
    icone: Megaphone,
  },
  {
    id: "site",
    titulo: "Concorrente por site",
    texto: "Anúncios que levam ao site de um concorrente.",
    icone: Radar,
  },
  {
    id: "perfil",
    titulo: "Perfil do Instagram",
    texto: "As publicações de um perfil público.",
    icone: Sprout,
  },
]

/** Escolha do tipo de pesquisa. São botões de rádio de verdade: o teclado troca com as setas. */
export function NovoPedidoTipo({
  tipo,
  aoTrocar,
}: {
  tipo: TipoNovo
  aoTrocar: (t: TipoNovo) => void
}) {
  return (
    // As três opções só ficam lado a lado quando a coluna do formulário tem espaço; senão empilham (a janela não decide, a coluna decide).
    <div className="@container">
      <div
        role="radiogroup"
        aria-label="Tipo de pesquisa"
        className="grid grid-cols-1 gap-2.5 @lg:grid-cols-3"
      >
        {OPCOES.map((o) => (
          <label
            key={o.id}
            className={cn(
              "flex cursor-pointer flex-col gap-1.5 rounded-xl border p-3.5 transition-colors hover:bg-accent/40",
              "has-[:checked]:border-brand has-[:checked]:bg-brand/10 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring"
            )}
          >
            <input
              type="radio"
              name="tipo-pesquisa"
              value={o.id}
              checked={tipo === o.id}
              onChange={() => aoTrocar(o.id)}
              className="sr-only"
            />
            <span className="flex items-center gap-2">
              <o.icone
                className="size-4 shrink-0 text-brand-soft"
                aria-hidden
              />
              <b className="font-medium">{o.titulo}</b>
            </span>
            <span className="text-xs leading-relaxed text-muted-foreground">
              {o.texto}
            </span>
          </label>
        ))}
      </div>
    </div>
  )
}
