import type { UseQueryResult } from "@tanstack/react-query"
import { Info, KeyRound, TriangleAlert } from "lucide-react"
import { Link } from "react-router"
import { Aviso } from "@/components/aviso"
import { CustoCompacto } from "@/components/custo-compacto"
import { ErroDeCarga } from "@/components/erro-de-carga"
import { Trans } from "@/components/trans"
import { Skeleton } from "@/components/ui/skeleton"
import { fmtUsd } from "@/lib/analise"
import { t } from "@/lib/i18n"
import {
  gruposDoCusto,
  linhasDoCusto,
  modoComFases,
  situacaoDoFunil,
} from "../lib/estimativa"
import type { EstimativaDoFunil, OpcoesDoFunil } from "../lib/types"

/**
 * O custo do funil, sempre à vista antes do clique, no jeito do app todo: o total pequeno e o cifrão, que abre a janela com uma linha por
 * etapa e o gasto de hoje. Nos modos Pessoa e Anúncios a janela separa a Fase 1 (anúncios, antes da escolha) da Fase 2 (depois dela), cada
 * uma com o subtotal. Aqui ficam também os avisos que travam o pedido (chave faltando, limite do dia) ou só informam (os que o servidor
 * manda no modo Google, como o do Jev que não está configurado: a tela não cria aviso próprio sobre isso). Nos modos com fases o clique
 * autoriza só a Fase 1: é ela que trava o pedido pelo limite do dia, e a Fase 2 vira uma nota curta, sem valor solto (os valores estão no
 * cifrão).
 */
export function NovoFunilCusto({
  consulta,
  opcoes,
  avisoNoTopo = false,
}: {
  consulta: UseQueryResult<EstimativaDoFunil>
  opcoes: Pick<OpcoesDoFunil, "lerPaginas" | "sintese" | "modo">
  /** A página já avisou, no topo, que há um funil andando: o aviso do servidor sobre isso não se repete aqui. */
  avisoNoTopo?: boolean
}) {
  if (consulta.isError)
    return (
      <ErroDeCarga
        erro={consulta.error}
        aoTentar={() => void consulta.refetch()}
      />
    )
  const e = consulta.data
  if (!e) return <Skeleton className="h-28 w-full rounded-xl" />

  const { faltam, excesso, fase2PassaLimite } = situacaoDoFunil(e, opcoes)
  const temAvisoProprio = faltam.length > 0 || excesso > 0 || avisoNoTopo
  // O número da escolha anterior fica esmaecido enquanto o novo chega, para a conta não piscar.
  const desatualizado = consulta.isPlaceholderData
  const porFases = modoComFases(opcoes.modo)
  const grupos = gruposDoCusto(e)
  // Nos modos com fases os avisos do servidor repetem os da tela (chave, outro funil, Fase 1 e Fase 2), alguns com valores soltos: não entram.
  const mostraAvisosDoServidor = !porFases && !temAvisoProprio

  return (
    <div className="space-y-3">
      <CustoCompacto
        totalUsd={e.totalUsd}
        linhas={linhasDoCusto(e)}
        grupos={grupos?.map((g) => ({
          titulo: t(`funil.custo.fase${g.fase}`),
          subtotalUsd: g.subtotalUsd,
          linhas: g.linhas,
        }))}
        explicacao={
          opcoes.modo === "pessoa"
            ? t("funil.custo.explicacaoPessoa")
            : opcoes.modo === "anuncios"
              ? t("funil.custo.explicacaoAnuncios")
              : t("funil.custo.explicacao")
        }
        hojeUsd={e.hojeUsd}
        orcamentoUsdDia={e.orcamentoUsdDia}
        novoUsd={porFases ? (e.fase1Usd ?? undefined) : undefined}
        desatualizado={desatualizado}
      />

      {faltam.length > 0 && (
        <Aviso tom="perigo" icone={<KeyRound className="size-4" />}>
          <Trans
            chave="pesquisa.chaves.falta"
            params={{
              count: faltam.length,
              um: faltam[0] ?? "",
              dois: faltam[1] ?? "",
            }}
            componentes={{
              b: <b className="font-medium" />,
              link: (
                <Link to="/config" className="underline underline-offset-4" />
              ),
            }}
          />
        </Aviso>
      )}
      {excesso > 0 && (
        <Aviso tom="atencao" icone={<TriangleAlert className="size-4" />}>
          <Trans
            chave={
              porFases
                ? "funil.custo.passaLimiteAnuncios"
                : "funil.custo.passaLimite"
            }
            params={porFases ? undefined : { valor: fmtUsd(excesso) }}
            componentes={{
              b: <b className="font-medium" />,
              link: (
                <Link to="/custos" className="underline underline-offset-4" />
              ),
            }}
          />
        </Aviso>
      )}
      {fase2PassaLimite && (
        <Aviso icone={<Info className="size-4" />}>
          <Trans
            chave="funil.custo.fase2PodePassar"
            componentes={{
              link: (
                <Link to="/custos" className="underline underline-offset-4" />
              ),
            }}
          />
        </Aviso>
      )}
      {/* Os avisos do servidor repetem os de cima (chave, limite do dia), que aqui têm link: só aparecem quando a tela não tem texto próprio. */}
      {mostraAvisosDoServidor &&
        e.avisos.map((aviso, i) => (
          <Aviso key={i} icone={<Info className="size-4" />}>
            {aviso}
          </Aviso>
        ))}
    </div>
  )
}
