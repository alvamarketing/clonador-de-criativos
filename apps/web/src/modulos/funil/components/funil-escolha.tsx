import { useState, type MouseEvent } from "react"
import { Link } from "react-router"
import {
  ExternalLink,
  KeyRound,
  ListChecks,
  LoaderCircle,
  Square,
  TriangleAlert,
} from "lucide-react"
import { Aviso } from "@/components/aviso"
import { CustoCompacto } from "@/components/custo-compacto"
import { ErroDeCarga } from "@/components/erro-de-carga"
import { Trans } from "@/components/trans"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { t } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { urlSegura } from "@/modulos/pesquisa/lib/google"
import {
  DIAS_DO_SUSTENTADO,
  urlDaBibliotecaDoAnunciante,
} from "../lib/anunciante"
import {
  alternarMarca,
  cliqueAlternaCartao,
  continuarLigado,
  idsParaConfirmar,
  limiteDaEscolha,
  marcadosIniciais,
  quantosMarcados,
  situacaoDaEscolha,
  situacaoDaFase2,
} from "../lib/escolha"
import { custoDaEscolha, situacaoDoFunil } from "../lib/estimativa"
import { parametrosDoFunil } from "../lib/novo"
import {
  useCancelarFunil,
  useConfirmarFunil,
  useFase2DoFunil,
} from "../lib/queries"
import type { CandidatoDoFunil, FunilDetalhe } from "../lib/types"
import {
  EntradaDoAnunciante,
  MetricasDoAnuncianteBloco,
} from "./funil-anunciante"
import { useCustoDoFunil } from "./funil-gasto"

/**
 * Um candidato do ranking. A caixa de marcar é a única parte que o teclado alcança, e tem alvo de toque de 44 px; o clique em qualquer
 * outro ponto do cartão (fora do nome, que é link) também marca ou desmarca, para o toque no celular não depender de acertar a caixa.
 */
function CartaoDoCandidato({
  candidato,
  marcado,
  aoAlternar,
  desabilitado,
}: {
  candidato: CandidatoDoFunil
  marcado: boolean
  aoAlternar: () => void
  desabilitado: boolean
}) {
  const idNome = `candidato-${candidato.id}-nome`
  const paginaNoFacebook = urlSegura(candidato.pageUrl)
  // O nome leva aos anúncios dele na Biblioteca de Anúncios (é o que a pessoa quer ver); a página do Facebook fica num link à parte.
  const link =
    urlDaBibliotecaDoAnunciante(candidato.anuncianteId) ?? paginaNoFacebook

  function cliqueNoCartao(ev: MouseEvent<HTMLLIElement>) {
    const alvo = ev.target instanceof Element ? ev.target : null
    if (
      cliqueAlternaCartao({
        sobreInterativo: alvo?.closest("a, button, input, label") != null,
        haTextoSelecionado: (window.getSelection()?.toString() ?? "") !== "",
        desabilitado,
      })
    )
      aoAlternar()
  }

  return (
    <li
      onClick={cliqueNoCartao}
      className={cn(
        "surface space-y-4 p-4 transition-colors sm:p-5",
        !desabilitado && "cursor-pointer",
        marcado && "border-brand-soft/60 bg-brand/5"
      )}
    >
      <div className="flex items-start gap-3">
        {/* A margem negativa devolve ao desenho o espaço do alvo de 44 px: a caixa continua onde estava. */}
        <label className="-m-3 grid size-11 shrink-0 cursor-pointer place-items-center">
          <input
            type="checkbox"
            checked={marcado}
            onChange={aoAlternar}
            disabled={desabilitado}
            aria-labelledby={idNome}
            className="size-5 cursor-pointer accent-[var(--brand)]"
          />
        </label>
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span
              title={t("funil.escolha.posicaoDica")}
              className="rounded-full border bg-accent px-2 py-0.5 text-xs font-medium text-brand-soft tabular-nums"
            >
              #{candidato.posicao}
            </span>
            <h3
              id={idNome}
              className="max-w-full min-w-0 text-base font-medium"
            >
              {link ? (
                <a
                  href={link}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={t("funil.anunciante.verAnuncios")}
                  className="inline-flex max-w-full min-w-0 items-center gap-1 underline-offset-4 hover:underline"
                >
                  <span className="min-w-0 [overflow-wrap:anywhere]">
                    {candidato.nome}
                  </span>
                  <ExternalLink
                    className="size-3.5 shrink-0 text-muted-foreground"
                    aria-hidden
                  />
                </a>
              ) : (
                <span className="[overflow-wrap:anywhere]">
                  {candidato.nome}
                </span>
              )}
            </h3>
            {paginaNoFacebook && link !== paginaNoFacebook && (
              <a
                href={paginaNoFacebook}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground"
              >
                {t("funil.anunciante.paginaFacebook")}
              </a>
            )}
          </div>
        </div>
      </div>
      <MetricasDoAnuncianteBloco metricas={candidato.metricas} />
      <EntradaDoAnunciante entrada={candidato.entrada} />
    </li>
  )
}

/**
 * A pausa do modo Anúncios: o ranking dos anunciantes, um cartão por candidato, e a pessoa marca quem entra no mapa. Já vêm marcados os
 * primeiros do ranking (até o número de concorrentes pedido). A cada mudança na marcação o servidor calcula o custo da Fase 2 para quem
 * está marcado, e o Continuar só liga quando esse custo dos marcados de agora está à vista: ninguém autoriza o segundo gasto sem ver
 * quanto é. Continuar leva os marcados e começa a Fase 2; Cancelar encerra o funil. O custo fica no cifrão. O servidor recusa o que não
 * cabe (409 e 400), e a mensagem dele aparece escrita.
 */
export function FunilEscolha({ detalhe }: { detalhe: FunilDetalhe }) {
  const { funil, candidatos, descartados } = detalhe
  const limite = limiteDaEscolha(funil.opcoes)
  const [marcados, setMarcados] = useState(() => marcadosIniciais(candidatos))
  const confirmar = useConfirmarFunil(funil.id)
  const cancelar = useCancelarFunil(funil.id)
  const { estimativa } = useCustoDoFunil(funil)

  const n = quantosMarcados(candidatos, marcados)
  const situacao = situacaoDaEscolha(n, limite)
  const idsMarcados = idsParaConfirmar(candidatos, marcados)
  const { consulta, chaveAtual, chaveConsultada } = useFase2DoFunil(
    funil.id,
    idsMarcados,
    limite
  )
  const fase2 = situacaoDaFase2({
    marcacaoValida: situacao.pode,
    chaveAtual,
    chaveConsultada,
    consulta: {
      temDados: consulta.data !== undefined,
      ehAntiga: consulta.isPlaceholderData,
      erro: consulta.isError,
    },
  })
  // O último valor que chegou fica à vista (esmaecido) enquanto o dos marcados de agora é calculado.
  const custo = consulta.data
    ? custoDaEscolha(estimativa, funil, consulta.data)
    : null
  const ocupado = confirmar.isPending || cancelar.isPending
  const erro = confirmar.error ?? cancelar.error
  const chaves = estimativa
    ? situacaoDoFunil(estimativa, parametrosDoFunil(funil.opcoes))
    : null

  return (
    <section aria-labelledby="funil-escolha-titulo" className="space-y-5">
      <div className="space-y-2">
        <h2
          id="funil-escolha-titulo"
          className="flex items-center gap-2 text-xl font-semibold tracking-tight"
        >
          <ListChecks className="size-5 text-brand-soft" aria-hidden />
          {t("funil.escolha.titulo")}
        </h2>
        <p className="max-w-2xl text-sm leading-relaxed">
          {t("funil.escolha.ranking")}
        </p>
        <p className="max-w-2xl text-xs leading-relaxed text-muted-foreground">
          {t("funil.escolha.legenda", { dias: DIAS_DO_SUSTENTADO })}
        </p>
        <p className="text-xs text-muted-foreground tabular-nums">
          {t("funil.escolha.total", { count: candidatos.length })}
          {descartados > 0 && (
            <> {t("funil.escolha.descartados", { count: descartados })}</>
          )}
        </p>
      </div>

      {candidatos.length === 0 ? (
        <p className="surface px-4 py-6 text-center text-sm text-muted-foreground">
          {t("funil.escolha.vazia")}
        </p>
      ) : (
        <ul className="grid gap-4 lg:grid-cols-2">
          {candidatos.map((c) => (
            <CartaoDoCandidato
              key={c.id}
              candidato={c}
              marcado={marcados.has(c.id)}
              aoAlternar={() => {
                confirmar.reset()
                setMarcados((atual) => alternarMarca(atual, c.id))
              }}
              desabilitado={ocupado}
            />
          ))}
        </ul>
      )}

      {chaves && chaves.faltam.length > 0 && (
        <Aviso tom="perigo" icone={<KeyRound className="size-4" />}>
          <Trans
            chave="pesquisa.chaves.falta"
            params={{
              count: chaves.faltam.length,
              um: chaves.faltam[0] ?? "",
              dois: chaves.faltam[1] ?? "",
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

      {/* A faixa de ação fica à vista enquanto a lista rola: o botão não some no fim de 20 cartões. */}
      <div className="sticky bottom-3 z-10 space-y-3 rounded-xl border bg-card p-3 shadow-lg sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
          <div className="min-w-0 space-y-1">
            <p
              role="status"
              className={cn(
                "text-sm font-medium tabular-nums",
                situacao.motivo === "acima" && "text-destructive"
              )}
            >
              {situacao.motivo === "acima"
                ? t("funil.escolha.acima", {
                    limite,
                    sobra: situacao.marcados - limite,
                  })
                : situacao.motivo === "nenhum"
                  ? t("funil.escolha.nenhum")
                  : t("funil.escolha.contagem", {
                      marcados: situacao.marcados,
                      limite,
                    })}
            </p>
            {fase2 !== "erro" &&
              (custo ? (
                <CustoCompacto
                  rotulo={t("funil.escolha.fase2Estimada")}
                  valorUsd={custo.fase2Usd}
                  totalUsd={custo.totalUsd}
                  linhas={custo.linhas}
                  grupos={custo.grupos?.map((g) => ({
                    titulo: t(`funil.custo.fase${g.fase}`),
                    subtotalUsd: g.subtotalUsd,
                    linhas: g.linhas,
                  }))}
                  extras={[
                    {
                      rotulo: t("funil.custo.gastoAteAgora"),
                      usd: custo.gastoUsd,
                    },
                  ]}
                  explicacao={t("funil.escolha.custoExplicacao")}
                  hojeUsd={custo.hojeUsd}
                  orcamentoUsdDia={custo.orcamentoUsdDia}
                  novoUsd={custo.fase2Usd}
                  desatualizado={fase2 !== "pronta"}
                />
              ) : fase2 === "ociosa" ? null : (
                <Skeleton className="h-4 w-44 rounded-md" />
              ))}
            {fase2 === "calculando" && (
              <p role="status" className="text-xs text-muted-foreground">
                {t("funil.escolha.calculando")}
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={ocupado}
              onClick={() => {
                confirmar.reset()
                cancelar.mutate()
              }}
              title={t("funil.acao.cancelarDica")}
              className="gap-2"
            >
              {cancelar.isPending ? (
                <LoaderCircle className="size-4 animate-spin" aria-hidden />
              ) : (
                <Square className="size-4" aria-hidden />
              )}
              {cancelar.isPending
                ? t("funil.acao.cancelando")
                : t("funil.acao.cancelar")}
            </Button>
            <Button
              type="button"
              disabled={ocupado || !continuarLigado(situacao, fase2)}
              onClick={() => {
                cancelar.reset()
                confirmar.mutate(idsMarcados)
              }}
              className="gap-2"
            >
              {confirmar.isPending && (
                <LoaderCircle className="size-4 animate-spin" aria-hidden />
              )}
              {confirmar.isPending
                ? t("funil.acao.continuando")
                : t("funil.escolha.continuar", { n: situacao.marcados })}
            </Button>
          </div>
        </div>
        {fase2 === "erro" && consulta.error && (
          <ErroDeCarga
            erro={consulta.error}
            aoTentar={() => void consulta.refetch()}
          />
        )}
        {fase2 === "pronta" && custo?.passaLimite && (
          <p role="status" className="flex items-start gap-2 text-sm">
            <TriangleAlert
              className="mt-0.5 size-4 shrink-0 text-warn"
              aria-hidden
            />
            <span>
              <Trans
                chave="funil.escolha.passaLimite"
                componentes={{
                  b: <b className="font-medium" />,
                  link: (
                    <Link
                      to="/custos"
                      className="underline underline-offset-4"
                    />
                  ),
                }}
              />
            </span>
          </p>
        )}
        {erro && (
          <p role="alert" className="text-sm text-destructive">
            {erro.message}
          </p>
        )}
      </div>
    </section>
  )
}
