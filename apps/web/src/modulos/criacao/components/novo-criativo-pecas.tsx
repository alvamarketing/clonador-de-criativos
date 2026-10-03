import { useEffect, useRef } from "react"
import { useQuery } from "@tanstack/react-query"
import { Info, SearchX } from "lucide-react"
import { Aviso } from "@/components/aviso"
import { EmptyState } from "@/components/empty-state"
import { ErroDeCarga } from "@/components/erro-de-carga"
import { Skeleton } from "@/components/ui/skeleton"
import { fmtData } from "@/lib/analise"
import { t } from "@/lib/i18n"
import { nomeDoFormato } from "@/modulos/pesquisa/lib/analise"
import { apiPesquisa } from "@/modulos/pesquisa/lib/api"
import type { Perfil, PedidoDetalhe, Publicacao } from "@/modulos/pesquisa/lib/types"
import { motivoDeBloqueio } from "@/modulos/pesquisa/lib/bloqueio"
import {
  motivoDeBloqueioAnuncio,
  textoDeDias,
  tituloDoAnuncio,
} from "@/modulos/pesquisa/components/anuncios-util"
import { Cover } from "@/modulos/pesquisa/components/cover"
import { FormatIcon } from "@/modulos/pesquisa/components/format-icon"
import type { Fonte } from "./novo-criativo-fonte"
import { ScoreRing } from "@/components/score-ring"

/** Para onde o Voltar do clonar leva depois que a peça é escolhida aqui. */
const VOLTAR_PARA = "/criativos"

/** Uma peça de uma fonte, no mesmo formato para anúncio e para orgânico. */
export interface Peca {
  id: string
  /** Perfil da peça: o do anunciante (anúncio) ou o do Instagram (orgânico). O clonar usa este id. */
  perfilId: string
  pub: Publicacao
  titulo: string
  nota: number | null
  /** "12 dias no ar" para anúncio, a data de publicação para orgânico. */
  detalhe: string
  /** Por que não dá para clonar. Nulo quando dá. */
  motivo: string | null
}

export const destinoDaPeca = (p: Peca) =>
  `/clonar/${p.perfilId}/${p.id}?de=${encodeURIComponent(VOLTAR_PARA)}`

function pecasDoPedido(d: PedidoDetalhe): Peca[] {
  return d.anuncios.map((a) => ({
    id: a.id,
    perfilId: a.perfilId,
    pub: a,
    titulo: tituloDoAnuncio(a),
    nota: a.notaAnuncio,
    detalhe: textoDeDias(a.diasNoAr),
    motivo: motivoDeBloqueioAnuncio(a),
  }))
}

function pecasDoPerfil(p: Perfil): Peca[] {
  return p.publicacoes.map((pub) => ({
    id: pub.id,
    perfilId: p.id,
    pub,
    // O gancho já aparece escrito na capa: aqui entra o resumo, que diz do que o post trata.
    titulo:
      pub.resumo ||
      pub.gancho ||
      pub.legenda.slice(0, 90) ||
      t("criacao.pecas.semTexto"),
    nota: pub.nota,
    detalhe: fmtData(pub.publicadoEm),
    motivo: motivoDeBloqueio(pub),
  }))
}

/** Maior nota primeiro. Peça sem nota vai para o fim e mantém a ordem em que veio. */
const porNota = (a: Peca, b: Peca) => (b.nota ?? -1) - (a.nota ?? -1)

/** Uma frase com o motivo mais comum entre as peças que não podem ser clonadas. */
function explicarBloqueio(fora: Peca[]): string {
  if (fora.every((p) => p.pub.formato === "video"))
    return t("criacao.pecas.soVideos")
  const contagem = new Map<string, number>()
  for (const p of fora)
    if (p.motivo) contagem.set(p.motivo, (contagem.get(p.motivo) ?? 0) + 1)
  const [maisComum] = [...contagem.entries()].sort((x, y) => y[1] - x[1])
  return maisComum ? maisComum[0] : t("criacao.pecas.naoProntas")
}

function usePecas(fonte: Fonte) {
  const pedido = useQuery({
    queryKey: ["pedido", fonte.id],
    queryFn: () => apiPesquisa.obterPedido(fonte.id),
    enabled: fonte.tipo === "pedido",
  })
  const perfil = useQuery({
    queryKey: ["perfil", fonte.id],
    queryFn: () => apiPesquisa.obterPerfil(fonte.id),
    enabled: fonte.tipo === "perfil",
  })
  const consulta = fonte.tipo === "pedido" ? pedido : perfil
  let pecas: Peca[] | null = null
  if (fonte.tipo === "pedido" && pedido.data) pecas = pecasDoPedido(pedido.data)
  if (fonte.tipo === "perfil" && perfil.data) pecas = pecasDoPerfil(perfil.data)
  return {
    pecas,
    carregando: consulta.isPending,
    erro: consulta.error,
    tentar: () => void consulta.refetch(),
  }
}

function CartaoDaPeca({
  peca: p,
  aoEscolher,
}: {
  peca: Peca
  aoEscolher: () => void
}) {
  return (
    <button
      type="button"
      onClick={aoEscolher}
      className="surface surface-hover flex w-full flex-col overflow-hidden text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      <div className="relative">
        <Cover pub={p.pub} />
        {p.nota !== null && (
          <ScoreRing
            nota={p.nota}
            className="absolute top-2 right-2 rounded-full bg-background/75 backdrop-blur"
          />
        )}
      </div>
      <div className="space-y-1.5 p-3">
        <p className="line-clamp-2 text-sm leading-snug font-medium break-words">
          {p.titulo}
        </p>
        <p className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
          <FormatIcon formato={p.pub.formato} className="shrink-0" />
          <span className="truncate tabular-nums">
            {nomeDoFormato(p.pub.formato)} · {p.detalhe}
          </span>
        </p>
      </div>
    </button>
  )
}

const GRADE = "grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4"

/** Passo 2: as peças da fonte escolhida que podem ser clonadas, da maior nota para a menor. */
export function PassoPecas({
  fonte,
  aoEscolher,
}: {
  fonte: Fonte
  aoEscolher: (p: Peca) => void
}) {
  const { pecas, carregando, erro, tentar } = usePecas(fonte)

  // Quem chega do passo 1 estava num botão que sumiu: o foco vai para este passo.
  const topo = useRef<HTMLDivElement>(null)
  useEffect(() => {
    topo.current?.focus()
  }, [])

  const clonaveis = pecas?.filter((p) => p.motivo === null).sort(porNota) ?? []
  const fora = pecas?.filter((p) => p.motivo !== null) ?? []

  return (
    <div ref={topo} tabIndex={-1} className="space-y-4 outline-none">
      <div className="space-y-1">
        <p className="eyebrow">{fonte.rotulo}</p>
        <h3 className="text-base font-medium break-words">{fonte.nome}</h3>
      </div>

      {erro ? (
        <ErroDeCarga erro={erro} aoTentar={tentar} />
      ) : carregando || !pecas ? (
        <div className={GRADE} aria-hidden>
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="aspect-[4/6] rounded-xl" />
          ))}
        </div>
      ) : pecas.length === 0 ? (
        <EmptyState
          icone={<SearchX className="size-5" />}
          titulo={t("criacao.pecas.vaziaTitulo")}
          texto={t("criacao.pecas.vaziaTexto")}
        />
      ) : clonaveis.length === 0 ? (
        <Aviso icone={<Info className="size-4" />} tom="atencao">
          <b className="font-medium">
            {t("criacao.pecas.nenhumaClonavel", { total: pecas.length })}
          </b>{" "}
          {explicarBloqueio(fora)}
        </Aviso>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            {fora.length === 0
              ? t("criacao.pecas.melhorNota")
              : t("criacao.pecas.algumasClonaveis", {
                  clonaveis: clonaveis.length,
                  total: pecas.length,
                })}
          </p>
          <ul className={GRADE}>
            {clonaveis.map((p) => (
              <li key={p.id} className="flex">
                <CartaoDaPeca peca={p} aoEscolher={() => aoEscolher(p)} />
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}
