import { useAparencia } from "@/components/aparencia-provider"

/** Três manchas de luz na cor de destaque, atrás de tudo. O estilo e o movimento estão em index.css (.fundo-luz). */
export function FundoDeLuz() {
  const { fundo, intensidade } = useAparencia()
  return (
    <div aria-hidden className="fundo-luz" data-fundo={fundo} data-intensidade={intensidade}>
      <i />
      <i />
      <i />
    </div>
  )
}
