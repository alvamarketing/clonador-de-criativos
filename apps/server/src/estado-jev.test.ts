import { describe, expect, it } from "vitest"
import { laminasDe, montarEstadoJev } from "./estado-jev"
import type { Leitura } from "./providers/leitura"

const base: Leitura = {
  idioma: "pt",
  fala: [],
  textoNaTela: [],
  descricaoVisual: "Arte com fundo azul.",
  resumo: "",
  gancho: "Título grande na primeira lâmina",
  anatomia: [],
  cta: "",
  incerto: [],
}

describe("laminasDe", () => {
  it("agrupa o texto por lâmina e ordena", () => {
    const l = laminasDe({
      textoNaTela: [
        { t: "Lâmina 2", texto: "segundo" },
        { t: "Lâmina 1", texto: "primeiro" },
        { t: "Lâmina 2", texto: "continua" },
      ],
    })
    expect(l).toEqual([
      { n: 1, texto: "primeiro" },
      { n: 2, texto: "segundo continua" },
    ])
  })
  it("sem número, é a primeira", () => {
    expect(laminasDe({ textoNaTela: [{ t: "Imagem", texto: "oi" }] })).toEqual([{ n: 1, texto: "oi" }])
  })
  it("ignora texto vazio", () => {
    expect(laminasDe({ textoNaTela: [{ t: "Lâmina 1", texto: "   " }] })).toEqual([])
  })
})

describe("montarEstadoJev para carrossel e imagem", () => {
  it("carrossel vira uma lâmina por trecho, com a legenda e sem números de desempenho", () => {
    const r = montarEstadoJev({
      formato: "carrossel",
      legenda: "Legenda do post",
      duracaoSeg: null,
      leitura: {
        ...base,
        textoNaTela: [
          { t: "Lâmina 1", texto: "Erro número 1" },
          { t: "Lâmina 2", texto: "Como corrigir" },
        ],
      },
    })
    expect(r.fonte).toBe("texto")
    expect(r.trechos).toHaveLength(2)
    expect(r.trechos[1]).toMatchObject({ id: "s1", texto: "Como corrigir" })
    expect(r.abertura).toBe("Erro número 1")
    expect(r.estado.legenda_do_post).toBe("Legenda do post")
    expect(String(r.estado.roteiro_completo)).toContain("Lâmina 2: Como corrigir")
    const chaves = Object.keys(r.estado).join(" ")
    expect(chaves).not.toMatch(/curtidas|alcance|nota|comentarios/)
  })

  it("imagem única não tem trechos", () => {
    const r = montarEstadoJev({
      formato: "imagem",
      legenda: null,
      duracaoSeg: null,
      leitura: { ...base, textoNaTela: [{ t: "Imagem", texto: "Promoção hoje" }] },
    })
    expect(r.trechos).toEqual([])
    expect(r.abertura).toBe("Promoção hoje")
    expect(r.estado.legenda_do_post).toBe("")
  })

  it("sem texto, a abertura vem do gancho visual", () => {
    const r = montarEstadoJev({ formato: "imagem", legenda: "x", duracaoSeg: null, leitura: base })
    expect(r.abertura).toBe(base.gancho)
  })
})

describe("montarEstadoJev para vídeo", () => {
  it("com fala, usa o roteiro falado", () => {
    const r = montarEstadoJev({
      formato: "video",
      legenda: "legenda que o Jev não deve ver",
      duracaoSeg: 20,
      leitura: { ...base, fala: [{ t: "00:00", texto: "Você sabe por que o seu anúncio não converte hoje?" }] },
    })
    expect(r.fonte).toBe("fala")
    expect(r.trechos).toHaveLength(1)
    expect(JSON.stringify(r.estado)).not.toContain("legenda que o Jev")
  })

  it("sem fala aproveitável, usa a descrição das imagens", () => {
    const r = montarEstadoJev({
      formato: "video",
      legenda: null,
      duracaoSeg: 8,
      leitura: { ...base, textoNaTela: [{ t: "00:01", texto: "Antes e depois" }] },
    })
    expect(r.fonte).toBe("imagem")
    expect(r.trechos).toEqual([])
    expect(String(r.estado.roteiro_completo)).toContain("Antes e depois")
  })
})
