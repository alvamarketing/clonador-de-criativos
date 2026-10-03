import { chaveDeDestino, diasNoAr } from "./anuncios"
import type { DadosAnuncio, Formato } from "./db/schema"

/** O que a análise precisa saber de cada anúncio. */
export interface AnuncioParaAnalise {
  id: string
  formato: Formato
  dados: DadosAnuncio
  /** Confiança (0 a 1) de cada rótulo que o Jev deu. Vazio se ainda não foi classificado. */
  confiancas: number[]
}

/** Abaixo disso, comparar tempo no ar entre anúncios não diz nada: melhor não dar nota. */
export const MINIMO_PARA_NOTA_DE_ANUNCIO = 3

/**
 * Nota de 0 a 100 de um anúncio: 80 pontos de tempo no ar e 20 de clareza da leitura.
 * O tempo no ar é comparado com os outros anúncios do mesmo pedido (posição na fila, 0 a 1). Anúncio que roda há muito tempo
 * é o sinal público de resultado mais confiável, porque ninguém paga para manter no ar o que não vende. A Meta não mostra
 * curtidas nem gasto de anúncio comum, por isso a nota é só esta.
 */
export function notaDeAnuncio(dias: number | null, todos: (number | null)[], confiancas: number[]): number | null {
  const outros = todos.filter((d): d is number => d !== null)
  if (dias === null || outros.length < MINIMO_PARA_NOTA_DE_ANUNCIO) return null
  const menores = outros.filter((d) => d < dias).length
  const iguais = outros.filter((d) => d === dias).length - 1
  const posicao = (menores + 0.5 * iguais) / (outros.length - 1)
  const clareza = confiancas.length ? confiancas.reduce((a, b) => a + b, 0) / confiancas.length : 0.5
  return Math.round(Math.min(1, Math.max(0, posicao)) * 80 + clareza * 20)
}

export interface GrupoDestino {
  chave: string
  /** Um endereço completo do grupo, o do anúncio mais antigo. */
  destino: string
  dominio: string
  anuncios: number
  ativos: number
  maisAntigoDias: number | null
  anunciantes: string[]
}

/** Agrupa os anúncios pela página de destino. Anúncio sem destino conhecido fica de fora. */
export function agruparPorDestino(lista: AnuncioParaAnalise[], agora = new Date()): GrupoDestino[] {
  const grupos = new Map<string, GrupoDestino & { _dias: number }>()
  for (const a of lista) {
    const chave = chaveDeDestino(a.dados.destino)
    if (!chave || !a.dados.destino || !a.dados.dominio) continue
    const dias = diasNoAr(a.dados, agora)
    const g = grupos.get(chave) ?? {
      chave,
      destino: a.dados.destino,
      dominio: a.dados.dominio,
      anuncios: 0,
      ativos: 0,
      maisAntigoDias: null,
      anunciantes: [],
      _dias: -1,
    }
    g.anuncios += 1
    if (a.dados.ativo) g.ativos += 1
    if (dias !== null && dias > g._dias) {
      g._dias = dias
      g.maisAntigoDias = dias
      g.destino = a.dados.destino
    }
    const nome = a.dados.pageName
    if (nome && !g.anunciantes.includes(nome)) g.anunciantes.push(nome)
    grupos.set(chave, g)
  }
  return [...grupos.values()]
    .map(({ _dias, ...g }) => g)
    .sort((x, y) => y.anuncios - x.anuncios || (y.maisAntigoDias ?? -1) - (x.maisAntigoDias ?? -1))
}

export interface TextoRepetido {
  texto: string
  anuncios: number
  maisAntigoDias: number | null
}

const normaliza = (t: string) => t.toLowerCase().replace(/\s+/g, " ").trim()

/** Textos (ou títulos) que aparecem em mais de um anúncio, do mais usado para o menos. */
export function textosMaisUsados(
  lista: AnuncioParaAnalise[],
  campo: "titulo" | "texto",
  opcoes: { minimo?: number; max?: number; agora?: Date } = {},
): TextoRepetido[] {
  const { minimo = 2, max = 8, agora = new Date() } = opcoes
  const grupos = new Map<string, TextoRepetido>()
  for (const a of lista) {
    const bruto = a.dados[campo]
    if (bruto.length < 12) continue
    const chave = normaliza(bruto)
    const dias = diasNoAr(a.dados, agora)
    const g = grupos.get(chave) ?? { texto: bruto.slice(0, 280), anuncios: 0, maisAntigoDias: null }
    g.anuncios += 1
    if (dias !== null && (g.maisAntigoDias === null || dias > g.maisAntigoDias)) g.maisAntigoDias = dias
    grupos.set(chave, g)
  }
  return [...grupos.values()].filter((g) => g.anuncios >= minimo).sort((x, y) => y.anuncios - x.anuncios).slice(0, max)
}

export interface Anunciante {
  pageId: string
  nome: string
  anuncios: number
  ativos: number
}

export function anunciantesDoPedido(lista: AnuncioParaAnalise[]): Anunciante[] {
  const mapa = new Map<string, Anunciante>()
  for (const a of lista) {
    const g = mapa.get(a.dados.pageId) ?? { pageId: a.dados.pageId, nome: a.dados.pageName ?? a.dados.pageId, anuncios: 0, ativos: 0 }
    g.anuncios += 1
    if (a.dados.ativo) g.ativos += 1
    mapa.set(a.dados.pageId, g)
  }
  return [...mapa.values()].sort((x, y) => y.anuncios - x.anuncios)
}

export interface ResumoAnuncios {
  total: number
  ativos: number
  /** Quantos têm variações repetidas do mesmo criativo, e quantas variações há no total. */
  comVariacoes: number
  variacoesTotal: number
  porFormato: Record<Formato, number>
  porPlataforma: Record<string, number>
  mediaDiasNoAr: number | null
}

export function resumirAnuncios(lista: AnuncioParaAnalise[], agora = new Date()): ResumoAnuncios {
  const porFormato: Record<Formato, number> = { video: 0, imagem: 0, carrossel: 0 }
  const porPlataforma: Record<string, number> = {}
  let ativos = 0
  let comVariacoes = 0
  let variacoesTotal = 0
  const dias: number[] = []
  for (const a of lista) {
    porFormato[a.formato] += 1
    if (a.dados.ativo) ativos += 1
    if (a.dados.duplicados > 1) {
      comVariacoes += 1
      variacoesTotal += a.dados.duplicados
    }
    for (const p of a.dados.plataformas) porPlataforma[p] = (porPlataforma[p] ?? 0) + 1
    const d = diasNoAr(a.dados, agora)
    if (d !== null) dias.push(d)
  }
  return {
    total: lista.length,
    ativos,
    comVariacoes,
    variacoesTotal,
    porFormato,
    porPlataforma,
    mediaDiasNoAr: dias.length ? Math.round(dias.reduce((s, d) => s + d, 0) / dias.length) : null,
  }
}
