import { ExternalLink, Route } from "lucide-react"
import { t } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { urlSegura } from "@/modulos/pesquisa/lib/google"
import { resumoDoCaminho } from "../lib/caminho"
import { degrausDoConcorrente, type ContextoDosDegraus } from "../lib/degraus"
import { idDaColuna } from "../lib/sintese"
import type { ConcorrenteDoFunil } from "../lib/types"
import {
  entradaSemPagina,
  urlDaBibliotecaDoAnunciante,
} from "../lib/anunciante"
import { EntradaDoAnunciante, SelosDoGoogle } from "./funil-anunciante"
import { DegrausDaColuna } from "./funil-degraus"

/**
 * A coluna de um concorrente: o número (o mesmo que a comparação cita), o site, a posição (no Google, ou no ranking dos anúncios), o
 * caminho em uma linha e os quatro degraus, do anúncio às redes. No modo Anúncios a coluna diz também quem é o anunciante, os selos do
 * Google e, quando a entrada não é página, por onde ele leva quem clica; as métricas ficam no degrau dos anúncios. No modo Pessoa a
 * coluna é uma oferta: o nome é o destino (já no título), então não se repete como anunciante.
 * `destacada` pisca a coluna quando um chip da comparação leva até ela.
 */
export function ColunaDoConcorrente({
  concorrente,
  contexto,
  destacada,
  emFicha = false,
}: {
  concorrente: ConcorrenteDoFunil
  contexto: ContextoDosDegraus
  destacada: boolean
  /** Dentro da ficha da oferta a coluna ocupa a largura toda, em vez dos 19 rem da faixa que rola. */
  emFicha?: boolean
}) {
  const numero = concorrente.indice
  const degraus = degrausDoConcorrente(concorrente, contexto)
  const { anunciante, google } = concorrente
  const porOferta = contexto.opcoes.modo === "pessoa"
  // O nome leva aos anúncios do anunciante na Biblioteca de Anúncios; sem o identificador, cai na página do Facebook.
  const paginaDoAnunciante =
    (anunciante && urlDaBibliotecaDoAnunciante(anunciante.anuncianteId)) ??
    urlSegura(anunciante?.pageUrl)
  return (
    <li
      id={idDaColuna(numero)}
      tabIndex={-1}
      aria-labelledby={`${idDaColuna(numero)}-titulo`}
      className={cn(
        "surface space-y-4 p-4 transition-shadow outline-none focus-visible:ring-2 focus-visible:ring-ring",
        !emFicha && "w-[19rem] shrink-0 snap-start scroll-mt-24",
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
          {porOferta
            ? t("funil.concorrente.rankingOferta", { n: concorrente.posicao })
            : anunciante
              ? t("funil.concorrente.ranking", { n: concorrente.posicao })
              : t("funil.concorrente.posicao", { n: concorrente.posicao })}
        </p>
        {anunciante && !porOferta && (
          <p className="text-sm">
            <span className="text-xs text-muted-foreground">
              {t("funil.anunciante.titulo")}:{" "}
            </span>
            {paginaDoAnunciante ? (
              <a
                href={paginaDoAnunciante}
                target="_blank"
                rel="noopener noreferrer"
                title={t("funil.anunciante.verAnuncios")}
                className="inline-flex max-w-full min-w-0 items-center gap-1 font-medium underline underline-offset-4"
              >
                <span className="min-w-0 [overflow-wrap:anywhere]">
                  {anunciante.nome}
                </span>
                <ExternalLink
                  className="size-3 shrink-0 text-muted-foreground"
                  aria-hidden
                />
              </a>
            ) : (
              <span className="font-medium [overflow-wrap:anywhere]">
                {anunciante.nome}
              </span>
            )}
          </p>
        )}
        {google && <SelosDoGoogle google={google} />}
        {anunciante && entradaSemPagina(anunciante.entrada) && (
          <EntradaDoAnunciante
            entrada={anunciante.entrada}
            className="pt-0.5"
          />
        )}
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
