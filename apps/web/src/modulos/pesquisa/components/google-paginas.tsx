import { useState } from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { AlertTriangle, Camera, Check, FilterX, LoaderCircle, ScanSearch, ShoppingCart } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { t } from "@/lib/i18n"
import { apiGoogle } from "@/modulos/pesquisa/lib/api-google"
import { PAGINAS_POR_LEITURA_MAX, estaVarrendo, podeMarcarParaLer, type BuscaDetalhe, type PaginaDaBusca } from "@/modulos/pesquisa/lib/google"
import { contagemPorFiltro, filtrarPaginas, idsComCheckout, mostrarFiltros, type FiltroDePagina } from "@/modulos/pesquisa/lib/google-varredura"
import { FiltroDePaginas } from "./google-filtro-paginas"
import { SelosDaPagina } from "./google-selos"
import { EstadoVazio } from "./pedido-estado"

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
  if (p.statusLeitura === "na_fila" || p.statusLeitura === "lendo" || p.statusLeitura === "varrendo")
    return (
      <Badge variant="outline" className="gap-1.5 text-brand-soft">
        <LoaderCircle className="animate-spin" />
        {t(`pesquisa.google.leitura.${p.statusLeitura}`)}
      </Badge>
    )
  if (p.statusLeitura === "varrida")
    return (
      <Badge variant="outline" className="gap-1 text-muted-foreground">
        <ScanSearch />
        {t("pesquisa.google.leitura.varrida")}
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
  const marcadas = paginas.filter((p) => p.escolhida && podeMarcarParaLer(p))
  const aindaAbertas = paginas.filter(podeMarcarParaLer)
  const [filtro, setFiltro] = useState<FiltroDePagina>("todas")
  // O que a última marcação por checkout fez, dito na hora; some quando a pessoa mexe nas marcas de outro jeito.
  const [marcouCheckout, setMarcouCheckout] = useState<{ count: number; total: number } | null>(null)
  const comCheckout = idsComCheckout(paginas)
  // As páginas em andamento ainda podem ganhar ou perder checkout: marcar agora deixaria algumas de fora sem a pessoa saber.
  const varrendo = paginas.some(estaVarrendo)
  const comFiltros = mostrarFiltros(paginas)
  const visiveis = comFiltros ? filtrarPaginas(paginas, filtro) : paginas

  const escolher = useMutation({
    mutationFn: (ids: string[]) => apiGoogle.escolherPaginas(id, ids),
    onMutate: (ids) => {
      // A caixa muda na hora; o servidor confirma em seguida.
      cliente.setQueryData<BuscaDetalhe>(["busca-google", id], (antigo) =>
        antigo ? { ...antigo, paginas: antigo.paginas.map((p) => (podeMarcarParaLer(p) ? { ...p, escolhida: ids.includes(p.id) } : p)) } : antigo
      )
    },
    onSettled: () => {
      void cliente.invalidateQueries({ queryKey: ["busca-google", id] })
      void cliente.invalidateQueries({ queryKey: ["estimativa-leitura", id] })
    },
  })
  const alternar = (p: PaginaDaBusca) => {
    setMarcouCheckout(null)
    const ids = new Set(marcadas.map((x) => x.id))
    if (ids.has(p.id)) ids.delete(p.id)
    else ids.add(p.id)
    escolher.mutate([...ids])
  }
  const marcarQueVendem = () => {
    setMarcouCheckout(null)
    escolher.mutate(
      aindaAbertas
        .filter((p) => p.tipo && QUE_VENDEM.includes(p.tipo))
        .slice(0, PAGINAS_POR_LEITURA_MAX)
        .map((p) => p.id)
    )
  }
  const marcarComCheckout = () => {
    setMarcouCheckout({ count: comCheckout.ids.length, total: comCheckout.total })
    escolher.mutate(comCheckout.ids)
  }
  const limpar = () => {
    setMarcouCheckout(null)
    escolher.mutate([])
  }

  return (
    <div className="space-y-4">
      {comFiltros && <FiltroDePaginas valor={filtro} contagens={contagemPorFiltro(paginas)} aoMudar={setFiltro} />}

      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" size="sm" onClick={marcarQueVendem} disabled={escolher.isPending || aindaAbertas.length === 0}>
          {t("pesquisa.google.paginas.marcarQueVendem")}
        </Button>
        {comCheckout.total > 0 && (
          <Button type="button" variant="outline" size="sm" onClick={marcarComCheckout} disabled={escolher.isPending || varrendo} title={t(varrendo ? "pesquisa.google.paginas.marcarComCheckoutEspera" : "pesquisa.google.paginas.marcarComCheckoutDica")} className="gap-1.5">
            <ShoppingCart />
            {t("pesquisa.google.paginas.marcarComCheckout")}
          </Button>
        )}
        <Button type="button" variant="ghost" size="sm" onClick={limpar} disabled={escolher.isPending || marcadas.length === 0}>
          {t("pesquisa.google.paginas.limpar")}
        </Button>
        <p className="ml-auto text-xs text-muted-foreground tabular-nums">{t("pesquisa.google.paginas.marcadas", { count: marcadas.length })}</p>
      </div>
      {varrendo && comCheckout.total > 0 && <p className="text-xs text-muted-foreground">{t("pesquisa.google.paginas.marcarComCheckoutEspera")}</p>}
      {marcouCheckout && !escolher.isError && (
        <p role="status" className="text-xs text-muted-foreground">
          {marcouCheckout.count < marcouCheckout.total
            ? t("pesquisa.google.paginas.marcouComCheckoutCorte", { count: marcouCheckout.count, total: marcouCheckout.total })
            : t("pesquisa.google.paginas.marcouComCheckout", { count: marcouCheckout.count })}
        </p>
      )}

      {visiveis.length === 0 && filtro !== "todas" && (
        <EstadoVazio
          icone={<FilterX className="size-5" />}
          titulo={t("pesquisa.google.filtro.vazioTitulo")}
          texto={t("pesquisa.google.filtro.vazioTexto")}
          acao={
            <Button type="button" variant="outline" className="mt-2" onClick={() => setFiltro("todas")}>
              {t("pesquisa.google.filtro.limpar")}
            </Button>
          }
        />
      )}

      {(visiveis.length > 0 || filtro === "todas") && (
        <ul className="surface divide-y overflow-hidden">
          {visiveis.map((p) => (
            <li key={p.id} id={`pagina-${p.id}`} className={cn("flex gap-3 p-3.5 sm:p-4", p.tipo === "fora_do_assunto" && "opacity-60")}>
              <input
                type="checkbox"
                checked={p.escolhida && podeMarcarParaLer(p)}
                disabled={!podeMarcarParaLer(p) || escolher.isPending}
                onChange={() => alternar(p)}
                aria-label={t("pesquisa.google.paginas.marcar", { titulo: p.titulo || p.dominio })}
                className="mt-1 size-4 shrink-0 accent-[var(--brand)]"
              />
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-medium text-muted-foreground tabular-nums">#{p.posicao}</span>
                  <TipoBadge p={p} />
                  <EstadoBadge p={p} />
                  {p.temCaptura && (
                    <span role="img" title={t("pesquisa.google.paginas.captura")} aria-label={t("pesquisa.google.paginas.captura")} className="inline-flex text-muted-foreground">
                      <Camera className="size-3.5" aria-hidden />
                    </span>
                  )}
                </div>
                <button type="button" onClick={() => aoAbrir(p.id)} className="block text-left font-medium break-words underline-offset-4 hover:underline">
                  {p.titulo || p.dominio}
                </button>
                <p className="text-xs break-all text-muted-foreground">{p.dominio}</p>
                <SelosDaPagina p={p} />
                {p.trecho && <p className="line-clamp-2 text-sm text-muted-foreground">{p.trecho}</p>}
                {p.anunciosNoApp.total > 0 && (
                  <p className="text-xs text-brand-soft">{t("pesquisa.google.paginas.anunciosGuardados", { total: p.anunciosNoApp.total, ativos: p.anunciosNoApp.ativos })}</p>
                )}
                {p.erro && p.statusLeitura === "falhou" && <p className="text-xs text-destructive">{p.erro}</p>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
