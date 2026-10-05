import { useEffect, useMemo, useState } from "react"
import { Link } from "react-router"
import { motion } from "motion/react"
import {
  Info,
  Megaphone,
  Radar,
  SearchX,
  Sprout,
  WandSparkles,
} from "lucide-react"
import { Aviso } from "@/components/aviso"
import { CriativoCard, nomeDoEstado } from "@/modulos/criacao/components/criativo-card"
import { EmptyState } from "@/components/empty-state"
import { ErroDeCarga } from "@/components/erro-de-carga"
import { NovoCriativoDialog } from "@/modulos/criacao/components/novo-criativo-dialog"
import { PageHeader } from "@/components/page-header"
import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { localeAtual, t } from "@/lib/i18n"
import { useCriativos } from "@/modulos/criacao/lib/queries"
import type { CriativoResumo } from "@/modulos/criacao/lib/types"
import {
  FiltroEtiquetas,
  VazioDaEtiqueta,
} from "@/modulos/pesquisa/components/filtro-etiquetas"
import { useFiltroDeEtiqueta } from "@/modulos/pesquisa/lib/filtro-etiqueta"

type Estado = "todos" | CriativoResumo["status"]
const ESTADOS: Estado[] = ["todos", "rascunho", "gerando", "pronto", "erro"]
const rotuloDoEstado = (e: Estado) =>
  e === "todos" ? t("criacao.criativos.todos") : nomeDoEstado(e)

/** Valor do seletor para "sem filtro de marca": o seletor não aceita texto vazio. */
const TODAS_AS_MARCAS = "__todas__"

const grade = {
  oculto: {},
  visivel: { transition: { staggerChildren: 0.035 } },
}

function Vazio({ aoNovo }: { aoNovo: () => void }) {
  return (
    <div className="surface grid place-items-center gap-3 px-6 py-16 text-center">
      <div className="grid size-12 place-items-center rounded-full border bg-accent text-brand-soft">
        <WandSparkles className="size-5" />
      </div>
      <h3 className="text-lg font-medium">
        {t("criacao.criativos.vazioTitulo")}
      </h3>
      <p className="max-w-md text-sm text-muted-foreground">
        {t("criacao.criativos.vazioTexto")}
      </p>
      <div className="mt-2 flex flex-wrap justify-center gap-2">
        <Button className="gap-2" onClick={aoNovo} aria-haspopup="dialog">
          <WandSparkles className="size-4" />
          {t("criacao.criativos.novo")}
        </Button>
        <Button asChild variant="outline" className="gap-2">
          <Link to="/anuncios">
            <Megaphone className="size-4" />
            {t("criacao.comum.anuncios")}
          </Link>
        </Button>
        <Button asChild variant="outline" className="gap-2">
          <Link to="/concorrentes">
            <Radar className="size-4" />
            {t("criacao.comum.concorrentes")}
          </Link>
        </Button>
        <Button asChild variant="outline" className="gap-2">
          <Link to="/organico">
            <Sprout className="size-4" />
            {t("criacao.comum.organico")}
          </Link>
        </Button>
      </div>
    </div>
  )
}

function Esqueleto() {
  return (
    <div className="grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 md:grid-cols-3 md:gap-4 xl:grid-cols-4">
      {Array.from({ length: 8 }).map((_, i) => (
        <Skeleton key={i} className="aspect-[4/6] rounded-xl" />
      ))}
    </div>
  )
}

function Lista({
  criativos,
  aoEscolherEtiqueta,
}: {
  criativos: CriativoResumo[]
  aoEscolherEtiqueta: (id: string) => void
}) {
  const [estado, setEstado] = useState<Estado>("todos")
  const [marca, setMarca] = useState(TODAS_AS_MARCAS)
  // O "agora" da tela anda de minuto em minuto, para o "há 3 h" não ficar parado com a página aberta.
  const [agora, setAgora] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setAgora(Date.now()), 60_000)
    return () => clearInterval(id)
  }, [])

  const marcas = useMemo(
    () =>
      [...new Set(criativos.map((c) => c.marca))].sort((a, b) =>
        a.localeCompare(b, localeAtual())
      ),
    [criativos]
  )
  // As contagens seguem a marca escolhida: o número ao lado de cada estado é o que aparece ao clicar nele.
  const daMarca = useMemo(
    () =>
      marca === TODAS_AS_MARCAS
        ? criativos
        : criativos.filter((c) => c.marca === marca),
    [criativos, marca]
  )
  const contagem = (e: Estado) =>
    e === "todos"
      ? daMarca.length
      : daMarca.filter((c) => c.status === e).length
  const visiveis =
    estado === "todos" ? daMarca : daMarca.filter((c) => c.status === estado)

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <ToggleGroup
          type="single"
          variant="outline"
          value={estado}
          onValueChange={(v) => v && setEstado(v as Estado)}
          aria-label={t("criacao.criativos.filtrarEstado")}
          className="max-w-full flex-wrap"
        >
          {ESTADOS.map((e) => (
            <ToggleGroupItem key={e} value={e}>
              {rotuloDoEstado(e)} · {contagem(e)}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        {marcas.length > 1 && (
          <Select value={marca} onValueChange={setMarca}>
            <SelectTrigger
              className="w-[210px] max-w-full"
              aria-label={t("criacao.criativos.filtrarMarca")}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={TODAS_AS_MARCAS}>
                {t("criacao.criativos.todasMarcas")}
              </SelectItem>
              {marcas.map((m) => (
                <SelectItem key={m} value={m}>
                  {m}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>

      {visiveis.length === 0 ? (
        <EmptyState
          icone={<SearchX className="size-5" />}
          titulo={t("criacao.criativos.filtroVazioTitulo")}
          texto={t("criacao.criativos.filtroVazioTexto")}
        />
      ) : (
        <motion.div
          key={`${estado}-${marca}`}
          className="grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 md:grid-cols-3 md:gap-4 xl:grid-cols-4"
          variants={grade}
          initial="oculto"
          animate="visivel"
        >
          {visiveis.map((c) => (
            <CriativoCard
              key={c.id}
              c={c}
              agora={agora}
              aoEscolherEtiqueta={aoEscolherEtiqueta}
            />
          ))}
        </motion.div>
      )}
    </div>
  )
}

export function CriativosPage() {
  const { etiqueta, definir } = useFiltroDeEtiqueta()
  const { data, isLoading, error, refetch } = useCriativos(etiqueta)
  const [novoAberto, setNovoAberto] = useState(false)
  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow={t("criacao.menu.grupo")}
        titulo={t("criacao.menu.criativos")}
        descricao={t("criacao.criativos.descricao")}
        acao={
          <Button
            className="gap-2"
            onClick={() => setNovoAberto(true)}
            aria-haspopup="dialog"
          >
            <WandSparkles className="size-4" />
            {t("criacao.criativos.novo")}
          </Button>
        }
      />
      <Aviso icone={<Info className="size-4" />}>
        {t("criacao.criativos.aviso")}
      </Aviso>
      <FiltroEtiquetas lista="criativos" />
      {error ? (
        <ErroDeCarga erro={error} aoTentar={() => void refetch()} />
      ) : isLoading || !data ? (
        <Esqueleto />
      ) : data.length === 0 && etiqueta ? (
        <VazioDaEtiqueta aoLimpar={() => definir(null)} />
      ) : data.length === 0 ? (
        <Vazio aoNovo={() => setNovoAberto(true)} />
      ) : (
        // A chave recomeça os filtros de estado e de marca quando a etiqueta muda: eles dependem do que a lista traz.
        <Lista
          key={etiqueta ?? "todas"}
          criativos={data}
          aoEscolherEtiqueta={definir}
        />
      )}
      <NovoCriativoDialog aberto={novoAberto} aoMudar={setNovoAberto} />
    </div>
  )
}
