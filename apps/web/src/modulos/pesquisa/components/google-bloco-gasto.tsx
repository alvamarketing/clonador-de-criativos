import { Fragment, type ReactNode } from "react"
import { Link } from "react-router"
import { AlertTriangle, KeyRound, LoaderCircle, type LucideIcon } from "lucide-react"
import { Aviso } from "@/components/aviso"
import { CustoCompacto } from "@/components/custo-compacto"
import { Trans } from "@/components/trans"
import { Button } from "@/components/ui/button"
import { fmtUsd } from "@/lib/analise"
import { t } from "@/lib/i18n"
import type { EstimativaModelo } from "@/modulos/pesquisa/lib/google"

/**
 * Um passo da faixa de ação que gasta com IA, sem Apify (reler com a leitura nova, gerar o modelo de página):
 * o que vai acontecer, o custo à vista, o botão e os avisos que travam o clique. Ao clicar, a faixa troca para o andamento na hora.
 * `destaque` deixa o botão como ação principal; só um passo da faixa o tem de cada vez.
 */
export function BlocoDeGasto({
  titulo,
  estimativa,
  calculando,
  rotuloDoCusto,
  explicacao,
  autoriza,
  chaveDoLimite,
  botao,
  tambem,
  extras,
  erro,
}: {
  titulo: string
  estimativa: EstimativaModelo | undefined
  calculando: boolean
  /** A linha do detalhe do custo: o que a conta paga. */
  rotuloDoCusto: string
  explicacao: string
  autoriza: string
  /** O texto de "passa do limite do dia", com <b> e <link>. */
  chaveDoLimite: string
  botao: { rotulo: string; icone: LucideIcon; destaque: boolean; pendente: boolean; aoClicar: () => void }
  /** Outro botão ao lado do principal (por exemplo, ir para o resultado). */
  tambem?: ReactNode
  /** Avisos do passo, acima da frase de autorização. */
  extras?: ReactNode
  erro?: string | null
}) {
  const e = estimativa
  const semChave = e ? !e.chaves.openrouter : false
  const estouraDia = e ? e.hojeUsd + e.totalUsd > e.orcamentoUsdDia : false
  const pode = Boolean(e) && !calculando && (e?.paginas ?? 0) > 0 && !semChave && !estouraDia && !botao.pendente
  const Icone = botao.icone

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="min-w-0 space-y-1">
          <p className="font-medium">{titulo}</p>
          {e ? (
            <CustoCompacto
              totalUsd={e.totalUsd}
              linhas={[{ rotulo: rotuloDoCusto, usd: e.totalUsd }]}
              explicacao={explicacao}
              hojeUsd={e.hojeUsd}
              orcamentoUsdDia={e.orcamentoUsdDia}
              desatualizado={calculando}
            />
          ) : (
            <p className="text-xs text-muted-foreground">{t("pesquisa.comum.calculandoCusto")}</p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {tambem}
          <Button type="button" variant={botao.destaque ? "default" : "outline"} disabled={!pode} onClick={botao.aoClicar} className="gap-2">
            {botao.pendente ? <LoaderCircle className="size-4 animate-spin" /> : <Icone className="size-4" />}
            {botao.rotulo}
          </Button>
        </div>
      </div>
      {extras}
      <p className="text-xs leading-relaxed text-muted-foreground">{autoriza}</p>
      {semChave && (
        <Aviso icone={<KeyRound className="size-4" />} tom="perigo">
          <Trans chave="pesquisa.chaves.falta" params={{ count: 1, um: "OpenRouter", dois: "" }} componentes={{ b: <Fragment />, link: <Link to="/config" className="underline underline-offset-4" /> }} />
        </Aviso>
      )}
      {estouraDia && e && (
        <Aviso icone={<AlertTriangle className="size-4" />} tom="perigo">
          <Trans
            chave={chaveDoLimite}
            params={{ valor: fmtUsd(e.hojeUsd + e.totalUsd - e.orcamentoUsdDia) }}
            componentes={{ b: <b className="font-medium" />, link: <Link to="/custos" className="underline underline-offset-4" /> }}
          />
        </Aviso>
      )}
      {erro && (
        <p role="alert" className="text-sm text-destructive">
          {erro}
        </p>
      )}
    </div>
  )
}
