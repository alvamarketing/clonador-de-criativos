import { cn } from "@/lib/utils"
import { fmtInteiro } from "../lib/formato"

export interface OpcaoDeChip<T extends string> {
  valor: T
  texto: string
  /** Quantas contas a opção mostra. */
  contagem?: number
  /** O que a opção quer dizer, para a dica do mouse. */
  dica?: string
}

/**
 * Grupo de chips de escolha única, com a contagem ao lado do texto. Cada chip é um botão com `aria-pressed`: o Tab passa por todos,
 * sem precisar de setas. No celular o alvo de toque tem 44 px.
 */
export function ChipsDeEscolha<T extends string>({
  rotulo,
  valor,
  opcoes,
  aoMudar,
  tamanho = "normal",
  desabilitado = false,
}: {
  rotulo: string
  valor: T
  opcoes: OpcaoDeChip<T>[]
  aoMudar: (v: T) => void
  tamanho?: "normal" | "pequeno"
  /** Sem escolha possível (por exemplo, com um pedido a caminho): os chips ficam apagados e sem clique. */
  desabilitado?: boolean
}) {
  return (
    <div role="group" aria-label={rotulo} className="flex flex-wrap gap-2">
      {opcoes.map((o) => {
        const ativo = o.valor === valor
        return (
          <button
            key={o.valor}
            type="button"
            aria-pressed={ativo}
            disabled={desabilitado}
            title={o.dica}
            onClick={() => aoMudar(o.valor)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-60 max-sm:min-h-11",
              tamanho === "pequeno"
                ? "min-h-7 px-2.5 text-xs"
                : "min-h-8 px-3 text-sm",
              ativo
                ? "border-primary bg-primary text-primary-foreground"
                : "bg-card/60 text-muted-foreground hover:bg-accent hover:text-foreground"
            )}
          >
            {o.texto}
            {o.contagem !== undefined && (
              <span
                className={cn(
                  "text-xs tabular-nums",
                  ativo ? "text-primary-foreground/80" : "text-muted-foreground"
                )}
              >
                {fmtInteiro(o.contagem)}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}
