/** Trechos do roteiro de um vídeo, a partir da transcrição com marcas de tempo que o modelo devolve. */
export interface Trecho {
  id: string
  inicio: number
  fim: number
  texto: string
}

/** "01:23" ou "1:23:05" em segundos. Devolve null se não for uma marca de tempo. */
export function paraSegundos(marca: string): number | null {
  const m = marca.trim().match(/^(?:(\d+):)?(\d{1,2}):(\d{2})(?:[.,]\d+)?$/)
  if (!m) return null
  return Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3])
}

export const contarPalavras = (texto: string) => texto.split(/\s+/).filter(Boolean).length

/** No máximo `maximo` trechos, juntando falas vizinhas. Lista vazia quando não há fala. */
export function montarTrechos(fala: { t: string; texto: string }[], duracaoSeg: number | null, maximo = 20): Trecho[] {
  const itens = fala
    .map((f, i) => ({ inicio: paraSegundos(f.t) ?? i * 3, texto: f.texto.trim() }))
    .filter((f) => f.texto)
    .sort((a, b) => a.inicio - b.inicio)
  if (itens.length === 0) return []
  const passo = Math.max(1, Math.ceil(itens.length / maximo))
  const grupos: (typeof itens)[] = []
  for (let i = 0; i < itens.length; i += passo) grupos.push(itens.slice(i, i + passo))
  return grupos.map((g, i) => {
    const proximo = grupos[i + 1]?.[0]?.inicio
    const inicio = g[0]!.inicio
    return {
      id: `s${i}`,
      inicio,
      fim: proximo ?? Math.max(inicio + 3, duracaoSeg ?? 0),
      texto: g.map((x) => x.texto).join(" "),
    }
  })
}

/** O que se diz nos primeiros segundos (ou nos dois primeiros trechos, se não houver tempo). */
export function abertura(trechos: Trecho[], ateSeg = 8): string {
  const cedo = trechos.filter((t) => t.inicio < ateSeg).map((t) => t.texto)
  return (cedo.length ? cedo : trechos.slice(0, 2).map((t) => t.texto)).join(" ")
}
