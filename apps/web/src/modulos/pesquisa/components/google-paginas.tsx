import { useMutation, useQueryClient } from "@tanstack/react-query"
import { AlertTriangle, Check, LoaderCircle } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { t } from "@/lib/i18n"
import { apiGoogle } from "@/modulos/pesquisa/lib/api-google"
import { PAGINAS_POR_LEITURA_MAX, type BuscaDetalhe, type PaginaDaBusca } from "@/modulos/pesquisa/lib/google"

const mudavel = (p: PaginaDaBusca) => p.statusLeitura === "nao_lida" || p.statusLeitura === "falhou"
const QUE_VENDEM = ["venda_direta", "captura"]

function TipoBadge({ p }: { p: PaginaDaBusca }) {
  if (!p.tipo) return <Badge variant="outline" className="text-muted-foreground">{t("pesquisa.google.tipo.incerto")}</Badge>
  const vende = QUE_VENDEM.includes(p.tipo)
  return (
    <Badge variant="outline" className={vende ? "text-brand-soft" : "text-muted-foreground"}>
      {t(`pesquisa.google.tipo.${p.tipo}`)}
    </Badge>
  )
}

function EstadoBadge({ p }: { p: PaginaDaBusca }) {
  if (p.statusLeitura === "lida")
    return (
      <Badge variant="outline" className="gap-1 text-ok">
        <Check />
        {t("pesquisa.google.leitura.lida")}
      </Badge>
    )
  if (p.statusLeitura === "na_fila" || p.statusLeitura === "lendo")
    return (
      <Badge variant="outline" className="gap-1.5 text-brand-soft">
        <LoaderCircle className="animate-spin" />
        {t(`pesquisa.google.leitura.${p.statusLeitura}`)}
      </Badge>
    )
  if (p.statusLeitura === "falhou")
    return (
      <Badge variant="destructive">
        <AlertTriangle />
        {t("pesquisa.google.leitura.falhou")}
      </Badge>
    )
  return null
}

/** As páginas que o Google mostrou. A pessoa marca quais ler; o botão de ler fica na faixa de ação, no topo da busca. */
export function GooglePaginas({ detalhe, aoAbrir }: { detalhe: BuscaDetalhe; aoAbrir: (id: string) => void }) {
  const cliente = useQueryClient()
  const id = detalhe.busca.id
  const paginas = detalhe.paginas
  const marcadas = paginas.filter((p) => p.escolhida && mudavel(p))
  const aindaAbertas = paginas.filter(mudavel)

  const escolher = useMutation({
    mutationFn: (ids: string[]) => apiGoogle.escolherPaginas(id, ids),
    onMutate: (ids) => {
      // A caixa muda na hora; o servidor confirma em seguida.
      cliente.setQueryData<BuscaDetalhe>(["busca-google", id], (antigo) =>
        antigo ? { ...antigo, paginas: antigo.paginas.map((p) => (mudavel(p) ? { ...p, escolhida: ids.includes(p.id) } : p)) } : antigo
      )
    },
    onSettled: () => {
      void cliente.invalidateQueries({ queryKey: ["busca-google", id] })
      void cliente.invalidateQueries({ queryKey: ["estimativa-leitura", id] })
    },
  })
  const alternar = (p: PaginaDaBusca) => {
    const ids = new Set(marcadas.map((x) => x.id))
    if (ids.has(p.id)) ids.delete(p.id)
    else ids.add(p.id)
    escolher.mutate([...ids])
  }
  const marcarQueVendem = () =>
    escolher.mutate(
      aindaAbertas
        .filter((p) => p.tipo && QUE_VENDEM.includes(p.tipo))
        .slice(0, PAGINAS_POR_LEITURA_MAX)
        .map((p) => p.id)
    )

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" size="sm" onClick={marcarQueVendem} disabled={escolher.isPending || aindaAbertas.length === 0}>
          {t("pesquisa.google.paginas.marcarQueVendem")}
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={() => escolher.mutate([])} disabled={escolher.isPending || marcadas.length === 0}>
          {t("pesquisa.google.paginas.limpar")}
        </Button>
        <p className="ml-auto text-xs text-muted-foreground tabular-nums">{t("pesquisa.google.paginas.marcadas", { count: marcadas.length })}</p>
      </div>

      <ul className="surface divide-y overflow-hidden">
        {paginas.map((p) => (
          <li key={p.id} id={`pagina-${p.id}`} className={cn("flex gap-3 p-3.5 sm:p-4", p.tipo === "fora_do_assunto" && "opacity-60")}>
            <input
              type="checkbox"
              checked={p.escolhida && mudavel(p)}
              disabled={!mudavel(p) || escolher.isPending}
              onChange={() => alternar(p)}
              aria-label={t("pesquisa.google.paginas.marcar", { titulo: p.titulo || p.dominio })}
              className="mt-1 size-4 shrink-0 accent-[var(--brand)]"
            />
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-muted-foreground tabular-nums">#{p.posicao}</span>
                <TipoBadge p={p} />
                <EstadoBadge p={p} />
              </div>
              <button type="button" onClick={() => aoAbrir(p.id)} className="block text-left font-medium break-words underline-offset-4 hover:underline">
                {p.titulo || p.dominio}
              </button>
              <p className="text-xs break-all text-muted-foreground">{p.dominio}</p>
              {p.trecho && <p className="line-clamp-2 text-sm text-muted-foreground">{p.trecho}</p>}
              {p.anunciosNoApp.total > 0 && (
                <p className="text-xs text-brand-soft">{t("pesquisa.google.paginas.anunciosGuardados", { total: p.anunciosNoApp.total, ativos: p.anunciosNoApp.ativos })}</p>
              )}
              {p.erro && p.statusLeitura === "falhou" && <p className="text-xs text-destructive">{p.erro}</p>}
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}
