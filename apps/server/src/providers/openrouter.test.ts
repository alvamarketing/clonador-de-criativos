import { mkdtemp, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, describe, expect, it, vi } from "vitest"
import { ErroTemporario } from "../queue"

vi.mock("../segredos", () => ({ obterSegredo: vi.fn(async () => "chave-de-teste") }))

const { gerarImagem, gerarJson, gerarJsonComImagens } = await import("./openrouter")
const { config } = await import("../config")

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

describe("erros do OpenRouter", () => {
  it("402 diz que faltam créditos", async () => {
    responder({ error: { code: 402, message: "Insufficient credits" } }, 402)
    await expect(gerarJson("oi")).rejects.toThrow(/sem créditos/)
  })
  it("401 diz que a chave foi recusada", async () => {
    responder({ error: { code: 401, message: "No auth" } }, 401)
    await expect(gerarJson("oi")).rejects.toThrow(/não aceitou a chave/)
  })
  it("429 e 503 pedem nova tentativa depois", async () => {
    responder({ error: { code: 429, message: "slow down" } }, 429)
    await expect(gerarJson("oi")).rejects.toBeInstanceOf(ErroTemporario)
    responder({ error: { code: 503, message: "down" } }, 503)
    await expect(gerarJson("oi")).rejects.toBeInstanceOf(ErroTemporario)
  })
  it("erro do provedor dentro de uma resposta 200 também é tratado", async () => {
    responder({ error: { code: 502, message: "upstream" } })
    await expect(gerarJson("oi")).rejects.toBeInstanceOf(ErroTemporario)
    responder({ error: { code: 400, message: "conteúdo recusado" } })
    await expect(gerarJson("oi")).rejects.toThrow(/recusou o pedido: conteúdo recusado/)
  })
  it("falha de rede vira erro temporário, sem vazar detalhe", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("fetch failed") }))
    await expect(gerarJson("oi")).rejects.toBeInstanceOf(ErroTemporario)
  })
})

describe("geração de imagem pelo OpenRouter", () => {
  it("pede imagem e proporção e lê a imagem que volta em base64", async () => {
    const f = responder({
      choices: [{ finish_reason: "stop", message: { content: "", images: [{ image_url: { url: `data:image/png;base64,${PNG_B64}` } }] } }],
      usage: { prompt_tokens: 1500, cost: 0.0702 },
    })
    const r = await gerarImagem({ modelo: "google/gemini-3.1-flash-image", conteudo: [{ type: "text", text: "faça" }], proporcao: "4:5" })
    expect(r.mime).toBe("image/png")
    expect(r.bytes.equals(Buffer.from(PNG_B64, "base64"))).toBe(true)
    expect(r.usd).toBe(0.0702)
    expect(r.tokensEntrada).toBe(1500)
    const corpo = corpoEnviado(f)
    expect(corpo.modalities).toEqual(["image", "text"])
    expect(corpo.image_config).toEqual({ aspect_ratio: "4:5" })
  })

  it("sem imagem na resposta, explica o que o modelo disse", async () => {
    responder({ choices: [{ finish_reason: "content_filter", message: { content: "Não posso criar isso." } }], usage: {} })
    await expect(gerarImagem({ modelo: "m", conteudo: [], proporcao: "1:1" })).rejects.toThrow(/não devolveu imagem \(content_filter\)\. Ele respondeu: Não posso criar isso\./)
  })

  it("não aceita endereço de imagem que não seja data URL", async () => {
    responder({ choices: [{ message: { images: [{ image_url: { url: "https://qualquer.com/a.png" } }] } }], usage: {} })
    await expect(gerarImagem({ modelo: "m", conteudo: [], proporcao: "1:1" })).rejects.toThrow(/não devolveu imagem/)
  })
})

describe("leitura de texto com imagens pelo OpenRouter", () => {
  const IMAGEM = { mime: "image/jpeg", base64: JPEG.toString("base64") }
  const BOA = { choices: [{ finish_reason: "stop", message: { content: '{"resumo":"ok"}' } }], usage: { prompt_tokens: 4200, completion_tokens: 900, cost: 0.0041 } }

  it("manda as imagens (data URL) antes do texto, ao MESMO modelo de leitura e no mesmo molde de gerarJson", async () => {
    const f = responder(BOA)
    const r = await gerarJsonComImagens("descreva a página", [IMAGEM, { mime: "image/png", base64: PNG_B64 }])
    const corpo = corpoEnviado(f)
    expect(corpo.model).toBe(config.openrouter.modeloLeitura)
    expect(corpo.response_format).toEqual({ type: "json_object" })
    expect(corpo.reasoning).toEqual({ effort: "low" })
    expect(corpo.messages).toEqual([
      {
        role: "user",
        content: [
          { type: "image_url", image_url: { url: `data:image/jpeg;base64,${JPEG.toString("base64")}` } },
          { type: "image_url", image_url: { url: `data:image/png;base64,${PNG_B64}` } },
          { type: "text", text: "descreva a página" },
        ],
      },
    ])
    // o resto do pedido é igual ao de gerarJson (só o conteúdo muda)
    const g = responder(BOA)
    await gerarJson("descreva a página")
    const { messages: _a, ...restoComImagem } = corpo
    const { messages: _b, ...restoSoTexto } = corpoEnviado(g)
    expect(restoComImagem).toEqual(restoSoTexto)
    expect(r).toEqual({ texto: '{"resumo":"ok"}', modelo: config.openrouter.modeloLeitura, tokensEntrada: 4200, tokensSaida: 900, usd: 0.0041 })
  })

  it("usa o custo que o OpenRouter informa, e estima pelo preço do modelo quando a resposta não traz", async () => {
    responder({ ...BOA, usage: { prompt_tokens: 1_000_000, completion_tokens: 0 } })
    const r = await gerarJsonComImagens("x", [IMAGEM])
    // gemini-3.5-flash-lite: US$ 0,30 por milhão de tokens de entrada
    expect(r.usd).toBeCloseTo(0.3, 6)
  })

  it("sem imagens, é o mesmo pedido de só texto", async () => {
    const f = responder(BOA)
    await gerarJsonComImagens("só texto", [])
    expect(corpoEnviado(f).messages[0].content).toEqual([{ type: "text", text: "só texto" }])
  })

  it("os erros são os mesmos de gerarJson: 402, 401, temporários, erro dentro do 200 e rede", async () => {
    responder({ error: { code: 402, message: "Insufficient credits" } }, 402)
    await expect(gerarJsonComImagens("oi", [IMAGEM])).rejects.toThrow(/sem créditos/)
    responder({ error: { code: 401, message: "No auth" } }, 401)
    await expect(gerarJsonComImagens("oi", [IMAGEM])).rejects.toThrow(/não aceitou a chave/)
    responder({ error: { code: 429, message: "slow down" } }, 429)
    await expect(gerarJsonComImagens("oi", [IMAGEM])).rejects.toBeInstanceOf(ErroTemporario)
    responder({ error: { code: 502, message: "upstream" } })
    await expect(gerarJsonComImagens("oi", [IMAGEM])).rejects.toBeInstanceOf(ErroTemporario)
    responder({ error: { code: 400, message: "imagem recusada" } })
    await expect(gerarJsonComImagens("oi", [IMAGEM])).rejects.toThrow(/recusou o pedido: imagem recusada/)
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("fetch failed") }))
    await expect(gerarJsonComImagens("oi", [IMAGEM])).rejects.toBeInstanceOf(ErroTemporario)
  })
})
