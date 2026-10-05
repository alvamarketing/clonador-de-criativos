import { useId, type ReactNode } from "react"
import { Link } from "react-router"
import { motion } from "motion/react"
import {
  ArrowRight,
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
} from "@/modulos/pesquisa/lib/queries"
import { AcompanhadoCard } from "./acompanhado-card"
import { GoogleBuscaCard } from "./google-busca-card"
import { PedidoCard } from "./pedido-card"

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
}: {
  titulo: string
  icone: LucideIcon
  itens: T[] | undefined
  carregando: boolean
  erro: Error | null
  aoTentar: () => void
  colunas: string
  cartao: (item: T) => ReactNode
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
            {itens.length}
          </span>
        )}
      </div>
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
