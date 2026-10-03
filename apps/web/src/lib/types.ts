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
  plataforma: "instagram" | "meta_ads"
  seguidores: number | null
  coletadoEm: string | null
  custoUsd: number | null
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

export type Provedor = "openrouter" | "jev" | "apify" | "izi"

export interface StatusChave {
  provedor: Provedor
  nome: string
  configurada: boolean
  fonte: "app" | "ambiente" | null
  atualizadoEm: string | null
}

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
export type Unidade = "usd" | "creditos"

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

// ---- Anúncios (Meta Ad Library), pedidos e concorrentes ----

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

/** Um anúncio já pronto para a tela: a publicação (mesma leitura e painel do Orgânico) mais os dados de anúncio. */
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

export interface PedidoResumo {
  id: string
  tipo: TipoPedido
  /** Palavras separadas por vírgula, ou o domínio do concorrente. */
  termo: string
  limite: number
  incluirVideos: boolean
  apenasAtivos: boolean
  marcaId: string | null
  marcaNome: string | null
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
    "total" | "lidas" | "falhas" | "ativos" | "anunciantes"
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
}

// ---- Custos e criativos ----

export interface CustosResposta {
  hojeUsd: number
  mesUsd: number
  orcamentoUsdDia: number
  porProvedor: {
    provedor: string
    chamadas: number
    usd: number
    creditos: number
  }[]
  porOperacao: {
    provedor: string
    operacao: string
    chamadas: number
    usd: number
  }[]
  /** Últimos 14 dias, em ordem. Dias sem gasto não aparecem. `dia` é AAAA-MM-DD. */
  porDia: { dia: string; usd: number }[]
  recentes: {
    id: string
    provedor: string
    modelo: string
    operacao: string
    usd: number
    creditos: number | null
    criadoEm: string
  }[]
}

/** Um clone na lista de Criativos. */
export interface CriativoResumo {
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

/** Limite de gasto por dia. `origem` diz se veio do app ou do arquivo .env do servidor. */
export interface Ajustes {
  orcamentoUsdDia: number
  origem: "app" | "ambiente"
  hojeUsd: number
  minimo: number
  maximo: number
}
