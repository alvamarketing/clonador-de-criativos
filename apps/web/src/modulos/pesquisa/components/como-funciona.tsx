import {
  ListChecks,
  PencilLine,
  ScanSearch,
  WandSparkles,
  type LucideIcon,
} from "lucide-react"
import { t } from "@/lib/i18n"

/** `titulo` e `texto` guardam a chave do dicionário: quem desenha traduz na hora. */
const PASSOS: { titulo: string; texto: string; icone: LucideIcon }[] = [
  {
    titulo: "pesquisa.comoFunciona.passo1.titulo",
    texto: "pesquisa.comoFunciona.passo1.texto",
    icone: PencilLine,
  },
  {
    titulo: "pesquisa.comoFunciona.passo2.titulo",
    texto: "pesquisa.comoFunciona.passo2.texto",
    icone: ScanSearch,
  },
  {
    titulo: "pesquisa.comoFunciona.passo3.titulo",
    texto: "pesquisa.comoFunciona.passo3.texto",
    icone: ListChecks,
  },
  {
    titulo: "pesquisa.comoFunciona.passo4.titulo",
    texto: "pesquisa.comoFunciona.passo4.texto",
    icone: WandSparkles,
  },
]

export function ComoFunciona() {
  return (
    <aside
      className="surface space-y-5 p-5 sm:p-6"
      aria-labelledby="como-funciona"
    >
      <h2 id="como-funciona" className="eyebrow">
        {t("pesquisa.comoFunciona.titulo")}
      </h2>
      <ol className="space-y-5">
        {PASSOS.map((p, i) => (
          <li key={p.titulo} className="flex gap-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-full border bg-accent text-brand-soft">
              <p.icone className="size-4" aria-hidden />
            </span>
            <div className="min-w-0 space-y-0.5">
              <p className="text-sm font-medium">
                <span className="text-muted-foreground tabular-nums">
                  {i + 1}.
                </span>{" "}
                {t(p.titulo)}
              </p>
              <p className="text-sm leading-relaxed text-muted-foreground">
                {t(p.texto)}
              </p>
            </div>
          </li>
        ))}
      </ol>
    </aside>
  )
}
