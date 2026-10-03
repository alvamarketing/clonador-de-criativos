import { useState } from "react"
import { Images } from "lucide-react"
import type { MarcaResumo, TipoMaterial } from "@/lib/types"
import { cn } from "@/lib/utils"

type ItemDaGaleria = MarcaResumo["galeria"][number]

const ROTULO_ALT: Record<TipoMaterial, string> = {
  logo: "Logo",
  foto: "Foto",
  produto: "Produto",
  outro: "Imagem",
}

/** Uma imagem da vitrine. Se ela não carregar, fica um bloco neutro no lugar, sem ícone quebrado. */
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
  return (
    <div
      className={cn(
        "relative min-h-0 min-w-0 overflow-hidden bg-accent",
        className
      )}
    >
      {!quebrada && (
        <img
          src={`/api/materiais/${item.id}/arquivo`}
          alt={`${ROTULO_ALT[item.tipo]} de ${nome}`}
          loading="lazy"
          onError={() => setQuebrada(true)}
          className="absolute inset-0 size-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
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
        <span className="text-xs">Sem imagens ainda</span>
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
