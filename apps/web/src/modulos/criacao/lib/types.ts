import type { Unidade } from "@/lib/types"
import type { ComEtiquetas, Formato } from "@/modulos/pesquisa/lib/types"

export type TipoMaterial = "logo" | "foto" | "produto" | "outro"

export interface Material {
  id: string
  nome: string
  tipo: TipoMaterial
  mime: string
  bytes: number
}

export interface Marca {
  id: string
  nome: string
  oQueVende: string
  publico: string
  oferta: string
  tom: string
  cores: string[]
  materiais: Material[]
}

/** Na lista, a marca traz só a contagem de materiais e até 3 imagens para a vitrine do cartão (logo primeiro). */
export type MarcaResumo = Omit<Marca, "materiais"> & {
  materiais: number
  galeria: { id: string; tipo: TipoMaterial }[]
}

export type IdGerador = "openrouter" | "izi"

export interface Nivel {
  id: string
  rotulo: string
  modelo: string
  /** Custo estimado por imagem, na unidade do gerador. */
  custoPorImagem: number
  descricao: string
  sugerido?: boolean
}

export interface InfoGerador {
  id: IdGerador
  nome: string
  unidade: Unidade
  nivelPadrao: string
  niveis: Nivel[]
  situacao: { configurado: boolean; motivo?: string }
}

export interface TextoDaLamina {
  n: number
  original: string
  texto: string
  incluir: boolean
  alerta?: string
}

export type StatusImagem = "pendente" | "gerando" | "pronta" | "falhou"

export interface ImagemDoClone {
  id: string
  lamina: number
  status: StatusImagem
  erro: string | null
  aprovada: boolean
  usd: number
  temArquivo: boolean
  atualizadoEm: string
}

export interface Clone {
  id: string
  publicacaoId: string
  status: "rascunho" | "gerando" | "pronto" | "erro"
  gerador: IdGerador
  qualidade: string
  proporcao: string
  plano: TextoDaLamina[]
  erro: string | null
  atualizadoEm: string
  /** Só na criação: a sugestão de textos falhou e os textos originais foram copiados. */
  avisoPlano?: string | null
  marca: { id: string; nome: string }
  referencia: {
    formato: Formato
    usuario: string
    perfilId: string
    laminas: number
  } | null
  imagens: ImagemDoClone[]
}

export interface EstimativaClone {
  gerador: { id: IdGerador; nome: string; unidade: Unidade }
  nivel: string
  imagens: number
  custoPorImagem: number
  total: number
  pendentes: number[]
  situacao: { configurado: boolean; motivo?: string }
  hojeUsd: number
  orcamentoUsdDia: number
  /** Saldo e limites da chave do izi. Vazio quando a consulta falhou ou o gerador é outro. */
  izi: {
    disponivel: number
    limiteDia: number | null
    limitePorExecucao: number | null
  } | null
}

/** Um clone na lista de Criativos. */
export interface CriativoResumo extends ComEtiquetas {
  id: string
  status: Clone["status"]
  gerador: IdGerador
  qualidade: string
  criadoEm: string
  marca: string
  publicacaoId: string
  /** Perfil da referência: o do Instagram ou o do anunciante. */
  perfilId: string
  referenciaFormato: Formato
  referenciaPlataforma: "instagram" | "meta_ads"
  referenciaNome: string | null
  referenciaUsuario: string
  imagens: number
  prontas: number
  aprovadas: number
  usd: number
  creditos: number
}
