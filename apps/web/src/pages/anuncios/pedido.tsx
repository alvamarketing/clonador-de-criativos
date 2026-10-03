import { useState } from "react"
import { Link, Navigate, useParams } from "react-router"
import { ArrowLeft, SearchX, ServerOff } from "lucide-react"
import { AnuncioCompacto } from "@/components/anuncio-card"
import { AnuncioSheet } from "@/components/anuncio-sheet"
import { AnunciosGrade } from "@/components/anuncios-grade"
import { ExplicacaoDaNota } from "@/components/anuncios-blocos"
import { PadroesDoPedido } from "@/components/anuncios-padroes"
import { useTentarDeNovoSeForaDoAr } from "@/components/anuncios-util"
import { Aviso } from "@/components/aviso"
import {
  FaixasDoPedido,
  EstadoVazio,
  PedidoCarregando,
  PedidoErro,
  SeloDoPedido,
} from "@/components/pedido-estado"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { fmtData, fmtUsd } from "@/lib/analise"
import { usePedido } from "@/lib/queries"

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
      Voltar para Anúncios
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
    return <Navigate to={`/concorrentes/${id}`} replace />

  const { pedido, anuncios, progresso } = data
  const porId = new Map(anuncios.map((a) => [a.id, a]))
  const sugeridos = data.sugeridos.flatMap((sid) => porId.get(sid) ?? [])
  const aberto = abertoId ? (porId.get(abertoId) ?? null) : null
  const meta = [
    pedido.marcaNome,
    pedido.limite > 0 ? `${pedido.limite} anúncios pedidos` : null,
    fmtData(pedido.criadoEm),
    pedido.estimativaUsd
      ? `custo estimado ${fmtUsd(pedido.estimativaUsd)}`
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
          <p className="eyebrow">Pedido de anúncios</p>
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
          Não consegui atualizar agora. Estou mostrando o que já estava na tela
          e tentando de novo.
        </Aviso>
      )}

      <FaixasDoPedido detalhe={data} novoPedidoHref="/?tipo=palavra" />

      {semNada && (
        <EstadoVazio
          icone={<SearchX className="size-5" />}
          titulo="Nenhum anúncio neste pedido"
          texto="A busca terminou sem trazer anúncios. Tente outras palavras."
        />
      )}

      {anuncios.length > 0 && (
        <>
          {sugeridos.length > 0 && (
            <section className="space-y-3">
              <div>
                <p className="eyebrow">Comece por estes</p>
                <h2 className="mt-1 text-lg font-medium">
                  Os anúncios com a melhor nota deste pedido
                </h2>
                <p className="text-sm text-muted-foreground">
                  Quem roda há mais tempo costuma ser o que vende.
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
              <TabsTrigger value="anuncios">Anúncios</TabsTrigger>
              <TabsTrigger value="padroes">Padrões</TabsTrigger>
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
