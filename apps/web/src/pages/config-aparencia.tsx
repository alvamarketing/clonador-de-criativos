import { useState } from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { Check, Languages, Monitor, Moon, Sparkles, Sun } from "lucide-react"
import { useAparencia, type Fundo, type Intensidade } from "@/components/aparencia-provider"
import { Segmentado } from "@/components/segmentado"
import { useTheme } from "@/components/theme-provider"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { api } from "@/lib/api"
import { aplicarDestaque, AZUL_PADRAO, corSobre, DESTAQUES, normalizarHex } from "@/lib/cor"
import { IDIOMAS, t, type Idioma } from "@/lib/i18n"
import type { IdiomaDoConteudo } from "@/lib/types"
import { cn } from "@/lib/utils"

type Tema = "light" | "system" | "dark"

/** Miniatura de uma tela, para a pessoa ver o tema antes de escolher. As cores são fixas de propósito: é uma ilustração de cada tema. */
function Miniatura({ tema }: { tema: Tema }) {
  const claro = { fundo: "#f6f7fa", cartao: "#ffffff", linha: "#d9dde6", texto: "#0c1322" }
  const escuro = { fundo: "#05070b", cartao: "#0b111b", linha: "#1a2230", texto: "#f7f8fa" }
  const lado = (c: typeof claro) => (
    <div className="flex h-full flex-1 flex-col gap-1.5 p-2" style={{ background: c.fundo }}>
      <div className="h-1.5 w-8 rounded-full" style={{ background: c.texto, opacity: 0.8 }} />
      <div className="flex-1 rounded-md border p-1.5" style={{ background: c.cartao, borderColor: c.linha }}>
        <div className="h-1 w-full rounded-full" style={{ background: c.linha }} />
        <div className="mt-1 h-1 w-2/3 rounded-full" style={{ background: c.linha }} />
        <div className="mt-2 h-2 w-7 rounded-full bg-brand" />
      </div>
    </div>
  )
  return (
    <div className="flex h-20 overflow-hidden rounded-lg border">
      {tema === "light" && lado(claro)}
      {tema === "dark" && lado(escuro)}
      {tema === "system" && (
        <>
          {lado(claro)}
          {lado(escuro)}
        </>
      )}
    </div>
  )
}

const TEMAS: { valor: Tema; icone: typeof Sun }[] = [
  { valor: "light", icone: Sun },
  { valor: "system", icone: Monitor },
  { valor: "dark", icone: Moon },
]

function SecaoTema() {
  const { theme, setTheme } = useTheme()
  return (
    <section className="surface space-y-4 p-5" aria-labelledby="ap-tema">
      <div className="space-y-1">
        <h2 id="ap-tema" className="text-lg font-medium">
          {t("nucleo.aparencia.tema.titulo")}
        </h2>
        <p className="text-sm text-muted-foreground">{t("nucleo.aparencia.tema.descricao")}</p>
      </div>
      <div role="radiogroup" aria-label={t("nucleo.aparencia.tema.titulo")} className="grid gap-3 sm:grid-cols-3">
        {TEMAS.map((tema) => {
          const ativo = theme === tema.valor
          return (
            <button
              key={tema.valor}
              type="button"
              role="radio"
              aria-checked={ativo}
              onClick={() => setTheme(tema.valor)}
              className={cn(
                "space-y-2.5 rounded-xl border bg-background/40 p-2.5 text-left transition-all outline-none hover:border-brand/50 focus-visible:ring-3 focus-visible:ring-ring/50",
                ativo && "border-brand ring-2 ring-brand/40"
              )}
            >
              <Miniatura tema={tema.valor} />
              <div className="flex items-center gap-2 px-0.5">
                <tema.icone className={cn("size-4 text-muted-foreground", ativo && "text-brand-soft")} aria-hidden />
                <span className="text-sm font-medium">{t(`nucleo.aparencia.tema.${tema.valor}`)}</span>
                {ativo && <Check className="ml-auto size-4 text-brand-soft" aria-hidden />}
              </div>
              <p className="px-0.5 text-xs leading-relaxed text-muted-foreground">{t(`nucleo.aparencia.tema.${tema.valor}Dica`)}</p>
            </button>
          )
        })}
      </div>
    </section>
  )
}

function SecaoCor() {
  const cliente = useQueryClient()
  const { cor } = useAparencia()
  const atual = cor ?? AZUL_PADRAO
  const [rascunho, setRascunho] = useState("")
  const [erro, setErro] = useState<string | null>(null)

  const salvar = useMutation({
    mutationFn: (hex: string | null) => api.salvarAparencia({ cor: hex }),
    onSuccess: (r) => {
      setErro(null)
      cliente.setQueryData(["aparencia"], r)
    },
    onError: (e) => {
      // Volta para a cor que valia antes: a pessoa não fica vendo uma cor que não foi guardada.
      aplicarDestaque(document.documentElement, cor)
      setErro(e.message)
    },
  })

  function escolher(hex: string) {
    setErro(null)
    aplicarDestaque(document.documentElement, hex)
    salvar.mutate(hex === AZUL_PADRAO ? null : hex)
  }

  function aplicarRascunho() {
    const hex = normalizarHex(rascunho)
    if (!hex) return setErro(t("nucleo.aparencia.cor.formatoInvalido"))
    setRascunho("")
    escolher(hex)
  }

  const personalizada = !DESTAQUES.some((d) => d.hex === atual)

  return (
    <section className="surface space-y-4 p-5" aria-labelledby="ap-cor">
      <div className="space-y-1">
        <h2 id="ap-cor" className="text-lg font-medium">
          {t("nucleo.aparencia.cor.titulo")}
        </h2>
        <p className="text-sm text-muted-foreground">{t("nucleo.aparencia.cor.descricao")}</p>
      </div>
      <div role="radiogroup" aria-label={t("nucleo.aparencia.cor.titulo")} className="flex flex-wrap items-center gap-2.5">
        {DESTAQUES.map((d) => {
          const ativo = d.hex === atual
          const nome = t(`nucleo.aparencia.cor.${d.id}`)
          return (
            <button
              key={d.id}
              type="button"
              role="radio"
              aria-checked={ativo}
              aria-label={nome}
              title={nome}
              onClick={() => escolher(d.hex)}
              className={cn(
                "grid size-9 place-items-center rounded-full outline-none transition-transform hover:scale-110 focus-visible:ring-3 focus-visible:ring-ring/60",
                ativo && "ring-2 ring-foreground/70 ring-offset-2 ring-offset-card"
              )}
              style={{ background: d.hex }}
            >
              {ativo && <Check className="size-4" style={{ color: corSobre(d.hex) }} aria-hidden />}
            </button>
          )
        })}
        <span
          title={t("nucleo.aparencia.cor.outra")}
          className={cn(
            "grid size-9 place-items-center rounded-full border border-dashed text-muted-foreground",
            personalizada && "border-solid ring-2 ring-foreground/70 ring-offset-2 ring-offset-card"
          )}
          style={personalizada ? { background: atual, color: corSobre(atual) } : undefined}
        >
          {personalizada ? <Check className="size-4" aria-hidden /> : <Sparkles className="size-4" aria-hidden />}
        </span>
      </div>
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          aplicarRascunho()
        }}
      >
        <div className="space-y-1.5">
          <label htmlFor="ap-cor-hex" className="eyebrow">
            {t("nucleo.aparencia.cor.outra")}
          </label>
          <div className="flex items-center gap-2">
            <input
              type="color"
              aria-label={t("nucleo.aparencia.cor.seletor")}
              value={atual}
              onChange={(e) => escolher(e.target.value.toLowerCase())}
              className="size-9 cursor-pointer rounded-lg border bg-transparent p-0.5"
            />
            <Input
              id="ap-cor-hex"
              value={rascunho}
              onChange={(e) => setRascunho(e.target.value)}
              placeholder="#e5484d"
              maxLength={7}
              spellCheck={false}
              className="w-32 font-mono"
            />
          </div>
        </div>
        <button
          type="submit"
          disabled={!rascunho.trim()}
          className="h-9 rounded-lg border px-3 text-sm font-medium transition-colors hover:bg-muted disabled:opacity-50"
        >
          {t("nucleo.aparencia.cor.aplicar")}
        </button>
        {cor && (
          <button type="button" onClick={() => escolher(AZUL_PADRAO)} className="h-9 px-2 text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
            {t("nucleo.aparencia.cor.voltarAoAzul")}
          </button>
        )}
      </form>
      {erro && (
        <p role="alert" className="text-sm text-destructive">
          {erro}
        </p>
      )}
    </section>
  )
}

function SecaoFundo() {
  const { fundo, setFundo, intensidade, setIntensidade } = useAparencia()
  const reduzirMovimento = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches
  return (
    <section className="surface space-y-4 p-5" aria-labelledby="ap-fundo">
      <div className="space-y-1">
        <h2 id="ap-fundo" className="text-lg font-medium">
          {t("nucleo.aparencia.fundo.titulo")}
        </h2>
        <p className="text-sm text-muted-foreground">{t("nucleo.aparencia.fundo.descricao")}</p>
      </div>
      <div className="flex flex-wrap items-end gap-x-8 gap-y-4">
        <div className="space-y-1.5">
          <p className="eyebrow">{t("nucleo.aparencia.fundo.movimento")}</p>
          <Segmentado<Fundo>
            rotulo={t("nucleo.aparencia.fundo.movimentoRotulo")}
            valor={fundo}
            aoMudar={setFundo}
            opcoes={[
              { valor: "animado", texto: t("nucleo.aparencia.fundo.animado") },
              { valor: "parado", texto: t("nucleo.aparencia.fundo.parado") },
              { valor: "off", texto: t("nucleo.aparencia.fundo.desligado") },
            ]}
          />
        </div>
        <div className="space-y-1.5">
          <p className="eyebrow">{t("nucleo.aparencia.fundo.intensidade")}</p>
          <Segmentado<Intensidade>
            rotulo={t("nucleo.aparencia.fundo.intensidadeRotulo")}
            valor={intensidade}
            aoMudar={setIntensidade}
            desabilitado={fundo === "off"}
            opcoes={[
              { valor: "suave", texto: t("nucleo.aparencia.fundo.suave") },
              { valor: "normal", texto: t("nucleo.aparencia.fundo.normal") },
              { valor: "forte", texto: t("nucleo.aparencia.fundo.forte") },
            ]}
          />
        </div>
      </div>
      {reduzirMovimento && <p className="text-xs leading-relaxed text-muted-foreground">{t("nucleo.aparencia.fundo.reduzirMovimento")}</p>}
    </section>
  )
}

function SecaoIdioma() {
  const cliente = useQueryClient()
  const { idioma, idiomaConteudo } = useAparencia()
  const [erro, setErro] = useState<string | null>(null)

  const salvar = useMutation({
    mutationFn: (corpo: { idioma?: Idioma; idiomaConteudo?: IdiomaDoConteudo }) => api.salvarAparencia(corpo),
    // Trocar o idioma do app recomeça a tela já no idioma novo (veja AparenciaProvider).
    onSuccess: (r) => {
      setErro(null)
      cliente.setQueryData(["aparencia"], r)
    },
    onError: (e) => setErro(e.message),
  })

  return (
    <section className="surface space-y-4 p-5" aria-labelledby="ap-idioma">
      <div className="space-y-1">
        <h2 id="ap-idioma" className="flex items-center gap-2 text-lg font-medium">
          <Languages className="size-4 text-brand-soft" aria-hidden />
          {t("nucleo.aparencia.idioma.titulo")}
        </h2>
        <p className="text-sm text-muted-foreground">{t("nucleo.aparencia.idioma.descricao")}</p>
      </div>
      <div className="flex flex-wrap items-end gap-x-8 gap-y-4">
        <div className="space-y-1.5">
          <p className="eyebrow">{t("nucleo.aparencia.idioma.app")}</p>
          {/* O nome de cada idioma fica sempre no próprio idioma, para quem está perdido achar o seu. */}
          <Segmentado<Idioma>
            rotulo={t("nucleo.aparencia.idioma.app")}
            valor={idioma}
            aoMudar={(v) => salvar.mutate({ idioma: v })}
            desabilitado={salvar.isPending}
            opcoes={IDIOMAS.map((i) => ({ valor: i.id, texto: i.nome }))}
          />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="ap-idioma-conteudo" className="eyebrow">
            {t("nucleo.aparencia.idioma.conteudo")}
          </label>
          <Select value={idiomaConteudo} onValueChange={(v) => salvar.mutate({ idiomaConteudo: v as IdiomaDoConteudo })}>
            <SelectTrigger id="ap-idioma-conteudo" className="w-64 max-w-full" aria-describedby="ap-idioma-conteudo-dica">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="app">{t("nucleo.aparencia.idioma.conteudoApp")}</SelectItem>
              {IDIOMAS.map((i) => (
                <SelectItem key={i.id} value={i.id}>
                  {i.nome}
                </SelectItem>
              ))}
              <SelectItem value="referencia">{t("nucleo.aparencia.idioma.conteudoReferencia")}</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
      <p id="ap-idioma-conteudo-dica" className="max-w-2xl text-xs leading-relaxed text-muted-foreground">
        {t("nucleo.aparencia.idioma.conteudoDica")}
      </p>
      {erro && (
        <p role="alert" className="text-sm text-destructive">
          {erro}
        </p>
      )}
    </section>
  )
}

export function AbaAparencia() {
  return (
    <div className="space-y-4">
      <SecaoIdioma />
      <SecaoTema />
      <SecaoCor />
      <SecaoFundo />
    </div>
  )
}
