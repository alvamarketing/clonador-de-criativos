import type { AnaliseGosto } from "./types"

/** Medidas e ordens dos blocos de barras da aba Meu gosto. Sem React: as barras são CSS puro e aqui ficam só as contas. */

/** As oito dimensões que o Jev responde, na ordem em que a tela as mostra. */
export const DIMENSOES = [
  "tema",
  "abertura",
  "mecanismo",
  "estrutura",
  "evidencia",
  "emocao",
  "especificidade",
  "cta",
] as const

/** Barra muito curta some: com valor maior que zero, a largura nunca fica abaixo disto (em %). */
const LARGURA_MINIMA = 3

/** Largura da barra, de 0 a 100, em relação ao maior valor do bloco. */
export function larguraDaBarra(n: number, maximo: number): number {
  if (n <= 0 || maximo <= 0) return 0
  return Math.max(LARGURA_MINIMA, Math.min(100, (n / maximo) * 100))
}

/** A fatia de um total, de 0 a 100, sem largura mínima: para barras que somam um todo (formatos, natureza), onde a largura é a parte exata. */
export const fatiaDaBarra = (n: number, total: number): number =>
  total > 0 ? Math.min(100, Math.max(0, (n / total) * 100)) : 0

export const maiorDe = (valores: readonly number[]): number =>
  Math.max(0, ...valores)

export const somaDe = (valores: readonly number[]): number =>
  valores.reduce((a, b) => a + b, 0)

/** As dimensões que têm valores, as do desenho primeiro e na ordem dele, depois as que o servidor trouxer a mais. */
export function dimensoesComDados(
  dimensoes: AnaliseGosto["dimensoes"]
): string[] {
  const conhecidas = DIMENSOES.filter((d) => (dimensoes[d]?.length ?? 0) > 0)
  const extras = Object.keys(dimensoes)
    .filter(
      (d) =>
        !(DIMENSOES as readonly string[]).includes(d) &&
        dimensoes[d]!.length > 0
    )
    .sort()
  return [...conhecidas, ...extras]
}

const ORDEM_DOS_FORMATOS = ["reel", "post", "story", "outro"] as const

/** Os formatos que aparecem nas interações, na ordem fixa e sem os que têm zero. */
export function formatosComDados(
  porFormato: AnaliseGosto["porFormato"]
): { formato: string; n: number }[] {
  return ORDEM_DOS_FORMATOS.map((formato) => ({
    formato,
    n: porFormato[formato] ?? 0,
  })).filter((f) => f.n > 0)
}

/** Os meses do mais antigo ao mais novo, para a leitura de baixo para cima fazer sentido como linha do tempo. */
export const mesesEmOrdem = (
  porMes: AnaliseGosto["porMes"]
): AnaliseGosto["porMes"] =>
  [...porMes].sort((a, b) => a.mes.localeCompare(b.mes))
