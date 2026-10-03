import { Clapperboard, Image as ImageIcon, Images } from "lucide-react"
import type { Formato } from "@/modulos/pesquisa/lib/types"
import { nomeDoFormato } from "@/modulos/pesquisa/lib/analise"
import { cn } from "@/lib/utils"

const ICONE = {
  video: Clapperboard,
  imagem: ImageIcon,
  carrossel: Images,
} as const

export const COR_FORMATO: Record<Formato, string> = {
  video: "text-video",
  imagem: "text-imagem",
  carrossel: "text-carrossel",
}

export const FUNDO_FORMATO: Record<Formato, string> = {
  video: "bg-video",
  imagem: "bg-imagem",
  carrossel: "bg-carrossel",
}

export function FormatIcon({
  formato,
  className,
}: {
  formato: Formato
  className?: string
}) {
  const Icone = ICONE[formato]
  return <Icone className={cn("size-3.5", COR_FORMATO[formato], className)} />
}

export function FormatChip({ formato }: { formato: Formato }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border bg-background/60 px-2 py-0.5 text-[11px] font-medium backdrop-blur">
      <FormatIcon formato={formato} className="size-3" />
      {nomeDoFormato(formato)}
    </span>
  )
}
