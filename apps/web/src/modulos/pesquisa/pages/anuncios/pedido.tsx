import { useState } from "react"
import { Link, Navigate, useParams } from "react-router"
import { ArrowLeft, SearchX, ServerOff } from "lucide-react"
import { AnuncioCompacto } from "@/modulos/pesquisa/components/anuncio-card"
import { AnuncioSheet } from "@/modulos/pesquisa/components/anuncio-sheet"
import { AnunciosGrade } from "@/modulos/pesquisa/components/anuncios-grade"
import { ExplicacaoDaNota } from "@/modulos/pesquisa/components/anuncios-blocos"
import { PadroesDoPedido } from "@/modulos/pesquisa/components/anuncios-padroes"
import { useTentarDeNovoSeForaDoAr } from "@/modulos/pesquisa/components/anuncios-util"
import { Aviso } from "@/components/aviso"
import {
  FaixasDoPedido,
  EstadoVazio,
  PedidoCarregando,
  PedidoErro,
  SeloDoPedido,
} from "@/modulos/pesquisa/components/pedido-estado"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { fmtData, fmtUsd } from "@/lib/analise"
import { t } from "@/lib/i18n"
import {
  destinoDeAnuncios,
  enderecoDoNovoPedido,
} from "@/modulos/pesquisa/lib/novo-pedido"
import { usePedido } from "@/modulos/pesquisa/lib/queries"

export function PedidoPage() {
  const { id = "" } = useParams()
  const { data, error, isError, refetch } = usePedido(id)
  const [abertoId, setAbertoId] = useState<string | null>(null)
  useTentarDeNovoSeForaDoAr(error, refetch)

  const voltar = (
    <Link
      to="/anuncios"
      className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
    >
      <ArrowLeft className="size-4" />
      {t("pesquisa.pedidoPagina.voltar")}
    </Link>
  )

  if (!data)
    return isError ? (
      <PedidoErro erro={error} voltar={voltar} />
    ) : (
      <PedidoCarregando />
    )
  // Pedido de site tem a própria página.
  if (data.pedido.tipo === "site")
    return <Navigate to={destinoDeAnuncios("site", id)} replace />

  const { pedido, anuncios, progresso } = data
  const porId = new Map(anuncios.map((a) => [a.id, a]))
  const sugeridos = data.sugeridos.flatMap((sid) => porId.get(sid) ?? [])
  const aberto = abertoId ? (porId.get(abertoId) ?? null) : null
  const meta = [
    pedido.marcaNome,
    pedido.limite > 0
      ? t("pesquisa.pedidoPagina.limite", { count: pedido.limite })
      : null,
    fmtData(pedido.criadoEm),
    pedido.estimativaUsd
      ? t("pesquisa.pedidoPagina.custoEstimado", {
          valor: fmtUsd(pedido.estimativaUsd),
        })
      : null,
  ].filter(Boolean)
  const semNada =
    anuncios.length === 0 && !progresso.coletando && !progresso.erroColeta
  const status = progresso.coletando
    ? "coletando"
    : progresso.erroColeta
      ? "falhou"
      : pedido.status

  return (
    <div className="space-y-8">
      <div className="space-y-5">
        {voltar}
        <div className="space-y-2">
          <p className="eyebrow">{t("pesquisa.pedidoPagina.eyebrow")}</p>
          <h1 className="text-2xl font-semibold tracking-tight break-words sm:text-3xl">
            {pedido.termo}
          </h1>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-muted-foreground">
            <SeloDoPedido
              status={status}
              total={anuncios.length}
              lidas={progresso.lidas}
            />
            <span>{meta.join(" · ")}</span>
          </div>
        </div>
      </div>

      {isError && (
        <Aviso icone={<ServerOff className="size-4" />}>
          {t("pesquisa.pedidoPagina.naoAtualizou")}
        </Aviso>
      )}

      <FaixasDoPedido detalhe={data} novoPedidoHref={enderecoDoNovoPedido("anuncios", "palavra")} />

      {semNada && (
        <EstadoVazio
          icone={<SearchX className="size-5" />}
          titulo={t("pesquisa.pedidoPagina.vazioTitulo")}
          texto={t("pesquisa.pedidoPagina.vazioTexto")}
        />
      )}

      {anuncios.length > 0 && (
        <>
          {sugeridos.length > 0 && (
            <section className="space-y-3">
              <div>
                <p className="eyebrow">
                  {t("pesquisa.pedidoPagina.comeceEyebrow")}
                </p>
                <h2 className="mt-1 text-lg font-medium">
                  {t("pesquisa.pedidoPagina.comeceTitulo")}
                </h2>
                <p className="text-sm text-muted-foreground">
                  {t("pesquisa.comum.rodaHaMaisTempo")}
                </p>
              </div>
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {sugeridos.map((a, i) => (
                  <AnuncioCompacto
                    key={a.id}
                    anuncio={a}
                    posicao={i + 1}
                    aoAbrir={() => setAbertoId(a.id)}
                  />
                ))}
              </div>
            </section>
          )}

          <Tabs defaultValue="anuncios" className="gap-5">
            <TabsList>
              <TabsTrigger value="anuncios">
                {t("pesquisa.menu.anuncios")}
              </TabsTrigger>
              <TabsTrigger value="padroes">
                {t("pesquisa.pedidoPagina.abaPadroes")}
              </TabsTrigger>
            </TabsList>

            <TabsContent value="anuncios" className="space-y-5">
              <ExplicacaoDaNota />
              <AnunciosGrade
                anuncios={anuncios}
                aoAbrir={(a) => setAbertoId(a.id)}
              />
            </TabsContent>

            <TabsContent value="padroes">
              <PadroesDoPedido detalhe={data} />
            </TabsContent>
          </Tabs>
        </>
      )}

      <AnuncioSheet
        anuncio={aberto}
        voltarPara={`/anuncios/${id}`}
        aoFechar={() => setAbertoId(null)}
      />
    </div>
  )
}
