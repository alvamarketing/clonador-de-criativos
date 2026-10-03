import type { ReactNode } from "react"
import { Link } from "react-router"
import {
  AlertTriangle,
  Check,
  LoaderCircle,
  SearchX,
  ServerOff,
} from "lucide-react"
import { Aviso } from "@/components/aviso"
import { EmptyState } from "@/components/empty-state"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Progress } from "@/components/ui/progress"
import { Skeleton } from "@/components/ui/skeleton"
import { ErroApi } from "@/lib/api"
import { t } from "@/lib/i18n"
import type { PedidoDetalhe, StatusPedido } from "@/modulos/pesquisa/lib/types"
import { mensagemDeErro } from "./anuncios-util"

/** Selo de situação de um pedido: coletando, falhou, ou quantos anúncios já foram lidos. */
export function SeloDoPedido({
  status,
  total,
  lidas,
}: {
  status: StatusPedido
  total: number
  lidas: number
}) {
  if (status === "coletando") {
    return (
      <Badge variant="outline" className="gap-1.5 text-brand-soft">
        <LoaderCircle className="animate-spin" />
        {t("pesquisa.pedido.coletando")}
      </Badge>
    )
  }
  if (status === "falhou") {
    return (
      <Badge variant="destructive">
        <AlertTriangle />
        {t("pesquisa.pedido.falhou")}
      </Badge>
    )
  }
  const completo = total > 0 && lidas >= total
  return (
    <Badge
      variant="outline"
      className={completo ? "text-ok" : "text-muted-foreground"}
    >
      {completo && <Check />}
      {t("pesquisa.pedido.lidos", { lidas, total })}
    </Badge>
  )
}

/** As faixas de andamento de um pedido: busca rodando, busca que falhou, leitura em curso e leituras que falharam. */
export function FaixasDoPedido({
  detalhe,
  novoPedidoHref,
}: {
  detalhe: PedidoDetalhe
  novoPedidoHref: string
}) {
  const { progresso, anuncios } = detalhe
  const total = anuncios.length
  const pct = total > 0 ? Math.min(100, (progresso.lidas / total) * 100) : 0
  return (
    <>
      {progresso.coletando && (
        <Aviso icone={<LoaderCircle className="size-4 animate-spin" />}>
          <b className="font-medium text-foreground">
            {t("pesquisa.pedido.buscando")}
          </b>{" "}
          {t("pesquisa.pedido.buscandoTexto")}
        </Aviso>
      )}
      {progresso.erroColeta && (
        <Aviso icone={<AlertTriangle className="size-4" />} tom="perigo">
          <b className="font-medium">{t("pesquisa.pedido.buscaFalhouFaixa")}</b>{" "}
          {progresso.erroColeta}
          <div className="mt-2.5">
            <Button asChild size="sm" variant="outline">
              <Link to={novoPedidoHref}>{t("pesquisa.pedido.novoPedido")}</Link>
            </Button>
          </div>
        </Aviso>
      )}
      {progresso.emAndamento > 0 && (
        <Aviso icone={<LoaderCircle className="size-4 animate-spin" />}>
          <b className="font-medium text-foreground">
            {t("pesquisa.pedido.lendo", { count: progresso.emAndamento })}
          </b>{" "}
          {t("pesquisa.pedido.lendoTexto")}
          <Progress
            value={pct}
            aria-label={t("pesquisa.pedido.andamento")}
            className="mt-2.5 h-1.5"
          />
          <p className="mt-1.5 text-xs tabular-nums">
            {t("pesquisa.pedido.lidos", { lidas: progresso.lidas, total })}
          </p>
        </Aviso>
      )}
      {progresso.falhas > 0 && (
        <Aviso icone={<AlertTriangle className="size-4" />} tom="perigo">
          {t("pesquisa.pedido.falhas", { count: progresso.falhas })}
        </Aviso>
      )}
    </>
  )
}

/** Mesmo desenho do EmptyState, com um espaço para o botão da próxima ação. */
export function EstadoVazio({
  icone,
  titulo,
  texto,
  acao,
}: {
  icone: ReactNode
  titulo: string
  texto: string
  acao?: ReactNode
}) {
  return (
    <div className="surface grid place-items-center gap-3 px-6 py-16 text-center">
      <div className="grid size-12 place-items-center rounded-full border bg-accent text-brand-soft">
        {icone}
      </div>
      <h3 className="text-lg font-medium">{titulo}</h3>
      <p className="max-w-sm text-sm text-muted-foreground">{texto}</p>
      {acao}
    </div>
  )
}

/** Erro ao abrir um pedido: servidor desligado, pedido que não existe ou outro motivo. */
export function PedidoErro({
  erro,
  voltar,
}: {
  erro: unknown
  voltar: ReactNode
}) {
  const { fora, texto } = mensagemDeErro(erro)
  const naoAchou = erro instanceof ErroApi && erro.status === 404
  return (
    <div className="space-y-6">
      {voltar}
      <EmptyState
        icone={
          fora ? (
            <ServerOff className="size-5" />
          ) : (
            <SearchX className="size-5" />
          )
        }
        titulo={
          fora
            ? t("pesquisa.pedido.erroServidorFora")
            : naoAchou
              ? t("pesquisa.pedido.erroNaoEncontrado")
              : t("pesquisa.pedido.erroNaoAbriu")
        }
        texto={naoAchou ? t("pesquisa.pedido.erroNaoExiste") : texto}
      />
    </div>
  )
}

export function PedidoCarregando() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-5 w-44" />
      <Skeleton className="h-16 w-full max-w-md" />
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-20 rounded-xl" />
        ))}
      </div>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <Skeleton key={i} className="aspect-[4/6] rounded-xl" />
        ))}
      </div>
    </div>
  )
}
