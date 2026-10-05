import { Fragment } from "react"
import { Link } from "react-router"
import { AlertTriangle, KeyRound, ScanSearch } from "lucide-react"
import { Aviso } from "@/components/aviso"
import { CustoCompacto } from "@/components/custo-compacto"
import { Trans } from "@/components/trans"
import { Button } from "@/components/ui/button"
import { fmtUsd } from "@/lib/analise"
import { t } from "@/lib/i18n"
import type { EstimativaVarredura } from "@/modulos/pesquisa/lib/google"

/**
 * A varredura na faixa de ação: quantas páginas, o custo à vista e o botão. Só o Apify entra na conta (a varredura não usa IA).
 * `destaque` deixa o botão como ação principal; fica de lado quando a pessoa já tem páginas marcadas para ler.
 */
export function BlocoVarrer({
  quantas,
  estimativa,
  calculando,
  destaque,
  aoVarrer,
}: {
  quantas: number
  estimativa: EstimativaVarredura | undefined
  calculando: boolean
  destaque: boolean
  aoVarrer: () => void
}) {
  const e = estimativa
  const semChave = e ? !e.chaves.apify : false
  const estouraDia = e ? e.hojeUsd + e.totalUsd > e.orcamentoUsdDia : false
  const podeVarrer = (e?.paginas ?? 0) > 0 && !calculando && !semChave && !estouraDia
  // Com o custo antigo na tela (a conta nova ainda não chegou), a contagem do app é a mais fresca.
  const paginas = e && !calculando ? e.paginas : quantas

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="min-w-0 space-y-1">
          <p className="font-medium">{t("pesquisa.google.varrer.titulo", { count: paginas })}</p>
          {e ? (
            <CustoCompacto
              totalUsd={e.totalUsd}
              linhas={[{ rotulo: t("pesquisa.google.ler.custoAbrir"), usd: e.coletaUsd }]}
              explicacao={t("pesquisa.google.varrer.explicacao")}
              hojeUsd={e.hojeUsd}
              orcamentoUsdDia={e.orcamentoUsdDia}
              desatualizado={calculando}
            />
          ) : (
            <p className="text-xs text-muted-foreground">{t("pesquisa.comum.calculandoCusto")}</p>
          )}
        </div>
        <Button type="button" variant={destaque ? "default" : "outline"} disabled={!podeVarrer} onClick={aoVarrer} className="gap-2">
          <ScanSearch className="size-4" />
          {t("pesquisa.google.varrer.botao")}
        </Button>
      </div>
      <p className="text-xs leading-relaxed text-muted-foreground">{t("pesquisa.google.varrer.autoriza")}</p>
      {semChave && (
        <Aviso icone={<KeyRound className="size-4" />} tom="perigo">
          <Trans chave="pesquisa.chaves.falta" params={{ count: 1, um: "Apify", dois: "" }} componentes={{ b: <Fragment />, link: <Link to="/config" className="underline underline-offset-4" /> }} />
        </Aviso>
      )}
      {estouraDia && e && (
        <Aviso icone={<AlertTriangle className="size-4" />} tom="perigo">
          <Trans
            chave="pesquisa.google.varrer.passaLimite"
            params={{ valor: fmtUsd(e.hojeUsd + e.totalUsd - e.orcamentoUsdDia) }}
            componentes={{ b: <b className="font-medium" />, link: <Link to="/custos" className="underline underline-offset-4" /> }}
          />
        </Aviso>
      )}
    </div>
  )
}
