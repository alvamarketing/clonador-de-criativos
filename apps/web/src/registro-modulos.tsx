import type { ComponentType, ReactNode } from "react"
import type { LucideIcon } from "lucide-react"
import { registrarMensagens, type Mensagens } from "@/lib/i18n"

/** Uma página que o módulo traz. */
export interface RotaDeModulo {
  path: string
  elemento: ReactNode
}

/** Um item do menu lateral. Itens com o mesmo `grupo` ficam juntos; `destaque` solta o item no topo, sem grupo. */
export interface ItemDeMenu {
  /** Chave de tradução do título do grupo (por exemplo "pesquisa.menu.grupo"). Itens com a mesma chave ficam juntos. */
  grupo?: string
  /** Ordem do grupo no menu (menor primeiro). */
  ordemGrupo?: number
  para: string
  /** Chave de tradução do nome do item. É chave, não texto: o menu traduz na hora de desenhar. */
  texto: string
  icone: LucideIcon
  /** Outros caminhos que também deixam este item marcado (por exemplo, páginas internas). Pode ser um ou vários. */
  tambem?: string | readonly string[]
  destaque?: boolean
}

/**
 * Encaixes: pontos que o núcleo ou um módulo deixa livres para outro módulo preencher.
 * Só tipos simples aqui, para o núcleo nunca importar código de módulo.
 */
export interface Encaixes {
  /** Faixa do cabeçalho, ao lado do botão do menu. */
  cabecalho: Record<string, never>
  /** Rodapé do menu lateral. */
  "menu-rodape": Record<string, never>
  /** Botão "Clonar este criativo" nos painéis da Pesquisa. A Criação preenche. */
  "pesquisa:clonar": { perfilId: string; publicacaoId: string; motivo: string | null; voltarPara?: string }
  /** Blocos extras na página de uma pessoa ou negócio (Pessoas e negócios). O Meu gosto preenche com o que a pessoa viu, curtiu e salvou dele. */
  "pesquisa:etiqueta-blocos": { etiquetaId: string }
  /** Escolha de marca no Novo pedido. A Criação preenche. */
  "pesquisa:novo-pedido-marca": { valor: string | undefined; aoMudar: (id: string | undefined) => void }
}

export type EncaixesDoModulo = { [K in keyof Encaixes]?: ComponentType<Encaixes[K]> }

export interface ModuloWeb {
  id: string
  nome: string
  /** Ordem do módulo (menor primeiro): decide a ordem dos encaixes e das rotas. */
  ordem: number
  rotas: RotaDeModulo[]
  menu: ItemDeMenu[]
  encaixes?: EncaixesDoModulo
  /** Textos do módulo em cada idioma (pasta i18n do módulo). As chaves começam pelo id do módulo. */
  mensagens?: Partial<Mensagens>
}

// Cada módulo instalado é uma pasta src/modulos/<id>/ com um index.tsx que exporta `modulo`.
// Descompactar o zip de um módulo já basta para ele aparecer aqui, sem editar nenhum arquivo do núcleo.
const arquivos = import.meta.glob<{ modulo: ModuloWeb }>("./modulos/*/index.tsx", { eager: true })

export const MODULOS: ModuloWeb[] = Object.values(arquivos)
  .map((a) => a.modulo)
  .sort((a, b) => a.ordem - b.ordem)

for (const m of MODULOS) if (m.mensagens) registrarMensagens(m.mensagens)

export const temModulo = (id: string) => MODULOS.some((m) => m.id === id)

/** Algum módulo instalado preenche este encaixe? */
export const temEncaixe = (nome: keyof Encaixes) => MODULOS.some((m) => m.encaixes?.[nome])

/** Desenha o que os módulos instalados oferecem para o encaixe `nome`. Sem nenhum, desenha `fallback`. */
export function Encaixe<K extends keyof Encaixes>({
  nome,
  props,
  fallback = null,
}: {
  nome: K
  props: Encaixes[K]
  fallback?: ReactNode
}) {
  const componentes: ComponentType<Encaixes[K]>[] = []
  for (const m of MODULOS) {
    const c = m.encaixes?.[nome] as ComponentType<Encaixes[K]> | undefined
    if (c) componentes.push(c)
  }
  if (componentes.length === 0) return <>{fallback}</>
  return (
    <>
      {componentes.map((Componente, i) => (
        <Componente key={i} {...(props as React.JSX.IntrinsicAttributes & Encaixes[K])} />
      ))}
    </>
  )
}
