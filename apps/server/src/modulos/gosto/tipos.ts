/**
 * Os tipos que o servidor e a tela escrevem do mesmo jeito. O desenho está em docs/superpowers/specs/2026-10-06-meu-gosto-design.md.
 * Aqui não entra nada de banco nem de rede: só a forma dos dados.
 */

/** O que a pessoa decidiu (ou o app sugeriu) sobre uma conta: `interesse` é conteúdo que ela quer estudar, `relacao` é gente que ela conhece. */
export type Classe = "interesse" | "relacao" | "ignorar"

/** A sugestão do app nunca é `ignorar`: ignorar é sempre escolha da pessoa. */
export type Sugestao = "interesse" | "relacao"

export const TIPOS_DE_INTERACAO = ["curtida", "salvo", "story_curtido", "visto", "post_visto", "video_assistido", "comentario"] as const
export type TipoInteracao = (typeof TIPOS_DE_INTERACAO)[number]

export type Formato = "reel" | "post" | "story" | "outro"
export const FORMATOS = ["reel", "post", "story", "outro"] as const

export const MOTIVOS_DE_SUGESTAO = [
  "poucos_seguidores",
  "muitos_seguidores",
  "verificada",
  "conta_de_negocio",
  "curte_os_stories",
  "voce_comentou",
  "conteudo_pessoal",
  "conteudo_profissional",
  "salvou_conteudo",
] as const
export type MotivoSugestao = (typeof MOTIVOS_DE_SUGESTAO)[number]

export type Contagens = Partial<Record<TipoInteracao, number>>

export type StatusDeSeguidores = "ok" | "nao_encontrada"

/** O que o Jev achou de um item: a natureza do conteúdo e as dimensões da Pesquisa, cada uma com a confiança. */
export interface Classificacao {
  natureza: string
  labels: Record<string, { valor: string; confianca: number }>
  modelo: string
}

export interface ContaGosto {
  id: string
  usuario: string
  nome: string | null
  seguidores: number | null
  seguidoresStatus: StatusDeSeguidores | null
  empresa: boolean | null
  verificada: boolean | null
  contagens: Contagens
  /** Soma das contagens. */
  interacoes: number
  pontos: number
  ultimaInteracao: string | null
  /** Itens da conta que já foram classificados. */
  classificados: number
  /** De 0 a 100, só quando há ao menos um item classificado. */
  pessoalPct: number | null
  sugestao: Sugestao | null
  motivos: MotivoSugestao[]
  decisao: Classe | null
  /** Efetiva: a decisão da pessoa, senão a sugestão. */
  classe: Classe | null
  /** O acompanhado de Redes sociais que tem o perfil deste @ no projeto, ou nulo se a conta ainda não é acompanhada. Lido da Pesquisa, nunca guardado aqui. */
  acompanhadoId: string | null
  /** A etiqueta (Pessoas e negócios) desse acompanhado. Nula enquanto a conta não é acompanhada ou a etiqueta ainda não nasceu. */
  etiquetaId: string | null
}

/** Mesmo desenho da estimativa do Funil, para a tela reaproveitar o cifrão. Todo valor é estimativa até ser medido. */
export interface Estimativa {
  etapas: { id: string; rotulo: string; usd: number; detalhe: string }[]
  totalUsd: number
  hojeUsd: number
  orcamentoUsdDia: number
  chaves: { apify: boolean; jev: boolean }
  /** Contas ou itens que o pedido alcança. */
  quantidade: number
}

export interface AnaliseGosto {
  base: { interacoes: number; contas: number; contasSemDecisao: number; periodoInicio: string | null; periodoFim: string | null }
  porTipo: Contagens
  porFormato: Record<Formato, number>
  porMes: { mes: string; curtidas: number; salvos: number }[]
  topContas: { usuario: string; nome: string | null; seguidores: number | null; pontos: number; contagens: Contagens }[]
  hashtags: { tag: string; n: number }[]
  natureza: { valor: string; n: number; salvos: number }[]
  dimensoes: Record<string, { valor: string; n: number }[]>
  classificados: number
  elegiveis: number
  aberturas: { usuario: string; tipo: TipoInteracao; texto: string; url: string }[]
}
