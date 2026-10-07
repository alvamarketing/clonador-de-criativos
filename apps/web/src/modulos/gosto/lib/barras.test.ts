import { describe, expect, it } from "vitest"
import {
  DIMENSOES,
  dimensoesComDados,
  fatiaDaBarra,
  formatosComDados,
  larguraDaBarra,
  maiorDe,
  mesesEmOrdem,
  somaDe,
} from "./barras"

describe("as larguras das barras", () => {
  it("o maior valor ocupa a barra inteira e os outros ficam em proporção", () => {
    expect(larguraDaBarra(10, 10)).toBe(100)
    expect(larguraDaBarra(5, 10)).toBe(50)
  })

  it("valor pequeno mas maior que zero nunca some: a barra tem largura mínima", () => {
    expect(larguraDaBarra(1, 1000)).toBe(3)
  })

  it("zero ou base zero não desenha nada", () => {
    expect(larguraDaBarra(0, 10)).toBe(0)
    expect(larguraDaBarra(5, 0)).toBe(0)
  })

  it("a fatia de um todo é exata, sem largura mínima, e nunca passa de 100", () => {
    expect(fatiaDaBarra(1, 1000)).toBeCloseTo(0.1, 6)
    expect(fatiaDaBarra(50, 200)).toBe(25)
    expect(fatiaDaBarra(300, 200)).toBe(100)
    expect(fatiaDaBarra(5, 0)).toBe(0)
  })

  it("maior e soma", () => {
    expect(maiorDe([3, 9, 4])).toBe(9)
    expect(maiorDe([])).toBe(0)
    expect(somaDe([3, 9, 4])).toBe(16)
    expect(somaDe([])).toBe(0)
  })
})

describe("as dimensões", () => {
  it("são as oito do Jev, na ordem do desenho", () => {
    expect(DIMENSOES).toEqual([
      "tema",
      "abertura",
      "mecanismo",
      "estrutura",
      "evidencia",
      "emocao",
      "especificidade",
      "cta",
    ])
  })

  it("só entram as que têm valores, as do desenho primeiro e as extras no fim, em ordem alfabética", () => {
    const valores = [{ valor: "x", n: 1 }]
    expect(
      dimensoesComDados({
        zeta: valores,
        cta: valores,
        emocao: [],
        tema: valores,
        alfa: valores,
      })
    ).toEqual(["tema", "cta", "alfa", "zeta"])
    expect(dimensoesComDados({})).toEqual([])
  })
})

describe("formatos e meses", () => {
  it("os formatos saem na ordem fixa e sem os que têm zero", () => {
    expect(
      formatosComDados({ reel: 60, post: 0, story: 30, outro: 10 })
    ).toEqual([
      { formato: "reel", n: 60 },
      { formato: "story", n: 30 },
      { formato: "outro", n: 10 },
    ])
  })

  it("os meses saem do mais antigo ao mais novo, sem mexer na lista original", () => {
    const meses = [
      { mes: "2026-09", curtidas: 1, salvos: 0 },
      { mes: "2025-12", curtidas: 2, salvos: 1 },
      { mes: "2026-01", curtidas: 3, salvos: 2 },
    ]
    expect(mesesEmOrdem(meses).map((m) => m.mes)).toEqual([
      "2025-12",
      "2026-01",
      "2026-09",
    ])
    expect(meses[0]!.mes).toBe("2026-09")
  })
})
