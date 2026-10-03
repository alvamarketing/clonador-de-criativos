import { describe, expect, it } from "vitest"
import { calcularCusto } from "../../../providers/openrouter"
import { interpretarLeitura } from "./leitura"

describe("interpretarLeitura", () => {
  it("aceita JSON puro e preenche o que faltou com valores vazios", () => {
    const r = interpretarLeitura('{"resumo":"Um vídeo curto","fala":[{"t":"00:01","texto":"oi"}]}')
    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.leitura.resumo).toBe("Um vídeo curto")
      expect(r.leitura.fala).toHaveLength(1)
      expect(r.leitura.textoNaTela).toEqual([])
    }
  })

  it("aceita resposta dentro de cerca de código", () => {
    const r = interpretarLeitura('```json\n{"resumo":"ok"}\n```')
    expect(r.ok).toBe(true)
  })

  it("recusa texto que não é JSON", () => {
    expect(interpretarLeitura("desculpe, não consegui").ok).toBe(false)
  })

  it("recusa JSON fora do formato", () => {
    expect(interpretarLeitura('{"fala":"texto solto"}').ok).toBe(false)
  })
})

describe("calcularCusto", () => {
  it("calcula pelo preço por milhão de tokens", () => {
    // 1 milhão de entrada a US$ 0,30 + 1 milhão de saída a US$ 2,50
    expect(calcularCusto("google/gemini-3.5-flash-lite", 1_000_000, 1_000_000)).toBeCloseTo(2.8, 6)
  })

  it("recusa modelo sem preço cadastrado", () => {
    expect(() => calcularCusto("modelo-que-nao-existe", 1, 1)).toThrow()
  })
})

describe("tipoDaImagem", async () => {
  const { tipoDaImagem } = await import("../../../imagem")
  it("reconhece pelos primeiros bytes, não pelo nome", () => {
    expect(tipoDaImagem(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg")
    expect(tipoDaImagem(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).toBe("image/png")
    expect(tipoDaImagem(new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]))).toBe("image/webp")
  })
  it("recusa o que não é imagem", () => {
    expect(tipoDaImagem(new Uint8Array([0x3c, 0x68, 0x74, 0x6d, 0x6c]))).toBeNull()
    expect(tipoDaImagem(new Uint8Array([]))).toBeNull()
  })
})
