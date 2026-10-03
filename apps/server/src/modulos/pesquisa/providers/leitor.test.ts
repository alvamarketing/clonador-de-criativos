import { mkdtemp, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, describe, expect, it, vi } from "vitest"
import { ErroTemporario } from "../../../queue"

vi.mock("../../../segredos", () => ({ obterSegredo: vi.fn(async () => "chave-de-teste") }))

const { gerarJson } = await import("../../../providers/openrouter")
const { lerImagens, lerVideo, MAX_BYTES_VIDEO } = await import("./leitor")

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4])
const PNG_B64 = Buffer.from([0x89, 0x50, 0x4e, 0x47, 9, 9, 9]).toString("base64")
const LEITURA = JSON.stringify({ resumo: "Post de oferta", textoNaTela: [{ t: "Lâmina 1", texto: "Compre agora" }] })

function responder(corpo: unknown, status = 200) {
  const fetchFalso = vi.fn(async () => new Response(JSON.stringify(corpo), { status, headers: { "Content-Type": "application/json" } }))
  vi.stubGlobal("fetch", fetchFalso)
  return fetchFalso
}

function corpoEnviado(f: ReturnType<typeof responder>) {
  return JSON.parse((f.mock.calls[0] as unknown as [string, { body: string }])[1].body)
}

afterEach(() => vi.unstubAllGlobals())

describe("leitura pelo OpenRouter", () => {
  it("manda as imagens como image_url e usa o custo que o OpenRouter informou", async () => {
    const pasta = await mkdtemp(join(tmpdir(), "clonador-"))
    const a = join(pasta, "a.jpg")
    await writeFile(a, JPEG)
    const f = responder({ choices: [{ message: { content: LEITURA } }], usage: { prompt_tokens: 1000, completion_tokens: 200, cost: 0.0123 } })
    const r = await lerImagens([a])
    expect(r.leitura.resumo).toBe("Post de oferta")
    expect(r.usd).toBe(0.0123)
    expect(r.lidas).toBe(1)
    const corpo = corpoEnviado(f)
    expect(corpo.model).toBe("google/gemini-3.5-flash-lite")
    expect(corpo.response_format).toEqual({ type: "json_object" })
    const partes = corpo.messages[0].content as { type: string; image_url?: { url: string } }[]
    expect(partes.find((p) => p.type === "image_url")?.image_url?.url).toMatch(/^data:image\/jpeg;base64,/)
    const [url, init] = f.mock.calls[0] as unknown as [string, { headers: Record<string, string> }]
    expect(url).toBe("https://openrouter.ai/api/v1/chat/completions")
    expect(init.headers.Authorization).toBe("Bearer chave-de-teste")
  })

  it("sem custo informado, estima pelo preço por token", async () => {
    responder({ choices: [{ message: { content: '{"resumo":"x"}' } }], usage: { prompt_tokens: 1_000_000, completion_tokens: 1_000_000 } })
    const r = await gerarJson("oi")
    expect(r.usd).toBeCloseTo(2.8, 6)
  })

  it("manda o vídeo como video_url em base64", async () => {
    const pasta = await mkdtemp(join(tmpdir(), "clonador-"))
    const v = join(pasta, "v.mp4")
    await writeFile(v, Buffer.from("video-de-mentira"))
    const f = responder({ choices: [{ message: { content: LEITURA } }], usage: { cost: 0.01 } })
    await lerVideo(v)
    const partes = corpoEnviado(f).messages[0].content as { type: string; video_url?: { url: string } }[]
    expect(partes[0]!.type).toBe("video_url")
    expect(partes[0]!.video_url?.url).toBe(`data:video/mp4;base64,${Buffer.from("video-de-mentira").toString("base64")}`)
  })

  it("recusa vídeo grande demais antes de enviar, dizendo o tamanho", async () => {
    const pasta = await mkdtemp(join(tmpdir(), "clonador-"))
    const v = join(pasta, "grande.mp4")
    await writeFile(v, Buffer.alloc(MAX_BYTES_VIDEO + 1))
    const f = responder({})
    await expect(lerVideo(v)).rejects.toThrow(/passa do limite de 14 MB/)
    expect(f).not.toHaveBeenCalled()
  })

  it("resposta que não é JSON vira erro temporário (tenta de novo)", async () => {
    const pasta = await mkdtemp(join(tmpdir(), "clonador-"))
    const a = join(pasta, "a.jpg")
    await writeFile(a, JPEG)
    responder({ choices: [{ message: { content: "desculpe, não consegui" } }], usage: {} })
    await expect(lerImagens([a])).rejects.toBeInstanceOf(ErroTemporario)
  })
})

