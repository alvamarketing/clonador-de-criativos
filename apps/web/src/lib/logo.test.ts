import { describe, expect, it } from "vitest"
import { dimensoesDoLogo } from "./logo"

describe("dimensoesDoLogo", () => {
  it("reduz sem distorcer e nunca amplia", () => {
    expect(dimensoesDoLogo(1024, 512)).toEqual({ largura: 256, altura: 128 })
    expect(dimensoesDoLogo(400, 1600)).toEqual({ largura: 64, altura: 256 })
    expect(dimensoesDoLogo(100, 80)).toEqual({ largura: 100, altura: 80 })
    expect(dimensoesDoLogo(256, 256)).toEqual({ largura: 256, altura: 256 })
  })

  it("nunca dá lado zero, mesmo numa faixa muito fina", () => {
    expect(dimensoesDoLogo(10000, 3)).toEqual({ largura: 256, altura: 1 })
  })
})
