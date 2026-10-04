import type { ReactNode } from "react"
import { AlertTriangle, Info, LoaderCircle, RefreshCw, Sparkles } from "lucide-react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { Aviso } from "@/components/aviso"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { fmtData } from "@/lib/analise"
import { idiomaAtual, t, temChave } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { apiGoogle } from "@/modulos/pesquisa/lib/api-google"
import { legivel, type AchadoDaSintese, type BuscaDetalhe, type ContagemDePadrao } from "@/modulos/pesquisa/lib/google"

const textoDe = (chave: string, valor: string) => (temChave(idiomaAtual(), chave) ? t(chave) : legivel(valor))

/** As perguntas que o Jev responde sobre cada página, na ordem em que aparecem na tela. */
const DIMENSOES = ["formato", "promessa", "prova", "preco", "chamada", "urgencia", "garantia", "perguntas"]

/** Contagem feita pelo app (sem IA): em quantas das páginas lidas aparece cada resposta. */
export function GooglePadroes({ padroes, total }: { padroes: Record<string, ContagemDePadrao[]>; total: number }) {
  const dims = DIMENSOES.filter((d) => padroes[d]?.length)
  if (dims.length === 0) return null
  return (
    <div className="grid gap-3 md:grid-cols-2">
      {dims.map((dim) => {
        const itens = padroes[dim] ?? []
        return (
          <div key={dim} className="surface space-y-2.5 p-4">
            <p className="eyebrow">{textoDe(`pesquisa.google.dimensao.${dim}`, dim)}</p>
            <ul className="space-y-2">
              {itens.map((c) => (
                <li key={c.valor} className="space-y-1">
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="min-w-0 break-words">{textoDe(`pesquisa.google.valor.${dim}.${c.valor}`, c.valor)}</span>
                    <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                      {c.paginas}/{total}
                      {c.nasCinco > 0 && ` · ${t("pesquisa.google.padroes.nasCinco", { n: c.nasCinco })}`}
                    </span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-muted" role="presentation">
                    <div className="h-full rounded-full bg-[var(--brand)]" style={{ width: `${Math.min(100, (c.paginas / Math.max(1, total)) * 100)}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )
      })}
    </div>
  )
}

/** O modelo cita as páginas no texto como [3]. Na tela, a página tem o número que o Google deu (#4), o mesmo da lista: troca. */
export function comCitacoes(texto: string, paginas: { indice: number; posicao: number }[]): string {
  return texto
    .replace(/\[A(\d+)\]/g, (_, n: string) => `(${t("pesquisa.google.sintese.anuncioN", { n: Number(n) }).toLowerCase()})`)
    .replace(/\[(\d+)\]/g, (inteiro, n: string) => {
      const p = paginas.find((x) => x.indice === Number(n))
      return p ? `(#${p.posicao})` : inteiro
    })
}

function Achado({ a, indice, citar, paginas }: { a: AchadoDaSintese; indice: number; citar: (n: number) => ReactNode; paginas: { indice: number; posicao: number }[] }) {
  return (
    <li className="surface space-y-1.5 p-4" key={indice}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h4 className="min-w-0 flex-1 font-medium break-words">{a.titulo}</h4>
        <Badge variant="outline" className={cn(a.confianca === "alta" ? "text-ok" : "text-muted-foreground")}>
          {t(`pesquisa.google.confianca.${a.confianca}`)}
        </Badge>
      </div>
      <p className="text-sm leading-relaxed text-muted-foreground">{comCitacoes(a.descricao, paginas)}</p>
      {a.paginas.length > 0 && <div className="flex flex-wrap items-center gap-1.5 pt-0.5">{a.paginas.map((n) => citar(n))}</div>}
    </li>
  )
}

function Bloco({ titulo, nota, achados, citar, paginas }: { titulo: string; nota?: string; achados: AchadoDaSintese[]; citar: (n: number) => ReactNode; paginas: { indice: number; posicao: number }[] }) {
  if (achados.length === 0) return null
  return (
    <section className="space-y-2.5">
      <div>
        <h3 className="text-base font-medium">{titulo}</h3>
        {nota && <p className="text-xs text-muted-foreground">{nota}</p>}
      </div>
      <ul className="grid gap-3 md:grid-cols-2">
        {achados.map((a, i) => (
          <Achado key={i} a={a} indice={i} citar={citar} paginas={paginas} />
        ))}
      </ul>
    </section>
  )
}

/** A conclusão que o modelo forte escreveu: padrões, ofertas, provas, objeções, lacunas e o que os anúncios pagos dizem. */
export function GoogleSintese({ detalhe, aoAbrirPagina }: { detalhe: BuscaDetalhe; aoAbrirPagina: (posicao: number) => void }) {
  const cliente = useQueryClient()
  const { busca, progresso } = detalhe
  const refazer = useMutation({
    mutationFn: () => apiGoogle.refazerSintese(busca.id),
    onSuccess: () => cliente.invalidateQueries({ queryKey: ["busca-google", busca.id] }),
  })
  const s = busca.sintese

  const citarPagina = (n: number) => {
    const p = s?.paginas.find((x) => x.indice === n)
    if (!p) return null
    return (
      <button
        key={n}
        type="button"
        onClick={() => aoAbrirPagina(p.posicao)}
        title={p.dominio}
        className="rounded-full border bg-accent/40 px-2 py-0.5 text-xs tabular-nums transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
      >
        #{p.posicao} {p.dominio}
      </button>
    )
  }
  const citarAnuncio = (n: number) => {
    const a = busca.anunciosPagos[n - 1]
    return a ? (
      <span key={n} className="rounded-full border px-2 py-0.5 text-xs text-muted-foreground">
        {t("pesquisa.google.sintese.anuncioN", { n })} {a.dominio}
      </span>
    ) : null
  }

  if (busca.sinteseStatus === "gerando")
    return (
      <Aviso icone={<LoaderCircle className="size-4 animate-spin" />}>{t("pesquisa.google.sintese.gerando")}</Aviso>
    )

  if (!s)
    return (
      <div className="space-y-3">
        {busca.sinteseStatus === "falhou" && (
          <Aviso icone={<AlertTriangle className="size-4" />} tom="perigo">
            {t("pesquisa.google.sintese.falhou", { motivo: busca.sinteseErro ?? t("pesquisa.google.sintese.falhouSemMotivo") })}
          </Aviso>
        )}
        {progresso.lidas >= 2 ? (
          <Button type="button" variant="outline" disabled={refazer.isPending} onClick={() => refazer.mutate()} className="gap-2">
            {refazer.isPending ? <LoaderCircle className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
            {t("pesquisa.google.sintese.escrever")}
          </Button>
        ) : (
          <p className="text-sm text-muted-foreground">{t("pesquisa.google.sintese.aguarda")}</p>
        )}
        {refazer.error && (
          <p role="alert" className="text-sm text-destructive">
            {refazer.error.message}
          </p>
        )}
      </div>
    )

  const vazia =
    s.padroesVencedores.length + s.ofertas.length + s.provasSociais.length + s.objecoes.length + s.gaps.length + s.mensagensDosAnunciosPagos.length === 0

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">
          {t("pesquisa.google.sintese.feitaPor", { modelo: s.modelo, data: fmtData(s.geradaEm), count: s.paginasLidas })}
        </p>
        <Button type="button" variant="outline" size="sm" disabled={refazer.isPending} onClick={() => refazer.mutate()} className="gap-1.5">
          {refazer.isPending ? <LoaderCircle className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}
          {t("pesquisa.google.sintese.refazer")}
        </Button>
      </div>
      {refazer.error && (
        <p role="alert" className="text-sm text-destructive">
          {refazer.error.message}
        </p>
      )}
      {busca.sinteseStatus === "falhou" && (
        <Aviso icone={<AlertTriangle className="size-4" />} tom="atencao">
          {t("pesquisa.google.sintese.falhouNova", { motivo: busca.sinteseErro ?? t("pesquisa.google.sintese.falhouSemMotivo") })}
        </Aviso>
      )}
      {vazia && <p className="text-sm text-muted-foreground">{t("pesquisa.google.sintese.vazia")}</p>}
      <Bloco titulo={t("pesquisa.google.sintese.padroes")} nota={t("pesquisa.google.sintese.padroesNota")} achados={s.padroesVencedores} citar={citarPagina} paginas={s.paginas} />
      <Bloco titulo={t("pesquisa.google.sintese.ofertas")} achados={s.ofertas} citar={citarPagina} paginas={s.paginas} />
      <Bloco titulo={t("pesquisa.google.sintese.provas")} achados={s.provasSociais} citar={citarPagina} paginas={s.paginas} />
      <Bloco titulo={t("pesquisa.google.sintese.objecoes")} achados={s.objecoes} citar={citarPagina} paginas={s.paginas} />
      <Bloco titulo={t("pesquisa.google.sintese.gaps")} nota={t("pesquisa.google.sintese.gapsNota")} achados={s.gaps} citar={citarPagina} paginas={s.paginas} />
      <Bloco titulo={t("pesquisa.google.sintese.anuncios")} achados={s.mensagensDosAnunciosPagos} citar={citarAnuncio} paginas={s.paginas} />
      {s.ressalvas.length > 0 && (
        <Aviso icone={<Info className="size-4" />}>
          <p className="font-medium text-foreground">{t("pesquisa.google.sintese.ressalvas")}</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">
            {s.ressalvas.map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ul>
        </Aviso>
      )}
    </div>
  )
}
