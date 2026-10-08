import type {
  AchadoDaSintese,
  Confianca,
  PrecoDaPagina,
  StatusLeituraPagina,
  StatusSintese,
} from "@/modulos/pesquisa/lib/google"
import type { StatusPedido } from "@/modulos/pesquisa/lib/types"

/** Tipos do módulo Funil. Espelham o que o servidor devolve. */

export type EstadoDoFunil =
  | "criado"
  /** Modo Anúncios: coleta os anúncios da Meta por palavra (Fase 1, paga). */
  | "colhendo"
  /** Modo Anúncios: monta o ranking por código, sem custo. */
  | "escolhendo"
  /** Modo Anúncios: o funil parou e espera a pessoa escolher quem entra no mapa. Nada anda sozinho aqui. */
  | "aguardando"
  | "buscando"
  | "varrendo"
  | "lendo"
  | "anuncios"
  /** Modo Anúncios: marca quem também aparece no Google. */
  | "cruzando"
  | "sintetizando"
  | "pronto"
  | "falhou"
  | "cancelado"

/**
 * Por onde o funil começa: por uma pessoa ou empresa (a página dela na Biblioteca de Anúncios, o padrão), pelos anúncios da Meta que uma
 * palavra encontra, ou pela busca no Google (o funil de antes).
 */
export type ModoDoFunil = "pessoa" | "anuncios" | "google"

/** A página de anúncios escolhida no modo Pessoa: o número da página (só dígitos, 5 a 25) e o nome mostrado. */
export interface AnuncianteEscolhido {
  id: string
  nome: string
}

/** Como a comparação dos funis está. `pulada`: havia menos de dois concorrentes com dados, e ela nem começou. */
export type StatusSinteseDoFunil = StatusSintese | "pulada"

export type EstadoDaEtapa =
  "pendente" | "andando" | "pronta" | "pulada" | "falhou"

/** Os seis passos que um concorrente pode ter no caminho, na ordem em que o servidor os escreve. */
export type PassoDoCaminho =
  "anuncio" | "pagina" | "checkout" | "whatsapp" | "formulario" | "redes"

/**
 * O que a pessoa escolhe ao pedir um funil. `modo`, `anunciosNaBusca` e `cruzarComGoogle` só existem a partir do modo Anúncios:
 * funil mais antigo não os tem, e `modo` ausente vale `google`. No modo Pessoa, `concorrentes` é quantas ofertas mapear,
 * `anunciosNaBusca` é quantos anúncios puxar da página (30, 50 ou 100) e `anunciante` é a página escolhida (obrigatório nesse modo).
 */
export interface OpcoesDoFunil {
  concorrentes: number
  anuncios: boolean
  anunciosPorConcorrente: number
  lerPaginas: boolean
  sintese: boolean
  modo?: ModoDoFunil
  /** Quantos anúncios da Meta a Fase 1 busca: 50, 100 ou 200 por palavra (modo Anúncios); 30, 50 ou 100 da página (modo Pessoa). */
  anunciosNaBusca?: number
  /** Marca, ao final, quem também aparece no Google (modo Anúncios). No modo Pessoa a tela manda sempre falso: ela ainda não mostra o Transparency Center. */
  cruzarComGoogle?: boolean
  /** Só no modo Pessoa: a página de anúncios cujo funil se mapeia. */
  anunciante?: AnuncianteEscolhido
}

/** O corpo do pedido de um funil novo. A tela sempre manda o `modo`. No modo Pessoa, `termo` leva o mesmo nome de `anunciante.nome`. */
export interface NovoFunil extends OpcoesDoFunil {
  termo: string
  pais: string
  modo: ModoDoFunil
}

/** Em que fase paga a etapa cai: a 1 é a busca de anúncios, antes de a pessoa escolher; a 2 é tudo o que vem depois da escolha. */
export type FaseDoFunil = 1 | 2

/** Uma etapa na estimativa: o que será feito e quanto custa. */
export interface EtapaDaEstimativa {
  id: string
  rotulo: string
  usd: number
  detalhe: string
  /** Só nos modos Anúncios e Pessoa. No modo Google a etapa não tem fase. */
  fase?: FaseDoFunil
}

export interface EstimativaDoFunil {
  etapas: EtapaDaEstimativa[]
  totalUsd: number
  /** O custo da Fase 1 e o da Fase 2. Nulos (ou ausentes) no modo Google. */
  fase1Usd?: number | null
  fase2Usd?: number | null
  hojeUsd: number
  orcamentoUsdDia: number
  chaves: { apify: boolean; openrouter: boolean; jev: boolean }
  avisos: string[]
}

export interface FunilResumo {
  id: string
  termo: string
  pais: string
  modo: ModoDoFunil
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

/** Os rótulos dos campos que a página mostra e o texto do botão de enviar. Só texto. */
export interface FormularioDaPagina {
  campos: string[]
  botao: string
}

/**
 * O que a leitura com IA entregou de cada página, resumido. O servidor manda `promessa`, `oferta` e `preco` em texto; a forma da Pesquisa
 * (`promessaPrincipal` e `oferta` com descrição e preço) também é aceita. Todo campo pode faltar.
 */
export interface LeituraDaPaginaDoFunil {
  /** O formulário que a página mostra (só o que está visível: o app nunca o preenche). Ausente quando não há formulário. */
  formulario?: FormularioDaPagina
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
  /** Por que a varredura ou a leitura da página falhou. Nulo quando não falhou. */
  erro: string | null
  /** O que a página diz ser a chamada principal (`formulario` é um degrau do caminho), quando o Jev a classificou. */
  chamadaPrincipal: string | null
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
  /** Por que o pedido de anúncios falhou. Nulo quando não falhou. */
  erro: string | null
  total: number
  ativos: number
  diasDoMaisAntigo: number | null
  formatos: { video: number; imagem: number; carrossel: number }
  destinoMaisComum: string | null
}

/** Um anúncio da amostra de uma oferta (ou de um anunciante), com o que a Meta devolveu, já cortado pelo servidor. */
export interface AnuncioDaAmostra {
  id: string
  /** O anúncio na Biblioteca de Anúncios (`https://www.facebook.com/ads/library/?id=<id>`). */
  url: string
  formato: "video" | "imagem" | "carrossel"
  diasNoAr: number | null
  titulo: string
  texto: string
  cta: string
  /** O estudo do anúncio (a leitura por IA da página Anúncios), quando já foi feito. */
  estudo?: EstudoDoAnuncio
}

/** O que a leitura por IA tirou de um anúncio, resumido pelo servidor. Texto de terceiros: tudo é dado. */
export interface EstudoDoAnuncio {
  status: "lida" | "falhou" | "pendente" | "lendo" | "sem_leitor"
  resumo: string
  gancho: string
  fala: string
  textoNaTela: string
  descricaoVisual: string
  cta: string
  rotulos: string[]
}

/** Em que ponto está o estudo dos anúncios das ofertas (só no modo Pessoa). */
export interface ResumoDoEstudo {
  total: number
  lidos: number
  falharam: number
  andando: number
  aEstudar: number
  /** O que falta estudar custa, em estimativa. */
  custoUsd: number
}

/** Os anúncios de um anunciante (ou de uma oferta, no modo Pessoa), vistos pelos criativos distintos que ele sustenta. */
export interface MetricasDoAnunciante {
  /** Criativos distintos ativos. */
  criativosAtivos: number
  /** Soma dos dias no ar, com teto de 365 por criativo. */
  criativoDias: number
  /** Criativos ativos com 90 dias ou mais. */
  sustentados90: number
  maisAntigoDias: number | null
  /** Cópias do mesmo criativo para públicos diferentes. */
  copias: number
  distribuicao: DistribuicaoDeIdade
  formatos: { video: number; imagem: number; carrossel: number }
  /** Até 10 anúncios, os mais antigos primeiro. Só no modo Pessoa; ausente nos outros. */
  amostra?: AnuncioDaAmostra[]
}

/** Quantos criativos ativos caem em cada faixa de idade. */
export interface DistribuicaoDeIdade {
  ate30: number
  de31a90: number
  de91a180: number
  de181a365: number
  acima365: number
}

/** Por onde o anunciante leva quem clica. Checkout só é registrado: o app nunca o abre. */
export type EntradaDoFunil =
  | { tipo: "pagina"; url: string; dominio: string }
  | { tipo: "whatsapp"; url: string }
  | { tipo: "checkout"; url: string; plataforma: string | null }

/**
 * O custo da Fase 2 para os candidatos marcados, calculado pelo servidor com a mesma conta do Confirmar (só candidato com página custa
 * varredura e leitura) e a mesma regra do limite do dia. É o que a pessoa vê antes de autorizar o segundo gasto.
 */
export interface Fase2DoFunil {
  fase2Usd: number
  /** O que o app já gastou hoje e o limite do dia, os mesmos que o servidor usou na conta. */
  hojeUsd: number
  orcamentoUsdDia: number
  /** A Fase 2 destes marcados não cabe no limite do dia. */
  passaLimite: boolean
}

/** Um anunciante do ranking, antes de a pessoa escolher quem entra no mapa. */
export interface CandidatoDoFunil {
  id: string
  /** 1 é o primeiro do ranking. */
  posicao: number
  anuncianteId: string
  nome: string
  pageUrl: string | null
  /** Já vem marcado: os primeiros do ranking, até o número de concorrentes pedido. */
  escolhido: boolean
  metricas: MetricasDoAnunciante
  entrada: EntradaDoFunil
}

/**
 * Modo Pessoa: o que o Transparency Center do Google mostrou para o DOMÍNIO da oferta (de qualquer página dele, até 20 anúncios).
 * `falhou` quer dizer "não consultado", nunca "sem anúncios".
 */
export interface TransparenciaDoGoogle {
  status: "ok" | "sem_anuncios" | "falhou"
  dominio: string
  anuncios: number
  maisAntigoDias: number | null
  formatos: { texto: number; imagem: number; video: number; outros: number }
  anunciantes: { nome: string; anuncios: number }[]
  /** A página do Transparency Center para o domínio: só um link para conferir. */
  url: string
}

/** O que o Google mostrou do concorrente, só marcado por código: não escolhe nem remove ninguém. */
export interface GoogleDoConcorrente {
  /** O domínio da entrada aparece nos anúncios pagos da busca. */
  anunciosPagos: boolean
  /** A melhor posição orgânica desse domínio, ou nulo. */
  posicao: number | null
  /** Só no modo Pessoa: o que o Transparency Center mostrou para o domínio da oferta. */
  transparencia?: TransparenciaDoGoogle
}

export interface AnuncianteDoConcorrente {
  /** O identificador da página na Meta: com ele o nome abre os anúncios dele na Biblioteca de Anúncios. */
  anuncianteId: string
  nome: string
  pageUrl: string | null
  metricas: MetricasDoAnunciante
  entrada: EntradaDoFunil
}

export interface ConcorrenteDoFunil {
  id: string
  /** O número do concorrente (1 em diante): o que a comparação cita e a coluna mostra. */
  indice: number
  /** No modo Pessoa é o destino da oferta (`host/caminho`). */
  dominio: string
  /**
   * No modo Google, a posição que a página tinha no Google. No modo Anúncios, a posição do anunciante no ranking.
   * Quem distingue os dois é `anunciante`.
   */
  posicao: number
  pagina: PaginaDoConcorrente | null
  destinos: DestinosDoConcorrente
  anuncios: AnunciosDoConcorrente | null
  caminho: PassoDoCaminho[]
  /** Só no modo Anúncios: quem anuncia, com as métricas e a entrada. Nulo no modo Google. */
  anunciante: AnuncianteDoConcorrente | null
  /** Só no modo Anúncios, com o cruzamento ligado e feito. */
  google: GoogleDoConcorrente | null
}

/** Quem é o lead do funil de uma pessoa, e quais ofertas sustentam essa leitura. */
export interface LeadDoResumo {
  quem: string
  nivel: string
  consciencia: string
  dor: string
  confianca: Confianca
  /** Os números das ofertas (o `indice` dos concorrentes) que sustentam a leitura. */
  ofertas: number[]
}

/** O resumo executivo do funil de uma pessoa (modo Pessoa): cada achado cita as ofertas que o sustentam. */
export interface ResumoExecutivo {
  lead: LeadDoResumo
  argumentos: AchadoDaSintese[]
  objecoes: AchadoDaSintese[]
  estruturasDeAnuncio: AchadoDaSintese[]
  estruturasDePagina: AchadoDaSintese[]
  caminho: AchadoDaSintese[]
}

export interface SinteseDoFunil {
  modelo: string
  geradaEm: string
  /** Só no modo Pessoa, quando a comparação rodou. */
  resumo?: ResumoExecutivo
  /** Os achados citam os concorrentes pelo número (1 em diante). Ofertas, no modo Pessoa. */
  padroes: AchadoDaSintese[]
  diferenciais: AchadoDaSintese[]
  /** `nome` é o do anunciante, no modo Anúncios. */
  concorrentes: { indice: number; dominio: string; nome?: string }[]
  ressalvas: string[]
}

export interface FunilDetalhe {
  funil: {
    id: string
    termo: string
    pais: string
    modo: ModoDoFunil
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
  /** Só no modo Pessoa, com as ofertas já escolhidas: o andamento do estudo dos anúncios. Nulo nos outros casos. */
  estudo: ResumoDoEstudo | null
  /** Só no modo Pessoa: quantos domínios de oferta ainda não têm resposta do Google (só com o funil pronto) e quanto custaria perguntar, no máximo. */
  google: { dominios: number; custoUsd: number } | null
  /** Os anunciantes do ranking. Vazio antes do `aguardando` e no modo Google. */
  candidatos: CandidatoDoFunil[]
  /** Quantos anunciantes ficaram fora do ranking: sem página para ler (só rede social, loja de aplicativos ou sem destino). */
  descartados: number
  concorrentes: ConcorrenteDoFunil[]
  sintese: SinteseDoFunil | null
}

/** Uma página de anúncios que o app já conhece, ligada a uma etiqueta de Pessoas e negócios (perfil de anúncios). */
export interface PaginaConhecida {
  etiquetaId: string
  etiquetaNome: string
  favorita: boolean
  /** O número da página na Meta. */
  anuncianteId: string
  nome: string
  /** Quantos anúncios dessa página o app já viu. */
  anunciosVistos: number
}
