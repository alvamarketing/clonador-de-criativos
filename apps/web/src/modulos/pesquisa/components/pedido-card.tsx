import { useState } from "react"
import { Link } from "react-router"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { motion } from "motion/react"
import { Globe, LoaderCircle, Trash2, Type } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Progress } from "@/components/ui/progress"
import { apiPesquisa } from "@/modulos/pesquisa/lib/api"
import { fmtData } from "@/lib/analise"
import { t } from "@/lib/i18n"
import { destinoDeAnuncios } from "@/modulos/pesquisa/lib/novo-pedido"
import type { PedidoResumo } from "@/modulos/pesquisa/lib/types"
import { palavrasDoTermo } from "./anuncios-util"
import { EtiquetaSelos } from "./etiqueta-selo"
import { itemLista } from "./perfil-card"
import { SeloDoPedido } from "./pedido-estado"

/**
 * Um pedido na lista. Pedido por palavra mostra as palavras; pedido por site, o domínio. A marca "Por palavra" ou "Por site" diz qual dos dois é.
 * `aoEscolherEtiqueta`: a tela tem a barra de etiquetas e clicar num selo filtra a lista; sem ela, o selo leva à página da etiqueta.
 */
export function PedidoCard({
  pedido,
  aoEscolherEtiqueta,
}: {
  pedido: PedidoResumo
  aoEscolherEtiqueta?: (id: string) => void
}) {
  const cliente = useQueryClient()
  const [confirmando, setConfirmando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const site = pedido.tipo === "site"

  const remover = useMutation({
    mutationFn: () => apiPesquisa.apagarPedido(pedido.id),
    onSuccess: () => cliente.invalidateQueries({ queryKey: ["pedidos"] }),
    onError: (e) => setErro(e.message),
  })
  const removendo = remover.isPending || remover.isSuccess

  const coletado = pedido.status === "coletado"
  const lendo =
    coletado && pedido.total > 0 && pedido.lidas + pedido.falhas < pedido.total
  const pctLeitura =
    pedido.total > 0 ? ((pedido.lidas + pedido.falhas) / pedido.total) * 100 : 0
  const meta = [pedido.marcaNome, fmtData(pedido.criadoEm)]
    .filter(Boolean)
    .join(" · ")

  return (
    <motion.div
      variants={itemLista}
      whileHover={{ y: -3 }}
      className="surface surface-hover relative space-y-4 p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-2">
          <Link
            to={destinoDeAnuncios(pedido.tipo, pedido.id)}
            aria-label={t("pesquisa.pedidoCard.abrir", { termo: pedido.termo })}
            className="block rounded-md after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring"
          >
            {site ? (
              <span className="flex items-center gap-2 text-lg font-medium break-all">
                <Globe className="size-4 shrink-0 text-brand-soft" />
                {pedido.termo}
              </span>
            ) : (
              <span className="flex flex-wrap gap-1.5">
                {palavrasDoTermo(pedido.termo).map((p) => (
                  <span
                    key={p}
                    className="rounded-full border bg-accent/40 px-2.5 py-1 text-sm font-medium break-all"
                  >
                    {p}
                  </span>
                ))}
              </span>
            )}
          </Link>
          <p className="text-xs text-muted-foreground">{meta}</p>
          <EtiquetaSelos
            etiquetas={pedido.etiquetas}
            mais={pedido.etiquetasMais}
            aoEscolher={aoEscolherEtiqueta}
          />
        </div>
        {!confirmando && (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            title={t("pesquisa.pedidoCard.remover")}
            aria-label={t("pesquisa.pedidoCard.remover")}
            onClick={() => setConfirmando(true)}
            className="relative z-10 shrink-0 text-muted-foreground"
          >
            <Trash2 />
          </Button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Badge variant="outline" className="text-muted-foreground">
          {site ? <Globe /> : <Type />}
          {site
            ? t("pesquisa.pedidoCard.porSite")
            : t("pesquisa.pedidoCard.porPalavra")}
        </Badge>
        <SeloDoPedido
          status={pedido.status}
          total={pedido.total}
          lidas={pedido.lidas}
        />
        {coletado && (
          <p className="text-xs text-muted-foreground tabular-nums">
            <b className="font-semibold text-foreground">
              {t("pesquisa.anuncios.contagem", { count: pedido.total })}
            </b>{" "}
            · {t("pesquisa.anuncios.ativosNoAr", { n: pedido.ativos })} ·{" "}
            {t("pesquisa.anunciantes.contagem", { count: pedido.anunciantes })}
          </p>
        )}
      </div>

      {pedido.status === "coletando" && (
        <p className="text-xs leading-relaxed text-muted-foreground">
          {t("pesquisa.pedidoCard.rodando")}
        </p>
      )}
      {pedido.status === "falhou" && (
        <p
          title={pedido.erro ?? undefined}
          className="line-clamp-3 text-sm leading-relaxed text-destructive"
        >
          {pedido.erro ?? t("pesquisa.pedido.buscaFalhouFaixa")}
        </p>
      )}
      {lendo && (
        <div className="space-y-1">
          <Progress
            value={pctLeitura}
            aria-label={t("pesquisa.pedido.andamento")}
            className="h-1.5"
          />
          <p className="text-xs text-muted-foreground">
            {t("pesquisa.pedidoCard.leituraAndamento")}
          </p>
        </div>
      )}

      {confirmando && (
        <div className="relative z-10 flex flex-wrap items-center gap-2 border-t pt-3">
          <p className="mr-auto min-w-0 text-xs leading-relaxed text-muted-foreground">
            {t("pesquisa.pedidoCard.confirmar")}
          </p>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            autoFocus
            disabled={removendo}
            onClick={() => {
              setConfirmando(false)
              setErro(null)
            }}
          >
            {t("pesquisa.pedidoCard.cancelar")}
          </Button>
          <Button
            type="button"
            variant="destructive"
            size="sm"
            disabled={removendo}
            onClick={() => {
              setErro(null)
              remover.mutate()
            }}
            className="gap-1.5"
          >
            {removendo && <LoaderCircle className="animate-spin" />}
            {t("pesquisa.pedidoCard.confirmarRemocao")}
          </Button>
        </div>
      )}
      {erro && (
        <p role="alert" className="relative z-10 text-sm text-destructive">
          {erro}
        </p>
      )}
    </motion.div>
  )
}
