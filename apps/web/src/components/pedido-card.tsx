import { useState } from "react"
import { Link } from "react-router"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { motion } from "motion/react"
import { Globe, LoaderCircle, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Progress } from "@/components/ui/progress"
import { api } from "@/lib/api"
import { fmtData } from "@/lib/analise"
import type { PedidoResumo } from "@/lib/types"
import { palavrasDoTermo, plural } from "./anuncios-util"
import { itemLista } from "./perfil-card"
import { SeloDoPedido } from "./pedido-estado"

/** Um pedido na lista. Pedido por palavra mostra as palavras; pedido por site, o domínio. */
export function PedidoCard({ pedido }: { pedido: PedidoResumo }) {
  const cliente = useQueryClient()
  const [confirmando, setConfirmando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const site = pedido.tipo === "site"

  const remover = useMutation({
    mutationFn: () => api.apagarPedido(pedido.id),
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
            to={site ? `/concorrentes/${pedido.id}` : `/anuncios/${pedido.id}`}
            aria-label={`Abrir a busca: ${pedido.termo}`}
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
        </div>
        {!confirmando && (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            title="Remover da lista"
            aria-label="Remover da lista"
            onClick={() => setConfirmando(true)}
            className="relative z-10 shrink-0 text-muted-foreground"
          >
            <Trash2 />
          </Button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <SeloDoPedido
          status={pedido.status}
          total={pedido.total}
          lidas={pedido.lidas}
        />
        {coletado && (
          <p className="text-xs text-muted-foreground tabular-nums">
            <b className="font-semibold text-foreground">
              {plural(pedido.total, "anúncio", "anúncios")}
            </b>{" "}
            · {pedido.ativos} no ar ·{" "}
            {plural(pedido.anunciantes, "anunciante", "anunciantes")}
          </p>
        )}
      </div>

      {pedido.status === "coletando" && (
        <p className="text-xs leading-relaxed text-muted-foreground">
          A busca na Ad Library está rodando. Esta lista atualiza sozinha.
        </p>
      )}
      {pedido.status === "falhou" && (
        <p
          title={pedido.erro ?? undefined}
          className="line-clamp-3 text-sm leading-relaxed text-destructive"
        >
          {pedido.erro ?? "A busca falhou."}
        </p>
      )}
      {lendo && (
        <div className="space-y-1">
          <Progress
            value={pctLeitura}
            aria-label="Andamento da leitura"
            className="h-1.5"
          />
          <p className="text-xs text-muted-foreground">
            Leitura em andamento. Os anúncios já lidos podem ser abertos.
          </p>
        </div>
      )}

      {confirmando && (
        <div className="relative z-10 flex flex-wrap items-center gap-2 border-t pt-3">
          <p className="mr-auto min-w-0 text-xs leading-relaxed text-muted-foreground">
            Tira só esta busca da lista. Os anúncios lidos ficam guardados.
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
            Cancelar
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
            Confirmar remoção?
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
