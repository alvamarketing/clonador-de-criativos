import { useState } from "react"
import { ExternalLink } from "lucide-react"
import { t } from "@/lib/i18n"
import { enderecoDaCaptura } from "@/modulos/pesquisa/lib/google-captura"

/**
 * O print da página na folha de detalhe: só o topo, na largura da folha, e um clique abre a imagem inteira em outra aba.
 * Se a imagem não carregar, a miniatura some e o resto da folha segue igual.
 */
export function CapturaDaPagina({ buscaId, paginaId, titulo }: { buscaId: string; paginaId: string; titulo: string }) {
  const [quebrada, setQuebrada] = useState(false)
  if (quebrada) return null
  const endereco = enderecoDaCaptura(buscaId, paginaId)
  return (
    <a
      href={endereco}
      target="_blank"
      rel="noopener noreferrer"
      className="group block overflow-hidden rounded-lg border outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
    >
      <img
        src={endereco}
        alt={t("pesquisa.google.pagina.captura.alt", { titulo })}
        loading="lazy"
        onError={() => setQuebrada(true)}
        className="h-56 w-full bg-accent/40 object-cover object-top"
      />
      <span className="flex items-center gap-1.5 border-t bg-accent/30 px-3 py-2 text-xs text-muted-foreground transition-colors group-hover:text-foreground">
        {t("pesquisa.google.pagina.captura.abrir")}
        <ExternalLink className="size-3 shrink-0" aria-hidden />
      </span>
    </a>
  )
}
