import type { Provedor } from "@/lib/types"
import type { Rede } from "./redes"

export type Formato = "video" | "imagem" | "carrossel"

/** Papel de um trecho no roteiro. Os quatro primeiros também aparecem nos dados de exemplo. */
export type TipoTrecho =
  | "gancho"
  | "desenvolvimento"
  | "prova"
  | "cta"
  | "contexto"
  | "problema"
  | "conselho"
  | "desfecho"
  | "oferta"
  | "chamada"
  | "outro"

export interface TrechoAnatomia {
  /** Marca de tempo (vídeo) ou número do slide (carrossel). */
  t: string
  tipo: TipoTrecho
  texto: string
}

export interface Publicacao {
  id: string
  formato: Formato
  publicadoEm: string | null
  legenda: string
  resumo: string
  gancho: string
  /** Rótulos no formato "grupo: valor", por exemplo "abertura: pergunta". */
  rotulos: string[]
  /** Nota de 0 a 100. Fica vazia até a coleta trazer curtidas e alcance. */
  nota: number | null
  curtidas: number | null
  comentarios: number | null
  /** Interações (curtidas e comentários) por seguidor no dia da coleta. Vazia sem seguidores guardados. */
  taxaEngajamento?: number | null
  /** Só existe para vídeo. */
  alcance: number | null
  duracaoSeg: number | null
  slides: number | null
  /** Cor da capa gerada (0 a 360). Com a coleta, a capa passa a ser a imagem da publicação. */
  matiz: number
  anatomia: TrechoAnatomia[]
  /** Ainda sem leitura do conteúdo. */
  /** Vídeo ainda na fila de leitura. */
  pendente?: boolean
  /** Imagem ou carrossel: ainda não há leitura para esses formatos. */
  semLeitor?: boolean
  /** Capa guardada no servidor (endereço da API). Sem ela, a tela desenha uma capa por cor. */
  capa?: string
  /** Quantas lâminas de carrossel estão guardadas no servidor. */
  laminas?: number
  fala?: string
  textoNaTela?: string
  descricaoVisual?: string
}

export interface Perfil {
  id: string
  usuario: string
  nome: string
  plataforma: Rede | "meta_ads"
  seguidores: number | null
  coletadoEm: string | null
  custoUsd: number | null
  /** Foto de perfil guardada no servidor (endereço da API). Sem ela, a tela usa as iniciais. */
  fotoUrl?: string | null
  /** A quem esta conta pertence. */
  acompanhadoId?: string | null
  /** Perfil de demonstração, com dados fictícios. */
  exemplo: boolean
  publicacoes: Publicacao[]
  /** Andamento da coleta e da leitura. Perfis de exemplo não têm. */
  progresso?: { emAndamento: number; erroColeta: string | null; falhas: number }
}

export type PerfilResumo = Omit<Perfil, "publicacoes"> & {
  totalPublicacoes: number
  lidas: number
  notaMedia: number | null
  /** Participação de cada formato no conteúdo, em porcentagem. */
  mix: { formato: Formato; pct: number }[]
}

/** Uma etiqueta é uma pessoa ou um negócio. Nasce sozinha dos nomes que o app já guarda. */
export type TipoDeEtiqueta = "pessoa" | "negocio"

/** A etiqueta como aparece num cartão. */
export interface EtiquetaResumo {
  id: string
  nome: string
  /** Em branco enquanto o app ainda não decidiu (ou sem chave do OpenRouter). */
  tipo: TipoDeEtiqueta | null
  /** Quem a pessoa acompanha de perto. Quem entra em Redes sociais já nasce favorito; as outras ela marca com a estrela. */
  favorita: boolean
}

/** Quantos itens da etiqueta há em cada tela. */
export interface ContagensDeEtiqueta {
  organico: number
  anuncios: number
  concorrentes: number
  buscas: number
  paginas: number
  criativos: number
}

export interface Etiqueta extends EtiquetaResumo {
  oculta: boolean
  /** A foto do acompanhado ligado a esta etiqueta, quando existe. */
  fotoUrl?: string | null
  contagens: ContagensDeEtiqueta
}

/** O que cada item das listas de pedidos, buscas, acompanhados e criativos traz: até 6 etiquetas e quantas ficaram de fora. */
export interface ComEtiquetas {
  etiquetas: EtiquetaResumo[]
  etiquetasMais: number
}

export type TipoPedido = "palavra" | "site"

export type StatusPedido = "coletando" | "coletado" | "falhou"

/** O que só um anúncio tem. Vem do servidor como está. */
export interface DadosAnuncio {
  pageId: string
  pageName: string | null
  pageUrl: string | null
  /** ISO. */
  inicio: string | null
  fim: string | null
  ativo: boolean
  plataformas: string[]
  destino: string | null
  /** Domínio de destino, sem "www". */
  dominio: string | null
  dominioExibido: string | null
  titulo: string
  texto: string
  cta: string
  formatoMeta: string | null
  /** Variações iguais do mesmo anúncio. */
  duplicados: number
  grupoId: string | null
}

/** Um anúncio já pronto para a tela: a publicação (mesma leitura e painel das Redes sociais) mais os dados de anúncio. */
export interface Anuncio extends Publicacao {
  /** Perfil do anunciante, o mesmo id que o clone usa. */
  perfilId: string
  /** Página deste anúncio na Meta Ad Library. */
  bibliotecaUrl: string | null
  anunciante: string
  anuncio: DadosAnuncio
  diasNoAr: number | null
  /** Tempo no ar (80) e clareza da leitura (20). Vazia até a leitura terminar e haver 3 anúncios para comparar. */
  notaAnuncio: number | null
  /** A leitura deste anúncio falhou. */
  falhou: boolean
}

export interface PedidoResumo extends ComEtiquetas {
  id: string
  tipo: TipoPedido
  /** Palavras separadas por vírgula, ou o domínio do concorrente. */
  termo: string
  limite: number
  incluirVideos: boolean
  apenasAtivos: boolean
  marcaId: string | null
  marcaNome: string | null
  /** País da busca na Ad Library, em minúsculas ("br"). O servidor devolve "br" quando o pedido não escolheu país. */
  pais: string
  status: StatusPedido
  erro: string | null
  estimativaUsd: number | null
  criadoEm: string
  total: number
  lidas: number
  falhas: number
  ativos: number
  anunciantes: number
}

/** Os anúncios de uma pessoa ou negócio (parte deles, os que ficam mais tempo no ar) e os totais de todos. */
export interface AnunciosDaEtiqueta {
  total: number
  ativos: number
  diasDoMaisAntigo: number | null
  anuncios: Anuncio[]
}

export interface ResumoAnuncios {
  total: number
  ativos: number
  comVariacoes: number
  variacoesTotal: number
  porFormato: Record<Formato, number>
  porPlataforma: Record<string, number>
  mediaDiasNoAr: number | null
}

export interface GrupoDestino {
  chave: string
  destino: string
  dominio: string
  anuncios: number
  ativos: number
  maisAntigoDias: number | null
  anunciantes: string[]
}

export interface TextoRepetido {
  texto: string
  anuncios: number
  maisAntigoDias: number | null
}

export interface Anunciante {
  pageId: string
  nome: string
  anuncios: number
  ativos: number
}

export interface PedidoDetalhe {
  pedido: Omit<
    PedidoResumo,
    "total" | "lidas" | "falhas" | "ativos" | "anunciantes" | "etiquetas" | "etiquetasMais"
  >
  anuncios: Anuncio[]
  progresso: {
    coletando: boolean
    emAndamento: number
    lidas: number
    falhas: number
    erroColeta: string | null
  }
  resumo: ResumoAnuncios
  destinos: GrupoDestino[]
  titulosRepetidos: TextoRepetido[]
  textosRepetidos: TextoRepetido[]
  anunciantes: Anunciante[]
  /** Ids dos anúncios mais bem avaliados, do melhor para baixo (até 5). */
  sugeridos: string[]
}

export interface EstimativaPedido {
  coletaUsd: number
  leituraUsd: number
  totalUsd: number
  hojeUsd: number
  orcamentoUsdDia: number
  chaves: Record<Provedor, boolean>
}

export interface NovoPedido {
  tipo: TipoPedido
  termo: string
  limite: number
  incluirVideos: boolean
  apenasAtivos: boolean
  marcaId?: string
  /** Um dos países da busca no Google (`PAISES_BUSCA`). Sem ele, o servidor busca no Brasil. */
  pais?: string
}

/** Uma conta de rede social dentro de um acompanhado, com as medidas que a visão geral mostra. */
export interface ContaResumo {
  id: string
  plataforma: Rede
  usuario: string
  nome: string | null
  seguidores: number | null
  seguidoresEm: string | null
  coletadoEm: string | null
  fotoUrl: string | null
  totalPublicacoes: number
  videos: number
  imagens: number
  carrosseis: number
  notaMedia: number | null
  /** Mediana da taxa de engajamento das publicações. */
  taxaEngajamento: number | null
  /** O formato que mais engaja, quando há publicações suficientes para dizer. */
  melhorFormato: Formato | null
  /** Só no detalhe: tarefas desta conta na fila ou rodando. */
  emAndamento?: number
  /** Só no detalhe: a última coleta falhou e este é o motivo. */
  erroColeta?: string | null
}

export interface AgendaDoAcompanhado {
  ativa: boolean
  intervaloDias: number
  limitePorConta: number
  proximaEm: string
  ultimaEm: string | null
  /** No pior caso: cada rodada traz o máximo de publicações pedido. */
  estimativaMensalUsd: number
}

/**
 * Uma marca ou criador que a pessoa acompanha, com uma conta em cada rede.
 * As etiquetas só vêm na lista (o detalhe não as traz), por isso são opcionais aqui.
 */
export interface Acompanhado extends Partial<ComEtiquetas> {
  id: string
  nome: string
  fotoUrl: string | null
  criadoEm: string
  contas: ContaResumo[]
  agenda: AgendaDoAcompanhado | null
}
