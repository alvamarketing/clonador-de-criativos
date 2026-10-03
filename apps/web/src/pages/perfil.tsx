import { useMemo, useState } from "react"
import { Link, useParams } from "react-router"
import { useQuery } from "@tanstack/react-query"
import { motion } from "motion/react"
import {
  AlertTriangle,
  ArrowLeft,
  Info,
  LoaderCircle,
  SearchX,
} from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { CountUp } from "@/components/count-up"
import { EmptyState } from "@/components/empty-state"
import { MixPanel } from "@/components/mix-panel"
import { Avatar } from "@/components/perfil-card"
import { PostCard } from "@/components/post-card"
import { PostSheet } from "@/components/post-sheet"
import { StatCard } from "@/components/stat-card"
import { api, ServidorFora } from "@/lib/api"
import {
  fmtData,
  fmtNum,
  fmtUsd,
  inter,
  mixPorFormato,
  NOME_FORMATO,
} from "@/lib/analise"
import type { Formato, Publicacao } from "@/lib/types"

type Filtro = "todos" | Formato
type Ordem = "nota" | "inter" | "recentes"

const grade = {
  oculto: {},
  visivel: { transition: { staggerChildren: 0.035 } },
}

function Faixa({
  icone,
  children,
  perigo = false,
}: {
  icone: React.ReactNode
  children: React.ReactNode
  perigo?: boolean
}) {
  return (
    <div
      role="status"
      className={`flex items-start gap-3 rounded-xl border p-4 text-sm leading-relaxed ${perigo ? "border-destructive/40 bg-destructive/10 text-foreground" : "bg-accent/40 text-muted-foreground"}`}
    >
      <span
        className={`mt-0.5 shrink-0 ${perigo ? "text-destructive" : "text-brand-soft"}`}
      >
        {icone}
      </span>
      <div>{children}</div>
    </div>
  )
}

export function PerfilPage() {
  const { id = "" } = useParams()
  const {
    data: perfil,
    isLoading,
    isError,
    error,
  } = useQuery({
    queryKey: ["perfil", id],
    queryFn: () => api.obterPerfil(id),
    // Enquanto há coleta ou leitura andando, a página se atualiza sozinha.
    refetchInterval: (q) =>
      q.state.error instanceof ServidorFora
        ? 5000
        : q.state.data?.progresso?.emAndamento
          ? 3000
          : false,
  })
  const [filtro, setFiltro] = useState<Filtro>("todos")
  const [ordem, setOrdem] = useState<Ordem>("nota")
  const [aberta, setAberta] = useState<Publicacao | null>(null)

  const lista = useMemo(() => {
    if (!perfil) return []
    const base =
      filtro === "todos"
        ? perfil.publicacoes
        : perfil.publicacoes.filter((p) => p.formato === filtro)
    const chave = {
      nota: (p: Publicacao) => p.nota,
      inter,
      recentes: (p: Publicacao) =>
        p.publicadoEm ? new Date(p.publicadoEm).getTime() : null,
    }[ordem]
    // Sem valor, a publicação vai para o fim da lista.
    const valor = (p: Publicacao) => chave(p) ?? -Infinity
    return [...base].sort((a, b) => valor(b) - valor(a))
  }, [perfil, filtro, ordem])

  if (isError) {
    const fora = error instanceof ServidorFora
    return (
      <EmptyState
        icone={<SearchX className="size-5" />}
        titulo={fora ? "Servidor fora do ar" : "Perfil não encontrado"}
        texto={
          fora
            ? "Não consegui falar com o servidor. Ele pode estar reiniciando: esta página tenta de novo sozinha."
            : "Esse perfil não existe ou foi removido."
        }
      />
    )
  }

  if (isLoading || !perfil) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-16 w-80" />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-24 rounded-xl" />
          ))}
        </div>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="aspect-[4/6] rounded-xl" />
          ))}
        </div>
      </div>
    )
  }

  const pubs = perfil.publicacoes
  const mix = mixPorFormato(pubs)
  const comNota = mix
    .filter((l): l is typeof l & { notaMedia: number } => l.notaMedia !== null)
    .sort((a, b) => b.notaMedia - a.notaMedia)
  const principal = [...mix].sort((a, b) => b.qtd - a.qtd)[0]
  const notas = pubs.map((p) => p.nota).filter((n): n is number => n !== null)
  const notaMedia = notas.length
    ? notas.reduce((s, n) => s + n, 0) / notas.length
    : null
  const inters = pubs.map(inter).filter((n): n is number => n !== null)
  const interMedia = inters.length
    ? inters.reduce((s, n) => s + n, 0) / inters.length
    : null
  const lidas = pubs.filter((p) => !p.pendente && !p.semLeitor).length
  const semLeitor = pubs.filter((p) => p.semLeitor).length
  const progresso = perfil.progresso

  return (
    <div className="space-y-8">
      <div className="space-y-5">
        <Link
          to="/organico"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="size-4" />
          Todos os perfis
        </Link>
        <div className="flex flex-wrap items-center gap-4">
          <Avatar nome={perfil.nome} tamanho={56} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
                {perfil.nome}
              </h1>
              {perfil.exemplo && (
                <Badge variant="outline" className="text-brand-soft">
                  Exemplo
                </Badge>
              )}
            </div>
            <p className="text-sm text-muted-foreground">
              @{perfil.usuario}
              {perfil.seguidores !== null &&
                ` · ${fmtNum(perfil.seguidores)} seguidores`}
              {perfil.coletadoEm && ` · lido em ${fmtData(perfil.coletadoEm)}`}
              {perfil.custoUsd !== null &&
                ` · custo da leitura ${fmtUsd(perfil.custoUsd)}`}
            </p>
          </div>
        </div>
      </div>

      {progresso && progresso.emAndamento > 0 && (
        <Faixa icone={<LoaderCircle className="size-4 animate-spin" />}>
          Coletando e lendo este perfil ({progresso.emAndamento} tarefa
          {progresso.emAndamento === 1 ? "" : "s"} na fila). Leva alguns minutos
          e esta página se atualiza sozinha.
        </Faixa>
      )}
      {progresso?.erroColeta && (
        <Faixa icone={<AlertTriangle className="size-4" />} perigo>
          A coleta falhou: {progresso.erroColeta}
        </Faixa>
      )}
      {progresso && progresso.falhas > 0 && (
        <Faixa icone={<AlertTriangle className="size-4" />} perigo>
          {progresso.falhas} vídeo{progresso.falhas === 1 ? "" : "s"} não pôde
          {progresso.falhas === 1 ? "" : "ram"} ser lido
          {progresso.falhas === 1 ? "" : "s"}.
        </Faixa>
      )}
      {semLeitor > 0 && (!progresso || progresso.emAndamento === 0) && (
        <Faixa icone={<Info className="size-4" />}>
          {semLeitor}{" "}
          {semLeitor === 1
            ? "publicação foi coletada"
            : "publicações foram coletadas"}{" "}
          antes de o app ler imagem e carrossel. Peça a análise deste perfil de
          novo para {semLeitor === 1 ? "ela ser lida" : "elas serem lidas"}.
        </Faixa>
      )}

      <motion.div
        className="grid grid-cols-2 gap-3 lg:grid-cols-4"
        variants={grade}
        initial="oculto"
        animate="visivel"
      >
        <StatCard
          rotulo="Publicações lidas"
          detalhe={
            lidas < pubs.length ? `de ${pubs.length} importadas` : undefined
          }
        >
          <CountUp valor={lidas} />
        </StatCard>
        <StatCard
          rotulo="Nota média"
          detalhe={
            notaMedia === null
              ? "falta a coleta de curtidas e alcance"
              : "de 0 a 100"
          }
        >
          {notaMedia === null ? "Sem dado" : <CountUp valor={notaMedia} />}
        </StatCard>
        {comNota[0] ? (
          <StatCard
            rotulo="Melhor formato"
            detalhe={`nota média ${Math.round(comNota[0].notaMedia)}`}
          >
            {NOME_FORMATO[comNota[0].formato]}
          </StatCard>
        ) : (
          <StatCard
            rotulo="Formato principal"
            detalhe={
              principal
                ? `${Math.round(principal.pct)}% do conteúdo`
                : undefined
            }
          >
            {principal ? NOME_FORMATO[principal.formato] : "Sem dado"}
          </StatCard>
        )}
        <StatCard
          rotulo="Interações por publicação"
          detalhe={interMedia === null ? "falta a coleta" : undefined}
        >
          {interMedia === null ? (
            "Sem dado"
          ) : (
            <CountUp valor={interMedia} formatar={fmtNum} />
          )}
        </StatCard>
      </motion.div>

      <Tabs defaultValue="publicacoes" className="gap-5">
        <TabsList>
          <TabsTrigger value="publicacoes">Publicações</TabsTrigger>
          <TabsTrigger value="mix">Mix e o que funciona</TabsTrigger>
        </TabsList>

        <TabsContent value="publicacoes" className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <ToggleGroup
              type="single"
              variant="outline"
              value={filtro}
              onValueChange={(v) => v && setFiltro(v as Filtro)}
            >
              <ToggleGroupItem value="todos">Todos</ToggleGroupItem>
              {mix.map((m) => (
                <ToggleGroupItem key={m.formato} value={m.formato}>
                  {NOME_FORMATO[m.formato]} · {m.qtd}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            <Select value={ordem} onValueChange={(v) => setOrdem(v as Ordem)}>
              <SelectTrigger className="w-[190px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="nota">Maior nota</SelectItem>
                <SelectItem value="inter">Mais interações</SelectItem>
                <SelectItem value="recentes">Mais recentes</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <motion.div
            key={`${filtro}-${ordem}`}
            className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4"
            variants={grade}
            initial="oculto"
            animate="visivel"
          >
            {lista.map((p) => (
              <PostCard key={p.id} pub={p} aoAbrir={() => setAberta(p)} />
            ))}
          </motion.div>
        </TabsContent>

        <TabsContent value="mix">
          <MixPanel pubs={pubs} />
        </TabsContent>
      </Tabs>

      <PostSheet
        pub={aberta}
        perfilId={perfil.id}
        exemplo={perfil.exemplo}
        aoFechar={() => setAberta(null)}
      />
    </div>
  )
}
