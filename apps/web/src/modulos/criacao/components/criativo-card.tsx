import { useState, type ReactNode } from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { Link } from "react-router"
import { motion } from "motion/react"
import {
  AlertTriangle,
  Check,
  ImageOff,
  LoaderCircle,
  PencilLine,
  Trash2,
} from "lucide-react"
import { apiCriacao } from "@/modulos/criacao/lib/api"
import { fmtUsd } from "@/lib/analise"
import { localeAtual, t } from "@/lib/i18n"
import { nomeDoFormato } from "@/modulos/pesquisa/lib/analise"
import type { CriativoResumo } from "@/modulos/criacao/lib/types"
import { cn } from "@/lib/utils"
import { fmtCreditos } from "@/components/custo-formato"
import { EtiquetaSelos } from "@/modulos/pesquisa/components/etiqueta-selo"
import { FormatIcon } from "@/modulos/pesquisa/components/format-icon"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"

export const itemCriativo = {
  oculto: { opacity: 0, y: 14 },
  visivel: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.35, ease: [0.22, 1, 0.36, 1] as const },
  },
}

/** Chave do nome de cada estado de um criativo (com a primeira letra maiúscula, para botões e selos). */
const CHAVE_ESTADO: Record<CriativoResumo["status"], string> = {
  rascunho: "criacao.estado.rascunho",
  gerando: "criacao.estado.gerando",
  pronto: "criacao.estado.pronto",
  erro: "criacao.estado.erro",
}

/** O nome do estado, no idioma do app. */
export const nomeDoEstado = (status: CriativoResumo["status"]) =>
  t(CHAVE_ESTADO[status])

const ESTADOS: Record<
  CriativoResumo["status"],
  { icone: ReactNode; cor: string; semImagem: string }
> = {
  rascunho: {
    icone: <PencilLine />,
    cor: "text-muted-foreground",
    semImagem: "criacao.card.semImagemRascunho",
  },
  gerando: {
    icone: <LoaderCircle className="animate-spin" />,
    cor: "text-brand-soft",
    semImagem: "criacao.card.semImagemGerando",
  },
  pronto: {
    icone: <Check />,
    cor: "text-ok",
    semImagem: "criacao.card.semImagemPronto",
  },
  erro: {
    icone: <AlertTriangle />,
    cor: "text-destructive",
    semImagem: "criacao.card.semImagemErro",
  },
}

/** "agora", "há 3 h", "ontem" ou "3 de outubro". Recebe o "agora" de fora para a lista toda usar o mesmo instante. */
export function fmtQuando(iso: string, agora: number): string {
  const min = Math.floor((agora - new Date(iso).getTime()) / 60_000)
  if (min < 1) return t("criacao.quando.agora")
  if (min < 60) return t("criacao.quando.minutos", { n: min })
  const h = Math.floor(min / 60)
  if (h < 24) return t("criacao.quando.horas", { n: h })
  const dias = Math.floor(h / 24)
  if (dias === 1) return t("criacao.quando.ontem")
  if (dias < 7) return t("criacao.quando.dias", { n: dias })
  return new Date(iso).toLocaleDateString(localeAtual(), {
    day: "numeric",
    month: "long",
  })
}

/** Custo do clone na unidade em que foi cobrado: créditos no izi, dólar no OpenRouter. */
function custoDe(c: CriativoResumo): string {
  const partes: string[] = []
  if (c.creditos > 0) partes.push(fmtCreditos(c.creditos))
  if (c.usd > 0) partes.push(fmtUsd(c.usd))
  return partes.length > 0 ? partes.join(" + ") : t("criacao.card.semCusto")
}

/** Miniatura da primeira imagem pronta. Se o arquivo não existir ou falhar, entra um bloco com ícone. */
function Miniatura({ c }: { c: CriativoResumo }) {
  const [quebrada, setQuebrada] = useState(false)
  const mostrar = c.prontas > 0 && !quebrada
  return (
    <div className="relative aspect-[4/5] overflow-hidden bg-card">
      {mostrar ? (
        <img
          src={`/api/clones/${c.id}/imagens/1?v=${c.prontas}`}
          alt={t("criacao.card.imagemAlt", { marca: c.marca })}
          loading="lazy"
          onError={() => setQuebrada(true)}
          className="absolute inset-0 size-full object-cover"
        />
      ) : (
        <div className="absolute inset-0 grid place-items-center bg-accent/40 p-3 text-center">
          <div className="space-y-2 text-muted-foreground">
            <ImageOff className="mx-auto size-6" />
            <p className="text-xs">{t(ESTADOS[c.status].semImagem)}</p>
          </div>
        </div>
      )}
      <div className="absolute top-2 left-2">
        <Badge
          variant="outline"
          className={cn(
            "bg-background/70 backdrop-blur",
            ESTADOS[c.status].cor
          )}
        >
          {ESTADOS[c.status].icone}
          {nomeDoEstado(c.status)}
        </Badge>
      </div>
    </div>
  )
}

/**
 * Um criativo na lista. O link do nome cobre o cartão inteiro (after:inset-0); os selos de etiqueta e a lixeira ficam por
 * cima dele. `aoEscolherEtiqueta`: a tela tem a barra de etiquetas e clicar num selo filtra a lista.
 */
export function CriativoCard({
  c,
  agora,
  aoEscolherEtiqueta,
}: {
  c: CriativoResumo
  agora: number
  aoEscolherEtiqueta?: (id: string) => void
}) {
  const anuncio = c.referenciaPlataforma === "meta_ads"
  const referencia = anuncio
    ? (c.referenciaNome ?? t("criacao.card.anuncianteSemNome"))
    : `@${c.referenciaUsuario}`
  // `de` faz o Voltar do clonar retornar a Criativos, e não ao perfil de origem.
  const destino = `/clonar/${c.perfilId}/${c.publicacaoId}?clone=${c.id}&passo=${c.status === "rascunho" ? "textos" : "resultado"}&de=${encodeURIComponent("/criativos")}`
  const andamento =
    c.imagens === 0
      ? t("criacao.card.andamentoSem")
      : `${t("criacao.card.imagensProntas", { prontas: c.prontas, count: c.imagens })} · ${c.aprovadas === 0 ? t("criacao.card.nenhumaAprovada") : t("criacao.card.aprovadas", { count: c.aprovadas })}`

  const cliente = useQueryClient()
  const [confirmando, setConfirmando] = useState(false)
  const apagar = useMutation({
    mutationFn: () => apiCriacao.apagarClone(c.id),
    onSuccess: () => {
      void cliente.invalidateQueries({ queryKey: ["criativos"] })
      void cliente.invalidateQueries({ queryKey: ["clones", c.publicacaoId] })
    },
  })
  const gerando = c.status === "gerando"
  const pergunta =
    c.imagens === 0
      ? c.status === "rascunho"
        ? t("criacao.card.perguntaRascunho")
        : t("criacao.card.perguntaCriativo")
      : t("criacao.card.perguntaComImagens", { count: c.imagens })

  return (
    <motion.div
      variants={itemCriativo}
      whileHover={{ y: -3 }}
      className="group relative"
    >
      <div className="surface surface-hover relative block overflow-hidden">
        <Miniatura key={c.prontas} c={c} />
        <div className="space-y-2.5 p-3">
          <Link
            to={destino}
            className="block truncate rounded-md font-medium after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-ring"
          >
            {c.marca}
          </Link>
          <div className="space-y-1.5">
            <p className="flex min-w-0 items-center gap-1.5 text-sm text-muted-foreground">
              <span
                title={nomeDoFormato(c.referenciaFormato)}
                aria-label={t("criacao.card.formatoDaReferencia", {
                  formato: nomeDoFormato(c.referenciaFormato),
                })}
                className="shrink-0"
              >
                <FormatIcon formato={c.referenciaFormato} />
              </span>
              <span className="truncate">{referencia}</span>
            </p>
            <span className="inline-block rounded-full border px-2 py-0.5 text-[10.5px] text-muted-foreground">
              {anuncio ? t("criacao.card.tagAnuncio") : t("criacao.card.tagOrganico")}
            </span>
          </div>
          <EtiquetaSelos etiquetas={c.etiquetas} mais={c.etiquetasMais} aoEscolher={aoEscolherEtiqueta} />
          <div className="space-y-1.5">
            <p className="text-xs text-muted-foreground">{andamento}</p>
            {c.imagens > 0 && (
              <div
                className="h-1 overflow-hidden rounded-full bg-foreground/[0.08]"
                aria-hidden
              >
                <div
                  className="h-full rounded-full bg-brand"
                  style={{ width: `${(c.prontas / c.imagens) * 100}%` }}
                />
              </div>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 border-t pt-2.5 text-xs text-muted-foreground tabular-nums">
            <span>{custoDe(c)}</span>
            <span title={new Date(c.criadoEm).toLocaleString(localeAtual())}>
              {fmtQuando(c.criadoEm, agora)}
            </span>
          </div>
        </div>
      </div>

      {/* Fora do cartão, para o clique na lixeira não abrir o criativo. Sempre visível no toque, só no foco ou no mouse em tela grande. */}
      <button
        type="button"
        onClick={() => setConfirmando(true)}
        disabled={gerando || apagar.isPending}
        title={gerando ? t("criacao.card.apagarEspere") : t("criacao.card.apagar")}
        aria-label={gerando ? t("criacao.card.apagarEspere") : t("criacao.card.apagar")}
        className="absolute top-2 right-2 z-10 grid size-8 place-items-center rounded-lg border bg-background/80 text-muted-foreground backdrop-blur transition hover:text-destructive focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-40 md:opacity-0 md:group-focus-within:opacity-100 md:group-hover:opacity-100"
      >
        <Trash2 className="size-4" aria-hidden />
      </button>

      {confirmando && (
        <div
          role="alertdialog"
          aria-label={t("criacao.card.confirmarExclusao")}
          className="absolute inset-x-0 bottom-0 z-20 space-y-2.5 rounded-b-xl border-t bg-card/95 p-3 text-sm backdrop-blur"
        >
          <p className="font-medium">{pergunta}</p>
          {apagar.isError && (
            <p role="alert" className="text-xs text-destructive">
              {apagar.error.message}
            </p>
          )}
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              autoFocus
              onClick={() => {
                setConfirmando(false)
                apagar.reset()
              }}
              disabled={apagar.isPending}
            >
              {t("criacao.comum.cancelar")}
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={() => apagar.mutate()}
              disabled={apagar.isPending}
            >
              {apagar.isPending && <LoaderCircle className="animate-spin" />}
              {t("criacao.comum.apagar")}
            </Button>
          </div>
        </div>
      )}
    </motion.div>
  )
}
