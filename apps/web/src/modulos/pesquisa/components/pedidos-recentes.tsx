import { LoaderCircle, Megaphone, Radar } from "lucide-react"
import { Link } from "react-router"
import { Skeleton } from "@/components/ui/skeleton"
import { fmtData } from "@/lib/analise"
import { t } from "@/lib/i18n"
import { usePedidos } from "@/modulos/pesquisa/lib/queries"
import type { PedidoResumo } from "@/modulos/pesquisa/lib/types"

function Situacao({ pedido }: { pedido: PedidoResumo }) {
  if (pedido.status === "coletando") {
    return (
      <span className="inline-flex shrink-0 items-center gap-1.5 text-xs whitespace-nowrap text-brand-soft">
        <LoaderCircle className="size-3.5 animate-spin" aria-hidden />
        {t("pesquisa.pedido.coletando")}
      </span>
    )
  }
  if (pedido.status === "falhou")
    return (
      <span className="shrink-0 text-xs whitespace-nowrap text-destructive">
        {t("pesquisa.recentes.buscaFalhou")}
      </span>
    )
  const anuncios = t("pesquisa.anuncios.contagem", { count: pedido.total })
  return (
    <span className="shrink-0 text-xs whitespace-nowrap text-muted-foreground tabular-nums">
      {anuncios}
      {pedido.lidas + pedido.falhas < pedido.total &&
        ` · ${t("pesquisa.recentes.lendo")}`}
    </span>
  )
}

/** Os 3 últimos pedidos de anúncios, para voltar a eles sem passar pelos menus. Sem pedidos, não aparece. */
export function PedidosRecentes() {
  const { data, isLoading, isError } = usePedidos()
  // O aviso de servidor desligado já aparece no formulário: aqui a seção só some.
  if (isError) return null
  if (isLoading) {
    return (
      <div className="space-y-3" aria-hidden>
        <Skeleton className="h-4 w-36" />
        <Skeleton className="h-16 rounded-xl" />
      </div>
    )
  }
  if (!data || data.length === 0) return null

  return (
    <section className="space-y-3" aria-labelledby="pedidos-recentes">
      <h2 id="pedidos-recentes" className="eyebrow">
        {t("pesquisa.recentes.titulo")}
      </h2>
      <ul className="space-y-2.5">
        {data.slice(0, 3).map((p) => {
          const Icone = p.tipo === "site" ? Radar : Megaphone
          return (
            <li key={p.id}>
              <Link
                to={
                  p.tipo === "site"
                    ? `/concorrentes/${p.id}`
                    : `/anuncios/${p.id}`
                }
                className="surface surface-hover flex items-center gap-3 p-3.5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <span className="grid size-9 shrink-0 place-items-center rounded-full border bg-accent text-brand-soft">
                  <Icone className="size-4" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{p.termo}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {p.tipo === "site"
                      ? t("pesquisa.novo.tipo.site.titulo")
                      : t("pesquisa.novo.tipo.palavra.titulo")}{" "}
                    · {fmtData(p.criadoEm)}
                    {p.marcaNome && ` · ${p.marcaNome}`}
                  </span>
                </span>
                <Situacao pedido={p} />
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
