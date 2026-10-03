import type { Ref } from "react"
import { Campo } from "@/components/campo"
import { Input } from "@/components/ui/input"
import { t } from "@/lib/i18n"

/** Quantidade com atalhos (chips) e campo numérico. O texto vem de fora para a página poder validar e mostrar o erro. */
export function CampoQuantidade({
  id,
  rotulo,
  valor,
  aoMudar,
  min,
  max,
  atalhos,
  erro,
  dica,
  ref,
}: {
  id: string
  rotulo: string
  valor: string
  aoMudar: (v: string) => void
  min: number
  max: number
  atalhos: number[]
  erro?: string | null
  dica?: string
  ref?: Ref<HTMLInputElement>
}) {
  return (
    <Campo id={id} rotulo={rotulo} destaque dica={dica} erro={erro}>
      <div className="flex flex-wrap items-center gap-2">
        <div
          role="group"
          aria-label={t("pesquisa.novo.quantidade.atalhos", { rotulo })}
          className="flex flex-wrap gap-2"
        >
          {atalhos.map((n) => (
            <button
              key={n}
              type="button"
              aria-pressed={valor.trim() === String(n)}
              onClick={() => aoMudar(String(n))}
              className="rounded-full border px-3 py-1.5 text-xs text-muted-foreground tabular-nums transition-colors hover:text-foreground aria-pressed:border-transparent aria-pressed:bg-brand/15 aria-pressed:text-brand-soft"
            >
              {n}
            </button>
          ))}
        </div>
        <Input
          ref={ref}
          id={id}
          type="number"
          inputMode="numeric"
          min={min}
          max={max}
          step={1}
          value={valor}
          onChange={(e) => aoMudar(e.target.value)}
          aria-invalid={Boolean(erro)}
          aria-describedby={
            erro ? `${id}-erro` : dica ? `${id}-dica` : undefined
          }
          className="h-8 w-24 tabular-nums"
        />
      </div>
    </Campo>
  )
}
