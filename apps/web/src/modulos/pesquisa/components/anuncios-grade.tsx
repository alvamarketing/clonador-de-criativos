import { useMemo, useState } from "react"
import { motion } from "motion/react"
import { Filter, Search, SearchX, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { Trans } from "@/components/trans"
import { localeAtual, t } from "@/lib/i18n"
import { nomeDoFormato } from "@/modulos/pesquisa/lib/analise"
import type { Anuncio, Formato } from "@/modulos/pesquisa/lib/types"
import { AnuncioCard } from "./anuncio-card"
import { chaveDoAnuncio, tituloDoAnuncio } from "./anuncios-util"

type FiltroFormato = "todos" | Formato
type Situacao = "todas" | "no-ar" | "encerrados"
type Ordem = "nota" | "dias" | "recentes" | "variacoes"

const FORMATOS: Formato[] = ["video", "imagem", "carrossel"]

const grade = {
  oculto: {},
  visivel: { transition: { staggerChildren: 0.025 } },
}

/** Sem acento e em minúsculas, para a busca não depender de como a pessoa digita. */
const simples = (texto: string) =>
  texto
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()

const tempo = (iso: string | null) =>
  iso ? new Date(iso).getTime() : -Infinity

const CHAVE_DE_ORDEM: Record<Ordem, (a: Anuncio) => number> = {
  nota: (a) => a.notaAnuncio ?? -1,
  dias: (a) => a.diasNoAr ?? -1,
  recentes: (a) => tempo(a.anuncio.inicio),
  variacoes: (a) => a.anuncio.duplicados,
}

export interface FiltroDeDestino {
  chave: string
  /** Como aparece no chip, por exemplo "/oferta". */
  rotulo: string
}

/** Filtros, ordenação e a grade de anúncios. Quem usa decide o que acontece ao clicar num anúncio. */
export function AnunciosGrade({
  anuncios,
  aoAbrir,
  destino = null,
  aoTirarDestino,
}: {
  anuncios: Anuncio[]
  aoAbrir: (a: Anuncio) => void
  /** Filtro por página de destino, controlado por quem usa. */
  destino?: FiltroDeDestino | null
  aoTirarDestino?: () => void
}) {
  const [formato, setFormato] = useState<FiltroFormato>("todos")
  const [situacao, setSituacao] = useState<Situacao>("todas")
  const [anunciante, setAnunciante] = useState("todos")
  const [busca, setBusca] = useState("")
  const [ordem, setOrdem] = useState<Ordem>("nota")

  const base = useMemo(
    () =>
      destino
        ? anuncios.filter((a) => chaveDoAnuncio(a) === destino.chave)
        : anuncios,
    [anuncios, destino]
  )
  const porFormato = useMemo(
    () =>
      Object.fromEntries(
        FORMATOS.map((f) => [f, base.filter((a) => a.formato === f).length])
      ) as Record<Formato, number>,
    [base]
  )
  const noAr = base.filter((a) => a.anuncio.ativo).length
  const anunciantes = useMemo(() => {
    const nomes = new Map<string, string>()
    for (const a of base) nomes.set(a.anuncio.pageId, a.anunciante)
    return [...nomes.entries()].sort((x, y) =>
      x[1].localeCompare(y[1], localeAtual())
    )
  }, [base])

  // Um filtro que deixou de existir (por exemplo, depois de trocar a página de destino) volta para "todos".
  const formatoAtivo =
    formato !== "todos" && porFormato[formato] === 0 ? "todos" : formato
  const anuncianteAtivo = anunciantes.some(([id]) => id === anunciante)
    ? anunciante
    : "todos"
  const termo = simples(busca.trim())
  const filtrando =
    formatoAtivo !== "todos" ||
    situacao !== "todas" ||
    anuncianteAtivo !== "todos" ||
    termo !== ""

  const lista = useMemo(() => {
    const filtrados = base.filter((a) => {
      if (formatoAtivo !== "todos" && a.formato !== formatoAtivo) return false
      if (situacao === "no-ar" && !a.anuncio.ativo) return false
      if (situacao === "encerrados" && a.anuncio.ativo) return false
      if (anuncianteAtivo !== "todos" && a.anuncio.pageId !== anuncianteAtivo)
        return false
      if (
        termo &&
        !simples(
          `${tituloDoAnuncio(a)} ${a.anuncio.texto} ${a.anunciante}`
        ).includes(termo)
      )
        return false
      return true
    })
    const chave = CHAVE_DE_ORDEM[ordem]
    // Empate na ordem escolhida: o que está há mais tempo no ar vem primeiro.
    return filtrados.sort(
      (x, y) => chave(y) - chave(x) || (y.diasNoAr ?? -1) - (x.diasNoAr ?? -1)
    )
  }, [base, formatoAtivo, situacao, anuncianteAtivo, termo, ordem])

  const limpar = () => {
    setFormato("todos")
    setSituacao("todas")
    setAnunciante("todos")
    setBusca("")
  }

  return (
    <div className="space-y-5">
      {destino && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-brand/40 bg-brand/10 px-3 py-2 text-sm">
          <Filter className="size-4 shrink-0 text-brand-soft" />
          <span className="min-w-0 break-all">
            <Trans
              chave="pesquisa.grade.filtrando"
              params={{ rotulo: destino.rotulo }}
              componentes={{ b: <b className="font-medium" /> }}
            />
          </span>
          {aoTirarDestino && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={aoTirarDestino}
              className="ml-auto gap-1"
            >
              <X />
              {t("pesquisa.grade.tirarFiltro")}
            </Button>
          )}
        </div>
      )}

      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <ToggleGroup
            type="single"
            variant="outline"
            value={formatoAtivo}
            onValueChange={(v) => v && setFormato(v as FiltroFormato)}
            aria-label={t("pesquisa.grade.filtrarFormato")}
            className="flex-wrap"
          >
            <ToggleGroupItem value="todos">
              {t("pesquisa.grade.todos")} · {base.length}
            </ToggleGroupItem>
            {FORMATOS.filter((f) => porFormato[f] > 0).map((f) => (
              <ToggleGroupItem key={f} value={f}>
                {nomeDoFormato(f)} · {porFormato[f]}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <ToggleGroup
            type="single"
            variant="outline"
            value={situacao}
            onValueChange={(v) => v && setSituacao(v as Situacao)}
            aria-label={t("pesquisa.grade.filtrarSituacao")}
            className="flex-wrap"
          >
            <ToggleGroupItem value="todas">
              {t("pesquisa.grade.todos")}
            </ToggleGroupItem>
            <ToggleGroupItem value="no-ar">
              {t("pesquisa.anuncio.noAr")} · {noAr}
            </ToggleGroupItem>
            <ToggleGroupItem value="encerrados">
              {t("pesquisa.grade.encerrados")} · {base.length - noAr}
            </ToggleGroupItem>
          </ToggleGroup>
        </div>

        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_200px_190px]">
          <div className="relative sm:col-span-2 lg:col-span-1">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder={t("pesquisa.grade.buscaPlaceholder")}
              aria-label={t("pesquisa.grade.buscaRotulo")}
              autoComplete="off"
              className="pl-8"
            />
          </div>
          <Select value={anuncianteAtivo} onValueChange={setAnunciante}>
            <SelectTrigger
              className="w-full"
              aria-label={t("pesquisa.grade.filtrarAnunciante")}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">
                {t("pesquisa.grade.todosAnunciantes")}
              </SelectItem>
              {anunciantes.map(([id, nome]) => (
                <SelectItem key={id} value={id}>
                  {nome}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={ordem} onValueChange={(v) => setOrdem(v as Ordem)}>
            <SelectTrigger
              className="w-full"
              aria-label={t("pesquisa.grade.ordenar")}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="nota">
                {t("pesquisa.grade.ordem.nota")}
              </SelectItem>
              <SelectItem value="dias">
                {t("pesquisa.grade.ordem.dias")}
              </SelectItem>
              <SelectItem value="recentes">
                {t("pesquisa.grade.ordem.recentes")}
              </SelectItem>
              <SelectItem value="variacoes">
                {t("pesquisa.grade.ordem.variacoes")}
              </SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <p role="status" className="tabular-nums">
            {t("pesquisa.grade.mostrando", {
              count: base.length,
              mostrados: lista.length,
            })}
          </p>
          {filtrando && (
            <Button type="button" variant="ghost" size="sm" onClick={limpar}>
              {t("pesquisa.grade.limpar")}
            </Button>
          )}
        </div>
      </div>

      {lista.length === 0 ? (
        <div className="surface grid place-items-center gap-3 px-6 py-12 text-center">
          <div className="grid size-12 place-items-center rounded-full border bg-accent text-brand-soft">
            <SearchX className="size-5" />
          </div>
          <h3 className="text-lg font-medium">
            {t("pesquisa.grade.vazioTitulo")}
          </h3>
          <p className="max-w-sm text-sm text-muted-foreground">
            {t("pesquisa.grade.vazioTexto")}
          </p>
          <Button type="button" variant="outline" onClick={limpar}>
            {t("pesquisa.grade.limpar")}
          </Button>
        </div>
      ) : (
        <motion.div
          key={`${formatoAtivo}-${situacao}-${anuncianteAtivo}-${ordem}-${destino?.chave ?? ""}`}
          className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-4"
          variants={grade}
          initial="oculto"
          animate="visivel"
        >
          {lista.map((a) => (
            <AnuncioCard key={a.id} anuncio={a} aoAbrir={() => aoAbrir(a)} />
          ))}
        </motion.div>
      )}
    </div>
  )
}
