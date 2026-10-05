import { Fragment, useState } from "react"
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
import { AbasConcorrentes } from "@/modulos/pesquisa/components/abas-concorrentes"
import { CustoCompacto } from "@/components/custo-compacto"
import {
  mensagemDeErro,
  useTentarDeNovoSeForaDoAr,
} from "@/modulos/pesquisa/components/anuncios-util"
import { PageHeader } from "@/components/page-header"
import {
  FiltroEtiquetas,
  VazioDaEtiqueta,
} from "@/modulos/pesquisa/components/filtro-etiquetas"
import { PedidoCard } from "@/modulos/pesquisa/components/pedido-card"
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
import { apiPesquisa } from "@/modulos/pesquisa/lib/api"
import { Trans } from "@/components/trans"
import { fmtUsd } from "@/lib/analise"
import { t } from "@/lib/i18n"
import { useFiltroDeEtiqueta } from "@/modulos/pesquisa/lib/filtro-etiqueta"
import { usePedidos } from "@/modulos/pesquisa/lib/queries"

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

  const { etiqueta, definir } = useFiltroDeEtiqueta()
  const pedidos = usePedidos("site", etiqueta)
  useTentarDeNovoSeForaDoAr(pedidos.error, pedidos.refetch)

  const estimativa = useQuery({
    queryKey: ["estimativa-pedido", "site", limite, incluirVideos],
    queryFn: () =>
      apiPesquisa.estimarPedido("site", Number(limite), incluirVideos),
    placeholderData: keepPreviousData,
    retry: false,
  })
  useTentarDeNovoSeForaDoAr(estimativa.error, estimativa.refetch)

  const criar = useMutation({
    mutationFn: () =>
      apiPesquisa.criarPedido({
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
        eyebrow={t("pesquisa.menu.grupo")}
        titulo={t("pesquisa.concorrentes.titulo")}
        descricao={t("pesquisa.concorrentes.descricao")}
      />
      <AbasConcorrentes />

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
              {t("pesquisa.comum.siteDoConcorrente")}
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
              {t("pesquisa.concorrentes.dicaSite")}
            </p>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="quantidade" className="eyebrow">
              {t("pesquisa.novo.quantidade.rotuloAnuncios")}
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
                    {t("pesquisa.anuncios.contagem", { count: Number(q) })}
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
              {t("pesquisa.concorrentes.incluirVideos")}
              <span className="block text-xs text-muted-foreground">
                {t("pesquisa.concorrentes.incluirVideosDica")}
              </span>
            </span>
          </label>

          <p className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
            <Info className="mt-0.5 size-3.5 shrink-0 text-brand-soft" />
            {t("pesquisa.concorrentes.nota")}
          </p>
        </div>

        <div className="space-y-4">
          {e ? (
            <CustoCompacto
              totalUsd={e.totalUsd}
              linhas={[
                {
                  rotulo: t("pesquisa.custo.coletaAdLibrary"),
                  usd: e.coletaUsd,
                },
                {
                  rotulo: t("pesquisa.custo.leituraAnuncios"),
                  usd: e.leituraUsd,
                },
              ]}
              explicacao={t("pesquisa.concorrentes.explicacaoCusto")}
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
                {t("pesquisa.concorrentes.custoFalhou", {
                  texto: falhaDaEstimativa.texto,
                })}
              </span>
            </p>
          ) : (
            <p className="text-xs text-muted-foreground">
              {t("pesquisa.comum.calculandoCusto")}
            </p>
          )}

          {chavesFaltando.length > 0 && (
            <Aviso icone={<KeyRound className="size-4" />} tom="perigo">
              <Trans
                chave="pesquisa.chaves.falta"
                params={{
                  count: chavesFaltando.length,
                  um: chavesFaltando[0] ?? "",
                  dois: chavesFaltando[1] ?? "",
                }}
                componentes={{
                  b: <Fragment />,
                  link: (
                    <Link
                      to="/config"
                      className="underline underline-offset-4"
                    />
                  ),
                }}
              />
            </Aviso>
          )}
          {estouraDia && e && (
            <Aviso icone={<AlertTriangle className="size-4" />} tom="perigo">
              <Trans
                chave="pesquisa.concorrentes.passaLimite"
                params={{
                  valor: fmtUsd(e.hojeUsd + e.totalUsd - e.orcamentoUsdDia),
                }}
                componentes={{
                  b: <b className="font-medium" />,
                  link: (
                    <Link
                      to="/custos"
                      className="underline underline-offset-4"
                    />
                  ),
                }}
              />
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
            {t("pesquisa.concorrentes.buscar")}
          </Button>
          <p className="text-xs leading-relaxed text-muted-foreground">
            {t("pesquisa.concorrentes.autoriza")}
          </p>
        </div>
      </form>

      <section className="space-y-4">
        <div>
          <p className="eyebrow">{t("pesquisa.concorrentes.historico")}</p>
          <h2 className="mt-1 text-lg font-medium">
            {t("pesquisa.concorrentes.historicoTitulo")}
          </h2>
        </div>

        <FiltroEtiquetas lista="concorrentes" />

        {pedidos.error && !pedidos.data ? (
          <ListaComErro erro={pedidos.error} />
        ) : pedidos.isLoading || !pedidos.data ? (
          <div className="grid gap-4 md:grid-cols-2">
            {[0, 1].map((i) => (
              <Skeleton key={i} className="h-[170px] rounded-xl" />
            ))}
          </div>
        ) : pedidos.data.length === 0 && etiqueta ? (
          <VazioDaEtiqueta aoLimpar={() => definir(null)} />
        ) : pedidos.data.length === 0 ? (
          <EmptyState
            icone={<Globe className="size-5" />}
            titulo={t("pesquisa.concorrentes.vazioTitulo")}
            texto={t("pesquisa.concorrentes.vazioTexto")}
          />
        ) : (
          <motion.div
            className="grid gap-4 md:grid-cols-2"
            variants={grade}
            initial="oculto"
            animate="visivel"
          >
            {pedidos.data.map((p) => (
              <PedidoCard key={p.id} pedido={p} aoEscolherEtiqueta={definir} />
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
        {fora
          ? t("pesquisa.comum.servidorDesligado")
          : t("pesquisa.concorrentes.erroCarregar")}
      </b>{" "}
      {texto}
    </Aviso>
  )
}
