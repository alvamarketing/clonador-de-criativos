import { motion } from "motion/react"
import { BookOpenCheck, Megaphone, Search } from "lucide-react"
import { t } from "@/lib/i18n"
import { itemGrade } from "@/modulos/pesquisa/components/post-card"
import {
  barraDeIdade,
  corDaFatia,
  descricaoDaBarra,
  diasEscritos,
  entradaParaMostrar,
  fmtInteiro,
  resumoDaTransparencia,
} from "../lib/anunciante"
import { anunciosEstudados } from "../lib/oferta"
import type { ConcorrenteDoFunil } from "../lib/types"

/**
 * Uma oferta do funil de uma pessoa, em cartão pequeno no padrão do site (como o cartão de anúncio): o destino, o que os anúncios dele
 * mostram, a barra de idade e em que ponto está o estudo dos anúncios. O detalhe todo abre numa ficha ao lado, ao clicar.
 */
export function OfertaCard({
  concorrente,
  aoAbrir,
}: {
  concorrente: ConcorrenteDoFunil
  aoAbrir: () => void
}) {
  const a = concorrente.anunciante
  const m = a?.metricas
  const amostra = m?.amostra ?? []
  const estudados = anunciosEstudados(amostra)
  const entrada = a ? entradaParaMostrar(a.entrada) : null
  const titulo = concorrente.pagina?.titulo?.trim() || null
  const preco = concorrente.pagina?.precos?.[0]?.texto ?? null
  const barra = m ? barraDeIdade(m.distribuicao) : null
  const google = concorrente.google?.transparencia ?? null
  return (
    <motion.button
      type="button"
      variants={itemGrade}
      whileHover={{ y: -3 }}
      whileTap={{ scale: 0.99 }}
      onClick={aoAbrir}
      aria-label={t("funil.oferta.abrir", { nome: concorrente.dominio })}
      className="surface surface-hover flex min-w-0 flex-col gap-3 p-4 text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      <div className="flex min-w-0 items-start gap-2">
        <span className="rounded-full border bg-accent px-2 py-0.5 text-xs font-medium text-brand-soft tabular-nums">
          #{concorrente.indice}
        </span>
        <span className="min-w-0 text-sm font-medium [overflow-wrap:anywhere]">
          {concorrente.dominio}
        </span>
      </div>
      {titulo && (
        <p className="line-clamp-2 text-xs [overflow-wrap:anywhere] text-muted-foreground">
          {titulo}
        </p>
      )}
      {m && barra && (
        <div className="space-y-2">
          <dl className="grid grid-cols-3 gap-2 text-xs">
            <div className="min-w-0">
              <dt className="truncate text-muted-foreground">
                {t("funil.oferta.ativos")}
              </dt>
              <dd className="font-semibold tabular-nums">
                {fmtInteiro(m.criativosAtivos)}
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="truncate text-muted-foreground">
                {t("funil.metricas.rotuloCriativoDias")}
              </dt>
              <dd className="font-semibold tabular-nums">
                {fmtInteiro(m.criativoDias)}
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="truncate text-muted-foreground">
                {t("funil.metricas.rotuloMaisAntigo")}
              </dt>
              <dd className="font-semibold tabular-nums">
                {diasEscritos(m.maisAntigoDias)}
              </dd>
            </div>
          </dl>
          <div
            role="img"
            aria-label={descricaoDaBarra(barra)}
            className="flex h-2 w-full gap-px overflow-hidden rounded-full bg-accent ring-1 ring-border"
          >
            {barra.fatias
              .filter((f) => f.n > 0)
              .map((f) => (
                <span
                  key={f.id}
                  className="block h-full min-w-[3px]"
                  style={{
                    width: `${f.pct}%`,
                    backgroundColor: corDaFatia(f.intensidade),
                  }}
                />
              ))}
          </div>
        </div>
      )}
      <div className="mt-auto flex flex-wrap items-center gap-1.5 text-[11px]">
        {entrada && (
          <span className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-muted-foreground">
            <Megaphone className="size-3" aria-hidden />
            {entrada.tipo === "pagina"
              ? t("funil.oferta.pagina")
              : entrada.rotulo}
          </span>
        )}
        {preco && (
          <span className="rounded-full border px-2 py-0.5 font-medium">
            {preco}
          </span>
        )}
        {google && (
          <span
            className={
              google.status === "ok"
                ? "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-medium text-brand-soft tabular-nums"
                : "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-muted-foreground"
            }
          >
            <Search className="size-3" aria-hidden />
            {resumoDaTransparencia(google, false)}
          </span>
        )}
        <span
          className={
            estudados > 0
              ? "inline-flex items-center gap-1 rounded-full bg-ok/15 px-2 py-0.5 font-medium text-ok"
              : "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-muted-foreground"
          }
        >
          <BookOpenCheck className="size-3" aria-hidden />
          {estudados > 0
            ? t("funil.oferta.estudados", {
                lidos: estudados,
                total: amostra.length,
              })
            : t("funil.oferta.semEstudo")}
        </span>
      </div>
    </motion.button>
  )
}
