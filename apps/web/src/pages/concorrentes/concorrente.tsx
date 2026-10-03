import { useRef, useState, type ReactNode } from "react"
import { Link, Navigate, useParams } from "react-router"
import { ArrowLeft, SearchX, ServerOff } from "lucide-react"
import { AnuncioCompacto } from "@/components/anuncio-card"
import { AnuncioSheet } from "@/components/anuncio-sheet"
import {
  DestinosLista,
  ExplicacaoDaNota,
  TextosRepetidos,
} from "@/components/anuncios-blocos"
import {
  AnunciosGrade,
  type FiltroDeDestino,
} from "@/components/anuncios-grade"
import {
  caminhoDoGrupo,
  plural,
  useTentarDeNovoSeForaDoAr,
} from "@/components/anuncios-util"
import { Aviso } from "@/components/aviso"
import {
  EstadoVazio,
  FaixasDoPedido,
  PedidoCarregando,
  PedidoErro,
  SeloDoPedido,
} from "@/components/pedido-estado"
import { fmtData, fmtUsd } from "@/lib/analise"
import { usePedido } from "@/lib/queries"
import type { GrupoDestino } from "@/lib/types"

function Bloco({
  eyebrow,
  titulo,
  texto,
  children,
}: {
  eyebrow: string
  titulo: string
  texto?: string
  children: ReactNode
}) {
  return (
    <section className="space-y-3">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h2 className="mt-1 text-lg font-medium">{titulo}</h2>
        {texto && (
          <p className="max-w-2xl text-sm text-muted-foreground">{texto}</p>
        )}
      </div>
      {children}
    </section>
  )
}

export function ConcorrentePage() {
  const { id = "" } = useParams()
  const { data, error, isError, refetch } = usePedido(id)
  const [abertoId, setAbertoId] = useState<string | null>(null)
  const [destino, setDestino] = useState<FiltroDeDestino | null>(null)
  const gradeRef = useRef<HTMLElement>(null)
  useTentarDeNovoSeForaDoAr(error, refetch)

  const voltar = (
    <Link
      to="/concorrentes"
      className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
    >
      <ArrowLeft className="size-4" />
      Voltar para Concorrentes
    </Link>
  )

  if (!data)
    return isError ? (
      <PedidoErro erro={error} voltar={voltar} />
    ) : (
      <PedidoCarregando />
    )
  // Pedido por palavra tem a própria página.
  if (data.pedido.tipo === "palavra")
    return <Navigate to={`/anuncios/${id}`} replace />

  const {
    pedido,
    anuncios,
    progresso,
    destinos,
    titulosRepetidos,
    textosRepetidos,
  } = data
  const aberto = abertoId
    ? (anuncios.find((a) => a.id === abertoId) ?? null)
    : null
  const abrir = (sid: string) => () => setAbertoId(sid)

  // O site de um concorrente quase sempre tem um domínio só: aí basta mostrar o caminho.
  const mostrarDominio = new Set(destinos.map((g) => g.dominio)).size > 1
  const rotuloDoDestino = (g: GrupoDestino) =>
    mostrarDominio ? g.chave : caminhoDoGrupo(g)
  const escolherDestino = (g: GrupoDestino) => {
    if (destino?.chave === g.chave) {
      setDestino(null)
      return
    }
    setDestino({ chave: g.chave, rotulo: rotuloDoDestino(g) })
    const reduzir = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches
    gradeRef.current?.scrollIntoView({
      behavior: reduzir ? "auto" : "smooth",
      block: "start",
    })
  }

  const maisAntigos = anuncios
    .filter((a) => a.diasNoAr !== null)
    .sort((x, y) => (y.diasNoAr ?? 0) - (x.diasNoAr ?? 0))
    .slice(0, 5)
  const comVariacoes = anuncios
    .filter((a) => a.anuncio.duplicados > 1)
    .sort(
      (x, y) =>
        y.anuncio.duplicados - x.anuncio.duplicados ||
        (y.diasNoAr ?? 0) - (x.diasNoAr ?? 0)
    )
  const variacoesVisiveis = comVariacoes.slice(0, 6)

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
          <p className="eyebrow">Concorrente</p>
          <h1 className="text-2xl font-semibold tracking-tight break-all sm:text-3xl">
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

      <FaixasDoPedido detalhe={data} novoPedidoHref="/concorrentes" />

      {semNada && (
        <EstadoVazio
          icone={<SearchX className="size-5" />}
          titulo="Nenhum anúncio encontrado para este site"
          texto="A busca terminou sem anúncios que levem a esse endereço. Confira o site ou tente de novo mais tarde."
        />
      )}

      {anuncios.length > 0 && (
        <>
          {destinos.length > 0 && (
            <Bloco
              eyebrow="Páginas de destino"
              titulo="Para onde os anúncios deste site levam"
              texto="Onde há mais anúncios apontando para a mesma página, é onde o concorrente mais investe. Clique numa página para ver só os anúncios dela."
            >
              <div className="surface p-4">
                <DestinosLista
                  destinos={destinos}
                  mostrarDominio={mostrarDominio}
                  escolhido={destino?.chave}
                  aoEscolher={escolherDestino}
                  max={15}
                />
              </div>
            </Bloco>
          )}

          {(titulosRepetidos.length > 0 || textosRepetidos.length > 0) && (
            <div className="grid gap-4 lg:grid-cols-2">
              <TextosRepetidos
                eyebrow="Títulos"
                titulo="Títulos mais usados"
                itens={titulosRepetidos}
              />
              <TextosRepetidos
                eyebrow="Textos"
                titulo="Textos mais usados"
                itens={textosRepetidos}
              />
            </div>
          )}

          {maisAntigos.length > 0 && (
            <Bloco
              eyebrow="Há mais tempo no ar"
              titulo="Os anúncios que mais duram"
              texto="Anunciar custa dinheiro todo dia, então o que continua no ar há meses costuma estar trazendo resultado."
            >
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {maisAntigos.map((a, i) => (
                  <AnuncioCompacto
                    key={a.id}
                    anuncio={a}
                    posicao={i + 1}
                    aoAbrir={abrir(a.id)}
                  />
                ))}
              </div>
            </Bloco>
          )}

          {variacoesVisiveis.length > 0 && (
            <Bloco
              eyebrow="Com mais variações"
              titulo="Anúncios que o concorrente repete em várias versões"
              texto="Quem testa várias versões do mesmo anúncio costuma estar investindo nele."
            >
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {variacoesVisiveis.map((a) => (
                  <AnuncioCompacto
                    key={a.id}
                    anuncio={a}
                    destaque="variacoes"
                    aoAbrir={abrir(a.id)}
                  />
                ))}
              </div>
              {comVariacoes.length > variacoesVisiveis.length && (
                <p className="text-xs text-muted-foreground">
                  Há mais{" "}
                  {plural(
                    comVariacoes.length - variacoesVisiveis.length,
                    "anúncio",
                    "anúncios"
                  )}{" "}
                  com variações. Na lista abaixo, ordene por &quot;Mais
                  variações&quot; para ver todos.
                </p>
              )}
            </Bloco>
          )}

          <section ref={gradeRef} className="scroll-mt-20 space-y-4">
            <div>
              <p className="eyebrow">Todos os anúncios</p>
              <h2 className="mt-1 text-lg font-medium">
                Tudo o que este site tem no ar
              </h2>
            </div>
            <ExplicacaoDaNota />
            <AnunciosGrade
              anuncios={anuncios}
              aoAbrir={(a) => setAbertoId(a.id)}
              destino={destino}
              aoTirarDestino={() => setDestino(null)}
            />
          </section>
        </>
      )}

      <AnuncioSheet
        anuncio={aberto}
        voltarPara={`/concorrentes/${id}`}
        aoFechar={() => setAbertoId(null)}
      />
    </div>
  )
}
