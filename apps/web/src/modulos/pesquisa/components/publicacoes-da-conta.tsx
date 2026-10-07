import { useMemo, useState } from "react"
import { Link } from "react-router"
import { useQuery } from "@tanstack/react-query"
import { motion } from "motion/react"
import { ArrowRight } from "lucide-react"
import { ErroDeCarga } from "@/components/erro-de-carga"
import { Skeleton } from "@/components/ui/skeleton"
import { ServidorFora } from "@/lib/api"
import { idiomaAtual, t } from "@/lib/i18n"
import { apiPesquisa } from "@/modulos/pesquisa/lib/api"
import type { Publicacao } from "@/modulos/pesquisa/lib/types"
import { PostCard } from "./post-card"
import { PostSheet } from "./post-sheet"

/** Quantas publicações a página da pessoa mostra por rede. A lista inteira, com filtros e análise, é a página da conta. */
const QUANTAS = 8

const grade = {
  oculto: {},
  visivel: { transition: { staggerChildren: 0.05 } },
}

/**
 * As melhores publicações de uma conta, direto na página da pessoa (sem o clique extra em "Abrir publicações"). Usa a mesma consulta da
 * página da conta, então abrir uma depois da outra não busca de novo. Conta sem publicações diz como coletar.
 */
export function PublicacoesDaConta({ contaId }: { contaId: string }) {
  const q = useQuery({
    // A mesma chave da página da conta (o idioma entra porque os perfis de exemplo trazem textos no idioma da tela).
    queryKey: ["perfil", contaId, idiomaAtual()],
    queryFn: () => apiPesquisa.obterPerfil(contaId),
    refetchInterval: (consulta) =>
      consulta.state.error instanceof ServidorFora ? 5000 : consulta.state.data?.progresso?.emAndamento ? 3000 : false,
  })
  const [aberta, setAberta] = useState<Publicacao | null>(null)
  const perfil = q.data
  const melhores = useMemo(
    () => [...(perfil?.publicacoes ?? [])].sort((a, b) => (b.nota ?? -Infinity) - (a.nota ?? -Infinity)).slice(0, QUANTAS),
    [perfil]
  )

  if (q.error && !perfil) return <ErroDeCarga erro={q.error} aoTentar={() => void q.refetch()} />
  if (q.isLoading || !perfil) {
    return (
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="aspect-[4/6] rounded-xl" />
        ))}
      </div>
    )
  }
  if (perfil.publicacoes.length === 0) {
    return <p className="rounded-xl border border-dashed p-5 text-sm text-muted-foreground">{t("pesquisa.acompanhado.semPublicacoes")}</p>
  }
  return (
    <div className="space-y-4">
      <motion.div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4" variants={grade} initial="oculto" animate="visivel">
        {melhores.map((p) => (
          <PostCard key={p.id} pub={p} aoAbrir={() => setAberta(p)} />
        ))}
      </motion.div>
      {perfil.publicacoes.length > melhores.length && (
        <p className="text-sm text-muted-foreground">
          {t("pesquisa.acompanhado.publicacoesResumo", { mostrando: melhores.length, total: perfil.publicacoes.length })}
        </p>
      )}
      <Link
        to={`/perfil/${encodeURIComponent(contaId)}`}
        className="inline-flex min-h-6 items-center gap-1.5 text-sm text-brand-soft hover:underline"
      >
        {t("pesquisa.acompanhado.verTodas")}
        <ArrowRight className="size-4" aria-hidden />
      </Link>
      <PostSheet pub={aberta} perfilId={perfil.id} exemplo={perfil.exemplo} aoFechar={() => setAberta(null)} />
    </div>
  )
}
