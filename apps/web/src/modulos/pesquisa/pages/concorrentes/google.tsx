import { Fragment, useState } from "react"
import { Link, useNavigate } from "react-router"
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { motion } from "motion/react"
import { AlertTriangle, Info, KeyRound, LoaderCircle, Search, SearchX, ServerOff } from "lucide-react"
import { Aviso } from "@/components/aviso"
import { CustoCompacto } from "@/components/custo-compacto"
import { EmptyState } from "@/components/empty-state"
import { PageHeader } from "@/components/page-header"
import { Trans } from "@/components/trans"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { fmtUsd } from "@/lib/analise"
import { idiomaAtual, localeAtual, t } from "@/lib/i18n"
import { AbasConcorrentes } from "@/modulos/pesquisa/components/abas-concorrentes"
import { mensagemDeErro, useTentarDeNovoSeForaDoAr } from "@/modulos/pesquisa/components/anuncios-util"
import { FiltroEtiquetas, VazioDaEtiqueta } from "@/modulos/pesquisa/components/filtro-etiquetas"
import { GoogleBuscaCard } from "@/modulos/pesquisa/components/google-busca-card"
import { apiGoogle } from "@/modulos/pesquisa/lib/api-google"
import { nomeDoPais, RESULTADOS } from "@/modulos/pesquisa/lib/google"
import { useFiltroDeEtiqueta } from "@/modulos/pesquisa/lib/filtro-etiqueta"
import { useBuscasGoogle } from "@/modulos/pesquisa/lib/queries"

const grade = { oculto: {}, visivel: { transition: { staggerChildren: 0.07 } } }

/** País que já vem escolhido, pelo idioma do app. A pessoa troca quando quiser. */
const PAIS_PADRAO: Record<string, string> = { pt: "br", en: "us", es: "es" }

export function ConcorrentesGooglePage() {
  const [termo, setTermo] = useState("")
  const [pais, setPais] = useState(PAIS_PADRAO[idiomaAtual()] ?? "br")
  const [resultados, setResultados] = useState("30")
  const [comAnuncios, setComAnuncios] = useState(true)
  // Só vale no Brasil (os sufixos .gov.br, .edu.br e .jus.br são de lá); já vem ligado, como o servidor também faria.
  const [tiraRuido, setTiraRuido] = useState(true)
  const [erro, setErro] = useState<string | null>(null)
  const navegar = useNavigate()
  const cliente = useQueryClient()

  const { etiqueta, definir } = useFiltroDeEtiqueta()
  const buscas = useBuscasGoogle(etiqueta)
  useTentarDeNovoSeForaDoAr(buscas.error, buscas.refetch)

  const estimativa = useQuery({
    queryKey: ["estimativa-busca-google", resultados, comAnuncios],
    queryFn: () => apiGoogle.estimarBusca(Number(resultados), comAnuncios),
    placeholderData: keepPreviousData,
    retry: false,
  })
  useTentarDeNovoSeForaDoAr(estimativa.error, estimativa.refetch)

  const criar = useMutation({
    mutationFn: () => apiGoogle.criarBusca({ termo: termo.trim(), pais, resultados: Number(resultados), comAnuncios, tiraRuido: pais === "br" && tiraRuido }),
    onSuccess: (r) => {
      void cliente.invalidateQueries({ queryKey: ["buscas-google"] })
      navegar(`/concorrentes/google/${r.id}`)
    },
    onError: (e) => setErro(e.message),
  })

  const e = estimativa.data
  const chavesFaltando = e ? [...(e.chaves.apify ? [] : ["Apify"]), ...(e.chaves.openrouter ? [] : ["OpenRouter"])] : []
  const estouraDia = e ? e.hojeUsd + e.totalUsd > e.orcamentoUsdDia : false
  const calculando = estimativa.isPlaceholderData
  const podeBuscar = Boolean(e) && !calculando && termo.trim().length >= 2 && chavesFaltando.length === 0 && !estouraDia && !criar.isPending
  const falhaDaEstimativa = estimativa.error && !e ? mensagemDeErro(estimativa.error) : null
  const paises = e?.paises ?? [{ codigo: pais, idioma: "" }]

  return (
    <div className="space-y-8">
      <PageHeader eyebrow={t("pesquisa.menu.grupo")} titulo={t("pesquisa.google.titulo")} descricao={t("pesquisa.google.descricao")} />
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
            <label htmlFor="palavra" className="eyebrow">
              {t("pesquisa.google.campoPalavra")}
            </label>
            <Input
              id="palavra"
              value={termo}
              onChange={(ev) => setTermo(ev.target.value)}
              placeholder={t("pesquisa.google.exemplo")}
              autoComplete="off"
              maxLength={200}
              disabled={criar.isPending}
            />
            <p className="text-xs text-muted-foreground">{t("pesquisa.google.dicaPalavra")}</p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="pais" className="eyebrow">
                {t("pesquisa.google.campoPais")}
              </label>
              <Select value={pais} onValueChange={setPais} disabled={criar.isPending}>
                <SelectTrigger id="pais" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {paises.map((p) => (
                    <SelectItem key={p.codigo} value={p.codigo}>
                      {nomeDoPais(p.codigo, localeAtual())}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="resultados" className="eyebrow">
                {t("pesquisa.google.campoResultados")}
              </label>
              <Select value={resultados} onValueChange={setResultados} disabled={criar.isPending}>
                <SelectTrigger id="resultados" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {RESULTADOS.map((n) => (
                    <SelectItem key={n} value={String(n)}>
                      {t("pesquisa.google.resultados", { count: n })}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <label className="flex cursor-pointer items-start gap-2.5 text-sm">
            <input
              type="checkbox"
              checked={comAnuncios}
              onChange={(ev) => setComAnuncios(ev.target.checked)}
              disabled={criar.isPending}
              className="mt-0.5 size-4 accent-[var(--brand)]"
            />
            <span>
              {t("pesquisa.google.incluirAnuncios")}
              <span className="block text-xs text-muted-foreground">{t("pesquisa.google.incluirAnunciosDica")}</span>
            </span>
          </label>

          {pais === "br" && (
            <label className="flex cursor-pointer items-start gap-2.5 text-sm">
              <input
                type="checkbox"
                checked={tiraRuido}
                onChange={(ev) => setTiraRuido(ev.target.checked)}
                disabled={criar.isPending}
                className="mt-0.5 size-4 accent-[var(--brand)]"
              />
              <span>
                {t("pesquisa.google.tiraRuido.campo")}
                <span className="block text-xs text-muted-foreground">{t("pesquisa.google.tiraRuido.dica")}</span>
              </span>
            </label>
          )}

          <p className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
            <Info className="mt-0.5 size-3.5 shrink-0 text-brand-soft" />
            {t("pesquisa.google.nota")}
          </p>
        </div>

        <div className="space-y-4">
          {e ? (
            <CustoCompacto
              totalUsd={e.totalUsd}
              linhas={[
                { rotulo: t("pesquisa.google.custo.busca"), usd: e.buscaUsd },
                ...(e.anunciosUsd > 0 ? [{ rotulo: t("pesquisa.google.custo.anuncios"), usd: e.anunciosUsd }] : []),
              ]}
              explicacao={t("pesquisa.google.custo.explicacao")}
              hojeUsd={e.hojeUsd}
              orcamentoUsdDia={e.orcamentoUsdDia}
              desatualizado={calculando}
            />
          ) : falhaDaEstimativa ? (
            <p className="flex items-start gap-2 text-xs text-muted-foreground">
              {falhaDaEstimativa.fora && <ServerOff className="mt-0.5 size-4 shrink-0 text-brand-soft" />}
              <span>{t("pesquisa.google.custoFalhou", { texto: falhaDaEstimativa.texto })}</span>
            </p>
          ) : (
            <p className="text-xs text-muted-foreground">{t("pesquisa.comum.calculandoCusto")}</p>
          )}

          {chavesFaltando.length > 0 && (
            <Aviso icone={<KeyRound className="size-4" />} tom="perigo">
              <Trans
                chave="pesquisa.chaves.falta"
                params={{ count: chavesFaltando.length, um: chavesFaltando[0] ?? "", dois: chavesFaltando[1] ?? "" }}
                componentes={{ b: <Fragment />, link: <Link to="/config" className="underline underline-offset-4" /> }}
              />
            </Aviso>
          )}
          {estouraDia && e && (
            <Aviso icone={<AlertTriangle className="size-4" />} tom="perigo">
              <Trans
                chave="pesquisa.google.passaLimite"
                params={{ valor: fmtUsd(e.hojeUsd + e.totalUsd - e.orcamentoUsdDia) }}
                componentes={{ b: <b className="font-medium" />, link: <Link to="/custos" className="underline underline-offset-4" /> }}
              />
            </Aviso>
          )}
          {erro && (
            <p role="alert" className="text-sm text-destructive">
              {erro}
            </p>
          )}

          <Button type="submit" disabled={!podeBuscar} className="w-full gap-2">
            {criar.isPending ? <LoaderCircle className="size-4 animate-spin" /> : <Search className="size-4" />}
            {t("pesquisa.google.buscar")}
          </Button>
          <p className="text-xs leading-relaxed text-muted-foreground">{t("pesquisa.google.autoriza")}</p>
        </div>
      </form>

      <section className="space-y-4">
        <div>
          <p className="eyebrow">{t("pesquisa.google.historico")}</p>
          <h2 className="mt-1 text-lg font-medium">{t("pesquisa.google.historicoTitulo")}</h2>
        </div>

        <FiltroEtiquetas lista="buscas" />

        {buscas.error && !buscas.data ? (
          <Aviso icone={mensagemDeErro(buscas.error).fora ? <ServerOff className="size-4" /> : <SearchX className="size-4" />} tom={mensagemDeErro(buscas.error).fora ? "info" : "perigo"}>
            <b className="font-medium text-foreground">
              {mensagemDeErro(buscas.error).fora ? t("pesquisa.comum.servidorDesligado") : t("pesquisa.google.erroCarregar")}
            </b>{" "}
            {mensagemDeErro(buscas.error).texto}
          </Aviso>
        ) : buscas.isLoading || !buscas.data ? (
          <div className="grid gap-4 md:grid-cols-2">
            {[0, 1].map((i) => (
              <Skeleton key={i} className="h-[130px] rounded-xl" />
            ))}
          </div>
        ) : buscas.data.length === 0 && etiqueta ? (
          <VazioDaEtiqueta aoLimpar={() => definir(null)} />
        ) : buscas.data.length === 0 ? (
          <EmptyState icone={<Search className="size-5" />} titulo={t("pesquisa.google.vazioTitulo")} texto={t("pesquisa.google.vazioTexto")} />
        ) : (
          <motion.div className="grid gap-4 md:grid-cols-2" variants={grade} initial="oculto" animate="visivel">
            {buscas.data.map((b) => (
              <GoogleBuscaCard key={b.id} busca={b} aoEscolherEtiqueta={definir} />
            ))}
          </motion.div>
        )}
      </section>
    </div>
  )
}
