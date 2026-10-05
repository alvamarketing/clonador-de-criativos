/** Formatos guardados pela busca por palavra no Google. Ficam à parte do schema para o schema ficar só com tabelas. */

/** Que tipo de página é, pelo título e pelo trecho que o Google mostra. Vem do Jev (ou do domínio, para redes sociais). */
export const TIPOS_DE_PAGINA = ["venda_direta", "captura", "conteudo", "comparador", "marketplace", "institucional", "rede_social", "fora_do_assunto"] as const
export type TipoDePagina = (typeof TIPOS_DE_PAGINA)[number]

/** Quais tipos entram escolhidos para leitura. O resto a pessoa marca à mão. */
export const TIPOS_QUE_VENDEM: readonly TipoDePagina[] = ["venda_direta", "captura"]

/** `varrendo` e `varrida` são a varredura barata (só abre a página, sem modelo); `na_fila`, `lendo` e `lida` são a leitura funda. */
export type StatusLeituraPagina = "nao_lida" | "varrendo" | "varrida" | "na_fila" | "lendo" | "lida" | "falhou"
export type StatusBuscaGoogle = "buscando" | "buscado" | "falhou"
export type StatusSintese = "nenhuma" | "gerando" | "pronta" | "falhou"

/** Um anúncio pago que o Google mostrou para a palavra, na hora da busca. */
export interface AnuncioPagoGoogle {
  posicao: number
  titulo: string
  descricao: string
  url: string
  dominio: string
}

/** Endereços que a própria página mostra: redes sociais, WhatsApp e checkout. Lidos do texto da página, sem IA. */
export interface LinksDaPagina {
  redes?: { rede: "instagram" | "facebook" | "tiktok" | "youtube" | "linkedin" | "x"; url: string }[]
  whatsapp?: string[]
  checkout?: { plataforma: string; url: string }[]
}

export const TIPOS_DE_PRECO = ["preco", "parcela", "avista"] as const
export type TipoDePreco = (typeof TIPOS_DE_PRECO)[number]

/**
 * Um preço em reais que a página escreve, lido do texto sem IA. `valorCentavos` de uma parcela é o valor de UMA parcela, não do
 * total. Nulo quando o número não pôde ser lido com segurança.
 */
export interface PrecoDaPagina {
  texto: string
  valorCentavos: number | null
  tipo: TipoDePreco
}

/** O que o modelo viu na página. Tudo sai do texto dela: o que não consta fica vazio. */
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

export type Confianca = "alta" | "media" | "baixa"

/** Um achado da síntese. `paginas` são as posições (1, 2, 3...) entre as páginas lidas que sustentam o achado. */
export interface AchadoDaSintese {
  titulo: string
  descricao: string
  paginas: number[]
  confianca: Confianca
}

export interface SinteseGoogle {
  modelo: string
  geradaEm: string
  /** Quantas páginas lidas entraram na síntese. */
  paginasLidas: number
  /** Quem é cada número citado nos achados (1, 2, 3...). Guardado aqui porque as páginas lidas podem mudar depois. */
  paginas: { indice: number; posicao: number; dominio: string; url: string }[]
  padroesVencedores: AchadoDaSintese[]
  ofertas: AchadoDaSintese[]
  provasSociais: AchadoDaSintese[]
  objecoes: AchadoDaSintese[]
  gaps: AchadoDaSintese[]
  mensagensDosAnunciosPagos: AchadoDaSintese[]
  ressalvas: string[]
}
