import { Link } from "react-router"
import { Star } from "lucide-react"
import { t } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { selosDoCartao } from "@/modulos/pesquisa/lib/etiquetas"
import type { EtiquetaResumo } from "@/modulos/pesquisa/lib/types"
import { IconeDeTipo, rotuloDaEtiqueta } from "./etiqueta-tipo"

const CLASSE_DO_SELO =
  "inline-flex h-7 max-w-[12rem] items-center gap-1.5 rounded-full border bg-accent/40 px-2.5 text-xs font-medium text-muted-foreground transition-colors outline-none hover:bg-accent hover:text-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"

/**
 * Um selo: o nome da pessoa ou do negócio num cartão. Com `aoEscolher` ele é um botão (a tela tem a barra de etiquetas e
 * o clique filtra a lista); sem ele é um link para a página da etiqueta. Fica acima do link do cartão (z-10), então o
 * clique no selo nunca abre o cartão.
 */
export function EtiquetaSelo({
  etiqueta,
  aoEscolher,
}: {
  etiqueta: EtiquetaResumo
  aoEscolher?: (id: string) => void
}) {
  // Quem é favorito leva uma estrelinha; o leitor de tela ouve "favorito" junto do nome.
  const rotulo = etiqueta.favorita
    ? `${rotuloDaEtiqueta(etiqueta)}, ${t("pesquisa.etiquetas.selo.favorito")}`
    : rotuloDaEtiqueta(etiqueta)
  const conteudo = (
    <>
      <IconeDeTipo tipo={etiqueta.tipo} className="size-3 shrink-0" />
      <span className="truncate">{etiqueta.nome}</span>
      {etiqueta.favorita && (
        <Star className="size-3 shrink-0 fill-current text-warn" aria-hidden />
      )}
    </>
  )
  if (aoEscolher) {
    const texto = t("pesquisa.etiquetas.selo.filtrar", { nome: rotulo })
    return (
      <button
        type="button"
        onClick={() => aoEscolher(etiqueta.id)}
        title={texto}
        aria-label={texto}
        className={CLASSE_DO_SELO}
      >
        {conteudo}
      </button>
    )
  }
  const texto = t("pesquisa.etiquetas.selo.abrir", { nome: rotulo })
  return (
    <Link
      to={`/etiquetas/${etiqueta.id}`}
      title={texto}
      aria-label={texto}
      className={CLASSE_DO_SELO}
    >
      {conteudo}
    </Link>
  )
}

/** Os selos de um cartão: até 3, com as favoritas à frente, e um "+N" com os que ficaram de fora (os que sobraram aqui mais `mais`, que o servidor cortou). */
export function EtiquetaSelos({
  etiquetas,
  mais,
  aoEscolher,
  className,
}: {
  etiquetas?: EtiquetaResumo[]
  mais?: number
  aoEscolher?: (id: string) => void
  className?: string
}) {
  const { visiveis, restantes } = selosDoCartao(etiquetas, mais)
  if (visiveis.length === 0 && restantes === 0) return null
  const textoDoMais = t("pesquisa.etiquetas.selo.mais", { count: restantes })
  return (
    <ul
      aria-label={t("pesquisa.etiquetas.selo.lista")}
      className={cn(
        "relative z-10 flex flex-wrap items-center gap-1.5",
        className
      )}
    >
      {visiveis.map((e) => (
        <li key={e.id} className="flex min-w-0">
          <EtiquetaSelo etiqueta={e} aoEscolher={aoEscolher} />
        </li>
      ))}
      {restantes > 0 && (
        <li>
          <span
            title={textoDoMais}
            className="inline-flex h-7 items-center rounded-full border border-dashed px-2.5 text-xs text-muted-foreground tabular-nums"
          >
            <span aria-hidden>+{restantes}</span>
            <span className="sr-only">{textoDoMais}</span>
          </span>
        </li>
      )}
    </ul>
  )
}
