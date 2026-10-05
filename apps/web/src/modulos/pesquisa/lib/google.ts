import type { Provedor } from "@/lib/types"
import type { ComEtiquetas } from "./types"

/** Tipos e utilidades da busca por palavra no Google. Espelham o que o servidor devolve. */

export type TipoDePagina =
  | "venda_direta"
  | "captura"
  | "conteudo"
  | "comparador"
  | "marketplace"
  | "institucional"
  | "rede_social"
  | "fora_do_assunto"

export type StatusLeituraPagina = "nao_lida" | "na_fila" | "lendo" | "lida" | "falhou"
export type StatusBusca = "buscando" | "buscado" | "falhou"
export type StatusSintese = "nenhuma" | "gerando" | "pronta" | "falhou"
export type Confianca = "alta" | "media" | "baixa"

export const RESULTADOS = [10, 20, 30, 40, 50] as const
/** Quantas páginas se pode mandar ler de uma vez. A mesma regra do servidor. */
export const PAGINAS_POR_LEITURA_MAX = 15

export interface PaisDaBusca {
  codigo: string
  idioma: string
}

export interface EstimativaBusca {
  paginasSerp: number
  buscaUsd: number
  anunciosUsd: number
  totalUsd: number
  hojeUsd: number
  orcamentoUsdDia: number
  chaves: Record<Provedor, boolean>
  paises: PaisDaBusca[]
}

export interface EstimativaLeitura {
  paginas: number
  maximo: number
  coletaUsd: number
  leituraUsd: number
  sinteseUsd: number
  totalUsd: number
  hojeUsd: number
  orcamentoUsdDia: number
  chaves: Record<Provedor, boolean>
}

export interface NovaBusca {
  termo: string
  pais: string
  resultados: number
  comAnuncios: boolean
}

export interface BuscaResumo extends ComEtiquetas {
  id: string
  termo: string
  pais: string
  resultados: number
  status: StatusBusca
  erro: string | null
  sinteseStatus: StatusSintese
  estimativaUsd: number | null
  marcaNome: string | null
  criadoEm: string
  paginas: number
  escolhidas: number
  lidas: number
  lendo: number
}

export interface DescricaoPagina {
  idioma: string
  resumo: string
  promessaPrincipal: string
  publico: string
  oferta: { descricao: string; preco: string; condicoes: string[]; garantia: string }
  provasSociais: { tipo: string; texto: string }[]
  objecoesTratadas: { objecao: string; como: string }[]
  estrutura: string[]
  chamadas: { texto: string; destino: string }[]
  urgencia: string
  tomDeVoz: string
  incerto: string[]
}

export interface LinksDaPagina {
  redes?: { rede: string; url: string }[]
  whatsapp?: string[]
  checkout?: { plataforma: string; url: string }[]
}

export interface PaginaDaBusca {
  id: string
  posicao: number
  url: string
  dominio: string
  titulo: string
  trecho: string
  tipo: TipoDePagina | null
  tipoConfianca: number | null
  escolhida: boolean
  statusLeitura: StatusLeituraPagina
  erro: string | null
  links: LinksDaPagina
  leitura: DescricaoPagina | null
  rotulos: string[]
  anunciosNoApp: { total: number; ativos: number }
}

export interface AchadoDaSintese {
  titulo: string
  descricao: string
  paginas: number[]
  confianca: Confianca
}

export interface SinteseGoogle {
  modelo: string
  geradaEm: string
  paginasLidas: number
  /** Quem é cada número citado nos achados. */
  paginas: { indice: number; posicao: number; dominio: string; url: string }[]
  padroesVencedores: AchadoDaSintese[]
  ofertas: AchadoDaSintese[]
  provasSociais: AchadoDaSintese[]
  objecoes: AchadoDaSintese[]
  gaps: AchadoDaSintese[]
  mensagensDosAnunciosPagos: AchadoDaSintese[]
  ressalvas: string[]
}

export interface AnuncioPagoGoogle {
  posicao: number
  titulo: string
  descricao: string
  url: string
  dominio: string
}

export interface ContagemDePadrao {
  valor: string
  paginas: number
  nasCinco: number
}

export interface BuscaDetalhe {
  busca: {
    id: string
    termo: string
    pais: string
    idioma: string
    resultados: number
    comAnuncios: boolean
    marcaNome: string | null
    status: StatusBusca
    erro: string | null
    estimativaUsd: number | null
    anunciosPagos: AnuncioPagoGoogle[]
    sinteseStatus: StatusSintese
    sintese: SinteseGoogle | null
    sinteseErro: string | null
    criadoEm: string
  }
  paginas: PaginaDaBusca[]
  padroes: Record<string, ContagemDePadrao[]>
  progresso: { buscando: boolean; classificando: boolean; lendo: number; lidas: number; falhas: number; gerandoSintese: boolean }
  chaves: { jev: boolean }
}

/** A busca está andando: busca no Google, classificação, leitura de páginas ou síntese. */
export function buscaEmAndamento(d: Pick<BuscaDetalhe, "progresso">): boolean {
  const p = d.progresso
  return p.buscando || p.classificando || p.lendo > 0 || p.gerandoSintese
}

/** O endereço vem de terceiros: só http e https viram link. */
export function urlSegura(endereco: string | null | undefined): string | null {
  if (!endereco) return null
  try {
    const u = new URL(endereco)
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null
  } catch {
    return null
  }
}

/** Nome do país no idioma da tela. Se o navegador não souber, volta o código. */
export function nomeDoPais(codigo: string, locale: string): string {
  try {
    return new Intl.DisplayNames([locale], { type: "region" }).of(codigo.toUpperCase()) ?? codigo.toUpperCase()
  } catch {
    return codigo.toUpperCase()
  }
}

/** "pagina_longa" vira "pagina longa" quando não há texto traduzido para o valor. */
export const legivel = (valor: string) => valor.replaceAll("_", " ")
