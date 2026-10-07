import { AlertTriangle, BookOpenCheck, LoaderCircle } from "lucide-react"
import { CustoCompacto } from "@/components/custo-compacto"
import { Aviso } from "@/components/aviso"
import { Button } from "@/components/ui/button"
import { ErroApi } from "@/lib/api"
import { t } from "@/lib/i18n"
import { useEstudarAnuncios } from "../lib/queries"
import type { FunilDetalhe } from "../lib/types"
import { useCustoDoFunil } from "./funil-gasto"

/** O custo do resumo novo que acompanha o estudo (a mesma chamada ao modelo forte). */
const USD_DO_RESUMO = 0.08

/**
 * O botão que estuda os anúncios das ofertas de um funil que ficou pronto sem esse estudo: a mesma análise da página Anúncios, só nos
 * anúncios que ainda não foram lidos. O custo fica no cifrão ao lado, antes do clique; nada é coletado de novo.
 */
export function EstudarAnuncios({ detalhe }: { detalhe: FunilDetalhe }) {
  const { funil, estudo } = detalhe
  const estudar = useEstudarAnuncios(funil.id)
  const { estimativa } = useCustoDoFunil(funil)
  if (!estudo || estudo.aEstudar === 0 || funil.estado !== "pronto") return null
  const total = estudo.custoUsd + (funil.opcoes.sintese ? USD_DO_RESUMO : 0)
  const erro =
    estudar.error instanceof ErroApi
      ? estudar.error.message
      : estudar.error
        ? t("funil.estudo.erro")
        : null
  return (
    <section
      className="surface flex flex-wrap items-center gap-x-4 gap-y-3 p-4"
      aria-labelledby="estudo-titulo"
    >
      <div className="min-w-0 flex-1 space-y-1">
        <h2 id="estudo-titulo" className="text-base font-medium">
          {t("funil.estudo.titulo")}
        </h2>
        <p className="max-w-2xl text-sm text-muted-foreground">
          {t("funil.estudo.texto", { anuncios: estudo.aEstudar })}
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
          onClick={() => estudar.mutate(undefined)}
          disabled={estudar.isPending || !estimativa}
        >
          {estudar.isPending ? (
            <LoaderCircle className="size-4 animate-spin" aria-hidden />
          ) : (
            <BookOpenCheck className="size-4" aria-hidden />
          )}
          {t("funil.estudo.botao")}
        </Button>
        {estimativa && (
          <CustoCompacto
            totalUsd={total}
            linhas={[
              {
                rotulo: t("funil.estudo.linhaEstudo"),
                usd: estudo.custoUsd,
                detalhe: t("funil.estudo.linhaEstudoDetalhe", {
                  anuncios: estudo.aEstudar,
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
            explicacao={t("funil.estudo.explicacao")}
            hojeUsd={estimativa.hojeUsd}
            orcamentoUsdDia={estimativa.orcamentoUsdDia}
          />
        )}
      </div>
    </section>
  )
}
