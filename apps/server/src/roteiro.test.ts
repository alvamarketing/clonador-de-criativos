import { describe, expect, it } from "vitest"
import { calcularNota, mediana } from "./nota"
import { abertura, montarTrechos, paraSegundos } from "./roteiro"

describe("paraSegundos", () => {
  it("converte marcas de tempo", () => {
    expect(paraSegundos("00:07")).toBe(7)
    expect(paraSegundos("1:05")).toBe(65)
    expect(paraSegundos("1:02:03")).toBe(3723)
  })
  it("recusa o que não é marca de tempo", () => {
    expect(paraSegundos("depois")).toBeNull()
  })
})

describe("montarTrechos", () => {
  const fala = Array.from({ length: 30 }, (_, i) => ({ t: `00:${String(i * 2).padStart(2, "0")}`, texto: `frase ${i}` }))
  it("junta falas vizinhas até o máximo de 20 trechos", () => {
    const t = montarTrechos(fala, 60)
    expect(t.length).toBeLessThanOrEqual(20)
    expect(t[0]!.id).toBe("s0")
    expect(t[0]!.fim).toBe(t[1]!.inicio)
  })
  it("devolve vazio quando não há fala", () => {
    expect(montarTrechos([], 30)).toEqual([])
    expect(montarTrechos([{ t: "00:01", texto: "  " }], 30)).toEqual([])
  })
  it("a abertura pega o que foi dito nos primeiros segundos", () => {
    expect(abertura(montarTrechos(fala, 60), 4)).toContain("frase 0")
  })
})

describe("nota", () => {
  const leitura = { especificidade: "sequencia", confiancas: [1, 1] }
  const bases = { alcance: 1000, interacoes: 100, curtidas: 90, comentarios: 10 }
  it("mediana ignora vazios", () => {
    expect(mediana([null, 4, 2, 6])).toBe(4)
    expect(mediana([null])).toBeNull()
  })
  it("não dá nota sem números de desempenho", () => {
    expect(calcularNota({ formato: "video", curtidas: null, comentarios: null, alcance: null }, bases, leitura)).toBeNull()
  })
  it("dá a nota máxima para quem passa 3 vezes a mediana de alcance e 2 vezes curtidas e comentários", () => {
    const n = calcularNota({ formato: "video", curtidas: 180, comentarios: 20, alcance: 3000 }, bases, leitura)
    expect(n).toBe(100)
  })
  it("fica abaixo do máximo quando o desempenho é mediano", () => {
    const n = calcularNota({ formato: "video", curtidas: 90, comentarios: 10, alcance: 1000 }, bases, leitura)
    expect(n).toBeGreaterThan(20)
    expect(n).toBeLessThan(70)
  })
})
