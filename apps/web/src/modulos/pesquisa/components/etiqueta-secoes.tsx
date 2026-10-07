import { useId, useState, type ReactNode } from "react"
import { Link } from "react-router"
import { motion } from "motion/react"
import {
  ArrowRight,
  ExternalLink,
  Globe,
  Megaphone,
  Search,
  Share2,
  WandSparkles,
  type LucideIcon,
} from "lucide-react"
import { ErroDeCarga } from "@/components/erro-de-carga"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { t } from "@/lib/i18n"
import {
  usePedidos,
  useBuscasGoogle,
  usePerfis,
  useAnunciosDaEtiqueta,
  usePaginasDaEtiqueta,
} from "@/modulos/pesquisa/lib/queries"
import type { PaginaDeEtiqueta } from "@/modulos/pesquisa/lib/api"
import { enderecoDaCaptura } from "@/modulos/pesquisa/lib/google-captura"
import { urlSegura } from "@/modulos/pesquisa/lib/google"
import { AcompanhadoCard } from "./acompanhado-card"
import { AnuncioCard } from "./anuncio-card"
import { AnuncioSheet } from "./anuncio-sheet"
import { GoogleBuscaCard } from "./google-busca-card"
import { SelosDaPagina } from "./google-selos"
import { PedidoCard } from "./pedido-card"
import { itemGrade } from "./post-card"

const grade = {
  oculto: {},
  visivel: { transition: { staggerChildren: 0.07 } },
}

/**
 * Uma seção da página de uma etiqueta: o que há dela numa tela, com os mesmos cartões da tela de origem. Sem itens, a seção
 * não aparece. Os selos dos cartões levam à página de outra etiqueta (aqui não há barra para filtrar).
 */
function SecaoDeLista<T extends { id: string }>({
  titulo,
  icone: Icone,
  itens,
  carregando,
  erro,
  aoTentar,
  colunas,
  cartao,
  total,
  resumo,
}: {
  titulo: string
  icone: LucideIcon
  itens: T[] | undefined
  carregando: boolean
  erro: Error | null
  aoTentar: () => void
  colunas: string
  cartao: (item: T) => ReactNode
  /** Quando a lista mostra só parte dos itens: o total que vai ao lado do título. */
  total?: number
  /** Uma frase curta sob o título (o que a lista mostra e o que ficou de fora). */
  resumo?: string
}) {
  const rotulo = useId()
  // Carregou e não veio nada: a contagem estava velha. A seção some em vez de mostrar um título vazio.
  if (!carregando && !erro && itens?.length === 0) return null
  return (
    <section aria-labelledby={rotulo} className="space-y-4">
      <div className="flex items-center gap-2">
        <Icone className="size-4 text-brand-soft" aria-hidden />
        <h2 id={rotulo} className="text-lg font-medium">
          {titulo}
        </h2>
        {itens && (
          <span className="text-sm text-muted-foreground tabular-nums">
            {total ?? itens.length}
          </span>
        )}
      </div>
      {resumo && itens && (
        <p className="-mt-2 text-sm text-muted-foreground">{resumo}</p>
      )}
      {erro && !itens ? (
        <ErroDeCarga erro={erro} aoTentar={aoTentar} />
      ) : carregando || !itens ? (
        <div className={colunas}>
          {[0, 1].map((i) => (
            <Skeleton key={i} className="h-[150px] rounded-xl" />
          ))}
        </div>
      ) : (
        <motion.div
          className={colunas}
          variants={grade}
          initial="oculto"
          animate="visivel"
        >
          {itens.map(cartao)}
        </motion.div>
      )}
    </section>
  )
}

/** Perfis acompanhados da etiqueta. */
export function SecaoOrganico({ etiqueta }: { etiqueta: string }) {
  const q = usePerfis(etiqueta)
  return (
    <SecaoDeLista
      titulo={t("pesquisa.etiquetas.secao.organico")}
      icone={Share2}
      itens={q.data?.acompanhados}
      carregando={q.isLoading}
      erro={q.error}
      aoTentar={() => void q.refetch()}
      colunas="grid gap-4 md:grid-cols-2 xl:grid-cols-3"
      cartao={(a) => <AcompanhadoCard key={a.id} acompanhado={a} />}
    />
  )
}

/** Pedidos de anúncios: por palavra ou pelo site do concorrente. */
export function SecaoPedidos({
  etiqueta,
  tipo,
}: {
  etiqueta: string
  tipo: "palavra" | "site"
}) {
  const q = usePedidos(tipo, etiqueta)
  return (
    <SecaoDeLista
      titulo={t(
        tipo === "palavra"
          ? "pesquisa.etiquetas.secao.anuncios"
          : "pesquisa.etiquetas.secao.concorrentes"
      )}
      icone={tipo === "palavra" ? Megaphone : Globe}
      itens={q.data}
      carregando={q.isLoading}
      erro={q.error}
      aoTentar={() => void q.refetch()}
      colunas="grid gap-4 md:grid-cols-2"
      cartao={(p) => <PedidoCard key={p.id} pedido={p} />}
    />
  )
}

/** Buscas no Google em que a etiqueta aparece. */
export function SecaoBuscas({ etiqueta }: { etiqueta: string }) {
  const q = useBuscasGoogle(etiqueta)
  return (
    <SecaoDeLista
      titulo={t("pesquisa.etiquetas.secao.buscas")}
      icone={Search}
      itens={q.data}
      carregando={q.isLoading}
      erro={q.error}
      aoTentar={() => void q.refetch()}
      colunas="grid gap-4 md:grid-cols-2"
      cartao={(b) => <GoogleBuscaCard key={b.id} busca={b} />}
    />
  )
}

/** Os criativos são do módulo Criação: aqui só a contagem e o caminho para a lista, já filtrada por esta etiqueta. */
export function SecaoCriativos({
  etiqueta,
  quantos,
}: {
  etiqueta: string
  quantos: number
}) {
  const rotulo = useId()
  return (
    <section aria-labelledby={rotulo} className="space-y-4">
      <div className="flex items-center gap-2">
        <WandSparkles className="size-4 text-brand-soft" aria-hidden />
        <h2 id={rotulo} className="text-lg font-medium">
          {t("pesquisa.etiquetas.secao.criativos")}
        </h2>
        <span className="text-sm text-muted-foreground tabular-nums">
          {quantos}
        </span>
      </div>
      <Button asChild variant="outline" className="h-9 gap-2">
        <Link to={`/criativos?etiqueta=${encodeURIComponent(etiqueta)}`}>
          {t("pesquisa.etiquetas.secao.verCriativos")}
          <ArrowRight className="size-4" aria-hidden />
        </Link>
      </Button>
    </section>
  )
}

/** Os anúncios da pessoa ou do negócio, com o cartão e o painel de detalhe do pedido de anúncios. Sem anúncios, a seção não aparece. */
export function SecaoAnunciosDele({ etiqueta }: { etiqueta: string }) {
  const q = useAnunciosDaEtiqueta(etiqueta)
  const [abertoId, setAbertoId] = useState<string | null>(null)
  const dados = q.data
  const aberto = abertoId ? (dados?.anuncios.find((a) => a.id === abertoId) ?? null) : null
  const maisAntigo =
    dados && dados.diasDoMaisAntigo !== null
      ? t("pesquisa.etiquetas.secao.anunciosMaisAntigo", {
          dias: t("pesquisa.dias.contagem", { count: dados.diasDoMaisAntigo }),
        })
      : ""
  return (
    <>
      <SecaoDeLista
        titulo={t("pesquisa.etiquetas.secao.anunciosDele")}
        icone={Megaphone}
        itens={dados?.anuncios}
        total={dados?.total}
        resumo={
          dados
            ? t("pesquisa.etiquetas.secao.anunciosResumo", {
                mostrando: dados.anuncios.length,
                total: dados.total,
                ativos: dados.ativos,
                maisAntigo,
              })
            : undefined
        }
        carregando={q.isLoading}
        erro={q.error}
        aoTentar={() => void q.refetch()}
        colunas="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
        cartao={(a) => <AnuncioCard key={a.id} anuncio={a} aoAbrir={() => setAbertoId(a.id)} />}
      />
      <AnuncioSheet anuncio={aberto} voltarPara={`/etiquetas/${etiqueta}`} aoFechar={() => setAbertoId(null)} />
    </>
  )
}

/** Uma página do Google da pessoa ou do negócio: miniatura do print, o que a varredura achou e o caminho para a página e para a busca. */
function PaginaDaEtiquetaCard({ p }: { p: PaginaDeEtiqueta }) {
  const [semPrint, setSemPrint] = useState(false)
  const endereco = urlSegura(p.url)
  return (
    <motion.div variants={itemGrade} className="surface flex flex-col overflow-hidden">
      {p.temCaptura && !semPrint ? (
        <img
          src={enderecoDaCaptura(p.buscaId, p.id)}
          alt={t("pesquisa.google.pagina.captura.alt", { titulo: p.titulo })}
          loading="lazy"
          onError={() => setSemPrint(true)}
          className="h-36 w-full bg-accent/40 object-cover object-top"
        />
      ) : (
        <div className="grid h-36 place-items-center bg-accent/30 text-muted-foreground" aria-hidden>
          <Globe className="size-6" />
        </div>
      )}
      <div className="flex flex-1 flex-col gap-2 p-3">
        <div className="space-y-0.5">
          <p className="truncate text-xs text-muted-foreground">{p.dominio}</p>
          <p className="line-clamp-2 text-sm leading-snug font-medium">{p.titulo}</p>
        </div>
        <SelosDaPagina p={p} />
        <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-xs">
          {endereco && (
            <a
              href={endereco}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-6 items-center gap-1 text-brand-soft hover:underline"
            >
              {t("pesquisa.etiquetas.secao.abrirPagina")}
              <ExternalLink className="size-3 shrink-0" aria-hidden />
            </a>
          )}
          <Link
            to={`/concorrentes/google/${encodeURIComponent(p.buscaId)}`}
            className="min-h-6 truncate text-muted-foreground hover:text-foreground"
          >
            {t("pesquisa.etiquetas.secao.paginaDaBusca", { termo: p.buscaTermo })}
          </Link>
        </div>
      </div>
    </motion.div>
  )
}

/** Os sites e páginas da pessoa ou do negócio nos resultados do Google. Sem páginas, a seção não aparece. */
export function SecaoPaginasDele({ etiqueta }: { etiqueta: string }) {
  const q = usePaginasDaEtiqueta(etiqueta)
  const dados = q.data
  return (
    <SecaoDeLista
      titulo={t("pesquisa.etiquetas.secao.paginasDele")}
      icone={Globe}
      itens={dados?.paginas}
      total={dados?.total}
      resumo={
        dados
          ? t("pesquisa.etiquetas.secao.paginasResumo", { mostrando: dados.paginas.length, total: dados.total })
          : undefined
      }
      carregando={q.isLoading}
      erro={q.error}
      aoTentar={() => void q.refetch()}
      colunas="grid gap-4 sm:grid-cols-2 xl:grid-cols-3"
      cartao={(p) => <PaginaDaEtiquetaCard key={p.id} p={p} />}
    />
  )
}
