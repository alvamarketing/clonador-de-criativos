import { useState } from "react"
import { Images } from "lucide-react"
import type { MarcaResumo, TipoMaterial } from "@/modulos/criacao/lib/types"
import { t } from "@/lib/i18n"
import { cn } from "@/lib/utils"

type ItemDaGaleria = MarcaResumo["galeria"][number]

/** Chave do texto alternativo de cada tipo de material. */
const CHAVE_ALT: Record<TipoMaterial, string> = {
  logo: "criacao.vitrine.altLogo",
  foto: "criacao.vitrine.altFoto",
  produto: "criacao.vitrine.altProduto",
  outro: "criacao.vitrine.altOutro",
}

/** Brilho médio (0 a 1) dos pontos visíveis da imagem. Serve para escolher o fundo certo atrás de um logo. */
function brilhoMedio(img: HTMLImageElement): number | null {
  try {
    const tela = document.createElement("canvas")
    tela.width = tela.height = 32
    const contexto = tela.getContext("2d", { willReadFrequently: true })
    if (!contexto) return null
    contexto.drawImage(img, 0, 0, 32, 32)
    const dados = contexto.getImageData(0, 0, 32, 32).data
    let soma = 0
    let n = 0
    for (let i = 0; i < dados.length; i += 4) {
      if (dados[i + 3]! / 255 < 0.3) continue
      soma += (0.2126 * dados[i]! + 0.7152 * dados[i + 1]! + 0.0722 * dados[i + 2]!) / 255
      n++
    }
    return n > 0 ? soma / n : null
  } catch {
    return null
  }
}

/**
 * Uma imagem da vitrine. Foto cobre o espaço todo. Logo aparece inteiro, com respiro, sobre um fundo que contrasta com ele
 * (claro para logo escuro, escuro para logo claro). Se a imagem não carregar, fica um bloco neutro, sem ícone quebrado.
 */
function Imagem({
  item,
  nome,
  className,
}: {
  item: ItemDaGaleria
  nome: string
  className?: string
}) {
  const [quebrada, setQuebrada] = useState(false)
  const [logoEscuro, setLogoEscuro] = useState<boolean | null>(null)
  const ehLogo = item.tipo === "logo"
  return (
    <div
      className={cn(
        "relative min-h-0 min-w-0 overflow-hidden bg-accent",
        ehLogo && logoEscuro === true && "bg-white",
        ehLogo && logoEscuro === false && "bg-neutral-900",
        className
      )}
    >
      {!quebrada && (
        <img
          src={`/api/materiais/${item.id}/arquivo`}
          alt={t(CHAVE_ALT[item.tipo], { nome })}
          loading="lazy"
          onError={() => setQuebrada(true)}
          onLoad={ehLogo ? (e) => setLogoEscuro((brilhoMedio(e.currentTarget) ?? 0.5) < 0.55) : undefined}
          className={cn(
            "absolute inset-0 size-full transition-transform duration-300 ease-out group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100",
            ehLogo ? "object-contain p-[8%]" : "object-cover"
          )}
        />
      )}
    </div>
  )
}

/**
 * Vitrine do cartão da marca, em 16:9, com até 3 imagens que a pessoa enviou.
 * Uma imagem ocupa tudo, duas viram metades e três viram uma grande à esquerda e duas empilhadas à direita.
 * Quem usa deve ter a classe `group` num ancestral para o zoom no hover funcionar.
 */
export function MarcaVitrine({
  nome,
  galeria,
}: {
  nome: string
  galeria: ItemDaGaleria[]
}) {
  const itens = galeria.slice(0, 3)

  if (itens.length === 0) {
    return (
      <div className="flex aspect-video w-full flex-col items-center justify-center gap-1.5 rounded-t-xl bg-accent/50 text-muted-foreground">
        <Images className="size-6" aria-hidden />
        <span className="text-xs">{t("criacao.vitrine.semImagens")}</span>
      </div>
    )
  }

  return (
    <div
      className={cn(
        "grid aspect-video w-full gap-0.5 overflow-hidden rounded-t-xl bg-background",
        itens.length === 1 && "grid-cols-1 grid-rows-1",
        itens.length === 2 && "grid-cols-2 grid-rows-1",
        itens.length === 3 && "grid-cols-[3fr_2fr] grid-rows-2"
      )}
    >
      {itens.map((item, i) => (
        <Imagem
          key={item.id}
          item={item}
          nome={nome}
          className={itens.length === 3 && i === 0 ? "row-span-2" : undefined}
        />
      ))}
    </div>
  )
}
