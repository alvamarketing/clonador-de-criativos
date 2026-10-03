import { Link } from "react-router"
import { motion } from "motion/react"
import type { PerfilResumo } from "@/lib/types"
import { fmtData, fmtNum, NOME_FORMATO } from "@/lib/analise"
import { FUNDO_FORMATO } from "./format-icon"
import { ScoreRing } from "./score-ring"

export const itemLista = {
  oculto: { opacity: 0, y: 14 },
  visivel: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.35, ease: [0.22, 1, 0.36, 1] as const },
  },
}

export function Avatar({
  nome,
  tamanho = 44,
}: {
  nome: string
  tamanho?: number
}) {
  const iniciais = nome
    .split(" ")
    .slice(0, 2)
    .map((s) => s[0])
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
          <Avatar nome={perfil.nome} />
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium">
              {perfil.nome}
              {perfil.exemplo && (
                <span className="ml-2 text-xs font-normal text-brand-soft">
                  exemplo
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
                title={`${NOME_FORMATO[m.formato]}: ${Math.round(m.pct)}%`}
              />
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            {perfil.mix
              .map((m) => `${NOME_FORMATO[m.formato]} ${Math.round(m.pct)}%`)
              .join(" · ")}
          </p>
        </div>

        <div className="flex flex-wrap justify-between gap-x-3 gap-y-1 border-t pt-3 text-xs whitespace-nowrap text-muted-foreground tabular-nums">
          {perfil.seguidores !== null && (
            <span>{fmtNum(perfil.seguidores)} seguidores</span>
          )}
          <span>
            {perfil.exemplo || perfil.lidas === perfil.totalPublicacoes
              ? `${perfil.totalPublicacoes} ${perfil.totalPublicacoes === 1 ? "publicação" : "publicações"}`
              : `${perfil.lidas} de ${perfil.totalPublicacoes} lidas`}
          </span>
          {perfil.coletadoEm && <span>{fmtData(perfil.coletadoEm)}</span>}
        </div>
      </Link>
    </motion.div>
  )
}
