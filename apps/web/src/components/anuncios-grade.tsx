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
import { NOME_FORMATO } from "@/lib/analise"
import type { Anuncio, Formato } from "@/lib/types"
import { AnuncioCard } from "./anuncio-card"
import { chaveDoAnuncio, plural, tituloDoAnuncio } from "./anuncios-util"

type FiltroFormato = "todos" | Formato
type Situacao = "todas" | "no-ar" | "encerrados"
type Ordem = "nota" | "dias" | "recentes" | "variacoes"

const FORMATOS: Formato[] = ["video", "imagem", "carrossel"]

const grade = {
  oculto: {},
  visivel: { transition: { staggerChildren: 0.025 } },
}

/** Sem acento e em minúsculas, para a busca não depender de como a pessoa digita. */
const simples = (t: string) =>
  t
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
      x[1].localeCompare(y[1], "pt-BR")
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
            Filtrando por <b className="font-medium">{destino.rotulo}</b>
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
              Tirar filtro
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
            aria-label="Filtrar por formato"
            className="flex-wrap"
          >
            <ToggleGroupItem value="todos">
              Todos · {base.length}
            </ToggleGroupItem>
            {FORMATOS.filter((f) => porFormato[f] > 0).map((f) => (
              <ToggleGroupItem key={f} value={f}>
                {NOME_FORMATO[f]} · {porFormato[f]}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <ToggleGroup
            type="single"
            variant="outline"
            value={situacao}
            onValueChange={(v) => v && setSituacao(v as Situacao)}
            aria-label="Filtrar por situação"
            className="flex-wrap"
          >
            <ToggleGroupItem value="todas">Todos</ToggleGroupItem>
            <ToggleGroupItem value="no-ar">No ar · {noAr}</ToggleGroupItem>
            <ToggleGroupItem value="encerrados">
              Encerrados · {base.length - noAr}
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
              placeholder="Buscar no título, no texto ou no anunciante"
              aria-label="Buscar nos anúncios"
              autoComplete="off"
              className="pl-8"
            />
          </div>
          <Select value={anuncianteAtivo} onValueChange={setAnunciante}>
            <SelectTrigger
              className="w-full"
              aria-label="Filtrar por anunciante"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todos os anunciantes</SelectItem>
              {anunciantes.map(([id, nome]) => (
                <SelectItem key={id} value={id}>
                  {nome}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={ordem} onValueChange={(v) => setOrdem(v as Ordem)}>
            <SelectTrigger className="w-full" aria-label="Ordenar os anúncios">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="nota">Melhor nota</SelectItem>
              <SelectItem value="dias">Mais tempo no ar</SelectItem>
              <SelectItem value="recentes">Mais recentes</SelectItem>
              <SelectItem value="variacoes">Mais variações</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <p role="status" className="tabular-nums">
            Mostrando {lista.length} de{" "}
            {plural(base.length, "anúncio", "anúncios")}
          </p>
          {filtrando && (
            <Button type="button" variant="ghost" size="sm" onClick={limpar}>
              Limpar filtros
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
            Nenhum anúncio com esses filtros
          </h3>
          <p className="max-w-sm text-sm text-muted-foreground">
            Tire um filtro ou mude a busca para ver mais anúncios.
          </p>
          <Button type="button" variant="outline" onClick={limpar}>
            Limpar filtros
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
