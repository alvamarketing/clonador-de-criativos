import { Route } from "lucide-react"
import { t } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { resumoDoCaminho } from "../lib/caminho"
import { degrausDoConcorrente, type ContextoDosDegraus } from "../lib/degraus"
import { idDaColuna } from "../lib/sintese"
import type { ConcorrenteDoFunil } from "../lib/types"
import { DegrausDaColuna } from "./funil-degraus"

/**
 * A coluna de um concorrente: o número (o mesmo que a comparação cita), o site, a posição no Google, o caminho em uma linha
 * e os quatro degraus, do anúncio às redes. `destacada` pisca a coluna quando um chip da comparação leva até ela.
 */
export function ColunaDoConcorrente({
  concorrente,
  contexto,
  destacada,
}: {
  concorrente: ConcorrenteDoFunil
  contexto: ContextoDosDegraus
  destacada: boolean
}) {
  const numero = concorrente.indice
  const degraus = degrausDoConcorrente(concorrente, contexto)
  return (
    <li
      id={idDaColuna(numero)}
      tabIndex={-1}
      aria-labelledby={`${idDaColuna(numero)}-titulo`}
      className={cn(
        "surface w-[19rem] shrink-0 snap-start scroll-mt-24 space-y-4 p-4 transition-shadow outline-none focus-visible:ring-2 focus-visible:ring-ring",
        destacada && "ring-2 ring-brand-soft"
      )}
    >
      <header className="space-y-1.5">
        <div className="flex items-baseline gap-2">
          <span className="rounded-full border bg-accent px-2 py-0.5 text-xs font-medium text-brand-soft tabular-nums">
            #{numero}
          </span>
          <h3
            id={`${idDaColuna(numero)}-titulo`}
            className="min-w-0 text-base font-medium break-all"
          >
            {concorrente.dominio}
          </h3>
        </div>
        <p className="text-xs text-muted-foreground">
          {t("funil.concorrente.posicao", { n: concorrente.posicao })}
        </p>
        <p className="flex items-start gap-1.5 text-xs">
          <Route
            className="mt-0.5 size-3.5 shrink-0 text-brand-soft"
            aria-hidden
          />
          <span>
            <span className="text-muted-foreground">
              {t("funil.caminho.titulo")}:{" "}
            </span>
            {resumoDoCaminho(concorrente.caminho)}
          </span>
        </p>
      </header>
      <DegrausDaColuna degraus={degraus} />
    </li>
  )
}
