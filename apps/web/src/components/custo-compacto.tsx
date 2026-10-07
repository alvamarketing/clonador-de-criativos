import { CircleDollarSign } from "lucide-react"
import { Link } from "react-router"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { fmtUsd } from "@/lib/analise"
import { t } from "@/lib/i18n"
import { cn } from "@/lib/utils"

export interface LinhaDeCusto {
  rotulo: string
  /** Sem valor, a linha só diz o que a etapa cobre (o valor está no subtotal da fase). */
  usd?: number
  /** O que a linha cobre, em uma frase curta, escrita abaixo do rótulo (por exemplo "8 páginas: texto, links e print"). */
  detalhe?: string
}

/** Etapas que formam uma fase do custo, com o subtotal dela. Serve ao pedido que se paga em mais de uma fase. */
export interface GrupoDeCusto {
  titulo: string
  subtotalUsd: number
  linhas: LinhaDeCusto[]
}

interface Props {
  totalUsd: number
  linhas: LinhaDeCusto[]
  /** O que está por trás do cálculo, em uma ou duas frases. */
  explicacao: string
  hojeUsd: number
  orcamentoUsdDia: number
  /** O número ainda é o da conta anterior: aparece esmaecido até o novo chegar. */
  desatualizado?: boolean
  /** Etapas separadas por fase, cada uma com o subtotal. Quando vêm, aparecem no lugar de `linhas`. */
  grupos?: GrupoDeCusto[] | null
  /** Valores só informados, abaixo do total e fora da soma (por exemplo, o que um pedido em andamento já gastou). */
  extras?: LinhaDeCusto[]
  /**
   * O que ainda vai ser gasto e entra na conta do limite do dia. Sem ele vale o total, que é o caso de um pedido novo.
   * Um pedido que já gastou (e já está no gasto de hoje) passa só o que falta, para o limite não contar o mesmo valor duas vezes.
   */
  novoUsd?: number
  /** O número que aparece ao lado do rótulo, quando não é o total (por exemplo, o gasto até agora, com a estimativa dentro da janela). */
  valorUsd?: number
}

function LinhaDoDetalhe({ linha }: { linha: LinhaDeCusto }) {
  return (
    <div className="flex justify-between gap-3">
      <span className="min-w-0 text-muted-foreground">
        {linha.rotulo}
        {linha.detalhe && (
          <span className="block text-xs leading-relaxed">{linha.detalhe}</span>
        )}
      </span>
      {linha.usd !== undefined && (
        <span className="shrink-0 tabular-nums">{fmtUsd(linha.usd)}</span>
      )}
    </div>
  )
}

/** Botão de cifrão que abre o detalhe do custo: de onde vem o total e quanto do limite do dia ele usa. */
export function DetalheDoCusto({
  totalUsd,
  linhas,
  explicacao,
  hojeUsd,
  orcamentoUsdDia,
  grupos,
  extras,
  novoUsd,
}: Omit<Props, "desatualizado">) {
  const novo = novoUsd ?? totalUsd
  const pctHoje = Math.min(100, (hojeUsd / orcamentoUsdDia) * 100)
  const passaDoDia = hojeUsd + novo > orcamentoUsdDia
  const pctNovo = Math.min(100 - pctHoje, (novo / orcamentoUsdDia) * 100)
  return (
    <Dialog>
      <DialogTrigger asChild>
        <button
          type="button"
          title={t("nucleo.custo.detalhe.abrir")}
          aria-label={t("nucleo.custo.detalhe.abrir")}
          className="inline-grid size-7 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
        >
          <CircleDollarSign className="size-4" aria-hidden />
        </button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("nucleo.custo.detalhe.titulo")}</DialogTitle>
          <DialogDescription>
            {t("nucleo.custo.detalhe.descricao")}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-1.5 rounded-lg border bg-accent/40 p-3 text-sm">
          {grupos
            ? grupos.map((g, i) => (
                <div
                  key={g.titulo}
                  className={cn("space-y-1.5", i > 0 && "border-t pt-2.5")}
                >
                  <div className="flex justify-between gap-3 font-medium">
                    <span className="min-w-0">{g.titulo}</span>
                    <span className="shrink-0 tabular-nums">
                      {fmtUsd(g.subtotalUsd)}
                    </span>
                  </div>
                  {g.linhas.map((l) => (
                    <LinhaDoDetalhe key={l.rotulo} linha={l} />
                  ))}
                </div>
              ))
            : linhas.map((l) => <LinhaDoDetalhe key={l.rotulo} linha={l} />)}
          <div className="flex justify-between gap-3 border-t pt-1.5 font-medium">
            <span>{t("nucleo.custo.detalhe.estimativaTotal")}</span>
            <span className="tabular-nums">{fmtUsd(totalUsd)}</span>
          </div>
          {extras?.map((l) => (
            <LinhaDoDetalhe key={l.rotulo} linha={l} />
          ))}
        </div>
        <p className="text-xs leading-relaxed text-muted-foreground">
          {explicacao}
        </p>
        <div className="space-y-1.5">
          <p className="text-xs text-muted-foreground">
            {t("nucleo.custo.detalhe.gastoHoje", {
              gasto: fmtUsd(hojeUsd),
              limite: fmtUsd(orcamentoUsdDia),
            })}
            {passaDoDia && (
              <b className="font-medium text-foreground">
                {" "}
                {t("nucleo.custo.detalhe.passaDoLimite")}
              </b>
            )}
          </p>
          <div
            className="flex h-2 overflow-hidden rounded-full bg-accent"
            role="img"
            aria-label={t("nucleo.custo.detalhe.usoDoLimite")}
          >
            <i
              className="block h-full bg-muted-foreground/60"
              style={{ width: `${pctHoje}%` }}
            />
            <i
              className={cn(
                "block h-full",
                passaDoDia ? "bg-warn" : "bg-brand"
              )}
              style={{ width: `${passaDoDia ? 100 - pctHoje : pctNovo}%` }}
            />
          </div>
          <Link
            to="/custos"
            className="inline-block text-xs text-brand-soft underline-offset-4 hover:underline"
          >
            {t("nucleo.custo.detalhe.mudarLimite")}
          </Link>
        </div>
      </DialogContent>
    </Dialog>
  )
}

/**
 * O custo sem alarde: uma linha pequena com o total e o cifrão para ver o detalhe.
 * O valor continua à vista antes de qualquer gasto, só não ocupa a tela.
 */
export function CustoCompacto({
  desatualizado,
  rotulo,
  valorUsd,
  ...detalhe
}: Props & {
  /** O que o número é, quando não é "Custo estimado" (por exemplo, "Gasto até agora"). */
  rotulo?: string
}) {
  return (
    <div
      className={cn(
        "flex items-center gap-1 text-xs text-muted-foreground transition-opacity",
        desatualizado && "opacity-60"
      )}
      aria-busy={desatualizado}
    >
      <span>{rotulo ?? t("nucleo.custo.detalhe.custoEstimado")}</span>
      <b className="font-semibold text-foreground tabular-nums">
        {fmtUsd(valorUsd ?? detalhe.totalUsd)}
      </b>
      <DetalheDoCusto {...detalhe} />
    </div>
  )
}
