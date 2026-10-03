import { mediana } from "./nota"

/** Interações (curtidas e comentários) por seguidor, no dia em que os números foram coletados. Sem seguidores ou sem número nenhum, não há taxa. */
export function taxaDeEngajamento(curtidas: number | null, comentarios: number | null, seguidores: number | null): number | null {
  if (!seguidores || seguidores <= 0) return null
  if (curtidas === null && comentarios === null) return null
  return ((curtidas ?? 0) + (comentarios ?? 0)) / seguidores
}

export interface PublicacaoParaEstatistica {
  perfilId: string
  formato: "video" | "imagem" | "carrossel"
  curtidas: number | null
  comentarios: number | null
  seguidoresNaColeta: number | null
  nota: number | null
}

export interface EstatisticasDaConta {
  total: number
  videos: number
  imagens: number
  carrosseis: number
  notaMedia: number | null
  /** Mediana da taxa de engajamento das publicações que têm taxa. */
  taxaMediana: number | null
  /** O formato que mais engaja (mediana da taxa), entre os que têm pelo menos 2 publicações com taxa. */
  melhorFormato: "video" | "imagem" | "carrossel" | null
}

/** Agrupa as publicações por conta e tira as medidas de cada uma. */
export function estatisticasPorConta(pubs: PublicacaoParaEstatistica[]): Map<string, EstatisticasDaConta> {
  const porConta = new Map<string, PublicacaoParaEstatistica[]>()
  for (const p of pubs) porConta.set(p.perfilId, [...(porConta.get(p.perfilId) ?? []), p])
  const saida = new Map<string, EstatisticasDaConta>()
  for (const [id, lista] of porConta) {
    const taxas = lista.map((p) => taxaDeEngajamento(p.curtidas, p.comentarios, p.seguidoresNaColeta))
    const notas = lista.map((p) => p.nota).filter((n): n is number => n !== null)
    const porFormato = new Map<string, number[]>()
    lista.forEach((p, i) => {
      const t = taxas[i]
      if (t !== null && t !== undefined) porFormato.set(p.formato, [...(porFormato.get(p.formato) ?? []), t])
    })
    let melhor: EstatisticasDaConta["melhorFormato"] = null
    let melhorTaxa = -1
    for (const [formato, valores] of porFormato) {
      if (valores.length < 2) continue
      const m = mediana(valores)!
      if (m > melhorTaxa) {
        melhorTaxa = m
        melhor = formato as EstatisticasDaConta["melhorFormato"]
      }
    }
    saida.set(id, {
      total: lista.length,
      videos: lista.filter((p) => p.formato === "video").length,
      imagens: lista.filter((p) => p.formato === "imagem").length,
      carrosseis: lista.filter((p) => p.formato === "carrossel").length,
      notaMedia: notas.length ? notas.reduce((s, n) => s + n, 0) / notas.length : null,
      taxaMediana: mediana(taxas),
      melhorFormato: melhor,
    })
  }
  return saida
}
