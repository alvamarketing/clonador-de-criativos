import { randomBytes } from "node:crypto"
import { describe, expect, it } from "vitest"
import { cifrar, decifrar } from "./crypto"

describe("cifrar e decifrar", () => {
  const chave = randomBytes(32)

  it("devolve o mesmo texto e não deixa o original à vista", () => {
    const original = "chave-de-teste-123"
    const guardado = cifrar(original, chave)
    expect(guardado).not.toContain(original)
    expect(guardado.startsWith("v1:")).toBe(true)
    expect(decifrar(guardado, chave)).toBe(original)
  })

  it("gera um resultado diferente a cada vez para o mesmo texto", () => {
    expect(cifrar("igual", chave)).not.toBe(cifrar("igual", chave))
  })

  it("recusa chave errada", () => {
    const guardado = cifrar("segredo", chave)
    expect(() => decifrar(guardado, randomBytes(32))).toThrow()
  })

  it("recusa conteúdo adulterado", () => {
    const partes = cifrar("segredo", chave).split(":")
    partes[3] = Buffer.from("outra coisa").toString("base64")
    expect(() => decifrar(partes.join(":"), chave)).toThrow()
  })
})
