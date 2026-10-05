import { Fragment, useEffect } from "react"
import { Link } from "react-router"
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { AlertTriangle, BookOpen, CircleCheck, KeyRound, LoaderCircle, Sparkles } from "lucide-react"
import { Aviso } from "@/components/aviso"
import { CustoCompacto } from "@/components/custo-compacto"
import { Trans } from "@/components/trans"
import { Button } from "@/components/ui/button"
import { fmtUsd } from "@/lib/analise"
import { t } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { apiGoogle } from "@/modulos/pesquisa/lib/api-google"
import { PAGINAS_POR_LEITURA_MAX, estaVarrendo, podeMarcarParaLer, type BuscaDetalhe } from "@/modulos/pesquisa/lib/google"
import { mostrarBotaoDeVarrer, paginasParaVarrer, podeOferecerVarredura } from "@/modulos/pesquisa/lib/google-varredura"
import { useAoTerminarVarredura, useEstimativaVarredura, useVarrerPaginas } from "@/modulos/pesquisa/lib/queries"
import { BlocoVarrer } from "./google-varrer"

export type AbaDaBusca = "resultado" | "paginas" | "anuncios"

/** Páginas marcadas que ainda podem ser lidas a fundo (as já lidas ou em andamento ficam fora; as varridas entram). */
export const marcadasParaLer = (d: BuscaDetalhe) => d.paginas.filter((p) => p.escolhida && podeMarcarParaLer(p))

/**
 * A faixa de ação da busca, sempre no topo: diz em que pé a busca está e qual é o próximo passo, e tem os botões de varrer e de ler.
 * Fica visível em qualquer aba, para a pessoa nunca ter de rolar a página atrás do que fazer.
 */
export function GooglePainel({ detalhe, aba, aoMudarAba }: { detalhe: BuscaDetalhe; aba: AbaDaBusca; aoMudarAba: (a: AbaDaBusca) => void }) {
  const cliente = useQueryClient()
  const id = detalhe.busca.id
  const p = detalhe.progresso
  const marcadas = marcadasParaLer(detalhe)
  const emLeitura = p.lendo > 0
  const varrendo = detalhe.paginas.filter(estaVarrendo).length
  const idle = !emLeitura && !p.gerandoSintese && varrendo === 0

  const estimativa = useQuery({
    queryKey: ["estimativa-leitura", id],
    queryFn: () => apiGoogle.estimarLeitura(id),
    enabled: idle && marcadas.length > 0,
    placeholderData: keepPreviousData,
    retry: false,
  })
  const ler = useMutation({
    mutationFn: () => apiGoogle.lerPaginas(id),
    onSuccess: () => {
      void cliente.invalidateQueries({ queryKey: ["busca-google", id] })
      void cliente.invalidateQueries({ queryKey: ["buscas-google"] })
      void cliente.invalidateQueries({ queryKey: ["estimativa-leitura", id] })
    },
  })

  // Quando a leitura aparece na lista, o pedido aceito já cumpriu o papel: sem isto, a mensagem "comecei a ler" voltaria na próxima marcação.
  const { reset: zerarLer } = ler
  useEffect(() => {
    if (emLeitura) zerarLer()
  }, [emLeitura, zerarLer])

  const varrer = useVarrerPaginas(id)
  const estimativaVarredura = useEstimativaVarredura(id, podeOferecerVarredura(detalhe))
  useAoTerminarVarredura(id, varrendo)
  const mostrarVarredura = mostrarBotaoDeVarrer(detalhe, estimativaVarredura.data)

  const e = estimativa.data
  const chavesFaltando = e ? [...(e.chaves.apify ? [] : ["Apify"]), ...(e.chaves.openrouter ? [] : ["OpenRouter"])] : []
  const estouraDia = e ? e.hojeUsd + e.totalUsd > e.orcamentoUsdDia : false
  const passaDoMaximo = marcadas.length > PAGINAS_POR_LEITURA_MAX
  const calculando = estimativa.isPlaceholderData || estimativa.isFetching
  const podeLer = Boolean(e) && !calculando && marcadas.length > 0 && !passaDoMaximo && chavesFaltando.length === 0 && !estouraDia && !ler.isPending

  // Com páginas por varrer e nenhuma varrida ainda, varrer é o próximo passo: ler a fundo continua à mão, mas sem o destaque.
  const jaVarreu = detalhe.paginas.some((x) => x.statusLeitura === "varrida")

  let corpo
  if (varrendo > 0) {
    // A varredura é uma execução só e o servidor grava as páginas no fim: não há "N de M" verdadeiro, só quantas ainda faltam.
    corpo = (
      <div className="space-y-2">
        <p className="flex items-center gap-2 font-medium">
          <LoaderCircle className="size-4 animate-spin text-brand-soft" aria-hidden />
          {t("pesquisa.google.painel.varrendo", { count: varrendo })}
        </p>
        <p className="text-xs text-muted-foreground">{t("pesquisa.google.painel.varrendoNota")}</p>
      </div>
    )
  } else if (varrer.isPending) {
    // O pedido saiu e a lista ainda não mostra as páginas varrendo: avisa na hora, para ninguém achar que o clique não pegou.
    corpo = (
      <p className="flex items-center gap-2 font-medium">
        <LoaderCircle className="size-4 animate-spin text-brand-soft" aria-hidden />
        {t("pesquisa.google.painel.comecouVarredura")}
      </p>
    )
  } else if (emLeitura) {
    // Só o que falta: "p.lidas" e "p.falhas" juntam tudo o que já foi lido ou falhou na busca (inclusive a varredura e lotes antigos), então "N de M" seria uma razão errada.
    corpo = (
      <div className="space-y-2">
        <p className="flex items-center gap-2 font-medium">
          <LoaderCircle className="size-4 animate-spin text-brand-soft" aria-hidden />
          {t("pesquisa.google.painel.lendo", { count: p.lendo })}
        </p>
        <p className="text-xs text-muted-foreground">{t("pesquisa.google.painel.lendoNota")}</p>
      </div>
    )
  } else if (p.gerandoSintese) {
    corpo = (
      <p className="flex items-center gap-2 font-medium">
        <LoaderCircle className="size-4 animate-spin text-brand-soft" aria-hidden />
        {t("pesquisa.google.painel.escrevendo", { count: p.lidas })}
      </p>
    )
  } else if (ler.isSuccess && marcadas.length > 0) {
    // O pedido foi aceito e a lista ainda não atualizou: avisa na hora, para ninguém achar que travou.
    corpo = (
      <p className="flex items-center gap-2 font-medium">
        <LoaderCircle className="size-4 animate-spin text-brand-soft" aria-hidden />
        {t("pesquisa.google.painel.comecou")}
      </p>
    )
  } else if (marcadas.length > 0) {
    corpo = (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <div className="min-w-0 space-y-1">
            <p className="font-medium">{t("pesquisa.google.painel.marcadas", { count: marcadas.length })}</p>
            {e ? (
              <CustoCompacto
                totalUsd={e.totalUsd}
                linhas={[
                  { rotulo: t("pesquisa.google.ler.custoAbrir"), usd: e.coletaUsd },
                  { rotulo: t("pesquisa.google.ler.custoDescrever"), usd: e.leituraUsd },
                  ...(e.sinteseUsd > 0 ? [{ rotulo: t("pesquisa.google.ler.custoSintese"), usd: e.sinteseUsd }] : []),
                ]}
                explicacao={t("pesquisa.google.ler.explicacao")}
                hojeUsd={e.hojeUsd}
                orcamentoUsdDia={e.orcamentoUsdDia}
                desatualizado={calculando}
              />
            ) : (
              <p className="text-xs text-muted-foreground">{t("pesquisa.comum.calculandoCusto")}</p>
            )}
          </div>
          <Button type="button" variant={mostrarVarredura && !jaVarreu ? "outline" : "default"} disabled={!podeLer} onClick={() => ler.mutate()} className="gap-2">
            {ler.isPending ? <LoaderCircle className="size-4 animate-spin" /> : <BookOpen className="size-4" />}
            {t("pesquisa.google.painel.ler", { count: marcadas.length })}
          </Button>
        </div>
        <p className="text-xs leading-relaxed text-muted-foreground">{t("pesquisa.google.ler.autoriza")}</p>
        {chavesFaltando.length > 0 && (
          <Aviso icone={<KeyRound className="size-4" />} tom="perigo">
            <Trans
              chave="pesquisa.chaves.falta"
              params={{ count: chavesFaltando.length, um: chavesFaltando[0] ?? "", dois: chavesFaltando[1] ?? "" }}
              componentes={{ b: <Fragment />, link: <Link to="/config" className="underline underline-offset-4" /> }}
            />
          </Aviso>
        )}
        {passaDoMaximo && (
          <Aviso icone={<AlertTriangle className="size-4" />} tom="atencao">
            {t("pesquisa.google.ler.passaDoMaximo", { max: PAGINAS_POR_LEITURA_MAX })}
          </Aviso>
        )}
        {estouraDia && e && (
          <Aviso icone={<AlertTriangle className="size-4" />} tom="perigo">
            <Trans
              chave="pesquisa.google.passaLimite"
              params={{ valor: fmtUsd(e.hojeUsd + e.totalUsd - e.orcamentoUsdDia) }}
              componentes={{ b: <b className="font-medium" />, link: <Link to="/custos" className="underline underline-offset-4" /> }}
            />
          </Aviso>
        )}
        {ler.error && (
          <p role="alert" className="text-sm text-destructive">
            {ler.error.message}
          </p>
        )}
      </div>
    )
  } else if (detalhe.busca.sintese || p.lidas > 0) {
    corpo = (
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="min-w-0 space-y-0.5">
          <p className="flex items-center gap-2 font-medium">
            <CircleCheck className="size-4 text-ok" aria-hidden />
            {t("pesquisa.google.painel.pronto", { count: p.lidas })}
          </p>
          <p className="text-xs text-muted-foreground">{t("pesquisa.google.painel.maisPaginas")}</p>
        </div>
        {aba !== "resultado" && (
          <Button type="button" onClick={() => aoMudarAba("resultado")} className="gap-2">
            <Sparkles className="size-4" />
            {t("pesquisa.google.painel.verResultado")}
          </Button>
        )}
      </div>
    )
  } else {
    corpo = (
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <p className="min-w-0 text-sm text-muted-foreground">{t("pesquisa.google.painel.marqueAlgumas")}</p>
        {aba !== "paginas" && (
          <Button type="button" variant="outline" onClick={() => aoMudarAba("paginas")}>
            {t("pesquisa.google.painel.irParaPaginas")}
          </Button>
        )}
      </div>
    )
  }

  // Com algo por varrer, a varredura vem primeiro (é a mira); o que a faixa já mostrava fica logo abaixo.
  const lerPedido = ler.isPending || (ler.isSuccess && marcadas.length > 0)
  const comVarredura = mostrarVarredura && idle && !varrer.isPending && !lerPedido
  if (comVarredura) {
    corpo = (
      <div className="space-y-3">
        <BlocoVarrer
          quantas={paginasParaVarrer(detalhe.paginas).length}
          estimativa={estimativaVarredura.data}
          calculando={estimativaVarredura.isPlaceholderData || estimativaVarredura.isFetching}
          destaque={!jaVarreu}
          aoVarrer={() => varrer.mutate()}
        />
        {varrer.error && (
          <p role="alert" className="text-sm text-destructive">
            {varrer.error.message}
          </p>
        )}
        <div className="space-y-3 border-t pt-3">{corpo}</div>
      </div>
    )
  }

  // Com os dois passos a faixa fica alta: no celular ela acompanha a rolagem só quando é curta.
  return <div className={cn("surface top-2 z-20 space-y-3 p-4 shadow-sm backdrop-blur-sm sm:sticky sm:p-5", !comVarredura && "sticky")}>{corpo}</div>
}
