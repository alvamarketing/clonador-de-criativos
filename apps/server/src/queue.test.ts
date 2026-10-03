import { describe, expect, it } from "vitest"
import { ErroTemporario, recuoSeg } from "./queue"

describe("recuoSeg", () => {
  it("dobra a espera a cada tentativa e para em 10 minutos", () => {
    expect([1, 2, 3, 4].map(recuoSeg)).toEqual([15, 30, 60, 120])
    expect(recuoSeg(10)).toBe(600)
  })
})

describe("ErroTemporario", () => {
  it("por padrão conta tentativa", () => {
    expect(new ErroTemporario("x").contaTentativa).toBe(true)
  })
})
