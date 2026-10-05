import { t } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { FILTROS_DE_PAGINA, type FiltroDePagina } from "@/modulos/pesquisa/lib/google-varredura"

/** Chips que mostram só as páginas com checkout, WhatsApp ou preço, cada um com quantas são. Clicar no chip escolhido volta para Todas. */
export function FiltroDePaginas({
  valor,
  contagens,
  aoMudar,
}: {
  valor: FiltroDePagina
  contagens: Record<FiltroDePagina, number>
  aoMudar: (f: FiltroDePagina) => void
}) {
  return (
    <div role="group" aria-label={t("pesquisa.google.filtro.rotulo")} className="flex flex-wrap gap-2">
      {FILTROS_DE_PAGINA.map((f) => {
        const ativo = f === valor
        return (
          <button
            key={f}
            type="button"
            aria-pressed={ativo}
            onClick={() => aoMudar(ativo ? "todas" : f)}
            className={cn(
              "inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-sm transition-colors outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",
              ativo ? "border-brand-soft/60 bg-brand/15 font-medium text-foreground" : "bg-accent/40 text-muted-foreground hover:bg-accent hover:text-foreground"
            )}
          >
            {t(`pesquisa.google.filtro.${f}`)}
            <span className="text-xs tabular-nums opacity-70">{contagens[f]}</span>
          </button>
        )
      })}
    </div>
  )
}
