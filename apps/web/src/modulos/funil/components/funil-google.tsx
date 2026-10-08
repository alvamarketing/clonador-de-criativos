import { AlertTriangle, LoaderCircle, Search } from "lucide-react"
import { CustoCompacto } from "@/components/custo-compacto"
import { Aviso } from "@/components/aviso"
import { Button } from "@/components/ui/button"
import { ErroApi } from "@/lib/api"
import { t } from "@/lib/i18n"
import { useConsultarGoogle } from "../lib/queries"
import type { FunilDetalhe } from "../lib/types"
import { useCustoDoFunil } from "./funil-gasto"

/** O custo do resumo novo que acompanha a consulta (a mesma chamada ao modelo forte). */
const USD_DO_RESUMO = 0.08

/**
 * O botão que consulta o Google (Transparency Center) para as ofertas de um funil que ficou pronto sem essa etapa, ou cuja consulta não
 * respondeu: paga só os domínios sem resposta, a até US$ 0,04 cada, e o resumo novo. O custo fica no cifrão ao lado, antes do clique.
 * Nada é coletado de novo.
 */
export function ConsultarGoogle({ detalhe }: { detalhe: FunilDetalhe }) {
  const { funil, google } = detalhe
  const consultar = useConsultarGoogle(funil.id)
  const { estimativa } = useCustoDoFunil(funil)
  if (!google || google.dominios === 0 || funil.estado !== "pronto") return null
  const total = google.custoUsd + (funil.opcoes.sintese ? USD_DO_RESUMO : 0)
  const erro =
    consultar.error instanceof ErroApi
      ? consultar.error.message
      : consultar.error
        ? t("funil.googleBloco.erro")
        : null
  return (
    <section
      className="surface flex flex-wrap items-center gap-x-4 gap-y-3 p-4"
      aria-labelledby="google-titulo"
    >
      <div className="min-w-0 flex-1 space-y-1">
        <h2 id="google-titulo" className="text-base font-medium">
          {t("funil.googleBloco.titulo")}
        </h2>
        <p className="max-w-2xl text-sm text-muted-foreground">
          {t("funil.googleBloco.texto", { count: google.dominios })}
        </p>
        {erro && (
          <Aviso
            tom="atencao"
            icone={<AlertTriangle className="size-4" aria-hidden />}
          >
            {erro}
          </Aviso>
        )}
      </div>
      <div className="flex flex-col items-end gap-1.5">
        <Button
          onClick={() => consultar.mutate()}
          disabled={consultar.isPending || !estimativa}
        >
          {consultar.isPending ? (
            <LoaderCircle className="size-4 animate-spin" aria-hidden />
          ) : (
            <Search className="size-4" aria-hidden />
          )}
          {t("funil.googleBloco.botao")}
        </Button>
        {estimativa && (
          <CustoCompacto
            totalUsd={total}
            linhas={[
              {
                rotulo: t("funil.googleBloco.linhaConsulta"),
                usd: google.custoUsd,
                detalhe: t("funil.googleBloco.linhaConsultaDetalhe", {
                  count: google.dominios,
                }),
              },
              ...(funil.opcoes.sintese
                ? [
                    {
                      rotulo: t("funil.estudo.linhaResumo"),
                      usd: USD_DO_RESUMO,
                      detalhe: t("funil.estudo.linhaResumoDetalhe"),
                    },
                  ]
                : []),
            ]}
            explicacao={t("funil.googleBloco.explicacao")}
            hojeUsd={estimativa.hojeUsd}
            orcamentoUsdDia={estimativa.orcamentoUsdDia}
          />
        )}
      </div>
    </section>
  )
}
