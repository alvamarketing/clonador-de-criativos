import { useId } from "react"
import { ImageOff, Plus } from "lucide-react"
import type { MarcaResumo } from "@/modulos/criacao/lib/types"
import { t } from "@/lib/i18n"
import { MarcaVitrine } from "./marca-vitrine"

/** Zero materiais tem frase própria (a chave _zero); de um em diante vale o plural. */
const textoMateriais = (total: number) =>
  t("criacao.marcaCard.materiais", { count: total })

/** Cartão de uma marca: vitrine em cima, depois nome, descrição, cores e quantidade de materiais. Clicar abre o editor. */
export function MarcaCard({
  marca,
  aoAbrir,
}: {
  marca: MarcaResumo
  aoAbrir: () => void
}) {
  const idNome = useId()
  const idResumo = useId()
  // A vitrine sempre põe o logo primeiro. Se ele não está lá, a marca não tem logo (e só cobra quando já enviou algo).
  const semLogo =
    marca.materiais > 0 && !marca.galeria.some((g) => g.tipo === "logo")

  return (
    <button
      type="button"
      onClick={aoAbrir}
      aria-haspopup="dialog"
      aria-labelledby={idNome}
      aria-describedby={idResumo}
      className="group surface surface-hover flex h-full w-full cursor-pointer flex-col overflow-hidden text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      <MarcaVitrine nome={marca.nome} galeria={marca.galeria} />

      <div className="flex flex-1 flex-col gap-3 p-4">
        <p id={idNome} className="truncate font-medium">
          {marca.nome}
        </p>

        <div id={idResumo} className="flex flex-1 flex-col gap-3">
          {marca.oQueVende ? (
            <p className="line-clamp-2 text-sm text-muted-foreground">
              {marca.oQueVende}
            </p>
          ) : (
            <p className="text-sm text-muted-foreground/70">
              {t("criacao.marcaCard.semDescricao")}
            </p>
          )}

          <div className="mt-auto flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
            {marca.cores.length > 0 ? (
              <span className="flex items-center gap-1.5">
                {marca.cores.map((cor, i) => (
                  <span
                    key={i}
                    aria-hidden
                    className="size-4 rounded-full border"
                    style={{ background: cor }}
                  />
                ))}
                <span className="sr-only">
                  {t("criacao.marcaCard.cores", { cores: marca.cores.join(", ") })}
                </span>
              </span>
            ) : (
              <span className="text-xs text-muted-foreground">
                {t("criacao.marcaCard.semCores")}
              </span>
            )}
            <span className="flex items-center gap-2.5 text-xs text-muted-foreground tabular-nums">
              {semLogo && (
                <span className="inline-flex items-center gap-1 text-warn">
                  <ImageOff className="size-3" aria-hidden />
                  {t("criacao.marcaCard.semLogo")}
                </span>
              )}
              <span>{textoMateriais(marca.materiais)}</span>
            </span>
          </div>
        </div>
      </div>
    </button>
  )
}

/** Cartão tracejado no fim da grade: abre o editor com uma marca nova. */
export function MarcaCardNovo({ aoAbrir }: { aoAbrir: () => void }) {
  return (
    <button
      type="button"
      onClick={aoAbrir}
      aria-haspopup="dialog"
      className="flex h-full min-h-48 w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed p-6 text-sm text-muted-foreground transition-colors hover:border-brand/50 hover:bg-brand/5 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      <span className="grid size-10 place-items-center rounded-full border bg-accent text-brand-soft">
        <Plus className="size-5" aria-hidden />
      </span>
      <span className="font-medium">{t("criacao.marcaCard.adicionar")}</span>
    </button>
  )
}
