import { useState, type ReactNode } from "react"
import { Link, useParams } from "react-router"
import { ArrowLeft, Info, LoaderCircle, Megaphone } from "lucide-react"
import { Aviso } from "@/components/aviso"
import { PageHeader } from "@/components/page-header"
import { Skeleton } from "@/components/ui/skeleton"
import { fmtData, fmtUsd } from "@/lib/analise"
import { localeAtual, t } from "@/lib/i18n"
import { useTentarDeNovoSeForaDoAr } from "@/modulos/pesquisa/components/anuncios-util"
import { GooglePaginaSheet } from "@/modulos/pesquisa/components/google-pagina-sheet"
import { GooglePaginas } from "@/modulos/pesquisa/components/google-paginas"
import { GooglePadroes, GoogleSintese } from "@/modulos/pesquisa/components/google-sintese"
import { PedidoErro } from "@/modulos/pesquisa/components/pedido-estado"
import { nomeDoPais, urlSegura } from "@/modulos/pesquisa/lib/google"
import { useBuscaGoogle } from "@/modulos/pesquisa/lib/queries"

function Bloco({ passo, titulo, texto, children }: { passo: string; titulo: string; texto?: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <div>
        <p className="eyebrow">{passo}</p>
        <h2 className="mt-1 text-lg font-medium">{titulo}</h2>
        {texto && <p className="max-w-2xl text-sm text-muted-foreground">{texto}</p>}
      </div>
      {children}
    </section>
  )
}

export function BuscaGooglePage() {
  const { id = "" } = useParams()
  const { data, error, isError, refetch } = useBuscaGoogle(id)
  const [aberta, setAberta] = useState<string | null>(null)
  useTentarDeNovoSeForaDoAr(error, refetch)

  const voltar = (
    <Link to="/concorrentes/google" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground">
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

  const { busca, paginas, progresso } = data
  const paginaAberta = paginas.find((p) => p.id === aberta) ?? null
  const abrirPorPosicao = (posicao: number) => {
    const p = paginas.find((x) => x.posicao === posicao)
    if (p) setAberta(p.id)
  }
  const meta = [
    nomeDoPais(busca.pais, localeAtual()),
    busca.marcaNome,
    fmtData(busca.criadoEm),
    busca.estimativaUsd !== null ? t("pesquisa.google.custoDaBusca", { valor: fmtUsd(busca.estimativaUsd) }) : null,
  ]
    .filter(Boolean)
    .join(" · ")

  return (
    <div className="space-y-8">
      {voltar}
      <PageHeader eyebrow={t("pesquisa.google.eyebrow")} titulo={busca.termo} descricao={meta} />

      {busca.status === "buscando" && <Aviso icone={<LoaderCircle className="size-4 animate-spin" />}>{t("pesquisa.google.buscandoAgora")}</Aviso>}
      {busca.status === "falhou" && (
        <Aviso icone={<Info className="size-4" />} tom="perigo">
          {t("pesquisa.google.buscaFalhou", { motivo: busca.erro ?? t("pesquisa.google.estado.falhouTexto") })}
        </Aviso>
      )}

      {busca.status === "buscado" && (
        <>
          <Aviso icone={<Info className="size-4" />}>{t("pesquisa.google.indicio")}</Aviso>

          <Bloco passo={t("pesquisa.google.passo1")} titulo={t("pesquisa.google.paginas.titulo")} texto={t("pesquisa.google.paginas.texto")}>
            {progresso.classificando && (
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <LoaderCircle className="size-4 animate-spin" />
                {t("pesquisa.google.paginas.classificando")}
              </p>
            )}
            {!data.chaves.jev && <Aviso icone={<Info className="size-4" />}>{t("pesquisa.google.paginas.semJev")}</Aviso>}
            <GooglePaginas detalhe={data} aoAbrir={setAberta} />
          </Bloco>

          {progresso.lidas > 0 && (
            <Bloco passo={t("pesquisa.google.passo2")} titulo={t("pesquisa.google.padroes.titulo")} texto={t("pesquisa.google.padroes.texto")}>
              <GooglePadroes padroes={data.padroes} total={progresso.lidas} />
            </Bloco>
          )}

          {(progresso.lidas > 0 || busca.sinteseStatus !== "nenhuma") && (
            <Bloco passo={t("pesquisa.google.passo3")} titulo={t("pesquisa.google.sintese.titulo")}>
              <GoogleSintese detalhe={data} aoAbrirPagina={abrirPorPosicao} />
            </Bloco>
          )}

          {busca.comAnuncios && (
            <Bloco passo={t("pesquisa.google.anunciosPagos.passo")} titulo={t("pesquisa.google.anunciosPagos.titulo")} texto={t("pesquisa.google.anunciosPagos.texto")}>
              {busca.anunciosPagos.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t("pesquisa.google.anunciosPagos.vazio")}</p>
              ) : (
                <ul className="grid gap-3 md:grid-cols-2">
                  {busca.anunciosPagos.map((a, i) => {
                    const url = urlSegura(a.url)
                    return (
                      <li key={`${a.dominio}-${i}`} className="surface space-y-1 p-4">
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
                        {a.descricao && <p className="text-sm text-muted-foreground">{a.descricao}</p>}
                      </li>
                    )
                  })}
                </ul>
              )}
            </Bloco>
          )}
        </>
      )}

      <GooglePaginaSheet pagina={paginaAberta} aoFechar={() => setAberta(null)} />
    </div>
  )
}
