import { useEffect, useRef, type ReactNode } from "react"
import { useQuery } from "@tanstack/react-query"
import { Link } from "react-router"
import {
  ChevronRight,
  CirclePlus,
  Megaphone,
  Radar,
  SearchX,
  Sprout,
} from "lucide-react"
import { ErroDeCarga } from "@/components/erro-de-carga"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { fmtData } from "@/lib/analise"
import { apiPesquisa } from "@/modulos/pesquisa/lib/api"
import { ServidorFora } from "@/lib/api"
import type { PedidoResumo, PerfilResumo } from "@/modulos/pesquisa/lib/types"
import { t } from "@/lib/i18n"
import { palavrasDoTermo } from "@/modulos/pesquisa/components/anuncios-util"

/** De onde vêm as peças: um pedido de anúncios (palavra ou site) ou um perfil do Instagram. */
export interface Fonte {
  tipo: "pedido" | "perfil"
  id: string
  nome: string
  /** Tipo da fonte em palavras, para o passo seguinte. */
  rotulo: string
}

export type Aba = "anuncios" | "organico"

export interface ListaDeFontes<T> {
  itens: T[]
  carregando: boolean
  erro: Error | null
  tentar: () => void
}

export interface Fontes {
  pedidos: ListaDeFontes<PedidoResumo>
  perfis: ListaDeFontes<PerfilResumo>
}

/**
 * Lista o que já foi analisado e pode virar clone. Só consulta o servidor com o diálogo aberto (`ativo`).
 * As chaves são as mesmas das outras telas, então os dados em cache são aproveitados.
 */
export function useFontesDeCriativo(ativo: boolean): Fontes {
  const pedidos = useQuery({
    queryKey: ["pedidos", "todos"],
    queryFn: () => apiPesquisa.listarPedidos(),
    enabled: ativo,
  })
  const perfis = useQuery({
    queryKey: ["perfis"],
    queryFn: () => apiPesquisa.listarPerfis(),
    enabled: ativo,
  })

  // Sem nada coletado ou sem peça lida, não há o que clonar.
  const pedidosProntos = (pedidos.data ?? []).filter(
    (p) => p.status === "coletado" && p.total > 0
  )
  // O modo demonstração mostra perfis fictícios, que não podem ser clonados: aqui eles não entram.
  const perfisReais =
    perfis.data && !perfis.data.modoDemo
      ? perfis.data.perfis.filter(
          (p) => p.plataforma === "instagram" && p.totalPublicacoes > 0
        )
      : []

  return {
    pedidos: {
      itens: pedidosProntos,
      carregando: pedidos.isPending,
      erro: pedidos.error,
      tentar: () => void pedidos.refetch(),
    },
    perfis: {
      itens: perfisReais,
      carregando: perfis.isPending,
      erro: perfis.data?.servidorFora ? new ServidorFora() : perfis.error,
      tentar: () => void perfis.refetch(),
    },
  }
}

function fonteDoPedido(p: PedidoResumo): Fonte {
  const site = p.tipo === "site"
  return {
    tipo: "pedido",
    id: p.id,
    nome: site ? p.termo : palavrasDoTermo(p.termo).join(", "),
    rotulo: site
      ? t("criacao.fonte.rotuloConcorrente")
      : t("criacao.fonte.rotuloPalavra"),
  }
}

function fonteDoPerfil(p: PerfilResumo): Fonte {
  return {
    tipo: "perfil",
    id: p.id,
    nome: p.nome,
    rotulo: t("criacao.comum.organico"),
  }
}

function LinhaDeFonte({
  icone,
  titulo,
  tipo,
  meta,
  aoEscolher,
}: {
  icone: ReactNode
  titulo: string
  tipo: string
  meta: string
  aoEscolher: () => void
}) {
  return (
    <button
      type="button"
      onClick={aoEscolher}
      className="surface surface-hover flex w-full items-center gap-3 p-3.5 text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      <span
        className="grid size-9 shrink-0 place-items-center rounded-full border bg-accent text-brand-soft"
        aria-hidden
      >
        {icone}
      </span>
      <span className="min-w-0 flex-1 space-y-0.5">
        <span className="line-clamp-2 font-medium break-words">{titulo}</span>
        <span className="block text-xs text-muted-foreground">{tipo}</span>
        <span className="block text-xs text-muted-foreground tabular-nums">
          {meta}
        </span>
      </span>
      <ChevronRight
        className="size-4 shrink-0 text-muted-foreground"
        aria-hidden
      />
    </button>
  )
}

function Esqueleto() {
  return (
    <div className="space-y-2.5" aria-hidden>
      {[0, 1, 2].map((i) => (
        <Skeleton key={i} className="h-[84px] rounded-xl" />
      ))}
    </div>
  )
}

function BlocoVazio({
  titulo,
  texto,
  aoFechar,
}: {
  titulo: string
  texto: string
  aoFechar: () => void
}) {
  return (
    <div className="surface grid place-items-center gap-3 px-6 py-10 text-center">
      <div className="grid size-11 place-items-center rounded-full border bg-accent text-brand-soft">
        <SearchX className="size-5" />
      </div>
      <h3 className="text-base font-medium">{titulo}</h3>
      <p className="max-w-sm text-sm text-muted-foreground">{texto}</p>
      <Button asChild className="mt-1 gap-2">
        <Link to="/" onClick={aoFechar}>
          <CirclePlus className="size-4" />
          {t("criacao.fonte.fazerPedido")}
        </Link>
      </Button>
    </div>
  )
}

function ListaDePedidos({
  lista,
  aoEscolher,
  aoFechar,
}: {
  lista: ListaDeFontes<PedidoResumo>
  aoEscolher: (f: Fonte) => void
  aoFechar: () => void
}) {
  if (lista.erro)
    return <ErroDeCarga erro={lista.erro} aoTentar={lista.tentar} />
  if (lista.carregando) return <Esqueleto />
  if (lista.itens.length === 0) {
    return (
      <BlocoVazio
        titulo={t("criacao.fonte.pedidoVazioTitulo")}
        texto={t("criacao.fonte.pedidoVazioTexto")}
        aoFechar={aoFechar}
      />
    )
  }
  return (
    <ul className="space-y-2.5">
      {lista.itens.map((p) => {
        const site = p.tipo === "site"
        const fonte = fonteDoPedido(p)
        return (
          <li key={p.id}>
            <LinhaDeFonte
              icone={
                site ? (
                  <Radar className="size-4" />
                ) : (
                  <Megaphone className="size-4" />
                )
              }
              titulo={fonte.nome}
              tipo={fonte.rotulo}
              meta={`${t("criacao.fonte.anuncios", { count: p.total })} · ${t("criacao.fonte.lidos", { count: p.lidas })} · ${fmtData(p.criadoEm)}`}
              aoEscolher={() => aoEscolher(fonte)}
            />
          </li>
        )
      })}
    </ul>
  )
}

function ListaDePerfis({
  lista,
  aoEscolher,
  aoFechar,
}: {
  lista: ListaDeFontes<PerfilResumo>
  aoEscolher: (f: Fonte) => void
  aoFechar: () => void
}) {
  if (lista.erro)
    return <ErroDeCarga erro={lista.erro} aoTentar={lista.tentar} />
  if (lista.carregando) return <Esqueleto />
  if (lista.itens.length === 0) {
    return (
      <BlocoVazio
        titulo={t("criacao.fonte.perfilVazioTitulo")}
        texto={t("criacao.fonte.perfilVazioTexto")}
        aoFechar={aoFechar}
      />
    )
  }
  return (
    <ul className="space-y-2.5">
      {lista.itens.map((p) => (
        <li key={p.id}>
          <LinhaDeFonte
            icone={<Sprout className="size-4" />}
            titulo={p.nome}
            tipo={`@${p.usuario}`}
            meta={`${t("criacao.fonte.publicacoesLidas", { count: p.lidas })} · ${fmtData(p.coletadoEm)}`}
            aoEscolher={() => aoEscolher(fonteDoPerfil(p))}
          />
        </li>
      ))}
    </ul>
  )
}

/** Passo 1: escolher entre o que já foi analisado, em duas abas (Anúncios e Orgânico). */
export function PassoFonte({
  fontes,
  aba,
  aoMudarAba,
  aoEscolher,
  aoFechar,
  focar,
}: {
  fontes: Fontes
  /** Nulo até a pessoa escolher: aí a aba padrão é a que tem o que clonar. */
  aba: Aba | null
  aoMudarAba: (a: Aba) => void
  aoEscolher: (f: Fonte) => void
  aoFechar: () => void
  /** Leva o foco para este passo ao aparecer (quando a pessoa volta do passo 2). */
  focar: boolean
}) {
  const topo = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (focar) topo.current?.focus()
  }, [focar])

  const { pedidos, perfis } = fontes
  const carregando = pedidos.carregando || perfis.carregando
  const semNada =
    !carregando &&
    !pedidos.erro &&
    !perfis.erro &&
    pedidos.itens.length === 0 &&
    perfis.itens.length === 0
  const padrao: Aba =
    !carregando && pedidos.itens.length === 0 && perfis.itens.length > 0
      ? "organico"
      : "anuncios"
  const ativa = aba ?? padrao

  return (
    <div ref={topo} tabIndex={-1} className="outline-none">
      {semNada ? (
        <BlocoVazio
          titulo={t("criacao.fonte.semNadaTitulo")}
          texto={t("criacao.fonte.semNadaTexto")}
          aoFechar={aoFechar}
        />
      ) : (
        <Tabs
          value={ativa}
          onValueChange={(v) =>
            aoMudarAba(v === "organico" ? "organico" : "anuncios")
          }
          className="gap-4"
        >
          <TabsList className="w-full sm:w-fit">
            <TabsTrigger value="anuncios" className="px-3">
              <Megaphone />
              {t("criacao.comum.anuncios")}
              {!pedidos.carregando &&
                !pedidos.erro &&
                ` · ${pedidos.itens.length}`}
            </TabsTrigger>
            <TabsTrigger value="organico" className="px-3">
              <Sprout />
              {t("criacao.comum.organico")}
              {!perfis.carregando &&
                !perfis.erro &&
                ` · ${perfis.itens.length}`}
            </TabsTrigger>
          </TabsList>
          <TabsContent value="anuncios">
            <ListaDePedidos
              lista={pedidos}
              aoEscolher={aoEscolher}
              aoFechar={aoFechar}
            />
          </TabsContent>
          <TabsContent value="organico">
            <ListaDePerfis
              lista={perfis}
              aoEscolher={aoEscolher}
              aoFechar={aoFechar}
            />
          </TabsContent>
        </Tabs>
      )}
    </div>
  )
}
