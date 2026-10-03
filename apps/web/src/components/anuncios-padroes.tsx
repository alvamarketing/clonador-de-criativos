import { motion } from "motion/react"
import { CountUp } from "@/components/count-up"
import { StatCard } from "@/components/stat-card"
import { NOME_FORMATO, rotuloLegivel } from "@/lib/analise"
import type { Formato, PedidoDetalhe } from "@/lib/types"
import {
  AnunciantesLista,
  Barra,
  DestinosLista,
  TextosRepetidos,
} from "./anuncios-blocos"
import {
  nomePlataforma,
  plural,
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
                {r.qtd} de {base}
              </span>
            </div>
            <Barra
              pct={r.pct}
              className={sobe ? "bg-ok" : "bg-brand"}
              atraso={i * 0.05}
            />
            {sobe && (
              <p className="text-xs text-ok">
                Aparece mais aqui do que no pedido todo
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
        <StatCard rotulo="Anúncios">
          <CountUp valor={resumo.total} />
        </StatCard>
        <StatCard rotulo="No ar agora" detalhe={`de ${resumo.total}`}>
          <CountUp valor={resumo.ativos} />
        </StatCard>
        <StatCard
          rotulo="Dias no ar, em média"
          detalhe={
            resumo.mediaDiasNoAr === null
              ? "os anúncios não trazem data de início"
              : undefined
          }
        >
          {resumo.mediaDiasNoAr === null ? (
            <span className="text-xl">Sem dado</span>
          ) : (
            <CountUp valor={resumo.mediaDiasNoAr} />
          )}
        </StatCard>
        <StatCard
          rotulo="Com variações"
          detalhe={
            resumo.comVariacoes > 0
              ? "o mesmo anúncio em várias versões"
              : "nenhum anúncio repetido"
          }
        >
          <CountUp valor={resumo.comVariacoes} />
        </StatCard>
      </motion.div>

      <div className="grid gap-4 lg:grid-cols-2">
        {formatos.length > 0 && (
          <section className="surface space-y-5 p-5">
            <div>
              <p className="eyebrow">Mix de formatos</p>
              <h3 className="mt-1 text-lg font-medium">
                Que tipo de anúncio aparece mais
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
                        {NOME_FORMATO[f]}
                      </span>
                      <span className="text-muted-foreground tabular-nums">
                        {Math.round(pct)}% dos anúncios
                      </span>
                    </div>
                    <Barra
                      pct={pct}
                      className={FUNDO_FORMATO[f]}
                      atraso={i * 0.08}
                    />
                    <p className="text-xs text-muted-foreground tabular-nums">
                      {plural(qtd, "anúncio", "anúncios")}
                      {media !== undefined &&
                        ` · ficam no ar ${media} ${media === 1 ? "dia" : "dias"} em média`}
                    </p>
                  </div>
                )
              })}
            </div>
            {maisDuradouro && (
              <p className="rounded-lg border bg-accent/40 p-3 text-sm leading-relaxed">
                <strong className="font-medium">
                  {NOME_FORMATO[maisDuradouro.formato]}
                </strong>{" "}
                é o formato que fica mais tempo no ar, em média{" "}
                {maisDuradouro.dias} dias.
              </p>
            )}
            {plataformas.length > 0 && (
              <p className="text-xs leading-relaxed text-muted-foreground">
                Onde aparecem:{" "}
                {plataformas
                  .map(([p, n]) => `${nomePlataforma(p)} (${n})`)
                  .join(", ")}
                .
              </p>
            )}
          </section>
        )}

        {anunciantes.length > 0 && (
          <section className="surface space-y-5 p-5">
            <div>
              <p className="eyebrow">Anunciantes</p>
              <h3 className="mt-1 text-lg font-medium">
                Quem mais anuncia neste pedido
              </h3>
            </div>
            <AnunciantesLista anunciantes={anunciantes} />
          </section>
        )}
      </div>

      {todos.length > 0 && (
        <section className="surface space-y-5 p-5">
          <div>
            <p className="eyebrow">O que se repete</p>
            <h3 className="mt-1 text-lg font-medium">
              Jeitos de anunciar que aparecem em vários anúncios
            </h3>
          </div>
          <div
            className={
              doTerco.length > 0 ? "grid gap-6 md:grid-cols-2" : undefined
            }
          >
            <div className="space-y-3">
              <p className="eyebrow">Em todos os anúncios lidos</p>
              <ListaDeRotulos itens={todos} base={lidos.length} />
            </div>
            {doTerco.length > 0 && (
              <div className="space-y-3">
                <p className="eyebrow">
                  Nos {terco.length} que estão há mais tempo no ar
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
            Os rótulos vêm da leitura de cada anúncio.
            {doTerco.length === 0 &&
              " A comparação com os que ficam mais tempo no ar aparece quando há pelo menos 6 anúncios lidos."}{" "}
            Com poucos anúncios, é indício, não prova.
          </p>
        </section>
      )}

      {destinos.length > 0 && (
        <section className="surface space-y-4 p-5">
          <div>
            <p className="eyebrow">Páginas de destino</p>
            <h3 className="mt-1 text-lg font-medium">
              Para onde os anúncios levam
            </h3>
          </div>
          <DestinosLista destinos={destinos} mostrarDominio />
        </section>
      )}

      {temTextos && (
        <div className="grid gap-4 lg:grid-cols-2">
          <TextosRepetidos
            eyebrow="Títulos"
            titulo="Títulos que mais se repetem"
            itens={titulosRepetidos}
          />
          <TextosRepetidos
            eyebrow="Textos"
            titulo="Textos que mais se repetem"
            itens={textosRepetidos}
          />
        </div>
      )}
    </div>
  )
}
