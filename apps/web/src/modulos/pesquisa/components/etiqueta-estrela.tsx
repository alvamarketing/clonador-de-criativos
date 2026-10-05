import { Star } from "lucide-react"
import { Button } from "@/components/ui/button"
import { t } from "@/lib/i18n"
import { cn } from "@/lib/utils"

/**
 * A estrela que marca ou tira uma pessoa ou um negócio dos favoritos. Só desenha o botão: quem a usa guarda a mutação
 * (`useAlternarFavorita`) e mostra o erro. `aria-pressed` diz o estado, o `title` diz o que o clique faz.
 * Num cartão inteiro clicável a estrela fica acima do link (z-10) e o clique não passa para ele.
 */
export function EtiquetaEstrela({
  nome,
  favorita,
  pendente = false,
  aoAlternar,
  tamanho = "cartao",
  className,
}: {
  nome: string
  favorita: boolean
  /** O servidor ainda não confirmou. A estrela já mostra o valor novo; novos cliques esperam. */
  pendente?: boolean
  aoAlternar: () => void
  tamanho?: "cartao" | "cabecalho"
  className?: string
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      size={tamanho === "cabecalho" ? "icon-lg" : "icon"}
      aria-pressed={favorita}
      aria-busy={pendente || undefined}
      title={
        favorita
          ? t("pesquisa.etiquetas.estrela.tirar")
          : t("pesquisa.etiquetas.estrela.favoritar")
      }
      aria-label={t("pesquisa.etiquetas.estrela.rotulo", { nome })}
      onClick={(ev) => {
        // Dentro de um cartão que é um link, o clique na estrela não pode abrir a etiqueta.
        ev.preventDefault()
        ev.stopPropagation()
        if (!pendente) aoAlternar()
      }}
      className={cn(
        "relative z-10 shrink-0",
        favorita
          ? "text-warn hover:text-warn"
          : "text-muted-foreground hover:text-foreground",
        className
      )}
    >
      <Star
        className={cn(
          tamanho === "cabecalho" ? "size-5" : "size-4",
          favorita && "fill-current",
          pendente && "animate-pulse"
        )}
      />
    </Button>
  )
}
