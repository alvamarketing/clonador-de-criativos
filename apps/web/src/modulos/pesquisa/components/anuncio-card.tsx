import { useState } from "react"
import { motion } from "motion/react"
import { AlertTriangle, Layers, LoaderCircle } from "lucide-react"
import type { Anuncio } from "@/modulos/pesquisa/lib/types"
import { estadoDaLeitura, textoDeDias, tituloDoAnuncio } from "./anuncios-util"
import { Cover } from "./cover"
import { FormatIcon } from "./format-icon"
import { itemGrade } from "./post-card"
import { ScoreRing } from "@/components/score-ring"
import { t } from "@/lib/i18n"

export function SeloSituacao({ ativo }: { ativo: boolean }) {
  return ativo ? (
    <span className="inline-flex items-center gap-1 rounded-full bg-ok/15 px-2 py-0.5 text-[11px] font-medium text-ok">
      <span className="size-1.5 rounded-full bg-ok" />
      {t("pesquisa.anuncio.noAr")}
    </span>
  ) : (
    <span className="inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
      {t("pesquisa.anuncio.encerrado")}
    </span>
  )
}

export function SeloVariacoes({ n }: { n: number }) {
  return (
    <span
      title={t("pesquisa.anuncio.variacoesTitulo")}
      className="inline-flex items-center gap-1 rounded-full border border-brand/40 bg-brand/10 px-2 py-0.5 text-[11px] font-medium text-brand-soft"
    >
      <Layers className="size-3" />
      {t("pesquisa.anuncio.variacoes", { n })}
    </span>
  )
}

/** Discreto: só aparece quando a leitura ainda não terminou ou não deu certo. */
export function IndicadorLeitura({ anuncio }: { anuncio: Anuncio }) {
  const estado = estadoDaLeitura(anuncio)
  if (estado === "pendente") {
    return (
      <p className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
        <LoaderCircle className="size-3 animate-spin" />
        {t("pesquisa.anuncio.lendo")}
      </p>
    )
  }
  if (estado === "falhou") {
    return (
      <p className="inline-flex items-center gap-1.5 text-[11px] text-warn">
        <AlertTriangle className="size-3" />
        {t("pesquisa.anuncio.leituraFalhou")}
      </p>
    )
  }
  if (estado === "sem")
    return (
      <p className="text-[11px] text-muted-foreground">
        {t("pesquisa.anuncio.semLeitura")}
      </p>
    )
  return null
}

export function AnuncioCard({
  anuncio: a,
  aoAbrir,
}: {
  anuncio: Anuncio
  aoAbrir: () => void
}) {
  return (
    <motion.button
      type="button"
      variants={itemGrade}
      whileHover={{ y: -3 }}
      whileTap={{ scale: 0.99 }}
      onClick={aoAbrir}
      className="surface surface-hover flex flex-col overflow-hidden text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      <div className="relative">
        <Cover pub={a} />
        {a.notaAnuncio !== null && (
          <ScoreRing
            nota={a.notaAnuncio}
            className="absolute top-2 right-2 rounded-full bg-background/75 backdrop-blur"
          />
        )}
      </div>
      <div className="flex flex-1 flex-col gap-2 p-3">
        <div className="space-y-0.5">
          <p className="truncate text-xs text-muted-foreground">
            {a.anunciante}
          </p>
          <p className="line-clamp-2 text-sm leading-snug font-medium">
            {tituloDoAnuncio(a)}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <SeloSituacao ativo={a.anuncio.ativo} />
          <span className="text-xs text-muted-foreground tabular-nums">
            {textoDeDias(a.diasNoAr)}
          </span>
        </div>
        {a.anuncio.duplicados > 1 && (
          <div>
            <SeloVariacoes n={a.anuncio.duplicados} />
          </div>
        )}
        <IndicadorLeitura anuncio={a} />
      </div>
    </motion.button>
  )
}

function Miniatura({ anuncio: a }: { anuncio: Anuncio }) {
  const [quebrada, setQuebrada] = useState(false)
  return (
    <div
      className="relative grid size-14 shrink-0 place-items-center overflow-hidden rounded-lg border"
      style={{
        backgroundImage: `linear-gradient(160deg, hsl(${a.matiz} 55% 22%), hsl(${a.matiz + 25} 50% 9%))`,
      }}
    >
      {a.capa && !quebrada ? (
        <img
          src={a.capa}
          alt=""
          loading="lazy"
          onError={() => setQuebrada(true)}
          className="absolute inset-0 size-full object-cover"
        />
      ) : (
        <FormatIcon formato={a.formato} className="size-5" />
      )}
    </div>
  )
}

/** Cartão horizontal e curto, para listas de destaque. */
export function AnuncioCompacto({
  anuncio: a,
  aoAbrir,
  posicao,
  destaque = "dias",
}: {
  anuncio: Anuncio
  aoAbrir: () => void
  /** Número na fila, para listas em que a ordem importa. */
  posicao?: number
  /** O que vai em primeiro na linha de números. */
  destaque?: "dias" | "variacoes"
}) {
  const variacoes =
    a.anuncio.duplicados > 1
      ? t("pesquisa.anuncio.variacoes", { n: a.anuncio.duplicados })
      : null
  const dias = textoDeDias(a.diasNoAr)
  const numeros =
    destaque === "variacoes" && variacoes
      ? [variacoes, dias]
      : [dias, variacoes]
  return (
    <button
      type="button"
      onClick={aoAbrir}
      className="surface surface-hover flex w-full items-center gap-3 p-3 text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      {posicao !== undefined && (
        <span className="grid size-6 shrink-0 place-items-center rounded-full bg-brand/15 text-xs font-semibold text-brand-soft tabular-nums">
          {posicao}
        </span>
      )}
      <Miniatura anuncio={a} />
      <div className="min-w-0 flex-1 space-y-0.5">
        <p className="truncate text-xs text-muted-foreground">{a.anunciante}</p>
        <p className="line-clamp-2 text-sm leading-snug font-medium">
          {tituloDoAnuncio(a)}
        </p>
        <p className="text-xs text-muted-foreground tabular-nums">
          <span className="text-foreground">{numeros[0]}</span>
          {numeros[1] && ` · ${numeros[1]}`}
          {!a.anuncio.ativo && ` · ${t("pesquisa.anuncio.encerradoMin")}`}
        </p>
      </div>
      {a.notaAnuncio !== null && (
        <ScoreRing nota={a.notaAnuncio} tamanho={40} className="shrink-0" />
      )}
    </button>
  )
}
