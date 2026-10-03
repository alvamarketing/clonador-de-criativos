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
import { api } from "@/lib/api"
import { fmtUsd, NOME_FORMATO } from "@/lib/analise"
import type { CriativoResumo } from "@/lib/types"
import { cn } from "@/lib/utils"
import { fmtCreditos } from "./custo-formato"
import { FormatIcon } from "./format-icon"
import { Badge } from "./ui/badge"
import { Button } from "./ui/button"

export const itemCriativo = {
  oculto: { opacity: 0, y: 14 },
  visivel: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.35, ease: [0.22, 1, 0.36, 1] as const },
  },
}

export const NOME_ESTADO: Record<CriativoResumo["status"], string> = {
  rascunho: "Rascunho",
  gerando: "Gerando",
  pronto: "Pronto",
  erro: "Com erro",
}

const ESTADOS: Record<
  CriativoResumo["status"],
  { icone: ReactNode; cor: string; semImagem: string }
> = {
  rascunho: {
    icone: <PencilLine />,
    cor: "text-muted-foreground",
    semImagem: "Ainda sem imagem",
  },
  gerando: {
    icone: <LoaderCircle className="animate-spin" />,
    cor: "text-brand-soft",
    semImagem: "Gerando as imagens",
  },
  pronto: {
    icone: <Check />,
    cor: "text-ok",
    semImagem: "Imagem indisponível",
  },
  erro: {
    icone: <AlertTriangle />,
    cor: "text-destructive",
    semImagem: "Sem imagem pronta",
  },
}

const plural = (n: number, um: string, varios: string) =>
  `${n} ${n === 1 ? um : varios}`

/** "agora", "há 3 h", "ontem" ou "3 de outubro". Recebe o "agora" de fora para a lista toda usar o mesmo instante. */
export function fmtQuando(iso: string, agora: number): string {
  const min = Math.floor((agora - new Date(iso).getTime()) / 60_000)
  if (min < 1) return "agora"
  if (min < 60) return `há ${min} min`
  const h = Math.floor(min / 60)
  if (h < 24) return `há ${h} h`
  const dias = Math.floor(h / 24)
  if (dias === 1) return "ontem"
  if (dias < 7) return `há ${dias} dias`
  return new Date(iso).toLocaleDateString("pt-BR", {
    day: "numeric",
    month: "long",
  })
}

/** Custo do clone na unidade em que foi cobrado: créditos no izi, dólar no OpenRouter. */
function custoDe(c: CriativoResumo): string {
  const partes: string[] = []
  if (c.creditos > 0) partes.push(fmtCreditos(c.creditos))
  if (c.usd > 0) partes.push(fmtUsd(c.usd))
  return partes.length > 0 ? partes.join(" + ") : "Sem custo ainda"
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
          alt={`Primeira imagem do criativo de ${c.marca}`}
          loading="lazy"
          onError={() => setQuebrada(true)}
          className="absolute inset-0 size-full object-cover"
        />
      ) : (
        <div className="absolute inset-0 grid place-items-center bg-accent/40 p-3 text-center">
          <div className="space-y-2 text-muted-foreground">
            <ImageOff className="mx-auto size-6" />
            <p className="text-xs">{ESTADOS[c.status].semImagem}</p>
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
          {NOME_ESTADO[c.status]}
        </Badge>
      </div>
    </div>
  )
}

export function CriativoCard({
  c,
  agora,
}: {
  c: CriativoResumo
  agora: number
}) {
  const anuncio = c.referenciaPlataforma === "meta_ads"
  const referencia = anuncio
    ? (c.referenciaNome ?? "Anunciante sem nome")
    : `@${c.referenciaUsuario}`
  // `de` faz o Voltar do clonar retornar a Criativos, e não ao perfil de origem.
  const destino = `/clonar/${c.perfilId}/${c.publicacaoId}?clone=${c.id}&passo=${c.status === "rascunho" ? "textos" : "resultado"}&de=${encodeURIComponent("/criativos")}`
  const andamento =
    c.imagens === 0
      ? "Ainda sem imagens: falta autorizar a geração."
      : `${c.prontas} de ${plural(c.imagens, "imagem pronta", "imagens prontas")} · ${c.aprovadas === 0 ? "nenhuma aprovada" : plural(c.aprovadas, "aprovada", "aprovadas")}`

  const cliente = useQueryClient()
  const [confirmando, setConfirmando] = useState(false)
  const apagar = useMutation({
    mutationFn: () => api.apagarClone(c.id),
    onSuccess: () => {
      void cliente.invalidateQueries({ queryKey: ["criativos"] })
      void cliente.invalidateQueries({ queryKey: ["clones", c.publicacaoId] })
    },
  })
  const gerando = c.status === "gerando"
  const pergunta =
    c.imagens === 0
      ? c.status === "rascunho"
        ? "Apagar este rascunho?"
        : "Apagar este criativo?"
      : `Apagar este criativo e ${plural(c.imagens, "imagem", "imagens")}? O que já foi gasto não volta.`

  return (
    <motion.div
      variants={itemCriativo}
      whileHover={{ y: -3 }}
      className="group relative"
    >
      <Link
        to={destino}
        className="surface surface-hover block overflow-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        <Miniatura key={c.prontas} c={c} />
        <div className="space-y-2.5 p-3">
          <p className="truncate font-medium">{c.marca}</p>
          <div className="space-y-1.5">
            <p className="flex min-w-0 items-center gap-1.5 text-sm text-muted-foreground">
              <span
                title={NOME_FORMATO[c.referenciaFormato]}
                aria-label={`Formato da referência: ${NOME_FORMATO[c.referenciaFormato]}`}
                className="shrink-0"
              >
                <FormatIcon formato={c.referenciaFormato} />
              </span>
              <span className="truncate">{referencia}</span>
            </p>
            <span className="inline-block rounded-full border px-2 py-0.5 text-[10.5px] text-muted-foreground">
              {anuncio ? "Anúncio" : "Orgânico"}
            </span>
          </div>
          <div className="space-y-1.5">
            <p className="text-xs text-muted-foreground">{andamento}</p>
            {c.imagens > 0 && (
              <div
                className="h-1 overflow-hidden rounded-full bg-white/[0.06]"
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
            <span title={new Date(c.criadoEm).toLocaleString("pt-BR")}>
              {fmtQuando(c.criadoEm, agora)}
            </span>
          </div>
        </div>
      </Link>

      {/* Fora do Link, para o clique na lixeira não abrir o criativo. Sempre visível no toque, só no foco ou no mouse em tela grande. */}
      <button
        type="button"
        onClick={() => setConfirmando(true)}
        disabled={gerando || apagar.isPending}
        title={gerando ? "Espere a geração terminar para apagar" : "Apagar este criativo"}
        aria-label={gerando ? "Espere a geração terminar para apagar" : "Apagar este criativo"}
        className="absolute top-2 right-2 z-10 grid size-8 place-items-center rounded-lg border bg-background/80 text-muted-foreground backdrop-blur transition hover:text-destructive focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-40 md:opacity-0 md:group-focus-within:opacity-100 md:group-hover:opacity-100"
      >
        <Trash2 className="size-4" aria-hidden />
      </button>

      {confirmando && (
        <div
          role="alertdialog"
          aria-label="Confirmar exclusão"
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
              Cancelar
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={() => apagar.mutate()}
              disabled={apagar.isPending}
            >
              {apagar.isPending && <LoaderCircle className="animate-spin" />}
              Apagar
            </Button>
          </div>
        </div>
      )}
    </motion.div>
  )
}
