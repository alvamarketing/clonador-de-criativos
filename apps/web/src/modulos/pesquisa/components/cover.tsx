import { useState } from "react"
import type { Publicacao } from "@/modulos/pesquisa/lib/types"
import { t } from "@/lib/i18n"
import { FormatChip } from "./format-icon"
import { cn } from "@/lib/utils"

/**
 * Capa de exemplo gerada por cor. Com dados reais, esta peça mostra a imagem
 * guardada da publicação.
 */
export function Cover({
  pub,
  className,
  grande = false,
}: {
  pub: Pick<Publicacao, "matiz" | "formato" | "gancho"> &
    Partial<Pick<Publicacao, "capa" | "legenda">>
  className?: string
  grande?: boolean
}) {
  const [capaQuebrada, setCapaQuebrada] = useState(false)
  const temCapa = Boolean(pub.capa) && !capaQuebrada
  return (
    <div
      className={cn("relative aspect-[4/5] overflow-hidden", className)}
      style={{
        backgroundImage: `radial-gradient(120% 80% at 20% 0%, hsl(${pub.matiz} 80% 38% / 0.9), transparent 60%), linear-gradient(160deg, hsl(${pub.matiz} 55% 16%), hsl(${pub.matiz + 25} 50% 7%))`,
      }}
    >
      {temCapa && (
        <>
          <img
            src={pub.capa}
            alt=""
            loading="lazy"
            onError={() => setCapaQuebrada(true)}
            className="absolute inset-0 size-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-black/30" />
        </>
      )}
      <div className="absolute top-2.5 left-2.5">
        <FormatChip formato={pub.formato} />
      </div>
      <p
        className={cn(
          "absolute inset-x-3 bottom-3 line-clamp-4 leading-tight font-semibold text-white/90 drop-shadow",
          grande ? "text-xl" : "text-[13px]"
        )}
      >
        {pub.gancho ||
          pub.legenda?.slice(0, 90) ||
          t("pesquisa.cover.aguardando")}
      </p>
    </div>
  )
}
