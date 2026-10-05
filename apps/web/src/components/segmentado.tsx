import { useRef, type KeyboardEvent } from "react"
import type { LucideIcon } from "lucide-react"
import { cn } from "@/lib/utils"

export interface OpcaoSegmentada<T extends string> {
  valor: T
  texto: string
  icone?: LucideIcon
  /** Opção que ainda não dá para escolher: aparece apagada, sem clique, e as setas do teclado passam por cima dela. */
  desabilitada?: boolean
  /** Explica por que a opção está desabilitada (por exemplo "em breve"). Aparece escrita ao lado do texto e na dica do mouse. */
  dica?: string
}

/** Escolha de uma opção entre poucas, como um interruptor de várias posições. Setas do teclado trocam a opção. */
export function Segmentado<T extends string>({
  rotulo,
  valor,
  opcoes,
  aoMudar,
  desabilitado = false,
}: {
  rotulo: string
  valor: T
  opcoes: OpcaoSegmentada<T>[]
  aoMudar: (v: T) => void
  desabilitado?: boolean
}) {
  const botoes = useRef<(HTMLButtonElement | null)[]>([])
  // Sem nenhuma opção marcada (valor em branco), a primeira que dá para escolher recebe o foco do Tab: senão o teclado não chegaria aqui.
  const algumAtivo = opcoes.some((o) => o.valor === valor)
  const primeiraLivre = opcoes.findIndex((o) => !o.desabilitada)

  function teclado(e: KeyboardEvent, i: number) {
    const passo = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0
    if (!passo) return
    e.preventDefault()
    // Pula as opções desabilitadas. Se todas as outras estão desabilitadas, volta para a própria.
    let proximo = i
    for (let n = 1; n <= opcoes.length; n++) {
      const candidato = (i + passo * n + opcoes.length * n) % opcoes.length
      if (!opcoes[candidato]!.desabilitada) {
        proximo = candidato
        break
      }
    }
    if (proximo === i) return
    aoMudar(opcoes[proximo]!.valor)
    botoes.current[proximo]?.focus()
  }

  return (
    <div
      role="radiogroup"
      aria-label={rotulo}
      aria-disabled={desabilitado}
      className={cn("inline-flex w-fit max-w-full flex-wrap gap-1 rounded-xl border bg-muted p-1", desabilitado && "pointer-events-none opacity-50")}
    >
      {opcoes.map((o, i) => {
        const ativo = o.valor === valor
        return (
          <button
            key={o.valor}
            ref={(el) => {
              botoes.current[i] = el
            }}
            type="button"
            role="radio"
            aria-checked={ativo}
            disabled={o.desabilitada}
            title={o.desabilitada ? o.dica : undefined}
            aria-label={o.desabilitada && o.dica ? `${o.texto}, ${o.dica}` : undefined}
            tabIndex={ativo || (!algumAtivo && i === primeiraLivre) ? 0 : -1}
            onClick={() => aoMudar(o.valor)}
            onKeyDown={(e) => teclado(e, i)}
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-sm font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
              ativo ? "bg-card text-foreground shadow-sm ring-1 ring-border" : "text-muted-foreground hover:text-foreground",
              o.desabilitada && "cursor-not-allowed opacity-60 hover:text-muted-foreground"
            )}
          >
            {o.icone && <o.icone className={cn("size-4", ativo && "text-brand-soft")} aria-hidden />}
            {o.texto}
            {o.desabilitada && o.dica && (
              <>
                {/* O espaço separa o texto da dica para quem usa leitor de tela (o olho já vê o vão do gap). */}
                {" "}
                <span className="text-xs font-normal">{o.dica}</span>
              </>
            )}
          </button>
        )
      })}
    </div>
  )
}
