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
import { CriativoCard, NOME_ESTADO } from "@/components/criativo-card"
import { EmptyState } from "@/components/empty-state"
import { ErroDeCarga } from "@/components/erro-de-carga"
import { NovoCriativoDialog } from "@/components/novo-criativo-dialog"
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
import { useCriativos } from "@/lib/queries"
import type { CriativoResumo } from "@/lib/types"

type Estado = "todos" | CriativoResumo["status"]
const ESTADOS: Estado[] = ["todos", "rascunho", "gerando", "pronto", "erro"]
const ROTULO_ESTADO: Record<Estado, string> = { todos: "Todos", ...NOME_ESTADO }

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
        Você ainda não clonou nenhum criativo
      </h3>
      <p className="max-w-md text-sm text-muted-foreground">
        Clique em Novo criativo e escolha entre o que você já analisou. Ou abra
        Anúncios, Concorrentes ou Orgânico e clique em Clonar este criativo.
      </p>
      <div className="mt-2 flex flex-wrap justify-center gap-2">
        <Button className="gap-2" onClick={aoNovo} aria-haspopup="dialog">
          <WandSparkles className="size-4" />
          Novo criativo
        </Button>
        <Button asChild variant="outline" className="gap-2">
          <Link to="/anuncios">
            <Megaphone className="size-4" />
            Anúncios
          </Link>
        </Button>
        <Button asChild variant="outline" className="gap-2">
          <Link to="/concorrentes">
            <Radar className="size-4" />
            Concorrentes
          </Link>
        </Button>
        <Button asChild variant="outline" className="gap-2">
          <Link to="/organico">
            <Sprout className="size-4" />
            Orgânico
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

function Lista({ criativos }: { criativos: CriativoResumo[] }) {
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
        a.localeCompare(b, "pt-BR")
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
          aria-label="Filtrar por estado"
          className="max-w-full flex-wrap"
        >
          {ESTADOS.map((e) => (
            <ToggleGroupItem key={e} value={e}>
              {ROTULO_ESTADO[e]} · {contagem(e)}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        {marcas.length > 1 && (
          <Select value={marca} onValueChange={setMarca}>
            <SelectTrigger
              className="w-[210px] max-w-full"
              aria-label="Filtrar por marca"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={TODAS_AS_MARCAS}>Todas as marcas</SelectItem>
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
          titulo="Nenhum criativo com esse filtro"
          texto="Escolha outro estado ou outra marca para ver os criativos."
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
            <CriativoCard key={c.id} c={c} agora={agora} />
          ))}
        </motion.div>
      )}
    </div>
  )
}

export function CriativosPage() {
  const { data, isLoading, error, refetch } = useCriativos()
  const [novoAberto, setNovoAberto] = useState(false)
  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Criar"
        titulo="Criativos"
        descricao="Tudo o que você já clonou, em um só lugar."
        acao={
          <Button
            className="gap-2"
            onClick={() => setNovoAberto(true)}
            aria-haspopup="dialog"
          >
            <WandSparkles className="size-4" />
            Novo criativo
          </Button>
        }
      />
      <Aviso icone={<Info className="size-4" />}>
        O gerador cria uma peça nova a partir da ideia do post, do texto novo e
        da sua marca. Ele não recebe a imagem original.
      </Aviso>
      {error ? (
        <ErroDeCarga erro={error} aoTentar={() => void refetch()} />
      ) : isLoading || !data ? (
        <Esqueleto />
      ) : data.length === 0 ? (
        <Vazio aoNovo={() => setNovoAberto(true)} />
      ) : (
        <Lista criativos={data} />
      )}
      <NovoCriativoDialog aberto={novoAberto} aoMudar={setNovoAberto} />
    </div>
  )
}
