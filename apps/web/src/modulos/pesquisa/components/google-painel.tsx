import { Fragment, useEffect, type ReactNode } from "react"
import { Link } from "react-router"
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { AlertTriangle, BookOpen, BookOpenCheck, CircleCheck, KeyRound, LayoutList, LoaderCircle, Sparkles } from "lucide-react"
import { Aviso } from "@/components/aviso"
import { CustoCompacto } from "@/components/custo-compacto"
import { Trans } from "@/components/trans"
import { Button } from "@/components/ui/button"
import { fmtData, fmtUsd } from "@/lib/analise"
import { t } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { apiGoogle } from "@/modulos/pesquisa/lib/api-google"
import { PAGINAS_POR_LEITURA_MAX, estaVarrendo, podeMarcarParaLer, type BuscaDetalhe } from "@/modulos/pesquisa/lib/google"
import { PAGINAS_MINIMAS_PARA_MODELO, acoesDoPainel, paginasNaLeituraAntiga } from "@/modulos/pesquisa/lib/google-modelo"
import { paginasParaVarrer, podeOferecerVarredura } from "@/modulos/pesquisa/lib/google-varredura"
import { useAoTerminar, useEstimativaModelo, useEstimativaReleitura, useEstimativaVarredura, useGerarModelo, useReler, useVarrerPaginas } from "@/modulos/pesquisa/lib/queries"
import { BlocoDeGasto } from "./google-bloco-gasto"
import { BlocoVarrer } from "./google-varrer"

export type AbaDaBusca = "resultado" | "paginas" | "anuncios" | "modelo"

/** Páginas marcadas que ainda podem ser lidas a fundo (as já lidas ou em andamento ficam fora; as varridas entram). */
export const marcadasParaLer = (d: BuscaDetalhe) => d.paginas.filter((p) => p.escolhida && podeMarcarParaLer(p))

/**
 * A faixa de ação da busca, sempre no topo: diz em que pé a busca está e qual é o próximo passo, e tem os botões de varrer, ler, reler e gerar o modelo.
 * Um passo principal de cada vez, na ordem natural: varrer, ler, reler com a leitura nova, gerar o modelo de página.
 * Fica visível em qualquer aba, para a pessoa nunca ter de rolar a página atrás do que fazer.
 */
export function GooglePainel({ detalhe, aba, aoMudarAba }: { detalhe: BuscaDetalhe; aba: AbaDaBusca; aoMudarAba: (a: AbaDaBusca) => void }) {
  const cliente = useQueryClient()
  const id = detalhe.busca.id
  const p = detalhe.progresso
  const marcadas = marcadasParaLer(detalhe)
  const modelo = detalhe.modelo ?? null
  const modeloStatus = detalhe.busca.modeloStatus
  const gerandoModelo = modeloStatus === "gerando"
  const emLeitura = p.lendo > 0
  const varrendo = detalhe.paginas.filter(estaVarrendo).length
  const idle = !emLeitura && !p.gerandoSintese && varrendo === 0 && !gerandoModelo
  const antigas = paginasNaLeituraAntiga(detalhe.paginas).length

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
  const reler = useReler(id)
  const estimativaReleitura = useEstimativaReleitura(id, idle && antigas > 0)
  const gerar = useGerarModelo(id)
  const estimativaModelo = useEstimativaModelo(id, idle && p.lidas >= PAGINAS_MINIMAS_PARA_MODELO)
  useAoTerminar(id, varrendo)
  useAoTerminar(id, p.lendo)
  useAoTerminar(id, gerandoModelo ? 1 : 0)

  const acoes = acoesDoPainel({
    paginas: detalhe.paginas,
    progresso: p,
    modeloStatus,
    temModelo: modelo !== null,
    marcadas: marcadas.length,
    estimativaVarredura: estimativaVarredura.data,
    estimativaReleitura: estimativaReleitura.data,
  })

  const e = estimativa.data
  const chavesFaltando = e ? [...(e.chaves.apify ? [] : ["Apify"]), ...(e.chaves.openrouter ? [] : ["OpenRouter"])] : []
  const estouraDia = e ? e.hojeUsd + e.totalUsd > e.orcamentoUsdDia : false
  const passaDoMaximo = marcadas.length > PAGINAS_POR_LEITURA_MAX
  const calculando = estimativa.isPlaceholderData || estimativa.isFetching
  const podeLer = Boolean(e) && !calculando && marcadas.length > 0 && !passaDoMaximo && chavesFaltando.length === 0 && !estouraDia && !ler.isPending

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
    // A mesma faixa serve à releitura com a leitura nova: as páginas ficam "lendo" do mesmo jeito.
    corpo = (
      <div className="space-y-2">
        <p className="flex items-center gap-2 font-medium">
          <LoaderCircle className="size-4 animate-spin text-brand-soft" aria-hidden />
          {t("pesquisa.google.painel.lendo", { count: p.lendo })}
        </p>
        <p className="text-xs text-muted-foreground">{t("pesquisa.google.painel.lendoNota")}</p>
      </div>
    )
  } else if (reler.isPending) {
    // O pedido saiu e a lista ainda não mostra as páginas lendo: avisa na hora.
    corpo = (
      <p className="flex items-center gap-2 font-medium">
        <LoaderCircle className="size-4 animate-spin text-brand-soft" aria-hidden />
        {t("pesquisa.google.painel.comecouRelitura")}
      </p>
    )
  } else if (p.gerandoSintese) {
    corpo = (
      <p className="flex items-center gap-2 font-medium">
        <LoaderCircle className="size-4 animate-spin text-brand-soft" aria-hidden />
        {t("pesquisa.google.painel.escrevendo", { count: p.lidas })}
      </p>
    )
  } else if (gerandoModelo || gerar.isPending) {
    // Vale também entre o clique e a lista atualizada: o botão some na hora e o andamento aparece.
    corpo = (
      <div className="space-y-2">
        <p className="flex items-center gap-2 font-medium">
          <LoaderCircle className="size-4 animate-spin text-brand-soft" aria-hidden />
          {t("pesquisa.google.painel.gerandoModelo")}
        </p>
        <p className="text-xs text-muted-foreground">{t("pesquisa.google.painel.gerandoModeloNota")}</p>
      </div>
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
          <Button type="button" variant={acoes.principal === "ler" ? "default" : "outline"} disabled={!podeLer} onClick={() => ler.mutate()} className="gap-2">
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
          // Com um passo de gasto pedindo a vez (reler, gerar o modelo), ir para o resultado fica de lado: um destaque só na faixa.
          <Button type="button" variant={acoes.principal ? "outline" : "default"} onClick={() => aoMudarAba("resultado")} className="gap-2">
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

  // Cada passo é um bloco, na ordem natural: varrer, o estado do trabalho (andamento, ler ou pronto), reler e gerar o modelo.
  const lerPedido = ler.isPending || (ler.isSuccess && marcadas.length > 0)
  const algoPedido = lerPedido || varrer.isPending || reler.isPending || gerar.isPending
  const blocos: { chave: string; conteudo: ReactNode }[] = []

  if (acoes.varrer && idle && !algoPedido) {
    // Com algo por varrer, a varredura vem primeiro (é a mira); o que a faixa já mostrava fica logo abaixo.
    blocos.push({
      chave: "varrer",
      conteudo: (
        <div className="space-y-3">
          <BlocoVarrer
            quantas={paginasParaVarrer(detalhe.paginas).length}
            estimativa={estimativaVarredura.data}
            calculando={estimativaVarredura.isPlaceholderData || estimativaVarredura.isFetching}
            destaque={acoes.principal === "varrer"}
            aoVarrer={() => varrer.mutate()}
          />
          {varrer.error && (
            <p role="alert" className="text-sm text-destructive">
              {varrer.error.message}
            </p>
          )}
        </div>
      ),
    })
  }
  blocos.push({ chave: "corpo", conteudo: corpo })

  if (idle && !algoPedido && acoes.reler) {
    const er = estimativaReleitura.data
    const calculandoReler = estimativaReleitura.isPlaceholderData || estimativaReleitura.isFetching
    blocos.push({
      chave: "reler",
      conteudo: (
        <BlocoDeGasto
          titulo={t("pesquisa.google.reler.titulo", { count: er && !calculandoReler ? er.paginas : antigas })}
          estimativa={er}
          calculando={calculandoReler}
          rotuloDoCusto={t("pesquisa.google.reler.custoLinha")}
          explicacao={t("pesquisa.google.reler.explicacao")}
          autoriza={t("pesquisa.google.reler.autoriza")}
          chaveDoLimite="pesquisa.google.reler.passaLimite"
          botao={{ rotulo: t("pesquisa.google.reler.botao"), icone: BookOpenCheck, destaque: acoes.principal === "reler", pendente: reler.isPending, aoClicar: () => reler.mutate() }}
          erro={reler.error?.message}
        />
      ),
    })
  }

  if (idle && !algoPedido && acoes.gerarModelo) {
    const em = estimativaModelo.data
    const calculandoModelo = estimativaModelo.isPlaceholderData || estimativaModelo.isFetching
    blocos.push({
      chave: "modelo",
      conteudo: (
        <BlocoDeGasto
          titulo={
            modelo ? t("pesquisa.google.modelo.painel.pronto", { data: fmtData(modelo.geradaEm) }) : t("pesquisa.google.modelo.painel.titulo", { count: em && !calculandoModelo ? em.paginas : p.lidas })
          }
          estimativa={em}
          calculando={calculandoModelo}
          rotuloDoCusto={t("pesquisa.google.modelo.painel.custoLinha")}
          explicacao={t("pesquisa.google.modelo.painel.explicacao")}
          autoriza={t("pesquisa.google.modelo.painel.autoriza")}
          chaveDoLimite="pesquisa.google.modelo.painel.passaLimite"
          botao={{
            rotulo: modelo ? t("pesquisa.google.modelo.painel.botaoDeNovo") : t("pesquisa.google.modelo.painel.botao"),
            icone: LayoutList,
            destaque: acoes.principal === "modelo",
            pendente: gerar.isPending,
            aoClicar: () => gerar.mutate(),
          }}
          tambem={
            modelo && aba !== "modelo" ? (
              <Button type="button" variant="outline" onClick={() => aoMudarAba("modelo")}>
                {t("pesquisa.google.modelo.painel.verModelo")}
              </Button>
            ) : undefined
          }
          extras={
            <>
              {modeloStatus === "falhou" && (
                <p role="alert" className="text-sm text-destructive">
                  {t("pesquisa.google.modelo.painel.falhou", { motivo: detalhe.busca.modeloErro ?? t("pesquisa.google.sintese.falhouSemMotivo") })}
                </p>
              )}
              {modelo && (
                <p className="flex items-start gap-1.5 text-xs leading-relaxed text-foreground">
                  <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-warn" aria-hidden />
                  {t("pesquisa.google.modelo.painel.autorizaDeNovo")}
                </p>
              )}
            </>
          }
          erro={gerar.error?.message}
        />
      ),
    })
  }

  // Com mais de um passo a faixa fica alta: acompanha a rolagem só quando é curta. Um bloco gruda sempre; varrer mais o estado, só nas telas maiores;
  // com passo de IA (reler, gerar o modelo) ela fica solta, para não tomar a tela de quem está lendo o resultado ou o modelo.
  const comPassoDeIA = blocos.some((b) => b.chave === "reler" || b.chave === "modelo")
  return (
    <div className={cn("surface top-2 z-20 space-y-3 p-4 shadow-sm backdrop-blur-sm sm:p-5", blocos.length === 1 ? "sticky" : blocos.length === 2 && !comPassoDeIA && "sm:sticky")}>
      {blocos.map((b, i) => (
        <div key={b.chave} className={cn(i > 0 && "border-t pt-3")}>
          {b.conteudo}
        </div>
      ))}
    </div>
  )
}
