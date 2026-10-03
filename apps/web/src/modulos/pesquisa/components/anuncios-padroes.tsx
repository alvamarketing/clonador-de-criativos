import { motion } from "motion/react"
import { CountUp } from "@/components/count-up"
import { StatCard } from "@/components/stat-card"
import { Trans } from "@/components/trans"
import { t } from "@/lib/i18n"
import { nomeDoFormato, rotuloLegivel } from "@/modulos/pesquisa/lib/analise"
import type { Formato, PedidoDetalhe } from "@/modulos/pesquisa/lib/types"
import {
  AnunciantesLista,
  Barra,
  DestinosLista,
  TextosRepetidos,
} from "./anuncios-blocos"
import {
  nomePlataforma,
  rotulosFrequentes,
  tercoMaisAntigo,
  type RotuloFrequente,
} from "./anuncios-util"
import { FUNDO_FORMATO, FormatIcon } from "./format-icon"

const FORMATOS: Formato[] = ["video", "imagem", "carrossel"]

const grade = {
  oculto: {},
  visivel: { transition: { staggerChildren: 0.07 } },
}

function ListaDeRotulos({
  itens,
  base,
  geral,
}: {
  itens: RotuloFrequente[]
  /** Quantos anúncios entram na conta. */
  base: number
  /** Parte de cada rótulo no pedido todo. Quando passada, marca o que aparece bem mais nesta lista. */
  geral?: Map<string, number>
}) {
  return (
    <div className="space-y-3">
      {itens.map((r, i) => {
        const sobe =
          geral !== undefined && r.pct - (geral.get(r.rotulo) ?? 0) >= 20
        return (
          <div key={r.rotulo} className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="min-w-0 font-medium">
                {rotuloLegivel(r.rotulo)}
              </span>
              <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                {t("pesquisa.padroes.qtdDeBase", { qtd: r.qtd, base })}
              </span>
            </div>
            <Barra
              pct={r.pct}
              className={sobe ? "bg-ok" : "bg-brand"}
              atraso={i * 0.05}
            />
            {sobe && (
              <p className="text-xs text-ok">
                {t("pesquisa.padroes.apareceMais")}
              </p>
            )}
          </div>
        )
      })}
    </div>
  )
}

/** A aba Padrões de um pedido: o que se repete entre os anúncios e o que os mais antigos têm em comum. */
export function PadroesDoPedido({ detalhe }: { detalhe: PedidoDetalhe }) {
  const {
    resumo,
    anuncios,
    destinos,
    titulosRepetidos,
    textosRepetidos,
    anunciantes,
  } = detalhe
  const formatos = FORMATOS.filter((f) => resumo.porFormato[f] > 0)

  // Média de dias no ar por formato, só quando há pelo menos 3 anúncios com data para comparar.
  const mediaDeDias = (f: Formato) => {
    const dias = anuncios
      .filter((a) => a.formato === f)
      .flatMap((a) => (a.diasNoAr === null ? [] : [a.diasNoAr]))
    return dias.length >= 3
      ? Math.round(dias.reduce((s, d) => s + d, 0) / dias.length)
      : null
  }
  const medias = formatos.flatMap((f) => {
    const m = mediaDeDias(f)
    return m === null ? [] : [{ formato: f, dias: m }]
  })
  const maisDuradouro =
    medias.length >= 2
      ? [...medias].sort((a, b) => b.dias - a.dias)[0]
      : undefined

  const lidos = anuncios.filter((a) => a.rotulos.length > 0)
  const todos = rotulosFrequentes(anuncios, 8)
  const terco = tercoMaisAntigo(anuncios)
  const doTerco = rotulosFrequentes(terco, 8)
  const geral = new Map(
    rotulosFrequentes(anuncios, 200).map((r) => [r.rotulo, r.pct])
  )

  const plataformas = Object.entries(resumo.porPlataforma).sort(
    (a, b) => b[1] - a[1]
  )
  const temTextos = titulosRepetidos.length > 0 || textosRepetidos.length > 0

  return (
    <div className="space-y-4">
      <motion.div
        className="grid grid-cols-2 gap-3 lg:grid-cols-4"
        variants={grade}
        initial="oculto"
        animate="visivel"
      >
        <StatCard rotulo={t("pesquisa.menu.anuncios")}>
          <CountUp valor={resumo.total} />
        </StatCard>
        <StatCard
          rotulo={t("pesquisa.padroes.noArAgora")}
          detalhe={t("pesquisa.padroes.deTotal", { total: resumo.total })}
        >
          <CountUp valor={resumo.ativos} />
        </StatCard>
        <StatCard
          rotulo={t("pesquisa.padroes.diasMedia")}
          detalhe={
            resumo.mediaDiasNoAr === null
              ? t("pesquisa.padroes.semDataInicio")
              : undefined
          }
        >
          {resumo.mediaDiasNoAr === null ? (
            <span className="text-xl">{t("pesquisa.comum.semDado")}</span>
          ) : (
            <CountUp valor={resumo.mediaDiasNoAr} />
          )}
        </StatCard>
        <StatCard
          rotulo={t("pesquisa.padroes.comVariacoes")}
          detalhe={
            resumo.comVariacoes > 0
              ? t("pesquisa.padroes.variacoesDetalhe")
              : t("pesquisa.padroes.nenhumRepetido")
          }
        >
          <CountUp valor={resumo.comVariacoes} />
        </StatCard>
      </motion.div>

      <div className="grid gap-4 lg:grid-cols-2">
        {formatos.length > 0 && (
          <section className="surface space-y-5 p-5">
            <div>
              <p className="eyebrow">{t("pesquisa.mix.eyebrow")}</p>
              <h3 className="mt-1 text-lg font-medium">
                {t("pesquisa.padroes.mixTitulo")}
              </h3>
            </div>
            <div className="space-y-4">
              {formatos.map((f, i) => {
                const qtd = resumo.porFormato[f]
                const pct = resumo.total ? (qtd / resumo.total) * 100 : 0
                const media = medias.find((m) => m.formato === f)?.dias
                return (
                  <div key={f} className="space-y-1.5">
                    <div className="flex items-center justify-between text-sm">
                      <span className="inline-flex items-center gap-2 font-medium">
                        <FormatIcon formato={f} />
                        {nomeDoFormato(f)}
                      </span>
                      <span className="text-muted-foreground tabular-nums">
                        {t("pesquisa.padroes.pctAnuncios", {
                          pct: Math.round(pct),
                        })}
                      </span>
                    </div>
                    <Barra
                      pct={pct}
                      className={FUNDO_FORMATO[f]}
                      atraso={i * 0.08}
                    />
                    <p className="text-xs text-muted-foreground tabular-nums">
                      {t("pesquisa.anuncios.contagem", { count: qtd })}
                      {media !== undefined &&
                        ` · ${t("pesquisa.padroes.ficamNoAr", { count: media })}`}
                    </p>
                  </div>
                )
              })}
            </div>
            {maisDuradouro && (
              <p className="rounded-lg border bg-accent/40 p-3 text-sm leading-relaxed">
                <Trans
                  chave="pesquisa.padroes.maisDuradouro"
                  params={{
                    formato: nomeDoFormato(maisDuradouro.formato),
                    count: maisDuradouro.dias,
                  }}
                  componentes={{ b: <strong className="font-medium" /> }}
                />
              </p>
            )}
            {plataformas.length > 0 && (
              <p className="text-xs leading-relaxed text-muted-foreground">
                {t("pesquisa.padroes.ondeAparecem", {
                  lista: plataformas
                    .map(([p, n]) => `${nomePlataforma(p)} (${n})`)
                    .join(", "),
                })}
              </p>
            )}
          </section>
        )}

        {anunciantes.length > 0 && (
          <section className="surface space-y-5 p-5">
            <div>
              <p className="eyebrow">
                {t("pesquisa.padroes.anunciantesEyebrow")}
              </p>
              <h3 className="mt-1 text-lg font-medium">
                {t("pesquisa.padroes.anunciantesTitulo")}
              </h3>
            </div>
            <AnunciantesLista anunciantes={anunciantes} />
          </section>
        )}
      </div>

      {todos.length > 0 && (
        <section className="surface space-y-5 p-5">
          <div>
            <p className="eyebrow">{t("pesquisa.padroes.repeteEyebrow")}</p>
            <h3 className="mt-1 text-lg font-medium">
              {t("pesquisa.padroes.repeteTitulo")}
            </h3>
          </div>
          <div
            className={
              doTerco.length > 0 ? "grid gap-6 md:grid-cols-2" : undefined
            }
          >
            <div className="space-y-3">
              <p className="eyebrow">{t("pesquisa.padroes.todosLidos")}</p>
              <ListaDeRotulos itens={todos} base={lidos.length} />
            </div>
            {doTerco.length > 0 && (
              <div className="space-y-3">
                <p className="eyebrow">
                  {t("pesquisa.padroes.tercoAntigo", { n: terco.length })}
                </p>
                <ListaDeRotulos
                  itens={doTerco}
                  base={terco.length}
                  geral={geral}
                />
              </div>
            )}
          </div>
          <p className="text-xs leading-relaxed text-muted-foreground">
            {[
              t("pesquisa.padroes.notaRotulos"),
              doTerco.length === 0 && t("pesquisa.padroes.notaComparacao"),
              t("pesquisa.padroes.notaIndicio"),
            ]
              .filter(Boolean)
              .join(" ")}
          </p>
        </section>
      )}

      {destinos.length > 0 && (
        <section className="surface space-y-4 p-5">
          <div>
            <p className="eyebrow">
              {t("pesquisa.concorrente.destinosEyebrow")}
            </p>
            <h3 className="mt-1 text-lg font-medium">
              {t("pesquisa.padroes.destinosTitulo")}
            </h3>
          </div>
          <DestinosLista destinos={destinos} mostrarDominio />
        </section>
      )}

      {temTextos && (
        <div className="grid gap-4 lg:grid-cols-2">
          <TextosRepetidos
            eyebrow={t("pesquisa.concorrente.titulosEyebrow")}
            titulo={t("pesquisa.padroes.titulosRepetem")}
            itens={titulosRepetidos}
          />
          <TextosRepetidos
            eyebrow={t("pesquisa.concorrente.textosEyebrow")}
            titulo={t("pesquisa.padroes.textosRepetem")}
            itens={textosRepetidos}
          />
        </div>
      )}
    </div>
  )
}
