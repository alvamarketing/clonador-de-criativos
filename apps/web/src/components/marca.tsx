import { useAparencia } from "@/components/aparencia-provider"
import { Logo } from "@/components/logo"

/** O logo do app: o que a pessoa enviou em Configurações, ou o desenho padrão na cor de destaque. */
export function MarcaLogo({ tamanho = 28 }: { tamanho?: number }) {
  const { logoUrl } = useAparencia()
  if (!logoUrl) return <Logo tamanho={tamanho} />
  return <img src={logoUrl} alt="" width={tamanho} height={tamanho} className="rounded-md object-contain" style={{ width: tamanho, height: tamanho }} />
}
