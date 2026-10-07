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
/** O Modelo de página tem os próprios estados: `nenhum` (ainda não foi gerado), `gerando`, `pronto` e `falhou`. */
export type StatusModelo = "nenhum" | "gerando" | "pronto" | "falhou"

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

/** O papel de cada seção de uma página de venda. O que não cabe em nenhum é `outro`. */
export const FUNCOES_DE_SECAO = ["gancho", "problema", "solucao", "mecanismo", "prova", "autoridade", "oferta", "bonus", "garantia", "perguntas", "urgencia", "chamada", "outro"] as const
export type FuncaoDeSecao = (typeof FUNCOES_DE_SECAO)[number]

/** Uma seção da página, na ordem em que aparece. `exemplo` é uma frase curta COPIADA da página (até 160 caracteres), ou vazio. */
export interface SecaoDaPagina {
  funcao: FuncaoDeSecao
  titulo: string
  resumo: string
  exemplo: string
}

/** Quantas imagens a página tem, na conta do modelo: só estas três respostas valem, e vazio quando ele não disse. */
export const QUANTIDADES_DE_IMAGENS = ["nenhuma", "poucas", "muitas"] as const

/** Imagens e vídeo da página, como a leitura os viu. `temVideo` é nulo quando não dá para saber (um vídeo incorporado nem sempre aparece). */
export interface MidiaDaPagina {
  temVideo: boolean | null
  quantidadeDeImagens: (typeof QUANTIDADES_DE_IMAGENS)[number] | ""
  observacao: string
}

/**
 * O que o modelo viu na página. Tudo sai do texto dela (e do print, quando há): o que não consta fica vazio.
 * Os campos marcados como "leitura v2" ou "com imagem" são opcionais de propósito: uma leitura feita antes deles continua válida, só sem eles.
 */
export interface DescricaoPagina {
  idioma: string
  resumo: string
  promessaPrincipal: string
  publico: string
  oferta: { descricao: string; preco: string; condicoes: string[]; garantia: string }
  provasSociais: { tipo: string; texto: string }[]
  objecoesTratadas: { objecao: string; como: string }[]
  /** Os títulos das seções, na ordem. Na leitura v2 sai das `secoes` quando o modelo não a traz. */
  estrutura: string[]
  chamadas: { texto: string; destino: string }[]
  urgencia: string
  tomDeVoz: string
  incerto: string[]
  /** 2 nas leituras feitas com o prompt da leitura v2. Ausente nas antigas. */
  leituraVersao?: number
  /** Leitura v2: os títulos H1 e H2 como estão escritos. */
  titulosPrincipais?: string[]
  /** Leitura v2: as seções com a função de cada uma e uma frase copiada da página. Ausente nas leituras antigas. */
  secoes?: SecaoDaPagina[]
  /** Leitura v2: perguntas frequentes da página, cada uma com a resposta em uma frase. */
  perguntasFrequentes?: { pergunta: string; resposta: string }[]
  /** Leitura v2: os bônus, como estão escritos. */
  bonus?: string[]
  /** Leitura v2: o "de X por Y" como está escrito, ou vazio. */
  ancoraDePreco?: string
  /** Leitura com o print: imagens e vídeo da página. Ausente na leitura só de texto. */
  midia?: MidiaDaPagina
  /** Leitura com o print: telefone, WhatsApp, e-mail e endereço escritos na página, como estão escritos. Ausente quando não há nenhum. */
  contatos?: string[]
  /** Leitura com o print: o que ficou pequeno ou borrado demais para ler na imagem. Ausente quando não há nada assim. */
  ilegivel?: string[]
  /**
   * Os rótulos dos campos que a página MOSTRA num formulário e o texto do botão de enviar. Só o que está visível: o app nunca preenche nem
   * envia nada. Ausente quando a página não tem formulário, e nas leituras de antes de existir o campo.
   */
  formulario?: { campos: string[]; botao: string }
  /** Gravado pelo servidor (nunca pedido ao modelo): a leitura recebeu o texto e o print da página na mesma chamada. */
  leituraComImagem?: boolean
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

/** Seção do roteiro do Modelo: o que uma página nova deve ter nesta posição, e por quê. `paginas` são as que sustentam a seção. */
export interface SecaoDoRoteiro {
  ordem: number
  funcao: FuncaoDeSecao
  titulo: string
  oQueFaz: string
  porQue: string
  paginas: number[]
  /** Frases COPIADAS das páginas citadas, só para inspirar: a tela as marca como referência, não copie. */
  exemplos: { texto: string; pagina: number }[]
}

export interface FraseDeReferencia {
  texto: string
  pagina: number
  funcao: FuncaoDeSecao
}

/**
 * O Modelo de página: o roteiro que uma landing nova deve seguir, tirado das páginas lidas. Uma saída à parte da síntese,
 * escrita pelo modelo forte e conferida por código (frase que não consta na página citada é descartada).
 */
export interface ModeloDePagina {
  modelo: string
  geradaEm: string
  /** Quantas páginas lidas entraram no modelo. */
  paginasLidas: number
  /** Quem é cada número citado (1, 2, 3...). Guardado aqui porque as páginas lidas podem mudar depois. */
  paginas: { indice: number; posicao: number; dominio: string; url: string }[]
  roteiro: SecaoDoRoteiro[]
  angulos: AchadoDaSintese[]
  frasesDeReferencia: FraseDeReferencia[]
  /** O que quase nenhuma página faz: hipótese, nunca prova. */
  diferenciais: AchadoDaSintese[]
  ressalvas: string[]
}
