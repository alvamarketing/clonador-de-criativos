import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { ErroTemporario } from "../queue"

const obterSegredo = vi.hoisted(() => vi.fn<(provedor: string) => Promise<string | null>>())
vi.mock("../segredos", () => ({ obterSegredo }))

const { baixarArquivoDoApify } = await import("./apify")

const ARQUIVO = "https://api.apify.com/v2/key-value-stores/abc123/records/SCREENSHOT-xyz"
const MB = 1024 * 1024
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4])

/** Uma resposta cujo corpo chega em partes (como o de um download de verdade). */
const emPartes = (partes: Uint8Array[], status = 200, cabecalhos: Record<string, string> = {}) =>
  new Response(
    new ReadableStream<Uint8Array>({
      start(c) {
        for (const p of partes) c.enqueue(p)
        c.close()
      },
    }),
    { status, headers: cabecalhos },
  )

/**
 * Um corpo enorme: cada leitura devolve 1 MB. Conta quantas partes foram lidas e se a leitura foi cancelada. Acaba depois de 40 MB,
 * para que uma implementação sem limite falhe o teste em vez de ler (e guardar na memória) sem parar.
 */
function corpoSemFim() {
  const estado = { lidas: 0, cancelado: false }
  const corpo = new ReadableStream<Uint8Array>({
    pull(c) {
      estado.lidas += 1
      c.enqueue(new Uint8Array(MB))
      if (estado.lidas >= 40) c.close()
    },
    cancel() {
      estado.cancelado = true
    },
  })
  return { corpo, estado }
}

/** O erro que o download dá, ou um erro descritivo se ele não recusou: assim, um download sem limite falha o teste sem imprimir 40 MB de bytes. */
const erroDoDownload = (endereco = ARQUIVO) => baixarArquivoDoApify(endereco).then((bytes) => new Error(`baixou ${bytes.length} bytes sem recusar`), (e: unknown) => e as Error)

const fetchFalso = (...respostas: (Response | Error)[]) => {
  const f = vi.fn(async (..._args: unknown[]) => {
    const r = respostas.shift()
    if (r instanceof Error) throw r
    return r ?? new Response("sobrou", { status: 500 })
  })
  vi.stubGlobal("fetch", f)
  return f
}

beforeEach(() => obterSegredo.mockReset().mockResolvedValue("token-apify-de-teste"))
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe("baixarArquivoDoApify: baixa só do Apify, com a chave no cabeçalho", () => {
  it("baixa o arquivo com o token no cabeçalho, sem seguir redirecionamento sozinho", async () => {
    const f = fetchFalso(emPartes([JPEG.subarray(0, 4), JPEG.subarray(4)]))
    const bytes = await baixarArquivoDoApify(ARQUIVO)
    expect(Buffer.isBuffer(bytes)).toBe(true)
    expect(bytes.equals(JPEG)).toBe(true)
    expect(obterSegredo).toHaveBeenCalledWith("apify")
    expect(f).toHaveBeenCalledTimes(1)
    const [endereco, init] = f.mock.calls[0] as [string, RequestInit]
    expect(endereco).toBe(ARQUIVO)
    expect(init.headers).toEqual({ Authorization: "Bearer token-apify-de-teste" })
    expect(init.redirect).toBe("manual")
  })

  it("recusa qualquer endereço que não seja https://api.apify.com/ ANTES de qualquer chamada: nem a chave é lida", async () => {
    const f = fetchFalso(emPartes([JPEG]))
    const recusados = [
      "http://api.apify.com/v2/key-value-stores/a/records/b",
      "https://evil.com/v2/key-value-stores/a/records/b",
      "https://api.apify.com.evil.com/v2/x",
      "https://evil.com/https://api.apify.com/v2/x",
      "https://api.apify.com@evil.com/v2/x",
      "https://usuario:senha@api.apify.com/v2/x",
      "https://api.apify.com:8443/v2/x",
      "https://apify.com/x",
      "https://api.apifyusercontent.com/x",
      "https://localhost/x",
      "https://169.254.169.254/latest/meta-data",
      "file:///etc/passwd",
      "ftp://api.apify.com/x",
      "api.apify.com/v2/x",
      "//api.apify.com/v2/x",
      "isto nao e endereco",
      "",
    ]
    for (const endereco of recusados) {
      await expect(baixarArquivoDoApify(endereco), endereco).rejects.toThrow(/não é do Apify/)
    }
    expect(f).not.toHaveBeenCalled()
    expect(obterSegredo).not.toHaveBeenCalled()
  })

  it("aceita o endereço do Apify escrito com maiúsculas e com a porta padrão, e chama o endereço já interpretado", async () => {
    const f = fetchFalso(emPartes([JPEG]), emPartes([JPEG]))
    await baixarArquivoDoApify("https://API.Apify.com/v2/x")
    await baixarArquivoDoApify("https://api.apify.com:443/v2/y")
    expect(f.mock.calls.map((c) => c[0])).toEqual(["https://api.apify.com/v2/x", "https://api.apify.com/v2/y"])
  })

  it("sem a chave do Apify, avisa e não chama a rede", async () => {
    obterSegredo.mockResolvedValue(null)
    const f = fetchFalso(emPartes([JPEG]))
    await expect(baixarArquivoDoApify(ARQUIVO)).rejects.toThrow(/chave do Apify não está configurada/)
    expect(f).not.toHaveBeenCalled()
  })
})

describe("baixarArquivoDoApify: limite de tamanho", () => {
  it("passou de 8 MB, para de ler e desiste (sem ler o resto do corpo)", async () => {
    const { corpo, estado } = corpoSemFim()
    fetchFalso(new Response(corpo))
    expect((await erroDoDownload()).message).toMatch(/passa de 8 MB/)
    expect(estado.cancelado).toBe(true)
    // 8 partes de 1 MB cabem; a 9ª estoura. Uma ou duas a mais podem já ter sido puxadas à frente, mas nunca o corpo todo.
    expect(estado.lidas).toBeLessThanOrEqual(11)
  })

  it("exatamente 8 MB ainda passa", async () => {
    fetchFalso(emPartes([new Uint8Array(4 * MB), new Uint8Array(4 * MB)]))
    expect((await baixarArquivoDoApify(ARQUIVO)).length).toBe(8 * MB)
    // e um byte a mais já não passa
    fetchFalso(emPartes([new Uint8Array(4 * MB), new Uint8Array(4 * MB + 1)]))
    expect((await erroDoDownload()).message).toMatch(/passa de 8 MB/)
  })

  it("quando o cabeçalho já diz que passa de 8 MB, nem começa a ler", async () => {
    const { corpo, estado } = corpoSemFim()
    fetchFalso(new Response(corpo, { headers: { "Content-Length": String(9 * MB) } }))
    expect((await erroDoDownload()).message).toMatch(/passa de 8 MB/)
    expect(estado.cancelado).toBe(true)
    expect(estado.lidas).toBeLessThanOrEqual(2)
  })

  it("o cabeçalho que mente (diz pouco e manda muito) não adianta: o que vale é o que chega", async () => {
    const { corpo, estado } = corpoSemFim()
    fetchFalso(new Response(corpo, { headers: { "Content-Length": "100" } }))
    expect((await erroDoDownload()).message).toMatch(/passa de 8 MB/)
    expect(estado.cancelado).toBe(true)
  })
})

describe("baixarArquivoDoApify: 60 segundos", () => {
  it("pede um limite de 60 segundos e, estourando antes da resposta, vira erro temporário", async () => {
    const controle = new AbortController()
    const espiao = vi.spyOn(AbortSignal, "timeout").mockReturnValue(controle.signal)
    const f = vi.fn(
      (_endereco: unknown, init: RequestInit) =>
        new Promise<Response>((_, rejeita) => init.signal!.addEventListener("abort", () => rejeita(new DOMException("demorou", "TimeoutError")))),
    )
    vi.stubGlobal("fetch", f)
    const pedido = baixarArquivoDoApify(ARQUIVO)
    await vi.waitFor(() => expect(f).toHaveBeenCalled())
    controle.abort()
    await expect(pedido).rejects.toBeInstanceOf(ErroTemporario)
    expect(espiao).toHaveBeenCalledWith(60_000)
  })

  it("o mesmo limite vale durante a leitura do corpo", async () => {
    const controle = new AbortController()
    vi.spyOn(AbortSignal, "timeout").mockReturnValue(controle.signal)
    const f = vi.fn(async (_endereco: unknown, init: RequestInit) => {
      const corpo = new ReadableStream<Uint8Array>({
        start(c) {
          c.enqueue(JPEG)
          init.signal!.addEventListener("abort", () => c.error(new DOMException("demorou", "TimeoutError")))
        },
      })
      return new Response(corpo)
    })
    vi.stubGlobal("fetch", f)
    const pedido = baixarArquivoDoApify(ARQUIVO)
    await vi.waitFor(() => expect(f).toHaveBeenCalled())
    controle.abort()
    await expect(pedido).rejects.toBeInstanceOf(ErroTemporario)
  })
})

describe("baixarArquivoDoApify: redirecionamento", () => {
  it("segue um redirecionamento para o próprio Apify, mandando a chave de novo", async () => {
    const f = fetchFalso(new Response(null, { status: 302, headers: { Location: "/v2/key-value-stores/abc123/records/OUTRO" } }), emPartes([JPEG]))
    expect((await baixarArquivoDoApify(ARQUIVO)).equals(JPEG)).toBe(true)
    expect(f).toHaveBeenCalledTimes(2)
    const [segundo, init] = f.mock.calls[1] as [string, RequestInit]
    expect(segundo).toBe("https://api.apify.com/v2/key-value-stores/abc123/records/OUTRO")
    expect(init.headers).toEqual({ Authorization: "Bearer token-apify-de-teste" })
  })

  it("redirecionamento para outro endereço é recusado e a chave não vai para lá", async () => {
    for (const destino of ["https://evil.com/x", "http://api.apify.com/x", "https://api.apify.com.evil.com/x", "https://usuario@api.apify.com/x"]) {
      const f = fetchFalso(new Response(null, { status: 302, headers: { Location: destino } }), emPartes([JPEG]))
      await expect(baixarArquivoDoApify(ARQUIVO), destino).rejects.toThrow(/não é do Apify/)
      expect(f, destino).toHaveBeenCalledTimes(1)
    }
  })

  it("redirecionamento sem destino, ou em laço, é recusado", async () => {
    const volta = () => new Response(null, { status: 302, headers: { Location: ARQUIVO } })
    fetchFalso(new Response(null, { status: 302 }))
    await expect(baixarArquivoDoApify(ARQUIVO)).rejects.toThrow(/não é do Apify/)
    const f = fetchFalso(volta(), volta(), volta(), volta(), volta())
    await expect(baixarArquivoDoApify(ARQUIVO)).rejects.toThrow(/não é do Apify/)
    expect(f).toHaveBeenCalledTimes(4)
  })
})

describe("baixarArquivoDoApify: erros traduzidos como os de `chamar`", () => {
  it("401 e 403 dizem que o Apify recusou a chave", async () => {
    for (const status of [401, 403]) {
      fetchFalso(new Response("{}", { status }))
      await expect(baixarArquivoDoApify(ARQUIVO)).rejects.toThrow(/Apify recusou a chave/)
    }
  })

  it("402 diz que a conta ficou sem crédito", async () => {
    fetchFalso(new Response("{}", { status: 402 }))
    await expect(baixarArquivoDoApify(ARQUIVO)).rejects.toThrow(/sem crédito/)
  })

  it("429 e 5xx pedem nova tentativa depois", async () => {
    for (const status of [429, 500, 503]) {
      fetchFalso(new Response("{}", { status }))
      await expect(baixarArquivoDoApify(ARQUIVO), String(status)).rejects.toBeInstanceOf(ErroTemporario)
    }
  })

  it("outro erro HTTP traz o status e o começo da resposta", async () => {
    fetchFalso(new Response("registro não existe", { status: 404 }))
    await expect(baixarArquivoDoApify(ARQUIVO)).rejects.toThrow(/Apify respondeu HTTP 404: registro não existe/)
  })

  it("falha de rede vira erro temporário, sem vazar detalhe", async () => {
    fetchFalso(new TypeError("fetch failed: ECONNRESET 10.0.0.1"))
    const erro = await baixarArquivoDoApify(ARQUIVO).catch((e: unknown) => e)
    expect(erro).toBeInstanceOf(ErroTemporario)
    expect((erro as Error).message).not.toContain("ECONNRESET")
  })
})
