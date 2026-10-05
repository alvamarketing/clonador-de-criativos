import { useState } from "react"
import { Link, useParams } from "react-router"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { ArrowLeft, Info, LoaderCircle, Megaphone, RefreshCw } from "lucide-react"
import { Aviso } from "@/components/aviso"
import { EmptyState } from "@/components/empty-state"
import { PageHeader } from "@/components/page-header"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { fmtData, fmtUsd } from "@/lib/analise"
import { localeAtual, t } from "@/lib/i18n"
import { useTentarDeNovoSeForaDoAr } from "@/modulos/pesquisa/components/anuncios-util"
import { GoogleModelo } from "@/modulos/pesquisa/components/google-modelo"
import { GooglePaginaSheet } from "@/modulos/pesquisa/components/google-pagina-sheet"
import { GooglePaginas } from "@/modulos/pesquisa/components/google-paginas"
import { GooglePainel, type AbaDaBusca } from "@/modulos/pesquisa/components/google-painel"
import { SeloTiraRuido } from "@/modulos/pesquisa/components/google-selo-ruido"
import { GooglePadroes, GoogleSintese } from "@/modulos/pesquisa/components/google-sintese"
import { PedidoErro } from "@/modulos/pesquisa/components/pedido-estado"
import { apiGoogle } from "@/modulos/pesquisa/lib/api-google"
import { nomeDoPais, urlSegura, type BuscaDetalhe } from "@/modulos/pesquisa/lib/google"
import { useBuscaGoogle } from "@/modulos/pesquisa/lib/queries"

/** Busca que falhou: mostra o motivo e deixa tentar de novo, pelo mesmo custo da busca. */
function BuscaFalhou({ id, motivo }: { id: string; motivo: string }) {
  const cliente = useQueryClient()
  const repetir = useMutation({
    mutationFn: () => apiGoogle.repetirBusca(id),
    onSuccess: () => {
      void cliente.invalidateQueries({ queryKey: ["busca-google", id] })
      void cliente.invalidateQueries({ queryKey: ["buscas-google"] })
    },
  })
  return (
    <div className="space-y-3">
      <Aviso icone={<Info className="size-4" />} tom="perigo">
        {t("pesquisa.google.buscaFalhou", { motivo })}
      </Aviso>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" variant="outline" disabled={repetir.isPending} onClick={() => repetir.mutate()} className="gap-2">
          {repetir.isPending ? <LoaderCircle className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}
          {t("pesquisa.google.repetir")}
        </Button>
        <p className="text-xs text-muted-foreground">{t("pesquisa.google.repetirNota")}</p>
      </div>
      {repetir.error && (
        <p role="alert" className="text-sm text-destructive">
          {repetir.error.message}
        </p>
      )}
    </div>
  )
}

/** Quando a busca já tem leitura, a pessoa quer o resultado primeiro. Sem leitura, o que falta é escolher as páginas. */
const abaInicial = (d: BuscaDetalhe): AbaDaBusca => (d.busca.sintese || d.progresso.lidas > 0 ? "resultado" : "paginas")

function BuscaConteudo({ data }: { data: BuscaDetalhe }) {
  const { busca, paginas, progresso } = data
  const [aba, setAba] = useState<AbaDaBusca>(() => abaInicial(data))
  const [aberta, setAberta] = useState<string | null>(null)
  const paginaAberta = paginas.find((p) => p.id === aberta) ?? null
  const abrirPorPosicao = (posicao: number) => {
    const p = paginas.find((x) => x.posicao === posicao)
    if (p) setAberta(p.id)
  }

  return (
    <>
      <GooglePainel detalhe={data} aba={aba} aoMudarAba={setAba} />

      <Tabs value={aba} onValueChange={(v) => setAba(v as AbaDaBusca)} className="gap-5">
        <TabsList variant="line" aria-label={t("pesquisa.google.aba.rotulo")} className="h-auto w-full justify-start gap-2 border-b pb-0 sm:w-fit">
          <TabsTrigger value="resultado" className="flex-none px-3 py-2">
            {t("pesquisa.google.aba.resultado")}
          </TabsTrigger>
          <TabsTrigger value="paginas" className="flex-none gap-2 px-3 py-2">
            {t("pesquisa.google.aba.paginas")}
            <span className="rounded-full bg-muted px-1.5 text-xs text-muted-foreground tabular-nums">{paginas.length}</span>
          </TabsTrigger>
          {busca.comAnuncios && (
            <TabsTrigger value="anuncios" className="flex-none gap-2 px-3 py-2">
              {t("pesquisa.google.aba.anuncios")}
              <span className="rounded-full bg-muted px-1.5 text-xs text-muted-foreground tabular-nums">{busca.anunciosPagos.length}</span>
            </TabsTrigger>
          )}
          <TabsTrigger value="modelo" className="flex-none gap-2 px-3 py-2">
            {t("pesquisa.google.aba.modelo")}
            {busca.modeloStatus === "gerando" && <LoaderCircle className="size-3.5 animate-spin text-brand-soft" aria-hidden />}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="resultado" className="space-y-8">
          {progresso.lidas === 0 && !busca.sintese ? (
            <EmptyState
              icone={<Info className="size-5" />}
              titulo={t("pesquisa.google.resultado.vazioTitulo")}
              texto={t("pesquisa.google.resultado.vazioTexto")}
            />
          ) : (
            <>
              {progresso.lidas > 0 && (
                <section className="space-y-3">
                  <div>
                    <h2 className="text-lg font-medium">{t("pesquisa.google.padroes.titulo")}</h2>
                    <p className="max-w-2xl text-sm text-muted-foreground">{t("pesquisa.google.padroes.texto")}</p>
                  </div>
                  <GooglePadroes padroes={data.padroes} total={progresso.lidas} />
                </section>
              )}
              <section className="space-y-4">
                <div className="space-y-3">
                  <h2 className="text-lg font-medium">{t("pesquisa.google.sintese.titulo")}</h2>
                  <Aviso icone={<Info className="size-4" />}>{t("pesquisa.google.indicio")}</Aviso>
                </div>
                <GoogleSintese detalhe={data} aoAbrirPagina={abrirPorPosicao} />
              </section>
            </>
          )}
        </TabsContent>

        <TabsContent value="paginas" className="space-y-4">
          <div>
            <h2 className="text-lg font-medium">{t("pesquisa.google.paginas.titulo")}</h2>
            <p className="max-w-2xl text-sm text-muted-foreground">{t("pesquisa.google.paginas.texto")}</p>
          </div>
          {progresso.classificando && (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <LoaderCircle className="size-4 animate-spin" />
              {t("pesquisa.google.paginas.classificando")}
            </p>
          )}
          {!data.chaves.jev && <Aviso icone={<Info className="size-4" />}>{t("pesquisa.google.paginas.semJev")}</Aviso>}
          <GooglePaginas detalhe={data} aoAbrir={setAberta} />
        </TabsContent>

        {busca.comAnuncios && (
          <TabsContent value="anuncios" className="space-y-4">
            <div>
              <h2 className="text-lg font-medium">{t("pesquisa.google.anunciosPagos.titulo")}</h2>
              <p className="max-w-2xl text-sm text-muted-foreground">{t("pesquisa.google.anunciosPagos.texto")}</p>
            </div>
            {busca.anunciosPagos.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("pesquisa.google.anunciosPagos.vazio")}</p>
            ) : (
              <ul className="grid gap-3 md:grid-cols-2">
                {busca.anunciosPagos.map((a, i) => {
                  const url = urlSegura(a.url)
                  return (
                    <li key={`${a.dominio}-${i}`} className="surface space-y-1.5 p-4">
                      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Megaphone className="size-3.5 text-brand-soft" aria-hidden />
                        <span className="tabular-nums">{t("pesquisa.google.sintese.anuncioN", { n: i + 1 })}</span>
                        {url ? (
                          <a href={url} target="_blank" rel="noopener noreferrer" className="break-all underline underline-offset-4">
                            {a.dominio}
                          </a>
                        ) : (
                          <span className="break-all">{a.dominio}</span>
                        )}
                      </p>
                      <p className="font-medium break-words">{a.titulo}</p>
                      {a.descricao && <p className="line-clamp-4 text-sm leading-relaxed break-words text-muted-foreground">{a.descricao}</p>}
                    </li>
                  )
                })}
              </ul>
            )}
            <p className="max-w-2xl text-xs leading-relaxed text-muted-foreground">{t("pesquisa.google.anunciosPagos.nota")}</p>
          </TabsContent>
        )}

        <TabsContent value="modelo" className="space-y-4">
          <GoogleModelo detalhe={data} aoAbrirPagina={abrirPorPosicao} aoIrParaPaginas={() => setAba("paginas")} />
        </TabsContent>
      </Tabs>

      <GooglePaginaSheet buscaId={busca.id} pagina={paginaAberta} aoFechar={() => setAberta(null)} />
    </>
  )
}

export function BuscaGooglePage() {
  const { id = "" } = useParams()
  const { data, error, isError, refetch } = useBuscaGoogle(id)
  useTentarDeNovoSeForaDoAr(error, refetch)

  const voltar = (
    <Link to="/google" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground">
      <ArrowLeft className="size-4" />
      {t("pesquisa.google.voltar")}
    </Link>
  )

  if (!data)
    return isError ? (
      <PedidoErro erro={error} voltar={voltar} />
    ) : (
      <div className="space-y-6">
        <Skeleton className="h-5 w-44" />
        <Skeleton className="h-16 w-full max-w-md" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    )

  const { busca } = data
  const meta = [
    nomeDoPais(busca.pais, localeAtual()),
    busca.marcaNome,
    fmtData(busca.criadoEm),
    busca.estimativaUsd !== null ? t("pesquisa.google.custoDaBusca", { valor: fmtUsd(busca.estimativaUsd) }) : null,
  ]
    .filter(Boolean)
    .join(" · ")

  return (
    <div className="space-y-6">
      {voltar}
      <PageHeader eyebrow={t("pesquisa.google.eyebrow")} titulo={busca.termo} descricao={meta} acao={busca.tiraRuido ? <SeloTiraRuido /> : undefined} />

      {busca.status === "buscando" && <Aviso icone={<LoaderCircle className="size-4 animate-spin" />}>{t("pesquisa.google.buscandoAgora")}</Aviso>}
      {busca.status === "falhou" && <BuscaFalhou id={busca.id} motivo={busca.erro ?? t("pesquisa.google.estado.falhouTexto")} />}
      {busca.status === "buscado" && <BuscaConteudo data={data} />}
    </div>
  )
}
