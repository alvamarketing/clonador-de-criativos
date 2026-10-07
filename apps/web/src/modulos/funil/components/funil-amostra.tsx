import { ChevronRight, ExternalLink } from "lucide-react"
import { t } from "@/lib/i18n"
import { FormatIcon } from "@/modulos/pesquisa/components/format-icon"
import { nomeDoFormato } from "@/modulos/pesquisa/lib/analise"
import {
  amostraParaMostrar,
  textoDoTempoNoAr,
  tituloDoAnuncioDaAmostra,
  trechoDoAnuncio,
  urlDoAnuncio,
} from "../lib/anunciante"
import type { AnuncioDaAmostra } from "../lib/types"

/** Um anúncio da amostra: o formato, há quanto tempo está no ar, o título, um trecho do texto e o link para vê-lo na Biblioteca. */
function AnuncioDaAmostraItem({ anuncio }: { anuncio: AnuncioDaAmostra }) {
  const titulo = tituloDoAnuncioDaAmostra(anuncio)
  const trecho = trechoDoAnuncio(anuncio.texto)
  const noAr = textoDoTempoNoAr(anuncio.diasNoAr)
  const link = urlDoAnuncio(anuncio)
  const cta = typeof anuncio.cta === "string" ? anuncio.cta.trim() : ""
  return (
    <li className="min-w-0 space-y-1.5 rounded-lg border bg-background/60 p-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
          <FormatIcon formato={anuncio.formato} className="size-3.5" />
          {nomeDoFormato(anuncio.formato)}
        </span>
        {noAr && <span className="tabular-nums">{noAr}</span>}
        {cta && (
          <span className="rounded-full border px-2 py-0.5 [overflow-wrap:anywhere]">
            {cta}
          </span>
        )}
      </div>
      {titulo && (
        <p className="text-sm font-medium [overflow-wrap:anywhere]">{titulo}</p>
      )}
      {trecho && (
        <p className="line-clamp-4 text-sm leading-relaxed [overflow-wrap:anywhere] text-muted-foreground">
          {trecho}
        </p>
      )}
      {link && (
        <a
          href={link}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={
            titulo
              ? t("funil.amostra.verAnuncioDe", { titulo })
              : t("funil.amostra.verAnuncio")
          }
          className="inline-flex min-h-6 items-center gap-1 text-xs text-brand-soft underline underline-offset-4"
        >
          {t("funil.amostra.verAnuncio")}
          <ExternalLink className="size-3 shrink-0" aria-hidden />
        </a>
      )}
    </li>
  )
}

/**
 * A amostra de anúncios de uma oferta, recolhida: abre com um clique e lista até 10 anúncios (os mais antigos primeiro), cada um com o
 * link para a Biblioteca de Anúncios. Fica fora do clique que marca o cartão (`data-sem-marcar`): abrir ou ler a amostra nunca marca nem
 * desmarca a oferta. Sem amostra, não aparece.
 */
export function AmostraDeAnuncios({
  amostra,
}: {
  amostra: readonly AnuncioDaAmostra[] | undefined
}) {
  const itens = amostraParaMostrar(amostra)
  if (itens.length === 0) return null
  return (
    <details
      data-sem-marcar
      className="group rounded-lg border bg-accent/30 open:bg-accent/40"
    >
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-lg px-3 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
        <ChevronRight
          className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90"
          aria-hidden
        />
        {t("funil.amostra.titulo", { count: itens.length })}
      </summary>
      <div className="space-y-2 border-t p-3">
        <p className="text-xs leading-relaxed text-muted-foreground">
          {t("funil.amostra.nota")}
        </p>
        <ul className="space-y-2">
          {itens.map((a, i) => (
            <AnuncioDaAmostraItem key={`${a.id}-${i}`} anuncio={a} />
          ))}
        </ul>
      </div>
    </details>
  )
}
