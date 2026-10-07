import { Link } from "react-router"
import { ArrowRight, Heart } from "lucide-react"
import { ErroDeCarga } from "@/components/erro-de-carga"
import { Skeleton } from "@/components/ui/skeleton"
import { t } from "@/lib/i18n"
import { fmtInteiro } from "../lib/formato"
import { chipsDaConta, passouDoLimite } from "../lib/itens"
import { useItensDaEtiqueta } from "../lib/queries"
import { textoDaContagem } from "../lib/rotulos"
import { ItemDoPainel } from "./gosto-conteudos"

/** Quantos conteúdos o bloco mostra na página da pessoa. Os demais ficam no painel da conta, no Meu gosto. */
const NO_BLOCO = 4

/**
 * "O que você viu dele", na página de uma pessoa ou negócio (Pessoas e negócios): o que a pessoa curtiu, salvou e viu dele no Instagram,
 * a partir do arquivo do Meu gosto. Sem arquivo ou sem conta dele no arquivo, o bloco não aparece. Só lê o que já está guardado.
 */
export function BlocoGostoDaPessoa({ etiquetaId }: { etiquetaId: string }) {
  const q = useItensDaEtiqueta(etiquetaId)
  const dados = q.data
  if (q.error && !dados) {
    return (
      <section className="space-y-4">
        <Titulo />
        <ErroDeCarga erro={q.error} aoTentar={() => void q.refetch()} />
      </section>
    )
  }
  if (q.isLoading) {
    return (
      <section className="space-y-4" aria-busy>
        <Titulo />
        <Skeleton className="h-24 w-full rounded-xl" />
      </section>
    )
  }
  if (!dados || dados.itens.length === 0) return null

  const chips = chipsDaConta(dados.porTipo)
  const visiveis = dados.itens.slice(0, NO_BLOCO)
  return (
    <section className="space-y-4" aria-labelledby="gosto-da-pessoa">
      <Titulo />
      <ul className="flex flex-wrap items-center gap-1.5">
        {chips.map(({ tipo, n }) => (
          <li key={tipo} className="rounded-full border bg-accent/40 px-2 py-0.5 text-xs text-muted-foreground tabular-nums">
            {textoDaContagem(tipo, n)}
          </li>
        ))}
      </ul>
      <ul className="divide-y rounded-xl border bg-card/40">
        {visiveis.map((item) => (
          <ItemDoPainel key={item.id} item={item} />
        ))}
      </ul>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        {(dados.total > visiveis.length || passouDoLimite(dados.itens.length, dados.total)) && (
          <span className="text-muted-foreground">
            {t("gosto.pessoa.mostrando", { mostrando: fmtInteiro(visiveis.length), total: fmtInteiro(dados.total) })}
          </span>
        )}
        <Link to="/gosto" className="inline-flex min-h-6 items-center gap-1.5 text-brand-soft hover:underline">
          {t("gosto.pessoa.abrir")}
          <ArrowRight className="size-4" aria-hidden />
        </Link>
      </div>
    </section>
  )
}

function Titulo() {
  return (
    <div className="flex items-center gap-2">
      <Heart className="size-4 text-brand-soft" aria-hidden />
      <h2 id="gosto-da-pessoa" className="text-lg font-medium">
        {t("gosto.pessoa.titulo")}
      </h2>
    </div>
  )
}
