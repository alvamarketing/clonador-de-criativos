import { useRef, useState, type ReactNode } from "react"
import { Link, Navigate, useParams } from "react-router"
import { ArrowLeft, SearchX, ServerOff } from "lucide-react"
import { AnuncioCompacto } from "@/modulos/pesquisa/components/anuncio-card"
import { AnuncioSheet } from "@/modulos/pesquisa/components/anuncio-sheet"
import {
  DestinosLista,
  ExplicacaoDaNota,
  TextosRepetidos,
} from "@/modulos/pesquisa/components/anuncios-blocos"
import {
  AnunciosGrade,
  type FiltroDeDestino,
} from "@/modulos/pesquisa/components/anuncios-grade"
import {
  caminhoDoGrupo,
  useTentarDeNovoSeForaDoAr,
} from "@/modulos/pesquisa/components/anuncios-util"
import { Aviso } from "@/components/aviso"
import {
  EstadoVazio,
  FaixasDoPedido,
  PedidoCarregando,
  PedidoErro,
  SeloDoPedido,
} from "@/modulos/pesquisa/components/pedido-estado"
import { fmtData, fmtUsd } from "@/lib/analise"
import { t } from "@/lib/i18n"
import {
  destinoDeAnuncios,
  enderecoDoNovoPedido,
} from "@/modulos/pesquisa/lib/novo-pedido"
import { usePedido } from "@/modulos/pesquisa/lib/queries"
import type { GrupoDestino } from "@/modulos/pesquisa/lib/types"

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
  // Pedido por palavra tem a própria página.
  if (data.pedido.tipo === "palavra")
    return <Navigate to={destinoDeAnuncios("palavra", id)} replace />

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
          <p className="eyebrow">{t("pesquisa.concorrente.eyebrow")}</p>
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
          {t("pesquisa.pedidoPagina.naoAtualizou")}
        </Aviso>
      )}

      <FaixasDoPedido detalhe={data} novoPedidoHref={enderecoDoNovoPedido("anuncios", "site")} />

      {semNada && (
        <EstadoVazio
          icone={<SearchX className="size-5" />}
          titulo={t("pesquisa.concorrente.vazioTitulo")}
          texto={t("pesquisa.concorrente.vazioTexto")}
        />
      )}

      {anuncios.length > 0 && (
        <>
          {destinos.length > 0 && (
            <Bloco
              eyebrow={t("pesquisa.concorrente.destinosEyebrow")}
              titulo={t("pesquisa.concorrente.destinosTitulo")}
              texto={t("pesquisa.concorrente.destinosTexto")}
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
                eyebrow={t("pesquisa.concorrente.titulosEyebrow")}
                titulo={t("pesquisa.concorrente.titulosTitulo")}
                itens={titulosRepetidos}
              />
              <TextosRepetidos
                eyebrow={t("pesquisa.concorrente.textosEyebrow")}
                titulo={t("pesquisa.concorrente.textosTitulo")}
                itens={textosRepetidos}
              />
            </div>
          )}

          {maisAntigos.length > 0 && (
            <Bloco
              eyebrow={t("pesquisa.concorrente.maisAntigosEyebrow")}
              titulo={t("pesquisa.concorrente.maisAntigosTitulo")}
              texto={t("pesquisa.concorrente.maisAntigosTexto")}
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
              eyebrow={t("pesquisa.concorrente.variacoesEyebrow")}
              titulo={t("pesquisa.concorrente.variacoesTitulo")}
              texto={t("pesquisa.concorrente.variacoesTexto")}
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
                  {t("pesquisa.concorrente.haMais", {
                    count: comVariacoes.length - variacoesVisiveis.length,
                  })}
                </p>
              )}
            </Bloco>
          )}

          <section ref={gradeRef} className="scroll-mt-20 space-y-4">
            <div>
              <p className="eyebrow">
                {t("pesquisa.concorrente.todosEyebrow")}
              </p>
              <h2 className="mt-1 text-lg font-medium">
                {t("pesquisa.concorrente.todosTitulo")}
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
        voltarPara={destinoDeAnuncios("site", id)}
        aoFechar={() => setAbertoId(null)}
      />
    </div>
  )
}
