import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { compararVersoes, versaoDoNucleo } from "../../versao"
import { interpretarManifesto } from "./arquivos"

describe("versão mínima do núcleo", () => {
  it("compara versões pela ordem dos números, não do texto", () => {
    expect(compararVersoes("1.3.0", "1.2.9")).toBeGreaterThan(0)
    expect(compararVersoes("1.10.0", "1.9.0")).toBeGreaterThan(0)
    expect(compararVersoes("1.2.0", "1.2.0")).toBe(0)
    expect(compararVersoes("1.2.9", "1.3.0")).toBeLessThan(0)
  })

  it("a versão do núcleo é a do package.json da pasta; pasta sem ele ou com versão torta dá nulo", () => {
    const pasta = mkdtempSync(join(tmpdir(), "clonador-versao-"))
    try {
      expect(versaoDoNucleo(pasta)).toBeNull()
      writeFileSync(join(pasta, "package.json"), JSON.stringify({ version: "1.3.0" }))
      expect(versaoDoNucleo(pasta)).toBe("1.3.0")
      writeFileSync(join(pasta, "package.json"), JSON.stringify({ version: "beta" }))
      expect(versaoDoNucleo(pasta)).toBeNull()
    } finally {
      rmSync(pasta, { recursive: true, force: true })
    }
  })

  it("o manifesto aceita nucleoMinimo no formato 1.2.3 e recusa outro", () => {
    const base = { id: "x", nome: "X", versao: "1.0.0" }
    expect(interpretarManifesto(JSON.stringify({ ...base, nucleoMinimo: "1.3.0" }), "x").nucleoMinimo).toBe("1.3.0")
    expect(interpretarManifesto(JSON.stringify(base), "x").nucleoMinimo).toBeUndefined()
    expect(() => interpretarManifesto(JSON.stringify({ ...base, nucleoMinimo: "1.3" }), "x")).toThrow(/1\.2\.3/)
  })
})
