import { useState } from "react"
import { motion } from "motion/react"
import { ExternalLink } from "lucide-react"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { Skeleton } from "@/components/ui/skeleton"
import { t } from "@/lib/i18n"
import { AnuncioCard } from "@/modulos/pesquisa/components/anuncio-card"
import { AnuncioSheet } from "@/modulos/pesquisa/components/anuncio-sheet"
import { usePedido } from "@/modulos/pesquisa/lib/queries"
import type { Anuncio } from "@/modulos/pesquisa/lib/types"
import { urlSegura } from "@/modulos/pesquisa/lib/google"
import { linkDaPaginaNaBiblioteca } from "../lib/anunciante"
import type { ContextoDosDegraus } from "../lib/degraus"
import { anunciosDaOferta } from "../lib/oferta"
import type { ConcorrenteDoFunil } from "../lib/types"
import { ColunaDoConcorrente } from "./funil-concorrente"

const grade = {
  oculto: {},
  visivel: { transition: { staggerChildren: 0.04 } },
}

/**
 * A ficha de uma oferta, ao lado: os anúncios dela estudados, com os MESMOS cartões e a mesma ficha da página Anúncios (capa, texto, o que
 * o anúncio diz e como, rótulos), e depois a página e o caminho (preço, seções, chamada, formulário, checkout e WhatsApp registrados).
 */
export function FichaDaOferta({
  concorrente,
  pedidoId,
  contexto,
  voltarPara,
  aoFechar,
}: {
  concorrente: ConcorrenteDoFunil | null
  /** O pedido de anúncios do funil: de onde saem os anúncios, já lidos. */
  pedidoId: string | null
  contexto: ContextoDosDegraus
  /** Para onde a ficha do anúncio manda "voltar". */
  voltarPara: string
  aoFechar: () => void
}) {
  const [aberto, setAberto] = useState<Anuncio | null>(null)
  const pedido = usePedido(concorrente && pedidoId ? pedidoId : undefined)
  const amostra = concorrente?.anunciante?.metricas.amostra ?? []
  const anuncios = pedido.data
    ? anunciosDaOferta(pedido.data.anuncios, amostra)
    : []
  const biblioteca = urlSegura(
    concorrente?.anunciante?.anuncianteId
      ? linkDaPaginaNaBiblioteca(concorrente.anunciante.anuncianteId)
      : null
  )
  return (
    <>
      <Sheet open={concorrente !== null} onOpenChange={(o) => !o && aoFechar()}>
        <SheetContent
          side="right"
          className="w-full gap-0 overflow-y-auto p-0 sm:max-w-3xl"
        >
          {concorrente && (
            <div className="space-y-6 p-5">
              <SheetHeader className="p-0">
                <SheetTitle className="text-xl [overflow-wrap:anywhere]">
                  #{concorrente.indice} {concorrente.dominio}
                </SheetTitle>
                <SheetDescription>
                  {t("funil.oferta.fichaTexto")}
                </SheetDescription>
                {biblioteca && (
                  <a
                    href={biblioteca}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex w-fit items-center gap-1.5 text-sm underline underline-offset-4"
                  >
                    {t("funil.anunciante.verAnuncios")}
                    <ExternalLink className="size-3.5" aria-hidden />
                  </a>
                )}
              </SheetHeader>

              <section className="space-y-3" aria-labelledby="oferta-anuncios">
                <h3 id="oferta-anuncios" className="text-base font-medium">
                  {t("funil.oferta.anunciosTitulo")}
                </h3>
                {pedido.isLoading ? (
                  <Skeleton className="h-40 w-full rounded-xl" />
                ) : anuncios.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    {t("funil.oferta.anunciosNenhum")}
                  </p>
                ) : (
                  <motion.div
                    variants={grade}
                    initial="oculto"
                    animate="visivel"
                    className="grid gap-3 sm:grid-cols-2"
                  >
                    {anuncios.map((a) => (
                      <AnuncioCard
                        key={a.id}
                        anuncio={a}
                        aoAbrir={() => setAberto(a)}
                      />
                    ))}
                  </motion.div>
                )}
              </section>

              <section className="space-y-3" aria-labelledby="oferta-pagina">
                <h3 id="oferta-pagina" className="text-base font-medium">
                  {t("funil.oferta.paginaTitulo")}
                </h3>
                <ul>
                  <ColunaDoConcorrente
                    concorrente={concorrente}
                    contexto={contexto}
                    destacada={false}
                    emFicha
                  />
                </ul>
              </section>
            </div>
          )}
        </SheetContent>
      </Sheet>
      <AnuncioSheet
        anuncio={aberto}
        voltarPara={voltarPara}
        aoFechar={() => setAberto(null)}
      />
    </>
  )
}
