import { describe, expect, it } from "vitest"
import { estatisticasPorConta, taxaDeEngajamento } from "./engajamento"

describe("taxa de engajamento", () => {
  it("é (curtidas + comentários) dividido pelos seguidores da coleta", () => {
    expect(taxaDeEngajamento(90, 10, 1000)).toBeCloseTo(0.1, 6)
    expect(taxaDeEngajamento(null, 20, 1000)).toBeCloseTo(0.02, 6)
    expect(taxaDeEngajamento(50, null, 2000)).toBeCloseTo(0.025, 6)
  })
  it("sem seguidores ou sem número nenhum, não há taxa (nunca zero inventado)", () => {
    expect(taxaDeEngajamento(10, 1, null)).toBeNull()
    expect(taxaDeEngajamento(10, 1, 0)).toBeNull()
    expect(taxaDeEngajamento(null, null, 1000)).toBeNull()
    expect(taxaDeEngajamento(0, 0, 1000)).toBe(0)
  })
})

describe("estatísticas por conta", () => {
  const pub = (perfilId: string, formato: "video" | "imagem" | "carrossel", curtidas: number | null, comentarios: number | null, seg: number | null, nota: number | null = null) => ({
    perfilId,
    formato,
    curtidas,
    comentarios,
    seguidoresNaColeta: seg,
    nota,
  })

  it("a taxa do perfil é a mediana das publicações, e o melhor formato precisa de 2 publicações com taxa", () => {
    const e = estatisticasPorConta([
      pub("a", "video", 100, 0, 1000, 80),
      pub("a", "video", 300, 0, 1000, 60),
      pub("a", "imagem", 10, 0, 1000, 40),
      pub("a", "imagem", 20, 0, 1000),
      pub("a", "carrossel", 900, 0, 1000),
      pub("b", "video", null, null, 500),
    ])
    const a = e.get("a")!
    expect(a).toMatchObject({ total: 5, videos: 2, imagens: 2, carrosseis: 1, notaMedia: 60 })
    // taxas: 0.1, 0.3, 0.01, 0.02, 0.9 -> mediana 0.1
    expect(a.taxaMediana).toBeCloseTo(0.1, 6)
    // carrossel tem a maior taxa, mas só 1 publicação: o vídeo (mediana 0.2) vence
    expect(a.melhorFormato).toBe("video")
    expect(e.get("b")).toMatchObject({ total: 1, taxaMediana: null, melhorFormato: null, notaMedia: null })
  })
})
