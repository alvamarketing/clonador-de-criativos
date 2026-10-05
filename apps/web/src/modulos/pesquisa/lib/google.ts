import { t } from "@/lib/i18n"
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

/** `varrendo` e `varrida` são da varredura barata (sem IA); `na_fila`, `lendo` e `lida`, da leitura funda. */
export type StatusLeituraPagina = "nao_lida" | "varrendo" | "varrida" | "na_fila" | "lendo" | "lida" | "falhou"
export type StatusBusca = "buscando" | "buscado" | "falhou"
export type StatusSintese = "nenhuma" | "gerando" | "pronta" | "falhou"
/** O modelo de página tem o próprio estado, separado da síntese. */
export type StatusModelo = "nenhum" | "gerando" | "pronto" | "falhou"
export type Confianca = "alta" | "media" | "baixa"

export const RESULTADOS = [10, 20, 30, 40, 50] as const
/** Os países em que se busca, no Google e na Ad Library. A mesma lista do servidor, na ordem em que aparece na tela. */
export const PAISES_BUSCA = ["br", "pt", "us", "gb", "es", "mx", "ar", "co", "cl", "fr", "de", "it"] as const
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

/** O custo da varredura tem a forma da estimativa de leitura, sem as linhas de IA (a varredura só abre as páginas). */
export type EstimativaVarredura = Pick<EstimativaLeitura, "paginas" | "coletaUsd" | "totalUsd" | "hojeUsd" | "orcamentoUsdDia" | "chaves">

/** O custo de gerar o modelo de página ou de reler com a leitura nova: só o modelo de IA entra na conta, sem Apify. Em `paginas`, as que entram na conta. */
export type EstimativaModelo = Pick<EstimativaLeitura, "paginas" | "totalUsd" | "hojeUsd" | "orcamentoUsdDia" | "chaves">
export type EstimativaReleitura = EstimativaModelo

export interface NovaBusca {
  termo: string
  pais: string
  resultados: number
  comAnuncios: boolean
  /** Tira sites .gov.br, .edu.br e .jus.br dos resultados. Só vale no Brasil; sem ele, o servidor liga no Brasil e desliga nos outros países. */
  tiraRuido?: boolean
  marcaId?: string
}

export interface BuscaResumo extends ComEtiquetas {
  id: string
  termo: string
  pais: string
  resultados: number
  status: StatusBusca
  erro: string | null
  sinteseStatus: StatusSintese
  modeloStatus: StatusModelo
  estimativaUsd: number | null
  marcaNome: string | null
  tiraRuido: boolean
  criadoEm: string
  paginas: number
  escolhidas: number
  lidas: number
  lendo: number
  varrendo: number
}

/** Uma parte da página, na ordem em que aparece. `exemplo` é uma frase curta copiada da própria página. */
export interface SecaoDaLeitura {
  funcao: string
  titulo: string
  resumo: string
  exemplo: string
}

/** Imagens e vídeo que a leitura viu no print. `quantidadeDeImagens` vale "nenhuma", "poucas" ou "muitas"; qualquer outro texto também chega. */
export interface MidiaDaPagina {
  temVideo: boolean | null
  quantidadeDeImagens: string
  observacao: string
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
  /** A leitura nova (v2) acrescenta estes campos. Página lida na leitura antiga não os traz. */
  secoes?: SecaoDaLeitura[]
  titulosPrincipais?: string[]
  perguntasFrequentes?: { pergunta: string; resposta: string }[]
  bonus?: string[]
  ancoraDePreco?: string
  leituraVersao?: number
  /** A leitura com o print da página acrescenta estes campos. Leitura só de texto não os traz. */
  midia?: MidiaDaPagina
  /** Telefone, WhatsApp, e-mail e endereço que aparecem na página. */
  contatos?: string[]
  /** O que ficou pequeno demais para ler no print. */
  ilegivel?: string[]
  /** A IA leu o texto e o print da página na mesma chamada. */
  leituraComImagem?: boolean
}

export interface LinksDaPagina {
  redes?: { rede: string; url: string }[]
  whatsapp?: string[]
  checkout?: { plataforma: string; url: string }[]
}

/** Um preço em reais achado no texto da página, por regra e sem IA. `valorCentavos` fica vazio quando o texto não traz valor ("à vista"). */
export interface PrecoDaPagina {
  texto: string
  valorCentavos: number | null
  tipo: "preco" | "parcela" | "avista"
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
  precos: PrecoDaPagina[]
  /** O texto tem chamada de compra ("comprar", "garanta", "matricule-se"...). */
  sinalDeCompra: boolean
  varridaEm: string | null
  /** O texto da página já está guardado (a varredura ou a leitura abriu). Página que falhou na descrição e tem o texto não precisa ser varrida de novo. */
  temTexto: boolean
  /** O print da página inteira está guardado: `/api/buscas-google/:id/paginas/:paginaId/captura` devolve a imagem. */
  temCaptura: boolean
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

/** O que cada seção de uma página faz. Valor que a tela não conhece vale "outro". */
export const FUNCOES_DO_ROTEIRO = ["gancho", "problema", "solucao", "mecanismo", "prova", "autoridade", "oferta", "bonus", "garantia", "perguntas", "urgencia", "chamada", "outro"] as const
export type FuncaoDoRoteiro = (typeof FUNCOES_DO_ROTEIRO)[number]

/** Quem é cada número citado no modelo ou na síntese. */
export interface PaginaCitada {
  indice: number
  posicao: number
  dominio: string
  url: string
}

export interface SecaoDoRoteiro {
  ordem: number
  funcao: string
  titulo: string
  oQueFaz: string
  porQue: string
  /** Quais páginas (pelo número citado) sustentam esta seção. */
  paginas: number[]
  /** Frases que constam nas páginas citadas: referência, nunca para copiar. */
  exemplos: { texto: string; pagina: number }[]
}

/** O roteiro de uma página nova, montado com o que as páginas lidas têm em comum. */
export interface ModeloDePagina {
  modelo: string
  geradaEm: string
  paginasLidas: number
  paginas: PaginaCitada[]
  roteiro: SecaoDoRoteiro[]
  angulos: AchadoDaSintese[]
  frasesDeReferencia: { texto: string; pagina: number; funcao: string }[]
  diferenciais: AchadoDaSintese[]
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
    tiraRuido: boolean
    status: StatusBusca
    erro: string | null
    estimativaUsd: number | null
    anunciosPagos: AnuncioPagoGoogle[]
    sinteseStatus: StatusSintese
    sintese: SinteseGoogle | null
    sinteseErro: string | null
    modeloStatus: StatusModelo
    modeloErro: string | null
    criadoEm: string
  }
  /** O modelo de página, ou nulo enquanto não foi gerado. Fica fora de `busca`, no mesmo nível de `paginas`. */
  modelo: ModeloDePagina | null
  paginas: PaginaDaBusca[]
  padroes: Record<string, ContagemDePadrao[]>
  progresso: { buscando: boolean; classificando: boolean; lendo: number; lidas: number; falhas: number; gerandoSintese: boolean }
  chaves: { jev: boolean }
}

export const estaVarrendo = (p: Pick<PaginaDaBusca, "statusLeitura">) => p.statusLeitura === "varrendo"

/** Páginas que a leitura funda ainda pode pegar: as que ninguém leu, as já varridas e as que falharam. */
export const podeMarcarParaLer = (p: Pick<PaginaDaBusca, "statusLeitura">) =>
  p.statusLeitura === "nao_lida" || p.statusLeitura === "varrida" || p.statusLeitura === "falhou"

/** A busca está andando: busca no Google, classificação, varredura ou leitura de páginas, síntese ou modelo de página. */
export function buscaEmAndamento(d: Pick<BuscaDetalhe, "progresso" | "paginas"> & { busca: Pick<BuscaDetalhe["busca"], "modeloStatus"> }): boolean {
  const p = d.progresso
  return p.buscando || p.classificando || p.lendo > 0 || p.gerandoSintese || d.busca.modeloStatus === "gerando" || d.paginas.some(estaVarrendo)
}

/** O modelo cita as páginas no texto como [3]. Na tela, a página tem o número que o Google deu (#4), o mesmo da lista: troca. */
export function comCitacoes(texto: string, paginas: { indice: number; posicao: number }[]): string {
  return texto
    .replace(/\[A(\d+)\]/g, (_, n: string) => `(${t("pesquisa.google.sintese.anuncioN", { n: Number(n) }).toLowerCase()})`)
    .replace(/\[(\d+)\]/g, (inteiro, n: string) => {
      const p = paginas.find((x) => x.indice === Number(n))
      return p ? `(#${p.posicao})` : inteiro
    })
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
