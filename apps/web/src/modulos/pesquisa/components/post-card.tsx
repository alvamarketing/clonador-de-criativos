import { motion } from "motion/react"
import { Eye, Heart, MessageCircle } from "lucide-react"
import type { Publicacao } from "@/modulos/pesquisa/lib/types"
import { fmtData, fmtNum } from "@/lib/analise"
import { t } from "@/lib/i18n"
import { rotuloLegivel } from "@/modulos/pesquisa/lib/analise"
import { Cover } from "./cover"
import { ScoreRing } from "@/components/score-ring"

export const itemGrade = {
  oculto: { opacity: 0, y: 14 },
  visivel: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.35, ease: [0.22, 1, 0.36, 1] as const },
  },
}

export function PostCard({
  pub,
  aoAbrir,
}: {
  pub: Publicacao
  aoAbrir: () => void
}) {
  const temNumeros =
    pub.curtidas !== null || pub.comentarios !== null || pub.alcance !== null
  return (
    <motion.button
      type="button"
      variants={itemGrade}
      whileHover={{ y: -3 }}
      whileTap={{ scale: 0.99 }}
      onClick={aoAbrir}
      className="surface surface-hover group overflow-hidden text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      <div className="relative">
        <Cover pub={pub} />
        <ScoreRing
          nota={pub.nota}
          className="absolute top-2 right-2 rounded-full bg-background/75 backdrop-blur"
        />
      </div>
      <div className="space-y-2 p-3">
        <p className="text-xs text-muted-foreground">
          {fmtData(pub.publicadoEm)}
        </p>
        {temNumeros ? (
          <div className="flex items-center gap-3 text-xs tabular-nums">
            {pub.curtidas !== null && (
              <span className="inline-flex items-center gap-1">
                <Heart className="size-3.5 text-muted-foreground" />
                {fmtNum(pub.curtidas)}
              </span>
            )}
            {pub.comentarios !== null && (
              <span className="inline-flex items-center gap-1">
                <MessageCircle className="size-3.5 text-muted-foreground" />
                {fmtNum(pub.comentarios)}
              </span>
            )}
            {pub.alcance !== null && (
              <span className="inline-flex items-center gap-1">
                <Eye className="size-3.5 text-muted-foreground" />
                {fmtNum(pub.alcance)}
              </span>
            )}
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">
            {t("pesquisa.post.semNumeros")}
          </p>
        )}
        <div className="flex flex-wrap gap-1">
          {pub.rotulos.slice(0, 2).map((r) => (
            <span
              key={r}
              className="rounded-full border px-2 py-0.5 text-[10.5px] text-muted-foreground"
            >
              {rotuloLegivel(r)}
            </span>
          ))}
        </div>
      </div>
    </motion.button>
  )
}
