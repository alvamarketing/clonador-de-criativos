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
import { MixPanel } from "@/modulos/pesquisa/components/mix-panel"
import { AtualizarDialog } from "@/modulos/pesquisa/components/atualizar-dialog"
import { Avatar } from "@/modulos/pesquisa/components/perfil-card"
import { RedeIcone } from "@/modulos/pesquisa/components/rede-icone"
import { PostCard } from "@/modulos/pesquisa/components/post-card"
import { PostSheet } from "@/modulos/pesquisa/components/post-sheet"
import { StatCard } from "@/components/stat-card"
import { apiPesquisa } from "@/modulos/pesquisa/lib/api"
import { ServidorFora } from "@/lib/api"
import { fmtData, fmtNum, fmtUsd } from "@/lib/analise"
import { idiomaAtual, localeAtual, t } from "@/lib/i18n"
import {
  inter,
  mixPorFormato,
  nomeDoFormato,
} from "@/modulos/pesquisa/lib/analise"
import { destinoDeRedes } from "@/modulos/pesquisa/lib/novo-pedido"
import { formatarTaxa, ehRede } from "@/modulos/pesquisa/lib/redes"
import type { Formato, Publicacao } from "@/modulos/pesquisa/lib/types"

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
    // O idioma entra na chave porque os perfis de exemplo trazem textos no idioma da tela.
    queryKey: ["perfil", id, idiomaAtual()],
    queryFn: () => apiPesquisa.obterPerfil(id),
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
        titulo={
          fora
            ? t("pesquisa.pedido.erroServidorFora")
            : t("pesquisa.perfil.naoEncontrado")
        }
        texto={
          fora
            ? t("pesquisa.erro.servidorNaoFalou")
            : t("pesquisa.perfil.naoExiste")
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
  const taxas = pubs.map((p) => p.taxaEngajamento).filter((n): n is number => typeof n === "number")
  const taxaMediana = taxas.length
    ? [...taxas].sort((a, b) => a - b)[Math.floor((taxas.length - 1) / 2)]! / 2 +
      [...taxas].sort((a, b) => a - b)[Math.ceil((taxas.length - 1) / 2)]! / 2
    : null
  const lidas = pubs.filter((p) => !p.pendente && !p.semLeitor).length
  const semLeitor = pubs.filter((p) => p.semLeitor).length
  const progresso = perfil.progresso

  return (
    <div className="space-y-8">
      <div className="space-y-5">
        <Link
          to={perfil.acompanhadoId ? destinoDeRedes({ acompanhadoId: perfil.acompanhadoId, perfilId: perfil.id }) : "/redes"}
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="size-4" />
          {perfil.acompanhadoId ? t("pesquisa.perfil.voltarAoPerfil") : t("pesquisa.perfil.todos")}
        </Link>
        <div className="flex flex-wrap items-center gap-4">
          <Avatar nome={perfil.nome} tamanho={56} fotoUrl={perfil.fotoUrl} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
                {perfil.nome}
              </h1>
              {perfil.exemplo && (
                <Badge variant="outline" className="text-brand-soft">
                  {t("pesquisa.perfil.exemploBadge")}
                </Badge>
              )}
            </div>
            <p className="flex flex-wrap items-center gap-x-1.5 text-sm text-muted-foreground">
              {ehRede(perfil.plataforma) && <RedeIcone rede={perfil.plataforma} comNome />}
              <span>
              @{perfil.usuario}
              {perfil.seguidores !== null &&
                ` · ${t("pesquisa.perfilCard.seguidores", { n: fmtNum(perfil.seguidores) })}`}
              {perfil.coletadoEm &&
                ` · ${t("pesquisa.perfil.lidoEm", { data: fmtData(perfil.coletadoEm) })}`}
              {perfil.custoUsd !== null &&
                ` · ${t("pesquisa.perfil.custoLeitura", { valor: fmtUsd(perfil.custoUsd) })}`}
              </span>
            </p>
          </div>
          {!perfil.exemplo && ehRede(perfil.plataforma) && (
            <AtualizarDialog
              alvo={{ tipo: "conta", id: perfil.id }}
              nome={`@${perfil.usuario}`}
              rotulo={t("pesquisa.atualizar.botaoConta")}
            />
          )}
        </div>
      </div>

      {progresso && progresso.emAndamento > 0 && (
        <Faixa icone={<LoaderCircle className="size-4 animate-spin" />}>
          {t("pesquisa.perfil.fila", { count: progresso.emAndamento })}
        </Faixa>
      )}
      {progresso?.erroColeta && (
        <Faixa icone={<AlertTriangle className="size-4" />} perigo>
          {t("pesquisa.perfil.coletaFalhou", { erro: progresso.erroColeta })}
        </Faixa>
      )}
      {progresso && progresso.falhas > 0 && (
        <Faixa icone={<AlertTriangle className="size-4" />} perigo>
          {t("pesquisa.perfil.videosFalhas", { count: progresso.falhas })}
        </Faixa>
      )}
      {semLeitor > 0 && (!progresso || progresso.emAndamento === 0) && (
        <Faixa icone={<Info className="size-4" />}>
          {t("pesquisa.perfil.semLeitor", { count: semLeitor })}
        </Faixa>
      )}

      <motion.div
        className="grid grid-cols-2 gap-3 lg:grid-cols-5"
        variants={grade}
        initial="oculto"
        animate="visivel"
      >
        <StatCard
          rotulo={t("pesquisa.perfil.publicacoesLidas")}
          detalhe={
            lidas < pubs.length
              ? t("pesquisa.perfil.deImportadas", { total: pubs.length })
              : undefined
          }
        >
          <CountUp valor={lidas} />
        </StatCard>
        <StatCard
          rotulo={t("pesquisa.perfil.notaMedia")}
          detalhe={
            notaMedia === null
              ? t("pesquisa.perfil.faltaColetaNota")
              : t("pesquisa.perfil.de0a100")
          }
        >
          {notaMedia === null ? (
            t("pesquisa.comum.semDado")
          ) : (
            <CountUp valor={notaMedia} />
          )}
        </StatCard>
        {comNota[0] ? (
          <StatCard
            rotulo={t("pesquisa.perfil.melhorFormato")}
            detalhe={t("pesquisa.mix.notaMedia", {
              nota: Math.round(comNota[0].notaMedia),
            })}
          >
            {nomeDoFormato(comNota[0].formato)}
          </StatCard>
        ) : (
          <StatCard
            rotulo={t("pesquisa.perfil.formatoPrincipal")}
            detalhe={
              principal
                ? t("pesquisa.mix.pctConteudo", {
                    pct: Math.round(principal.pct),
                  })
                : undefined
            }
          >
            {principal
              ? nomeDoFormato(principal.formato)
              : t("pesquisa.comum.semDado")}
          </StatCard>
        )}
        <StatCard
          rotulo={t("pesquisa.perfil.engajamento")}
          detalhe={
            taxaMediana === null
              ? t("pesquisa.perfil.engajamentoFalta")
              : t("pesquisa.perfil.engajamentoDetalhe")
          }
        >
          {formatarTaxa(taxaMediana, localeAtual()) ?? t("pesquisa.comum.semDado")}
        </StatCard>
        <StatCard
          rotulo={t("pesquisa.perfil.interacoes")}
          detalhe={
            interMedia === null ? t("pesquisa.perfil.faltaColeta") : undefined
          }
        >
          {interMedia === null ? (
            t("pesquisa.comum.semDado")
          ) : (
            <CountUp valor={interMedia} formatar={fmtNum} />
          )}
        </StatCard>
      </motion.div>

      <Tabs defaultValue="publicacoes" className="gap-5">
        <TabsList>
          <TabsTrigger value="publicacoes">
            {t("pesquisa.perfil.abaPublicacoes")}
          </TabsTrigger>
          <TabsTrigger value="mix">{t("pesquisa.perfil.abaMix")}</TabsTrigger>
        </TabsList>

        <TabsContent value="publicacoes" className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <ToggleGroup
              type="single"
              variant="outline"
              value={filtro}
              onValueChange={(v) => v && setFiltro(v as Filtro)}
            >
              <ToggleGroupItem value="todos">
                {t("pesquisa.grade.todos")}
              </ToggleGroupItem>
              {mix.map((m) => (
                <ToggleGroupItem key={m.formato} value={m.formato}>
                  {nomeDoFormato(m.formato)} · {m.qtd}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            <Select value={ordem} onValueChange={(v) => setOrdem(v as Ordem)}>
              <SelectTrigger className="w-[190px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="nota">
                  {t("pesquisa.perfil.ordem.nota")}
                </SelectItem>
                <SelectItem value="inter">
                  {t("pesquisa.perfil.ordem.inter")}
                </SelectItem>
                <SelectItem value="recentes">
                  {t("pesquisa.grade.ordem.recentes")}
                </SelectItem>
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
