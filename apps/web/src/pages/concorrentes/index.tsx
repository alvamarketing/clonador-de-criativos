import { useState } from "react"
import { Link, useNavigate } from "react-router"
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query"
import { motion } from "motion/react"
import {
  AlertTriangle,
  Globe,
  Info,
  KeyRound,
  LoaderCircle,
  Search,
  SearchX,
  ServerOff,
} from "lucide-react"
import { Aviso } from "@/components/aviso"
import { CustoCompacto } from "@/components/custo-compacto"
import {
  mensagemDeErro,
  useTentarDeNovoSeForaDoAr,
} from "@/components/anuncios-util"
import { PageHeader } from "@/components/page-header"
import { PedidoCard } from "@/components/pedido-card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { EmptyState } from "@/components/empty-state"
import { api } from "@/lib/api"
import { fmtUsd } from "@/lib/analise"
import { usePedidos } from "@/lib/queries"

const QUANTIDADES = ["30", "50", "100"]

const grade = {
  oculto: {},
  visivel: { transition: { staggerChildren: 0.07 } },
}

export function ConcorrentesPage() {
  const [site, setSite] = useState("")
  const [limite, setLimite] = useState("30")
  const [incluirVideos, setIncluirVideos] = useState(true)
  const [erro, setErro] = useState<string | null>(null)
  const navegar = useNavigate()
  const cliente = useQueryClient()

  const pedidos = usePedidos("site")
  useTentarDeNovoSeForaDoAr(pedidos.error, pedidos.refetch)

  const estimativa = useQuery({
    queryKey: ["estimativa-pedido", "site", limite, incluirVideos],
    queryFn: () => api.estimarPedido("site", Number(limite), incluirVideos),
    placeholderData: keepPreviousData,
    retry: false,
  })
  useTentarDeNovoSeForaDoAr(estimativa.error, estimativa.refetch)

  const criar = useMutation({
    mutationFn: () =>
      api.criarPedido({
        tipo: "site",
        termo: site.trim(),
        limite: Number(limite),
        incluirVideos,
        apenasAtivos: true,
      }),
    onSuccess: (r) => {
      void cliente.invalidateQueries({ queryKey: ["pedidos"] })
      navegar(`/concorrentes/${r.id}`)
    },
    onError: (e) => setErro(e.message),
  })

  const e = estimativa.data
  const chavesFaltando = e
    ? [
        ...(e.chaves.apify ? [] : ["Apify"]),
        ...(e.chaves.openrouter ? [] : ["OpenRouter"]),
      ]
    : []
  const estouraDia = e ? e.hojeUsd + e.totalUsd > e.orcamentoUsdDia : false
  const calculando = estimativa.isPlaceholderData
  const podeBuscar =
    Boolean(e) &&
    !calculando &&
    site.trim().length >= 3 &&
    chavesFaltando.length === 0 &&
    !estouraDia &&
    !criar.isPending
  const falhaDaEstimativa =
    estimativa.error && !e ? mensagemDeErro(estimativa.error) : null

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Pesquisar"
        titulo="Quem anuncia para este site?"
        descricao="Escreva o site de um concorrente. O app acha os anúncios que levam até ele, lê cada um e mostra quais páginas, textos e anúncios ele mais usa."
      />

      <form
        className="surface max-w-2xl space-y-5 p-5 sm:p-6"
        onSubmit={(ev) => {
          ev.preventDefault()
          setErro(null)
          if (podeBuscar) criar.mutate()
        }}
      >
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="site" className="eyebrow">
              Site do concorrente
            </label>
            <Input
              id="site"
              value={site}
              onChange={(ev) => setSite(ev.target.value)}
              placeholder="pagina.com.br"
              inputMode="url"
              autoComplete="off"
              spellCheck={false}
              disabled={criar.isPending}
            />
            <p className="text-xs text-muted-foreground">
              Pode colar o endereço completo. O app usa só o domínio.
            </p>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="quantidade" className="eyebrow">
              Quantos anúncios
            </label>
            <Select
              value={limite}
              onValueChange={setLimite}
              disabled={criar.isPending}
            >
              <SelectTrigger id="quantidade" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {QUANTIDADES.map((q) => (
                  <SelectItem key={q} value={q}>
                    {q} anúncios
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <label className="flex cursor-pointer items-start gap-2.5 text-sm">
            <input
              type="checkbox"
              checked={incluirVideos}
              onChange={(ev) => setIncluirVideos(ev.target.checked)}
              disabled={criar.isPending}
              className="mt-0.5 size-4 accent-[var(--brand)]"
            />
            <span>
              Incluir vídeos
              <span className="block text-xs text-muted-foreground">
                Vídeo custa mais para ler, porque o app transcreve a fala. Sem
                vídeos, o pedido sai mais barato.
              </span>
            </span>
          </label>

          <p className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
            <Info className="mt-0.5 size-3.5 shrink-0 text-brand-soft" />
            Brasil. A Ad Library mostra só anúncios no ar por padrão. Anúncios
            que não levam ao site são descartados depois da busca, por isso o
            app busca o dobro do que você pede.
          </p>
        </div>

        <div className="space-y-4">
          {e ? (
            <CustoCompacto
              totalUsd={e.totalUsd}
              linhas={[
                { rotulo: "Coleta na Ad Library (Apify)", usd: e.coletaUsd },
                {
                  rotulo: "Leitura dos anúncios (OpenRouter e Jev)",
                  usd: e.leituraUsd,
                },
              ]}
              explicacao="A leitura supõe uma parte de vídeos e o resto de imagens e carrosséis. A coleta já conta o dobro de anúncios buscados, porque nem todo anúncio encontrado leva ao site."
              hojeUsd={e.hojeUsd}
              orcamentoUsdDia={e.orcamentoUsdDia}
              desatualizado={calculando}
            />
          ) : falhaDaEstimativa ? (
            <p className="flex items-start gap-2 text-xs text-muted-foreground">
              {falhaDaEstimativa.fora && (
                <ServerOff className="mt-0.5 size-4 shrink-0 text-brand-soft" />
              )}
              <span>
                Não consegui calcular o custo. {falhaDaEstimativa.texto}
              </span>
            </p>
          ) : (
            <p className="text-xs text-muted-foreground">
              Calculando o custo...
            </p>
          )}

          {chavesFaltando.length > 0 && (
            <Aviso icone={<KeyRound className="size-4" />} tom="perigo">
              {chavesFaltando.length === 1
                ? `Falta a chave do ${chavesFaltando[0]}.`
                : `Faltam as chaves do ${chavesFaltando.join(" e do ")}.`}{" "}
              <Link to="/config" className="underline underline-offset-4">
                Cole em Configurações
              </Link>
              .
            </Aviso>
          )}
          {estouraDia && e && (
            <Aviso icone={<AlertTriangle className="size-4" />} tom="perigo">
              <b className="font-medium">
                Passa do limite do dia em{" "}
                {fmtUsd(e.hojeUsd + e.totalUsd - e.orcamentoUsdDia)}.
              </b>{" "}
              Peça menos anúncios, tire os vídeos ou{" "}
              <Link to="/custos" className="underline underline-offset-4">
                aumente o limite em Custos
              </Link>
              .
            </Aviso>
          )}
          {erro && (
            <p role="alert" className="text-sm text-destructive">
              {erro}
            </p>
          )}

          <Button type="submit" disabled={!podeBuscar} className="w-full gap-2">
            {criar.isPending ? (
              <LoaderCircle className="size-4 animate-spin" />
            ) : (
              <Search className="size-4" />
            )}
            Buscar anúncios deste site
          </Button>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Ao clicar em buscar, você autoriza o custo estimado.
          </p>
        </div>
      </form>

      <section className="space-y-4">
        <div>
          <p className="eyebrow">Histórico</p>
          <h2 className="mt-1 text-lg font-medium">
            Concorrentes que você já pesquisou
          </h2>
        </div>

        {pedidos.error && !pedidos.data ? (
          <ListaComErro erro={pedidos.error} />
        ) : pedidos.isLoading || !pedidos.data ? (
          <div className="grid gap-4 md:grid-cols-2">
            {[0, 1].map((i) => (
              <Skeleton key={i} className="h-[170px] rounded-xl" />
            ))}
          </div>
        ) : pedidos.data.length === 0 ? (
          <EmptyState
            icone={<Globe className="size-5" />}
            titulo="Nenhum concorrente pesquisado ainda"
            texto="Escreva o site de um concorrente acima e clique em buscar. O resultado fica guardado aqui."
          />
        ) : (
          <motion.div
            className="grid gap-4 md:grid-cols-2"
            variants={grade}
            initial="oculto"
            animate="visivel"
          >
            {pedidos.data.map((p) => (
              <PedidoCard key={p.id} pedido={p} />
            ))}
          </motion.div>
        )}
      </section>
    </div>
  )
}

function ListaComErro({ erro }: { erro: unknown }) {
  const { fora, texto } = mensagemDeErro(erro)
  return (
    <Aviso
      icone={
        fora ? <ServerOff className="size-4" /> : <SearchX className="size-4" />
      }
      tom={fora ? "info" : "perigo"}
    >
      <b className="font-medium text-foreground">
        {fora ? "O servidor está desligado." : "Não consegui carregar a lista."}
      </b>{" "}
      {texto}
    </Aviso>
  )
}
