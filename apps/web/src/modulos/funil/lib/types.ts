import type {
  AchadoDaSintese,
  PrecoDaPagina,
  StatusLeituraPagina,
  StatusSintese,
} from "@/modulos/pesquisa/lib/google"
import type { StatusPedido } from "@/modulos/pesquisa/lib/types"

/** Tipos do módulo Funil. Espelham o que o servidor devolve. */

export type EstadoDoFunil =
  | "criado"
  | "buscando"
  | "varrendo"
  | "lendo"
  | "anuncios"
  | "sintetizando"
  | "pronto"
  | "falhou"
  | "cancelado"

/** Como a comparação dos funis está. `pulada`: havia menos de dois concorrentes com dados, e ela nem começou. */
export type StatusSinteseDoFunil = StatusSintese | "pulada"

export type EstadoDaEtapa =
  "pendente" | "andando" | "pronta" | "pulada" | "falhou"

/** Os seis passos que um concorrente pode ter no caminho, na ordem em que o servidor os escreve. */
export type PassoDoCaminho =
  "anuncio" | "pagina" | "checkout" | "whatsapp" | "formulario" | "redes"

/** O que a pessoa escolhe ao pedir um funil. */
export interface OpcoesDoFunil {
  concorrentes: number
  anuncios: boolean
  anunciosPorConcorrente: number
  lerPaginas: boolean
  sintese: boolean
}

/** O corpo do pedido de um funil novo. */
export interface NovoFunil extends OpcoesDoFunil {
  termo: string
  pais: string
}

/** Uma etapa na estimativa: o que será feito e quanto custa. */
export interface EtapaDaEstimativa {
  id: string
  rotulo: string
  usd: number
  detalhe: string
}

export interface EstimativaDoFunil {
  etapas: EtapaDaEstimativa[]
  totalUsd: number
  hojeUsd: number
  orcamentoUsdDia: number
  chaves: { apify: boolean; openrouter: boolean; jev: boolean }
  avisos: string[]
}

export interface FunilResumo {
  id: string
  termo: string
  pais: string
  estado: EstadoDoFunil
  etapa: string | null
  /** Quantos concorrentes o funil escolheu até agora. */
  concorrentes: number
  estimativaUsd: number | null
  gastoUsd: number
  criadoEm: string
  erro: string | null
}

export interface EtapaDoFunil {
  id: string
  rotulo: string
  estado: EstadoDaEtapa
  detalhe: string
}

/**
 * O que a leitura com IA entregou de cada página, resumido. O servidor manda `promessa`, `oferta` e `preco` em texto; a forma da Pesquisa
 * (`promessaPrincipal` e `oferta` com descrição e preço) também é aceita. Todo campo pode faltar.
 */
export interface LeituraDaPaginaDoFunil {
  promessa?: string
  oferta?: string | { descricao?: string; preco?: string }
  preco?: string
  promessaPrincipal?: string
  secoes?: { funcao: string; titulo: string }[]
  chamadas?: { texto: string; destino: string }[]
}

export interface PaginaDoConcorrente {
  id: string
  url: string
  titulo: string
  tipo: string | null
  statusLeitura: StatusLeituraPagina
  /** O texto da página foi aberto (pela varredura ou pela leitura). Sem este campo, a tela deduz pelo estado da leitura. */
  aberta?: boolean
  leitura: LeituraDaPaginaDoFunil | null
  precos: PrecoDaPagina[]
  sinalDeCompra: boolean
  temCaptura: boolean
  /** Endereço da imagem do print (sem cabeçalho de projeto), ou nulo quando não há print. */
  capturaUrl: string | null
}

export interface DestinosDoConcorrente {
  checkout: { plataforma: string; url: string }[]
  whatsapp: string[]
  redes: { rede: string; url: string }[]
}

export interface AnunciosDoConcorrente {
  pedidoId: string
  status: StatusPedido
  total: number
  ativos: number
  diasDoMaisAntigo: number | null
  formatos: { video: number; imagem: number; carrossel: number }
  destinoMaisComum: string | null
}

export interface ConcorrenteDoFunil {
  id: string
  /** O número do concorrente (1 em diante): o que a comparação cita e a coluna mostra. */
  indice: number
  dominio: string
  /** A posição que a página tinha no Google. */
  posicao: number
  pagina: PaginaDoConcorrente | null
  destinos: DestinosDoConcorrente
  anuncios: AnunciosDoConcorrente | null
  caminho: PassoDoCaminho[]
}

export interface SinteseDoFunil {
  modelo: string
  geradaEm: string
  /** Os achados citam os concorrentes pelo número (1 em diante). */
  padroes: AchadoDaSintese[]
  diferenciais: AchadoDaSintese[]
  concorrentes: { indice: number; dominio: string }[]
  ressalvas: string[]
}

export interface FunilDetalhe {
  funil: {
    id: string
    termo: string
    pais: string
    estado: EstadoDoFunil
    etapa: string | null
    erro: string | null
    opcoes: Partial<OpcoesDoFunil>
    estimativaUsd: number | null
    gastoUsd: number
    /** A busca no Google da Pesquisa que serve de prova. */
    buscaId: string | null
    criadoEm: string
    atualizadoEm: string
    concluidoEm: string | null
    sinteseStatus: StatusSinteseDoFunil
  }
  etapas: EtapaDoFunil[]
  concorrentes: ConcorrenteDoFunil[]
  sintese: SinteseDoFunil | null
}
