import { motion } from "motion/react"
import type { Publicacao } from "@/modulos/pesquisa/lib/types"
import { Trans } from "@/components/trans"
import { fmtNum } from "@/lib/analise"
import { t } from "@/lib/i18n"
import {
  mixPorFormato,
  nomeDoFormato,
  padroes,
  rotuloLegivel,
} from "@/modulos/pesquisa/lib/analise"
import { FUNDO_FORMATO, FormatIcon } from "./format-icon"
import { cn } from "@/lib/utils"

function Barra({
  pct,
  className,
  atraso = 0,
}: {
  pct: number
  className?: string
  atraso?: number
}) {
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-foreground/[0.08]">
      <motion.div
        className={cn("h-full rounded-full", className)}
        initial={{ width: 0 }}
        animate={{ width: `${Math.max(2, Math.min(100, pct))}%` }}
        transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1], delay: atraso }}
      />
    </div>
  )
}

export function MixPanel({ pubs }: { pubs: Publicacao[] }) {
  const mix = mixPorFormato(pubs)
  const melhor = [...mix]
    .filter((l): l is typeof l & { notaMedia: number } => l.notaMedia !== null)
    .sort((a, b) => b.notaMedia - a.notaMedia)[0]
  const lista = padroes(pubs)
  const ajudam = lista.filter((p) => p.ganho > 0).slice(0, 5)
  const atrapalham = lista
    .filter((p) => p.ganho < 0)
    .slice(-3)
    .reverse()
  const maxGanho = Math.max(1, ...lista.map((p) => Math.abs(p.ganho)))

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section className="surface space-y-5 p-5">
        <div>
          <p className="eyebrow">{t("pesquisa.mix.eyebrow")}</p>
          <h3 className="mt-1 text-lg font-medium">
            {t("pesquisa.mix.titulo")}
          </h3>
        </div>
        <div className="space-y-4">
          {mix.map((l, i) => (
            <div key={l.formato} className="space-y-1.5">
              <div className="flex items-center justify-between text-sm">
                <span className="inline-flex items-center gap-2 font-medium">
                  <FormatIcon formato={l.formato} />
                  {nomeDoFormato(l.formato)}
                </span>
                <span className="text-muted-foreground tabular-nums">
                  {t("pesquisa.mix.pctConteudo", { pct: Math.round(l.pct) })}
                </span>
              </div>
              <Barra
                pct={l.pct}
                className={FUNDO_FORMATO[l.formato]}
                atraso={i * 0.08}
              />
              <p className="text-xs text-muted-foreground tabular-nums">
                {t("pesquisa.publicacoes.contagem", { count: l.qtd })}
                {l.notaMedia !== null &&
                  ` · ${t("pesquisa.mix.notaMedia", { nota: Math.round(l.notaMedia) })}`}
                {l.interMedia !== null &&
                  ` · ${t("pesquisa.mix.interMedia", { n: fmtNum(l.interMedia) })}`}
              </p>
            </div>
          ))}
        </div>
        {melhor && (
          <p className="rounded-lg border bg-accent/40 p-3 text-sm leading-relaxed">
            <Trans
              chave="pesquisa.mix.melhor"
              params={{
                formato: nomeDoFormato(melhor.formato),
                nota: Math.round(melhor.notaMedia),
                pct: Math.round(melhor.pct),
              }}
              componentes={{ b: <strong className="font-medium" /> }}
            />
          </p>
        )}
      </section>

      <section className="surface space-y-5 p-5">
        <div>
          <p className="eyebrow">{t("pesquisa.mix.funciona")}</p>
          <h3 className="mt-1 text-lg font-medium">
            {t("pesquisa.mix.funcionaTitulo")}
          </h3>
        </div>
        {lista.length === 0 && (
          <p className="rounded-lg border bg-accent/40 p-3 text-sm leading-relaxed text-muted-foreground">
            {t("pesquisa.mix.vazio")}
          </p>
        )}
        <div className="space-y-3">
          {ajudam.map((p, i) => (
            <LinhaPadrao
              key={p.rotulo}
              p={p}
              max={maxGanho}
              atraso={i * 0.06}
            />
          ))}
          {atrapalham.length > 0 && (
            <div className="my-2 border-t pt-3">
              <p className="eyebrow mb-3">{t("pesquisa.mix.atrapalham")}</p>
              <div className="space-y-3">
                {atrapalham.map((p, i) => (
                  <LinhaPadrao
                    key={p.rotulo}
                    p={p}
                    max={maxGanho}
                    atraso={i * 0.06}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
        <p className="text-xs leading-relaxed text-muted-foreground">
          {t("pesquisa.mix.rodape")}
        </p>
      </section>
    </div>
  )
}

function LinhaPadrao({
  p,
  max,
  atraso,
}: {
  p: ReturnType<typeof padroes>[number]
  max: number
  atraso: number
}) {
  const positivo = p.ganho > 0
  const pontos = Math.round(p.ganho)
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-3 text-sm">
        <span className="font-medium">{rotuloLegivel(p.rotulo)}</span>
        <span
          className={cn(
            "text-xs font-medium tabular-nums",
            positivo ? "text-ok" : "text-warn"
          )}
        >
          {t("pesquisa.mix.pontos", {
            count: Math.abs(pontos),
            valor: `${positivo ? "+" : ""}${pontos}`,
          })}{" "}
          · {t("pesquisa.publicacoes.contagem", { count: p.qtd })}
        </span>
      </div>
      <Barra
        pct={(Math.abs(p.ganho) / max) * 100}
        className={positivo ? "bg-ok" : "bg-warn"}
        atraso={atraso}
      />
    </div>
  )
}
