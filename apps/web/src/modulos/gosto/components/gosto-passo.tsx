import { Fragment, type ReactNode } from "react"
import type { UseQueryResult } from "@tanstack/react-query"
import { Link } from "react-router"
import {
  AlertTriangle,
  KeyRound,
  LoaderCircle,
  type LucideIcon,
} from "lucide-react"
import { Aviso } from "@/components/aviso"
import { CustoCompacto } from "@/components/custo-compacto"
import { Trans } from "@/components/trans"
import { Button } from "@/components/ui/button"
import { t } from "@/lib/i18n"
import { fmtDolar } from "../lib/formato"
import {
  estimativaUsavel,
  linhasDaEstimativa,
  NOME_DA_CHAVE,
  situacaoDoPasso,
  type ChaveDoTrabalho,
} from "../lib/custo"
import type { Estimativa } from "../lib/types"

/**
 * Um passo da faixa que gasta (ler seguidores, classificar o conteúdo): o título com a quantidade, o botão, o custo à vista no cifrão e os
 * avisos que travam o clique (chave faltando, limite do dia). O botão nunca leva número. `destaque` deixa o botão como ação principal
 * da tela; só um passo de cada vez o tem.
 */
export function PassoComCusto({
  titulo,
  estimativa,
  chave,
  explicacao,
  botao,
  extras,
  erro,
}: {
  titulo: string
  estimativa: UseQueryResult<Estimativa>
  chave: ChaveDoTrabalho
  /** O que está por trás da conta, em uma ou duas frases (a janelinha do cifrão). */
  explicacao: string
  botao: {
    rotulo: string
    icone: LucideIcon
    destaque: boolean
    pendente: boolean
    aoClicar: () => void
  }
  /** Escolhas do passo (por exemplo, o escopo da leitura), na linha do custo. */
  extras?: ReactNode
  erro?: string | null
}) {
  const e = estimativaUsavel(estimativa)
  const situacao = situacaoDoPasso(e, chave)
  // O número da escolha anterior fica esmaecido enquanto o novo chega, e o botão espera: nunca se autoriza um valor que a tela não mostra.
  const calculando = estimativa.isPlaceholderData || estimativa.isFetching
  const pode = !situacao.bloqueado && !calculando && !botao.pendente
  const Icone = botao.icone

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="min-w-0 flex-1 basis-40 font-medium">{titulo}</p>
        <Button
          type="button"
          variant={botao.destaque ? "default" : "outline"}
          disabled={!pode}
          onClick={botao.aoClicar}
          title={
            e
              ? t("gosto.passo.autoriza", { valor: fmtDolar(e.totalUsd) })
              : undefined
          }
          className="gap-2 max-sm:h-11 max-sm:w-full"
        >
          {botao.pendente ? (
            <LoaderCircle className="size-4 animate-spin" aria-hidden />
          ) : (
            <Icone className="size-4" aria-hidden />
          )}
          {botao.rotulo}
        </Button>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        {e ? (
          <CustoCompacto
            totalUsd={e.totalUsd}
            linhas={linhasDaEstimativa(e)}
            explicacao={explicacao}
            hojeUsd={e.hojeUsd}
            orcamentoUsdDia={e.orcamentoUsdDia}
            desatualizado={calculando}
          />
        ) : estimativa.isError ? (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <p role="alert" className="text-xs text-destructive">
              {t("gosto.passo.erroEstimativa", {
                motivo: estimativa.error.message,
              })}
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void estimativa.refetch()}
              className="max-sm:h-11"
            >
              {t("nucleo.comum.tentarDeNovo")}
            </Button>
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">
            {t("pesquisa.comum.calculandoCusto")}
          </p>
        )}
        {extras}
      </div>
      {situacao.faltaChave && (
        <Aviso icone={<KeyRound className="size-4" />} tom="perigo">
          <Trans
            chave="pesquisa.chaves.falta"
            params={{ count: 1, um: NOME_DA_CHAVE[chave], dois: "" }}
            componentes={{
              b: <Fragment />,
              link: (
                <Link to="/config" className="underline underline-offset-4" />
              ),
            }}
          />
        </Aviso>
      )}
      {situacao.excesso > 0 && (
        <Aviso icone={<AlertTriangle className="size-4" />} tom="atencao">
          <Trans
            chave="gosto.passo.passaLimite"
            params={{ valor: fmtDolar(situacao.excesso) }}
            componentes={{
              b: <b className="font-medium" />,
              link: (
                <Link to="/custos" className="underline underline-offset-4" />
              ),
            }}
          />
        </Aviso>
      )}
      {e && situacao.semNada && !situacao.faltaChave && (
        <p className="text-xs text-muted-foreground">
          {t("gosto.passo.semNada")}
        </p>
      )}
      {erro && (
        <p role="alert" className="text-sm text-destructive">
          {erro}
        </p>
      )}
    </div>
  )
}
