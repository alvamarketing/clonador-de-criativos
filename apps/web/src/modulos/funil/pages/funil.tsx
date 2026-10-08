import { useEffect, useRef, useState, type ReactNode } from "react"
import { Link, useParams } from "react-router"
import {
  ArrowLeft,
  Ban,
  CircleAlert,
  ExternalLink,
  LoaderCircle,
  Plus,
  RotateCcw,
  SearchX,
  Search,
  ServerOff,
  Square,
  UserRound,
} from "lucide-react"
import { Aviso } from "@/components/aviso"
import { EmptyState } from "@/components/empty-state"
import { PageHeader } from "@/components/page-header"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { ErroApi } from "@/lib/api"
import { fmtData } from "@/lib/analise"
import { localeAtual, t } from "@/lib/i18n"
import {
  mensagemDeErro,
  useTentarDeNovoSeForaDoAr,
} from "@/modulos/pesquisa/components/anuncios-util"
import { nomeDoPais } from "@/modulos/pesquisa/lib/google"
import { destinoDoGoogle } from "@/modulos/pesquisa/lib/novo-pedido"
import { motion } from "motion/react"
import { ColunaDoConcorrente } from "../components/funil-concorrente"
import { EstudarAnuncios } from "../components/funil-estudar"
import { ConsultarGoogle } from "../components/funil-google"
import { OfertaCard } from "../components/funil-oferta-card"
import { FichaDaOferta } from "../components/funil-oferta-ficha"
import { CopiarMapa } from "../components/funil-copiar"
import { FunilAndamento } from "../components/funil-andamento"
import { FunilEscolha } from "../components/funil-escolha"
import { GastoDoFunil } from "../components/funil-gasto"
import { FunilSintese } from "../components/funil-sintese"
import { SeloDoFunil } from "../components/funil-selo"
import {
  aguardandoEscolha,
  emAndamento,
  falhouSemAnuncios,
  podeCancelar,
  podeContinuarFunil,
} from "../lib/andamento"
import { linkDaPaginaNaBiblioteca } from "../lib/anunciante"
import { caminhoDoNovoFunil } from "../lib/novo"
import { useCancelarFunil, useContinuarFunil, useFunil } from "../lib/queries"
import type { ContextoDosDegraus } from "../lib/degraus"
import { idDaColuna } from "../lib/sintese"
import type { FunilDetalhe } from "../lib/types"

/** Funil que não abriu: servidor desligado, funil que não existe neste projeto ou outro motivo. */
function FunilErro({ erro, voltar }: { erro: unknown; voltar: ReactNode }) {
  const { fora, texto } = mensagemDeErro(erro)
  const naoAchou = erro instanceof ErroApi && erro.status === 404
  return (
    <div className="space-y-6">
      {voltar}
      <EmptyState
        icone={
          fora ? (
            <ServerOff className="size-5" />
          ) : (
            <SearchX className="size-5" />
          )
        }
        titulo={
          fora
            ? t("funil.erro.servidorFora")
            : naoAchou
              ? t("funil.erro.naoEncontrado")
              : t("funil.erro.naoAbriu")
        }
        texto={naoAchou ? t("funil.erro.naoExiste") : texto}
      />
    </div>
  )
}

/**
 * Continuar (depois de uma falha, ou num funil que anda mas travou: o servidor decide e, quando não pode, diz o motivo) e Cancelar
 * (só enquanto anda). O clique mostra o estado na hora, e a recusa do servidor aparece escrita. Na pausa da escolha os dois botões
 * moram na faixa de ação da própria escolha (Continuar leva os marcados), então aqui não se repetem.
 */
function AcoesDoFunil({ detalhe }: { detalhe: FunilDetalhe }) {
  const { id, estado } = detalhe.funil
  const continuar = useContinuarFunil(id)
  const cancelar = useCancelarFunil(id)
  const ocupado = continuar.isPending || cancelar.isPending
  const erro = continuar.error ?? cancelar.error
  const mostraCancelar = podeCancelar(estado)
  const mostraContinuar = podeContinuarFunil(detalhe.funil)
  // Num funil que anda, o pedido aceito não muda nada na tela: um aviso curto diz que saiu.
  const { isSuccess: continuou, reset: limparContinuar } = continuar
  useEffect(() => {
    if (!continuou) return
    const espera = setTimeout(limparContinuar, 6000)
    return () => clearTimeout(espera)
  }, [continuou, limparContinuar])
  if (aguardandoEscolha(estado)) return null
  if (!mostraCancelar && !mostraContinuar) return null
  const falhou = estado === "falhou"
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        {mostraContinuar && (
          <Button
            type="button"
            variant={falhou ? "default" : "outline"}
            disabled={ocupado}
            onClick={() => {
              cancelar.reset()
              continuar.mutate()
            }}
            title={falhou ? undefined : t("funil.acao.continuarDica")}
            className="gap-2"
          >
            {continuar.isPending ? (
              <LoaderCircle className="size-4 animate-spin" aria-hidden />
            ) : (
              <RotateCcw className="size-4" aria-hidden />
            )}
            {continuar.isPending
              ? t("funil.acao.continuando")
              : t("funil.acao.continuar")}
          </Button>
        )}
        {mostraCancelar && (
          <Button
            type="button"
            variant="outline"
            disabled={ocupado}
            onClick={() => {
              continuar.reset()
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
        )}
      </div>
      {erro && (
        <p role="alert" className="text-sm text-destructive">
          {erro.message}
        </p>
      )}
      {continuou && !falhou && (
        <p role="status" className="text-sm text-muted-foreground">
          {t("funil.acao.continuouAviso")}
        </p>
      )}
    </div>
  )
}

/**
 * Em que pé o funil está, o gasto até agora (no cifrão, com a estimativa por etapa dentro da janela) e o aviso do motivo quando falhou
 * ou foi cancelado.
 */
function FaixaDoEstado({ detalhe }: { detalhe: FunilDetalhe }) {
  const { funil } = detalhe
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <SeloDoFunil estado={funil.estado} />
        <GastoDoFunil funil={funil} />
      </div>
      {funil.estado === "falhou" && (
        <div role="alert">
          <Aviso tom="perigo" icone={<CircleAlert className="size-4" />}>
            <p className="font-medium">{t("funil.falhou.titulo")}</p>
            <p>{funil.erro ?? t("funil.falhou.semMotivo")}</p>
            {falhouSemAnuncios(funil) ? (
              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
                <p className="text-sm">
                  {funil.modo === "pessoa"
                    ? t("funil.falhou.outraPagina")
                    : t("funil.falhou.outrasPalavras")}
                </p>
                <Button asChild size="sm" variant="outline">
                  <Link
                    to={caminhoDoNovoFunil(
                      // No modo Pessoa não há palavra a repetir: o formulário abre no modo, para escolher outra página.
                      funil.modo === "pessoa" ? "" : funil.termo,
                      funil.modo
                    )}
                    className="gap-1.5"
                  >
                    <Plus className="size-4" aria-hidden />
                    {t("funil.falhou.novoFunil")}
                  </Link>
                </Button>
              </div>
            ) : (
              <p className="mt-1 text-xs text-muted-foreground">
                {t("funil.falhou.continuarNota")}
              </p>
            )}
          </Aviso>
        </div>
      )}
      {funil.estado === "cancelado" && (
        <Aviso icone={<Ban className="size-4" />}>
          {t("funil.cancelado.nota")}
        </Aviso>
      )}
    </div>
  )
}

function FunilConteudo({ detalhe }: { detalhe: FunilDetalhe }) {
  const { funil, etapas } = detalhe
  const [destacada, setDestacada] = useState<number | null>(null)
  // No modo Pessoa as ofertas são cartões: o chip da comparação abre a ficha da oferta em vez de rolar até uma coluna.
  const [ficha, setFicha] = useState<number | null>(null)
  const relogio = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => () => clearTimeout(relogio.current), [])

  /** O chip da comparação leva até a coluna do concorrente: rola, foca e marca a coluna por um instante. */
  function irParaColuna(coluna: number) {
    if (funil.modo === "pessoa") {
      setFicha(coluna)
      return
    }
    const el = document.getElementById(idDaColuna(coluna))
    if (!el) return
    const reduzir = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches
    el.scrollIntoView({
      behavior: reduzir ? "auto" : "smooth",
      block: "start",
      inline: "center",
    })
    el.focus({ preventScroll: true })
    setDestacada(coluna)
    clearTimeout(relogio.current)
    relogio.current = setTimeout(() => setDestacada(null), 1800)
  }

  // O modo do funil vale também dentro das opções: funil antigo pode não o ter guardado nelas.
  const contexto = {
    opcoes: { ...funil.opcoes, modo: funil.modo },
    estado: funil.estado,
  }

  return (
    <>
      <FaixaDoEstado detalhe={detalhe} />
      <FunilAndamento etapas={etapas} estado={funil.estado} />
      {aguardandoEscolha(funil.estado) ? (
        <FunilEscolha detalhe={detalhe} />
      ) : (
        <>
          <FunilSintese detalhe={detalhe} aoIrParaColuna={irParaColuna} />
          <EstudarAnuncios detalhe={detalhe} />
          <ConsultarGoogle detalhe={detalhe} />
          <SecaoDosConcorrentes
            detalhe={detalhe}
            contexto={contexto}
            destacada={destacada}
            ficha={ficha}
            aoAbrirFicha={setFicha}
          />
        </>
      )}
    </>
  )
}

/** Os concorrentes que o funil mapeou: uma coluna por concorrente, do anúncio às redes, e o botão de copiar o mapa. */
function SecaoDosConcorrentes({
  detalhe,
  contexto,
  destacada,
  ficha,
  aoAbrirFicha,
}: {
  detalhe: FunilDetalhe
  contexto: ContextoDosDegraus
  destacada: number | null
  ficha: number | null
  aoAbrirFicha: (indice: number | null) => void
}) {
  const { funil, concorrentes } = detalhe
  const porOferta = funil.modo === "pessoa"
  return (
    <section aria-labelledby="funil-concorrentes-titulo" className="space-y-4">
      <div className="space-y-3">
        <div>
          <h2 id="funil-concorrentes-titulo" className="text-lg font-medium">
            {porOferta
              ? t("funil.concorrentes.tituloPessoa")
              : t("funil.concorrentes.titulo")}
          </h2>
          <p className="max-w-2xl text-sm text-muted-foreground">
            {porOferta
              ? t("funil.concorrentes.textoPessoa")
              : t("funil.concorrentes.texto")}
          </p>
        </div>
        {concorrentes.length > 0 && <CopiarMapa detalhe={detalhe} />}
      </div>

      {concorrentes.length === 0 ? (
        <p className="surface px-4 py-6 text-center text-sm text-muted-foreground">
          {emAndamento(funil.estado)
            ? t(
                porOferta
                  ? "funil.concorrentes.aguardandoPessoa"
                  : funil.modo === "anuncios"
                    ? "funil.concorrentes.aguardandoAnuncios"
                    : "funil.concorrentes.aguardando"
              )
            : porOferta
              ? t("funil.concorrentes.nenhumPessoa")
              : t("funil.concorrentes.nenhum")}
        </p>
      ) : porOferta ? (
        <>
          <motion.div
            variants={{
              oculto: {},
              visivel: { transition: { staggerChildren: 0.04 } },
            }}
            initial="oculto"
            animate="visivel"
            className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3"
          >
            {concorrentes.map((c) => (
              <OfertaCard
                key={c.id}
                concorrente={c}
                aoAbrir={() => aoAbrirFicha(c.indice)}
              />
            ))}
          </motion.div>
          <FichaDaOferta
            concorrente={concorrentes.find((c) => c.indice === ficha) ?? null}
            pedidoId={
              concorrentes.find((c) => c.anuncios?.pedidoId)?.anuncios
                ?.pedidoId ?? null
            }
            contexto={contexto}
            voltarPara={`/funil/${funil.id}`}
            aoFechar={() => aoAbrirFicha(null)}
          />
        </>
      ) : (
        // A faixa rola para os lados e o teclado também rola: sem o foco, quem não usa o mouse não alcançaria as últimas colunas.
        // O contain tira a largura das colunas da conta de largura mínima da página: sem ele, a página inteira passaria da tela.
        <div
          role="region"
          aria-label={
            porOferta
              ? t("funil.concorrentes.tituloPessoa")
              : t("funil.concorrentes.titulo")
          }
          tabIndex={0}
          className="-mx-4 overflow-x-auto rounded-xl px-4 pb-3 [contain:inline-size] outline-none focus-visible:ring-2 focus-visible:ring-ring sm:mx-0 sm:px-0"
        >
          <ul className="flex snap-x snap-proximity items-start gap-4">
            {concorrentes.map((c) => (
              <ColunaDoConcorrente
                key={c.id}
                concorrente={c}
                contexto={contexto}
                destacada={destacada === c.indice}
              />
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}

/** A página de um funil: o andamento por etapa, a comparação no topo e uma coluna por concorrente. Atualiza sozinha enquanto o funil anda. */
export function FunilPage() {
  const { id = "" } = useParams()
  const { data, error, isError, refetch } = useFunil(id)
  useTentarDeNovoSeForaDoAr(error, refetch)

  const voltar = (
    <Link
      to="/funil"
      className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
    >
      <ArrowLeft className="size-4" aria-hidden />
      {t("funil.voltar")}
    </Link>
  )

  if (!data)
    return isError ? (
      <FunilErro erro={error} voltar={voltar} />
    ) : (
      <div className="space-y-6">
        <Skeleton className="h-5 w-44" />
        <Skeleton className="h-16 w-full max-w-md" />
        <Skeleton className="h-40 w-full rounded-xl" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    )

  const { funil } = data
  const porPessoa = funil.modo === "pessoa"
  // O funil que começa pelos anúncios (de uma pessoa ou de uma palavra) guarda as páginas da Pesquisa; o do Google guarda a busca.
  const porFases = funil.modo !== "google"
  const meta = [
    t(`funil.modo.${funil.modo}`),
    nomeDoPais(funil.pais, localeAtual()),
    fmtData(funil.criadoEm),
  ].join(" · ")
  const biblioteca = funil.opcoes.anunciante
    ? linkDaPaginaNaBiblioteca(funil.opcoes.anunciante.id)
    : null

  return (
    <div className="space-y-6">
      {voltar}
      <PageHeader
        eyebrow={t("funil.eyebrow")}
        titulo={funil.termo}
        descricao={meta}
        acao={<AcoesDoFunil detalhe={data} />}
      />
      {porPessoa && biblioteca && (
        <a
          href={biblioteca}
          target="_blank"
          rel="noopener noreferrer"
          className="flex w-fit max-w-full items-start gap-1.5 text-sm text-brand-soft underline underline-offset-4"
        >
          <UserRound className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span className="min-w-0 [overflow-wrap:anywhere]">
            {t("funil.deQuem", { nome: funil.termo })}
          </span>
          <ExternalLink className="mt-0.5 size-3.5 shrink-0" aria-hidden />
        </a>
      )}
      {funil.buscaId && (
        <Link
          to={destinoDoGoogle(funil.buscaId)}
          className="inline-flex items-center gap-1.5 text-sm text-brand-soft underline underline-offset-4"
        >
          <Search className="size-4" aria-hidden />
          {porFases ? t("funil.verPaginas") : t("funil.verBusca")}
        </Link>
      )}
      <FunilConteudo detalhe={data} />
    </div>
  )
}
