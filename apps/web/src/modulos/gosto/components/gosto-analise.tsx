import type { ReactNode } from "react"
import { ExternalLink, Heart, Info, LoaderCircle, Sparkles } from "lucide-react"
import { Aviso } from "@/components/aviso"
import { EmptyState } from "@/components/empty-state"
import { ErroDeCarga } from "@/components/erro-de-carga"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { t } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import {
  dimensoesComDados,
  fatiaDaBarra,
  formatosComDados,
  larguraDaBarra,
  maiorDe,
  mesesEmOrdem,
  somaDe,
} from "../lib/barras"
import {
  fmtInteiro,
  fmtSeguidores,
  linkDaConta,
  linkSeguro,
  nomeDoMes,
  pct,
} from "../lib/formato"
import { passosPendentes, situacaoDoConvite } from "../lib/passos"
import { useAnalise } from "../lib/queries"
import { contagensEmTexto, frasesDaBase, resumoEmMarkdown } from "../lib/resumo"
import {
  nomeDaDimensao,
  nomeDaNatureza,
  nomeDoFormato,
  nomeDoTipo,
  nomeDoValor,
} from "../lib/rotulos"
import type { AnaliseGosto, EstadoGosto } from "../lib/types"
import { CartaoDoBloco, LinhaDeBarra } from "./gosto-barras"
import { CopiarResumo } from "./gosto-copiar"

/** O interruptor "Incluir contas sem decisão": um botão com `role="switch"`, o texto faz parte dele (o clique no texto também vale). */
function Interruptor({
  marcado,
  aoMudar,
  children,
}: {
  marcado: boolean
  aoMudar: (v: boolean) => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={marcado}
      onClick={() => aoMudar(!marcado)}
      className="group inline-flex items-center gap-3 rounded-lg text-left text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50 max-sm:min-h-11"
    >
      <span
        className={cn(
          "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors",
          marcado ? "border-primary bg-primary" : "bg-muted"
        )}
      >
        <span
          className={cn(
            "block size-4.5 rounded-full shadow transition-transform",
            marcado
              ? "translate-x-5.5 bg-primary-foreground"
              : "translate-x-0.5 bg-muted-foreground/60"
          )}
        />
      </span>
      {children}
    </button>
  )
}

/**
 * O que mostrar no lugar dos blocos de conteúdo enquanto a base não tem nada classificado: o convite, o andamento da classificação, ou o aviso
 * de que a base não tem legenda para classificar. O texto decide pelo que a base do retrato tem (`a`), não pelo projeto inteiro.
 */
function ConviteDeClassificacao({
  a,
  estado,
}: {
  a: AnaliseGosto
  estado: EstadoGosto
}) {
  const situacao = situacaoDoConvite({
    elegiveis: a.elegiveis,
    rodando: estado.trabalhando.classificacao,
    botaoNaFaixa: passosPendentes(estado).includes("classificacao"),
  })
  const faltam = Math.max(0, a.elegiveis - a.classificados)
  const texto = {
    sem_legenda: t("gosto.analise.convite.semLegenda"),
    rodando: t("gosto.analise.convite.rodando", {
      feitos: estado.classificacao.feitos,
      total: estado.classificacao.elegiveis,
    }),
    classificar: t("gosto.analise.convite.texto", { count: faltam }),
    sem_botao: t("gosto.analise.convite.semBotao", { count: faltam }),
  }[situacao]
  return (
    <section className="surface flex items-start gap-3 p-4 sm:p-5">
      <span className="grid size-9 shrink-0 place-items-center rounded-full border bg-accent text-brand-soft">
        {situacao === "rodando" ? (
          <LoaderCircle className="size-4 animate-spin" aria-hidden />
        ) : (
          <Sparkles className="size-4" aria-hidden />
        )}
      </span>
      <div className="min-w-0 space-y-1">
        <h3 className="font-medium">{t("gosto.analise.convite.titulo")}</h3>
        <p className="text-sm leading-relaxed text-muted-foreground">{texto}</p>
      </div>
    </section>
  )
}

function Formatos({ a }: { a: AnaliseGosto }) {
  const formatos = formatosComDados(a.porFormato)
  const total = somaDe(formatos.map((f) => f.n))
  const tipos = Object.entries(a.porTipo).filter(([, n]) => (n ?? 0) > 0)
  if (formatos.length === 0) return null
  return (
    <CartaoDoBloco
      titulo={t("gosto.analise.formatos.titulo")}
      apoio={t("gosto.analise.formatos.apoio")}
    >
      <ul className="space-y-2.5">
        {formatos.map((f) => (
          <LinhaDeBarra
            key={f.formato}
            rotulo={nomeDoFormato(f.formato)}
            valor={`${pct(f.n, total)}% (${fmtInteiro(f.n)})`}
            partes={[{ pct: fatiaDaBarra(f.n, total), tom: "forte" }]}
          />
        ))}
      </ul>
      {tipos.length > 0 && (
        <p className="text-xs leading-relaxed text-muted-foreground">
          {contagensEmTexto(a.porTipo)}
        </p>
      )}
    </CartaoDoBloco>
  )
}

/** O que a pessoa salva e o que ela curte, por natureza do conteúdo. A parte forte da barra são os salvos; a suave, o resto. */
function Natureza({ a }: { a: AnaliseGosto }) {
  const total = somaDe(a.natureza.map((x) => x.n))
  if (a.natureza.length === 0) return null
  return (
    <CartaoDoBloco
      titulo={t("gosto.analise.natureza.titulo")}
      apoio={t("gosto.analise.natureza.apoio")}
      acao={
        <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <li className="flex items-center gap-1.5">
            <i aria-hidden className="block size-2.5 rounded-full bg-brand" />
            {t("gosto.analise.natureza.salvos")}
          </li>
          <li className="flex items-center gap-1.5">
            <i
              aria-hidden
              className="block size-2.5 rounded-full bg-brand/40"
            />
            {t("gosto.analise.natureza.curtidos")}
          </li>
        </ul>
      }
    >
      <ul className="space-y-2.5">
        {a.natureza.map((x) => (
          <LinhaDeBarra
            key={x.valor}
            rotulo={nomeDaNatureza(x.valor)}
            valor={`${pct(x.n, total)}% (${t("gosto.resumo.salvos", { count: x.salvos })})`}
            partes={[
              { pct: fatiaDaBarra(x.salvos, total), tom: "forte" },
              {
                pct: fatiaDaBarra(Math.max(0, x.n - x.salvos), total),
                tom: "suave",
              },
            ]}
          />
        ))}
      </ul>
    </CartaoDoBloco>
  )
}

/** Uma barra por dimensão (tema, abertura, mecanismo...): os valores mais comuns, com os rótulos que a Pesquisa já traduz. */
function Dimensoes({ a }: { a: AnaliseGosto }) {
  const dimensoes = dimensoesComDados(a.dimensoes)
  if (dimensoes.length === 0) return null
  return (
    <div className="grid items-start gap-4 md:grid-cols-2">
      {dimensoes.map((d) => {
        const valores = a.dimensoes[d]!
        const maior = maiorDe(valores.map((v) => v.n))
        return (
          <CartaoDoBloco key={d} titulo={nomeDaDimensao(d)}>
            <ul className="space-y-2.5">
              {valores.map((v) => (
                <LinhaDeBarra
                  key={v.valor}
                  rotulo={nomeDoValor(v.valor)}
                  valor={`${pct(v.n, a.classificados)}% (${fmtInteiro(v.n)})`}
                  partes={[{ pct: larguraDaBarra(v.n, maior), tom: "forte" }]}
                />
              ))}
            </ul>
          </CartaoDoBloco>
        )
      })}
    </div>
  )
}

function Hashtags({ a }: { a: AnaliseGosto }) {
  if (a.hashtags.length === 0) return null
  const maior = maiorDe(a.hashtags.map((h) => h.n))
  return (
    <CartaoDoBloco
      titulo={t("gosto.analise.hashtags.titulo")}
      apoio={t("gosto.analise.hashtags.apoio")}
    >
      <ul className="space-y-2.5">
        {a.hashtags.map((h) => (
          <LinhaDeBarra
            key={h.tag}
            rotulo={`#${h.tag}`}
            valor={fmtInteiro(h.n)}
            partes={[{ pct: larguraDaBarra(h.n, maior), tom: "forte" }]}
          />
        ))}
      </ul>
    </CartaoDoBloco>
  )
}

/** Mês a mês: curtidas e salvos empilhados, cada mês numa linha. */
function Meses({ a }: { a: AnaliseGosto }) {
  const meses = mesesEmOrdem(a.porMes)
  if (meses.length === 0) return null
  const maior = maiorDe(meses.map((m) => m.curtidas + m.salvos))
  return (
    <CartaoDoBloco
      titulo={t("gosto.analise.meses.titulo")}
      apoio={t("gosto.analise.meses.apoio")}
    >
      <ul className="space-y-2.5">
        {meses.map((m) => (
          <LinhaDeBarra
            key={m.mes}
            rotulo={nomeDoMes(m.mes)}
            valor={`${fmtInteiro(m.curtidas + m.salvos)} (${t("gosto.resumo.salvos", { count: m.salvos })})`}
            partes={[
              { pct: fatiaDaBarra(m.salvos, maior), tom: "forte" },
              { pct: fatiaDaBarra(m.curtidas, maior), tom: "suave" },
            ]}
          />
        ))}
      </ul>
    </CartaoDoBloco>
  )
}

function ContasQueMaisPesam({ a }: { a: AnaliseGosto }) {
  if (a.topContas.length === 0) return null
  return (
    <CartaoDoBloco
      titulo={t("gosto.analise.contas.titulo")}
      apoio={t("gosto.analise.contas.apoio")}
    >
      <ol className="divide-y">
        {a.topContas.map((c, i) => (
          <li
            key={c.usuario}
            className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2.5 first:pt-0 last:pb-0"
          >
            <span
              aria-hidden
              className="w-5 shrink-0 text-xs text-muted-foreground tabular-nums"
            >
              {i + 1}
            </span>
            <div className="min-w-0 flex-1 basis-44">
              {c.nome && (
                <p className="truncate text-sm font-medium">{c.nome}</p>
              )}
              <a
                href={linkDaConta(c.usuario)}
                target="_blank"
                rel="noopener noreferrer"
                title={t("gosto.conta.abrir", { usuario: c.usuario })}
                className="inline-flex max-w-full items-center gap-1 rounded text-sm text-brand-soft underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className="truncate">@{c.usuario}</span>
                <ExternalLink className="size-3 shrink-0" aria-hidden />
              </a>
            </div>
            <span className="text-sm tabular-nums">
              {fmtSeguidores(c.seguidores)}{" "}
              <span className="text-xs text-muted-foreground">
                {t("gosto.conta.seguidores")}
              </span>
            </span>
            <span className="basis-full text-xs text-muted-foreground sm:basis-auto sm:text-right">
              {contagensEmTexto(c.contagens)}
            </span>
          </li>
        ))}
      </ol>
    </CartaoDoBloco>
  )
}

/** As primeiras linhas das legendas que mais pesam: referência de assunto e de ritmo. Nunca para copiar. */
function Aberturas({ a }: { a: AnaliseGosto }) {
  if (a.aberturas.length === 0) return null
  return (
    <CartaoDoBloco
      titulo={t("gosto.analise.aberturas.titulo")}
      apoio={t("gosto.analise.aberturas.apoio")}
      acao={
        <Badge
          variant="outline"
          className="h-auto min-h-5 whitespace-normal text-warn"
        >
          {t("gosto.analise.aberturas.aviso")}
        </Badge>
      }
    >
      <ul className="space-y-3">
        {a.aberturas.map((x, i) => {
          const url = linkSeguro(x.url)
          return (
            <li
              key={`${x.url}-${i}`}
              className="space-y-1 border-l-2 border-brand-soft/40 pl-3"
            >
              <p className="text-sm leading-relaxed break-words">{`“${x.texto}”`}</p>
              <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
                <span>@{x.usuario}</span>
                <span aria-hidden>·</span>
                <span>{nomeDoTipo(x.tipo)}</span>
                {url && (
                  <a
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded text-brand-soft underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring max-sm:-my-3 max-sm:py-3"
                  >
                    {t("gosto.analise.aberturas.ver")}
                    <ExternalLink className="size-3" aria-hidden />
                  </a>
                )}
              </p>
            </li>
          )
        })}
      </ul>
    </CartaoDoBloco>
  )
}

/**
 * A aba Meu gosto: o retrato do que a pessoa consome, calculado no servidor com as contas que não são Relação nem Ignorar.
 * O interruptor decide se as contas sem decisão entram. Sem classificação do conteúdo, os blocos de natureza e das dimensões dão lugar ao convite.
 */
export function AnaliseAba({
  estado,
  incluir,
  aoMudarIncluir,
}: {
  estado: EstadoGosto
  /** O interruptor mora na página: sobrevive à troca de aba (só em memória). */
  incluir: boolean
  aoMudarIncluir: (v: boolean) => void
}) {
  const consulta = useAnalise(incluir)
  const a = consulta.data

  if (consulta.isLoading)
    return (
      <div className="space-y-4">
        <Skeleton className="h-36 w-full rounded-xl" />
        <Skeleton className="h-48 w-full rounded-xl" />
        <Skeleton className="h-48 w-full rounded-xl" />
      </div>
    )
  if (consulta.error && !a)
    return (
      <ErroDeCarga
        erro={consulta.error}
        aoTentar={() => void consulta.refetch()}
      />
    )
  if (!a) return null

  const frases = frasesDaBase(a.base, incluir)
  const vazia = a.base.interacoes === 0

  return (
    <div
      className={cn(
        "space-y-4 transition-opacity",
        consulta.isPlaceholderData && "opacity-60"
      )}
      aria-busy={consulta.isPlaceholderData}
    >
      <section className="surface space-y-4 p-4 sm:p-5">
        <div className="space-y-1">
          <p className="font-medium text-balance">{frases.base}</p>
          <p className="text-sm leading-relaxed text-muted-foreground">
            {[frases.fora, frases.semDecisao].filter(Boolean).join(" ")}
          </p>
          <p className="text-sm leading-relaxed text-muted-foreground">
            {t("gosto.analise.leitura")}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <Interruptor marcado={incluir} aoMudar={aoMudarIncluir}>
            <span>{t("gosto.analise.incluir")}</span>
          </Interruptor>
          <CopiarResumo
            texto={resumoEmMarkdown(a, incluir)}
            // O resumo só vale para o retrato que está na tela: com a análise recarregando, o botão espera.
            desligado={
              vazia || consulta.isFetching || consulta.isPlaceholderData
            }
          />
        </div>
      </section>

      <Aviso icone={<Info className="size-4" />}>{t("gosto.limite")}</Aviso>

      {vazia ? (
        <EmptyState
          icone={<Heart className="size-5" />}
          titulo={t("gosto.analise.vazioTitulo")}
          texto={t("gosto.analise.vazioTexto")}
        />
      ) : (
        <>
          <Formatos a={a} />
          {a.classificados > 0 ? (
            <>
              <p className="text-xs text-muted-foreground">
                {t("gosto.analise.classificadosDe", {
                  feitos: a.classificados,
                  total: a.elegiveis,
                })}
              </p>
              <Natureza a={a} />
              <Dimensoes a={a} />
            </>
          ) : (
            <ConviteDeClassificacao a={a} estado={estado} />
          )}
          <div className="grid items-start gap-4 lg:grid-cols-2">
            <Hashtags a={a} />
            <Meses a={a} />
          </div>
          <ContasQueMaisPesam a={a} />
          <Aberturas a={a} />
        </>
      )}
    </div>
  )
}
