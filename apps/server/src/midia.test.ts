import { existsSync, readFileSync } from "node:fs"
import { mkdtemp } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { baixarSeguro, ErroMidia, hostPermitido } from "./midia"

describe("hostPermitido", () => {
  it("aceita só https de domínios do Instagram e do Apify", () => {
    expect(hostPermitido("https://scontent-cdg4-3.cdninstagram.com/v/a.jpg")).toBe(true)
    expect(hostPermitido("https://instagram.fman4-2.fna.fbcdn.net/o1/v.mp4")).toBe(true)
    expect(hostPermitido("https://api.apifyusercontent.com/x")).toBe(true)
  })
  it("recusa o resto", () => {
    expect(hostPermitido("http://scontent.cdninstagram.com/a.jpg")).toBe(false)
    expect(hostPermitido("https://evil.com/cdninstagram.com")).toBe(false)
    expect(hostPermitido("https://cdninstagram.com.evil.com/a")).toBe(false)
    expect(hostPermitido("https://user:senha@scontent.cdninstagram.com/a")).toBe(false)
    expect(hostPermitido("file:///etc/passwd")).toBe(false)
    expect(hostPermitido("isto nao e endereco")).toBe(false)
  })
})

const resposta = (corpo: string, status = 200, cabecalhos: Record<string, string> = {}) =>
  new Response(corpo, { status, headers: cabecalhos })

describe("baixarSeguro", () => {
  const bom = "https://scontent.cdninstagram.com/v/a.jpg"

  it("grava o arquivo", async () => {
    const dir = await mkdtemp(join(tmpdir(), "clonador-"))
    const destino = join(dir, "sub", "a.jpg")
    const total = await baixarSeguro(bom, destino, 1000, async () => resposta("conteudo"))
    expect(total).toBe(8)
    expect(readFileSync(destino, "utf8")).toBe("conteudo")
  })

  it("segue redirecionamento dentro do Instagram", async () => {
    const dir = await mkdtemp(join(tmpdir(), "clonador-"))
    let chamadas = 0
    const buscar = async () =>
      ++chamadas === 1
        ? resposta("", 302, { location: "https://outro.fbcdn.net/b.jpg" })
        : resposta("ok")
    await baixarSeguro(bom, join(dir, "b.jpg"), 1000, buscar)
    expect(chamadas).toBe(2)
  })

  it("recusa redirecionamento para fora do Instagram", async () => {
    const dir = await mkdtemp(join(tmpdir(), "clonador-"))
    const buscar = async () => resposta("", 302, { location: "https://evil.com/x" })
    await expect(baixarSeguro(bom, join(dir, "c.jpg"), 1000, buscar)).rejects.toThrow(ErroMidia)
  })

  it("marca link expirado", async () => {
    const dir = await mkdtemp(join(tmpdir(), "clonador-"))
    const erro = await baixarSeguro(bom, join(dir, "d.jpg"), 1000, async () => resposta("", 403)).catch((e) => e)
    expect(erro).toBeInstanceOf(ErroMidia)
    expect(erro.expirou).toBe(true)
  })

  it("para e apaga o arquivo parcial quando passa do tamanho máximo", async () => {
    const dir = await mkdtemp(join(tmpdir(), "clonador-"))
    const destino = join(dir, "e.jpg")
    await expect(baixarSeguro(bom, destino, 5, async () => resposta("conteudo grande demais"))).rejects.toThrow()
    expect(existsSync(destino)).toBe(false)
  })
})
