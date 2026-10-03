/**
 * Nota de 0 a 100 de uma publicação, comparada com as outras do mesmo formato no mesmo perfil.
 * 90 pontos vêm do desempenho (alcance ou interações, curtidas, comentários) e 10 da clareza da leitura.
 * Sem números de desempenho, não há nota.
 */
export interface Metricas {
  formato: "video" | "imagem" | "carrossel"
  curtidas: number | null
  comentarios: number | null
  alcance: number | null
}

export interface Bases {
  alcance: number | null
  interacoes: number | null
  curtidas: number | null
  comentarios: number | null
}

export const interacoes = (m: Pick<Metricas, "curtidas" | "comentarios">) =>
  m.curtidas === null && m.comentarios === null ? null : (m.curtidas ?? 0) + (m.comentarios ?? 0)

export function mediana(valores: (number | null)[]): number | null {
  const v = valores.filter((x): x is number => x !== null && Number.isFinite(x)).sort((a, b) => a - b)
  if (v.length === 0) return null
  return (v[Math.floor((v.length - 1) / 2)]! + v[Math.ceil((v.length - 1) / 2)]!) / 2
}

export function basesDoFormato(lista: Metricas[]): Bases {
  return {
    alcance: mediana(lista.map((m) => m.alcance)),
    interacoes: mediana(lista.map(interacoes)),
    curtidas: mediana(lista.map((m) => m.curtidas)),
    comentarios: mediana(lista.map((m) => m.comentarios)),
  }
}

const ESPECIFICIDADE: Record<string, number> = { nenhum: 0, principio: 0.3, acao: 0.7, sequencia: 1 }

const parte = (valor: number | null, mediana: number | null, fator: number) =>
  valor === null || !mediana ? 0 : Math.min(valor / (mediana * fator), 1)

export function calcularNota(
  m: Metricas,
  bases: Bases,
  leitura: { especificidade?: string; confiancas: number[] },
): number | null {
  const video = m.formato === "video"
  const base = video ? m.alcance : interacoes(m)
  const mediaBase = video ? bases.alcance : bases.interacoes
  if (base === null && m.curtidas === null && m.comentarios === null) return null
  const confianca = leitura.confiancas.length ? leitura.confiancas.reduce((a, b) => a + b, 0) / leitura.confiancas.length : 0.5
  const pontos =
    parte(base, mediaBase, 3) * 45 +
    parte(m.curtidas, bases.curtidas, 2) * 20 +
    parte(m.comentarios, bases.comentarios, 2) * 15 +
    (ESPECIFICIDADE[leitura.especificidade ?? ""] ?? 0) * 10 +
    confianca * 10
  return Math.round(pontos)
}
