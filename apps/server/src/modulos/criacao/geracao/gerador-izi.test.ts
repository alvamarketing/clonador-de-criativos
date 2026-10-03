import { describe, expect, it } from "vitest"
import { ClienteIzi, enderecoPermitido, ErroIzi, estadoDaExecucao, idDaExecucao } from "../../../providers/izi"
import { ErroTemporario } from "../../../queue"
import { executarIzi } from "./gerador-izi"
import type { EntradaGeracao } from "./geradores"

const UUID = "aa0e91a7-fb15-4e28-b83f-f22b5e44e5de"
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4])

describe("leitura das respostas do izi", () => {
  it("acha o identificador da execução", () => {
    expect(idDaExecucao({ id: UUID })).toBe(UUID)
    expect(idDaExecucao({ run_id: UUID, outro: 1 })).toBe(UUID)
    expect(idDaExecucao({ dentro: { qualquer: `execução ${UUID} criada` } })).toBe(UUID)
    expect(idDaExecucao({ erro: "nada" })).toBeNull()
  })

  it("entende os estados e acha a imagem de saída e os créditos", () => {
    const r = estadoDaExecucao({ id: UUID, status: "succeeded", output: { outputs: ["https://cdn.exemplo.com/a.jpeg"] }, charged_credits: 5 })
    expect(r.estado).toBe("pronto")
    expect(r.saidas).toEqual(["https://cdn.exemplo.com/a.jpeg"])
    expect(r.creditos).toBe(5)
    expect(estadoDaExecucao({ status: "running" }).estado).toBe("andando")
    expect(estadoDaExecucao({ status: "queued" }).estado).toBe("pendente")
    expect(estadoDaExecucao({ status: "failed", error: "sem saldo" })).toMatchObject({ estado: "falhou", erro: "sem saldo" })
    expect(estadoDaExecucao({ status: "needs_approval" }).estado).toBe("aguardando_aprovacao")
  })

  it("não toma por saída um endereço que não está num campo de saídas", () => {
    expect(estadoDaExecucao({ status: "succeeded", links: ["https://x.com/a.png"] }).saidas).toEqual([])
  })

  it("só aceita endereço seguro para a chave", () => {
    expect(enderecoPermitido("https://abc.supabase.co/functions/v1/izi-mcp")).toBe(true)
    expect(enderecoPermitido("http://localhost:54321/mcp")).toBe(true)
    expect(enderecoPermitido("http://servidor.com/mcp")).toBe(false)
    expect(enderecoPermitido("https://u:s@servidor.com/mcp")).toBe(false)
    expect(enderecoPermitido("não é endereço")).toBe(false)
  })
})

/** Servidor de mentira: responde como o MCP do izi, o envio de imagem e o download da saída. */
function servidorFalso(opcoes: { cotacao?: number; falhaNaGeracao?: boolean; estadosDoStatus?: string[] } = {}) {
  const chamadas: { nome: string; args: Record<string, unknown> }[] = []
  let consultas = 0
  const estados = opcoes.estadosDoStatus ?? ["running", "succeeded"]
  const buscar = (async (url: string | URL | Request, init?: RequestInit) => {
    const endereco = String(url)
    if (endereco === "https://mcp.izi.exemplo/rpc") {
      const corpo = JSON.parse(String(init?.body)) as { id: number; params: { name: string; arguments: Record<string, unknown> } }
      const { name, arguments: args } = corpo.params
      chamadas.push({ nome: name, args })
      const resposta = (obj: unknown) =>
        new Response(JSON.stringify({ jsonrpc: "2.0", id: corpo.id, result: { content: [{ type: "text", text: JSON.stringify(obj) }] } }))
      if (name === "izi_preparar_upload_imagem") return resposta({ asset_id: "a".repeat(24), upload_url: "https://upload.izi.exemplo/envio" })
      if (name === "izi_finalizar_upload_imagem") return resposta({ image_url: `https://privado.izi.exemplo/${chamadas.length}.png` })
      if (name === "izi_cotar" || name === "izi_lab_cotar") return resposta({ credits: opcoes.cotacao ?? 14 })
      if (name === "izi_gerar" || name === "izi_lab_gerar") {
        if (opcoes.falhaNaGeracao) return new Response("erro", { status: 503 })
        return resposta({ id: UUID })
      }
      if (name === "izi_status") {
        const estado = estados[Math.min(consultas++, estados.length - 1)]
        return resposta({ id: UUID, status: estado, output: estado === "succeeded" ? { outputs: ["https://cdn.izi.exemplo/saida.png"] } : undefined, charged_credits: estado === "succeeded" ? 5 : undefined, error: estado === "failed" ? "modelo recusou" : undefined })
      }
      throw new Error(`ferramenta inesperada: ${name}`)
    }
    if (endereco === "https://upload.izi.exemplo/envio") return new Response(null, { status: 200 })
    if (endereco === "https://cdn.izi.exemplo/saida.png") return new Response(PNG)
    throw new Error(`endereço inesperado: ${endereco}`)
  }) as typeof fetch
  return { buscar, chamadas, cliente: new ClienteIzi("https://mcp.izi.exemplo/rpc", "chave-de-teste-123", buscar) }
}

const entrada = (resto: Partial<EntradaGeracao> = {}): EntradaGeracao => ({
  nivel: "pro",
  proporcao: "4:5",
  prompt: "Versão da marca",
  referencias: [
    { rotulo: "Logo da marca", caminho: "marcas/a.png" },
    { rotulo: "Foto da marca", caminho: "marcas/b.jpg" },
  ],
  chaveDeIdempotencia: "clone-abc-1-tarefa-xyz",
  tetoPorImagem: 14,
  ...resto,
})
const opcoes = (buscar: typeof fetch) => ({ buscar, esperaMs: 1, lerArquivo: async () => PNG })

describe("executarIzi", () => {
  it("sobe as imagens da marca, cota, gera com teto e chave estável, acompanha e baixa", async () => {
    const f = servidorFalso()
    const guardados: string[] = []
    const r = await executarIzi(f.cliente, entrada({ aoEnviar: async (id) => void guardados.push(id) }), opcoes(f.buscar))
    expect(r.custo).toBe(5)
    expect(r.mime).toBe("image/png")
    expect(r.bytes.length).toBe(PNG.length)
    expect(guardados).toEqual([UUID])
    const nomes = f.chamadas.map((c) => c.nome)
    expect(nomes.filter((n) => n === "izi_preparar_upload_imagem")).toHaveLength(2)
    expect(nomes.indexOf("izi_lab_cotar")).toBeLessThan(nomes.indexOf("izi_lab_gerar"))
    const gerar = f.chamadas.find((c) => c.nome === "izi_lab_gerar")!.args
    expect(gerar).toMatchObject({ model_id: "google/nano-banana-pro/edit", max_credits: 14, confirmar: true, idempotency_key: "clone-abc-1-tarefa-xyz" })
    const inputs = gerar.inputs as { images: string[]; aspect_ratio: string }
    expect(inputs.images).toHaveLength(2)
    expect(inputs.aspect_ratio).toBe("4:5")
  })

  it("sem nenhuma imagem da marca, avisa antes de subir ou cotar qualquer coisa", async () => {
    const f = servidorFalso()
    await expect(executarIzi(f.cliente, entrada({ referencias: [] }), opcoes(f.buscar))).rejects.toThrow(/ao menos uma imagem da marca/)
    expect(f.chamadas).toHaveLength(0)
  })

  it("não gera se a cotação passou do que foi autorizado", async () => {
    const f = servidorFalso({ cotacao: 20 })
    await expect(executarIzi(f.cliente, entrada(), opcoes(f.buscar))).rejects.toThrow(/Nada foi gasto/)
    expect(f.chamadas.some((c) => c.nome === "izi_lab_gerar")).toBe(false)
  })

  it("resposta incerta na geração não é reenviada sozinha", async () => {
    const f = servidorFalso({ falhaNaGeracao: true })
    const erro = await executarIzi(f.cliente, entrada(), opcoes(f.buscar)).catch((e) => e)
    expect(erro).toBeInstanceOf(ErroIzi)
    expect(erro).not.toBeInstanceOf(ErroTemporario)
    expect(erro.message).toContain("histórico no izi")
  })

  it("retomando, só acompanha: não sobe, não cota e não gera de novo", async () => {
    const f = servidorFalso()
    const r = await executarIzi(f.cliente, entrada({ retomarDe: UUID }), opcoes(f.buscar))
    expect(r.custo).toBe(5)
    expect(f.chamadas.map((c) => c.nome).every((n) => n === "izi_status")).toBe(true)
  })

  it("mostra o motivo quando o izi falha", async () => {
    const f = servidorFalso({ estadosDoStatus: ["running", "failed"] })
    await expect(executarIzi(f.cliente, entrada({ retomarDe: UUID }), opcoes(f.buscar))).rejects.toThrow(/modelo recusou/)
  })

  it("se demora demais, devolve à fila sem gastar tentativa", async () => {
    const f = servidorFalso({ estadosDoStatus: ["running"] })
    const erro = await executarIzi(f.cliente, entrada({ retomarDe: UUID }), { ...opcoes(f.buscar), limiteMs: 5 }).catch((e) => e)
    expect(erro).toBeInstanceOf(ErroTemporario)
    expect(erro.contaTentativa).toBe(false)
  })
})

describe("endereço do izi", () => {
  it("sem endereço guardado, usa o padrão do Easy App", async () => {
    const { enderecoEfetivo, ENDERECO_PADRAO_IZI, enderecoPermitido } = await import("../../../providers/izi")
    expect(enderecoEfetivo(null)).toBe(ENDERECO_PADRAO_IZI)
    expect(enderecoEfetivo("   ")).toBe(ENDERECO_PADRAO_IZI)
    expect(enderecoPermitido(ENDERECO_PADRAO_IZI)).toBe(true)
  })
  it("um endereço guardado ou do ambiente vale primeiro", async () => {
    const { enderecoEfetivo } = await import("../../../providers/izi")
    expect(enderecoEfetivo(" https://meu.servidor/mcp ")).toBe("https://meu.servidor/mcp")
  })
})
