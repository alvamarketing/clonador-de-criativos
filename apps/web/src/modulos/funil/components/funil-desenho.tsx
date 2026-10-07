import { useMemo } from "react"
import {
  ArrowRight,
  Globe,
  MessageCircle,
  ShoppingCart,
  Waypoints,
} from "lucide-react"
import { t } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { desenhoDoFunil, type LinhaDoDesenho } from "../lib/pessoa"
import type { CandidatoDoFunil } from "../lib/types"

const ICONE: Record<LinhaDoDesenho["tipo"], typeof Globe> = {
  pagina: Globe,
  whatsapp: MessageCircle,
  checkout: ShoppingCart,
}

const porcento = (pct: number): string =>
  pct > 0 && pct < 1 ? "<1%" : `${Math.round(pct)}%`

/** Uma linha do desenho: quantos anúncios levam ao destino, o destino e uma barra do tamanho da parte dele no total. */
function Linha({
  icone: Icone,
  anuncios,
  destino,
  pct,
  apagada = false,
}: {
  icone: typeof Globe
  anuncios: number
  destino: string
  pct: number
  apagada?: boolean
}) {
  return (
    <li className="space-y-1">
      <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5 text-sm">
        <span className="font-semibold tabular-nums">
          {t("funil.desenho.anuncios", { count: anuncios })}
        </span>
        <ArrowRight
          className="size-3.5 shrink-0 self-center text-muted-foreground"
          aria-label={t("funil.desenho.levam")}
          role="img"
        />
        <span className="inline-flex min-w-0 items-center gap-1.5">
          <Icone
            className={cn(
              "size-3.5 shrink-0",
              apagada ? "text-muted-foreground" : "text-brand-soft"
            )}
            aria-hidden
          />
          <span
            className={cn(
              "min-w-0 [overflow-wrap:anywhere]",
              apagada && "text-muted-foreground"
            )}
          >
            {destino}
          </span>
        </span>
        <span className="ml-auto text-xs text-muted-foreground tabular-nums">
          {porcento(pct)}
        </span>
      </div>
      <div
        role="img"
        aria-label={t("funil.desenho.parte", { pct: porcento(pct) })}
        className="h-2 w-full overflow-hidden rounded-full bg-accent ring-1 ring-border"
      >
        <span
          className={cn(
            "block h-full rounded-full",
            apagada ? "bg-muted-foreground/50" : "bg-brand"
          )}
          style={{ width: `${Math.max(pct, pct > 0 ? 1.5 : 0)}%` }}
        />
      </div>
    </li>
  )
}

/**
 * O micro-desenho do funil, acima da lista de ofertas: uma linha por destino, com quantos anúncios levam até lá e uma barra do tamanho da
 * parte dele no total ("12 anúncios para go.x.com/lives", "5 para o WhatsApp direto", "2 para o checkout direto"). WhatsApp e checkout
 * aparecem como texto: o app nunca os abre. Sem anúncio a mostrar, não aparece.
 */
export function DesenhoDoFunilBloco({
  candidatos,
}: {
  candidatos: readonly CandidatoDoFunil[]
}) {
  const desenho = useMemo(() => desenhoDoFunil(candidatos), [candidatos])
  if (desenho.linhas.length === 0) return null
  return (
    <section
      aria-labelledby="funil-desenho-titulo"
      className="surface space-y-3 p-4 sm:p-5"
    >
      <div className="space-y-0.5">
        <h3
          id="funil-desenho-titulo"
          className="flex items-center gap-2 text-base font-medium"
        >
          <Waypoints className="size-4 text-brand-soft" aria-hidden />
          {t("funil.desenho.titulo")}
        </h3>
        <p className="text-xs leading-relaxed text-muted-foreground">
          {t("funil.desenho.texto", { count: desenho.total })}
        </p>
      </div>
      <ul className="space-y-3">
        {desenho.linhas.map((l) => (
          <Linha
            key={l.chave}
            icone={ICONE[l.tipo]}
            anuncios={l.anuncios}
            destino={l.rotulo}
            pct={l.pct}
          />
        ))}
        {desenho.outros && (
          <Linha
            icone={Globe}
            anuncios={desenho.outros.anuncios}
            destino={t("funil.desenho.outros", {
              count: desenho.outros.destinos,
            })}
            pct={desenho.outros.pct}
            apagada
          />
        )}
      </ul>
    </section>
  )
}
