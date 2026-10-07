/** Tipos do módulo Meu gosto. Espelham o que o servidor devolve (desenho de 6 de outubro de 2026). */

export type Classe = "interesse" | "relacao" | "ignorar"

export const TIPOS_DE_INTERACAO = [
  "curtida",
  "salvo",
  "story_curtido",
  "visto",
  "post_visto",
  "video_assistido",
  "comentario",
] as const
export type TipoInteracao = (typeof TIPOS_DE_INTERACAO)[number]

export type MotivoSugestao =
  | "poucos_seguidores"
  | "muitos_seguidores"
  | "verificada"
  | "conta_de_negocio"
  | "curte_os_stories"
  | "voce_comentou"
  | "conteudo_pessoal"
  | "conteudo_profissional"
  | "salvou_conteudo"

export type Contagens = Partial<Record<TipoInteracao, number>>

export interface ContaGosto {
  id: string
  usuario: string
  nome: string | null
  seguidores: number | null
  seguidoresStatus: "ok" | "nao_encontrada" | null
  empresa: boolean | null
  verificada: boolean | null
  contagens: Contagens
  /** Soma das contagens. */
  interacoes: number
  pontos: number
  ultimaInteracao: string | null
  /** Itens da conta que já foram classificados. */
  classificados: number
  /** De 0 a 100, só existe se `classificados` for 1 ou mais. */
  pessoalPct: number | null
  sugestao: "interesse" | "relacao" | null
  motivos: MotivoSugestao[]
  decisao: Classe | null
  /** A classe efetiva: a decisão da pessoa, ou a sugestão. */
  classe: Classe | null
  /** O acompanhado de Redes sociais com o mesmo @ neste projeto, ou nulo se a conta ainda não é acompanhada. Lido da Pesquisa. */
  acompanhadoId: string | null
  /** A etiqueta dele em Pessoas e negócios. Nula enquanto a conta não é acompanhada ou a etiqueta ainda não nasceu. */
  etiquetaId: string | null
}

/** Mesmo desenho da estimativa do Funil: a tela reaproveita o cifrão. */
export interface EtapaDaEstimativa {
  id: string
  rotulo: string
  usd: number
  detalhe: string
}

export interface Estimativa {
  etapas: EtapaDaEstimativa[]
  totalUsd: number
  hojeUsd: number
  orcamentoUsdDia: number
  chaves: { apify: boolean; jev: boolean }
  /** Contas ou itens que o pedido alcança. */
  quantidade: number
}

export type EscopoSeguidores = "recorrentes" | "todas"

export interface ArquivoGosto {
  id: string
  nome: string
  importadoEm: string
  periodoInicio: string | null
  periodoFim: string | null
  itens: number
  contas: number
}

export interface EstadoGosto {
  arquivo: ArquivoGosto | null
  resumo: {
    contas: number
    interesse: number
    relacao: number
    ignorar: number
    semDecisao: number
    comSugestao: number
    comSeguidores: number
    semSeguidoresLidos: number
    recorrentesSemSeguidores: number
    /** Contas que já são acompanhadas em Redes sociais. */
    acompanhadas: number
    /** Contas de classe efetiva Interesse que ainda não são acompanhadas. */
    interesseSemAcompanhar: number
  }
  classificacao: { elegiveis: number; feitos: number }
  trabalhando: { seguidores: boolean; classificacao: boolean }
  chaves: { apify: boolean; jev: boolean }
}

export interface RespostaDaImportacao {
  arquivoId: string
  itens: { total: number; novos: number }
  contas: { total: number; novas: number }
  periodo: { inicio: string | null; fim: string | null }
  ignorados: string[]
}

/** O que mandar para Redes sociais e Pessoas e negócios: contas escolhidas (até 500) ou todas as de Interesse que ainda não estão lá. */
export type PedidoDeAcompanhar = { ids: string[] } | { classe: "interesse" }

export interface RespostaDeAcompanhar {
  /** Acompanhados que nasceram agora. */
  criados: number
  /** Contas do pedido que já eram acompanhadas. */
  jaAcompanhados: number
  /** Contas de Interesse que passaram do limite de 500 por chamada e esperam uma nova rodada. */
  restantes: number
}

export interface RespostaDasContas {
  contas: ContaGosto[]
  total: number
}

export interface TopConta {
  usuario: string
  nome: string | null
  seguidores: number | null
  pontos: number
  contagens: Contagens
}

export interface AnaliseGosto {
  base: {
    interacoes: number
    contas: number
    contasSemDecisao: number
    periodoInicio: string | null
    periodoFim: string | null
  }
  porTipo: Contagens
  porFormato: { reel: number; post: number; story: number; outro: number }
  /** `mes` é "2026-09". */
  porMes: { mes: string; curtidas: number; salvos: number }[]
  topContas: TopConta[]
  hashtags: { tag: string; n: number }[]
  natureza: { valor: string; n: number; salvos: number }[]
  /** A chave é a dimensão. Até 6 valores, só de itens classificados, sem `incerto`. */
  dimensoes: Record<string, { valor: string; n: number }[]>
  classificados: number
  /** Itens da base que têm legenda. */
  elegiveis: number
  aberturas: {
    usuario: string
    tipo: TipoInteracao
    texto: string
    url: string
  }[]
}
