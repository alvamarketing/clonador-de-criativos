import { useState } from "react"
import { Link } from "react-router"
import { motion } from "motion/react"
import type { PerfilResumo } from "@/modulos/pesquisa/lib/types"
import { fmtData, fmtNum } from "@/lib/analise"
import { t } from "@/lib/i18n"
import { nomeDoFormato } from "@/modulos/pesquisa/lib/analise"
import { FUNDO_FORMATO } from "./format-icon"
import { ScoreRing } from "@/components/score-ring"

export const itemLista = {
  oculto: { opacity: 0, y: 14 },
  visivel: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.35, ease: [0.22, 1, 0.36, 1] as const },
  },
}

/** A foto do perfil, se o servidor guardou uma. Sem foto (ou se ela não carregar), as iniciais. */
export function Avatar({
  nome,
  tamanho = 44,
  fotoUrl,
}: {
  nome: string
  tamanho?: number
  fotoUrl?: string | null
}) {
  const [quebrada, setQuebrada] = useState(false)
  if (fotoUrl && !quebrada) {
    return (
      <img
        src={fotoUrl}
        alt=""
        loading="lazy"
        onError={() => setQuebrada(true)}
        className="shrink-0 rounded-full border object-cover"
        style={{ width: tamanho, height: tamanho }}
      />
    )
  }
  const iniciais = nome
    .split(" ")
    .slice(0, 2)
    .map((s) => Array.from(s)[0] ?? "")
    .join("")
    .toUpperCase()
  return (
    <div
      className="grid shrink-0 place-items-center rounded-full border bg-gradient-to-br from-brand/40 to-brand-soft/10 font-semibold"
      style={{ width: tamanho, height: tamanho, fontSize: tamanho * 0.36 }}
    >
      {iniciais}
    </div>
  )
}

export function PerfilCard({ perfil }: { perfil: PerfilResumo }) {
  return (
    <motion.div variants={itemLista} whileHover={{ y: -3 }}>
      <Link
        to={`/perfil/${perfil.id}`}
        className="surface surface-hover block space-y-4 p-5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        <div className="flex items-start gap-3">
          <Avatar nome={perfil.nome} fotoUrl={perfil.fotoUrl} />
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium">
              {perfil.nome}
              {perfil.exemplo && (
                <span className="ml-2 text-xs font-normal text-brand-soft">
                  {t("pesquisa.perfilCard.exemplo")}
                </span>
              )}
            </p>
            <p className="truncate text-sm text-muted-foreground">
              @{perfil.usuario}
            </p>
          </div>
          <ScoreRing
            nota={
              perfil.notaMedia === null ? null : Math.round(perfil.notaMedia)
            }
            tamanho={44}
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex h-2 gap-0.5 overflow-hidden rounded-full">
            {perfil.mix.map((m) => (
              <div
                key={m.formato}
                className={FUNDO_FORMATO[m.formato]}
                style={{ width: `${m.pct}%` }}
                title={t("pesquisa.perfilCard.mixTitulo", {
                  formato: nomeDoFormato(m.formato),
                  pct: Math.round(m.pct),
                })}
              />
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            {perfil.mix
              .map((m) =>
                t("pesquisa.perfilCard.mixItem", {
                  formato: nomeDoFormato(m.formato),
                  pct: Math.round(m.pct),
                })
              )
              .join(" · ")}
          </p>
        </div>

        <div className="flex flex-wrap justify-between gap-x-3 gap-y-1 border-t pt-3 text-xs whitespace-nowrap text-muted-foreground tabular-nums">
          {perfil.seguidores !== null && (
            <span>
              {t("pesquisa.perfilCard.seguidores", {
                n: fmtNum(perfil.seguidores),
              })}
            </span>
          )}
          <span>
            {perfil.exemplo || perfil.lidas === perfil.totalPublicacoes
              ? t("pesquisa.publicacoes.contagem", {
                  count: perfil.totalPublicacoes,
                })
              : t("pesquisa.perfilCard.lidas", {
                  lidas: perfil.lidas,
                  total: perfil.totalPublicacoes,
                })}
          </span>
          {perfil.coletadoEm && <span>{fmtData(perfil.coletadoEm)}</span>}
        </div>
      </Link>
    </motion.div>
  )
}
