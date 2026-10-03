import { ErroTemporario } from "../queue"
import { obterSegredo } from "../segredos"

const VERSAO_MCP = "2025-06-18"

/** O endereço recebe a chave no cabeçalho, então só aceita https (ou a própria máquina, para desenvolvimento). */
export function enderecoPermitido(endereco: string): boolean {
  try {
    const u = new URL(endereco)
    if (u.username || u.password) return false
    return u.protocol === "https:" || (u.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(u.hostname))
  } catch {
    return false
  }
}

/**
 * Endereço público do servidor do Easy App. Quem usa o Clonador só cola a chave: o endereço já vem pronto.
 * Para um servidor próprio, defina IZI_MCP_URL no ambiente.
 */
export const ENDERECO_PADRAO_IZI = "https://ayxibmoywfhdudxiepnl.supabase.co/functions/v1/izi-mcp"

/** O endereço guardado ou definido no ambiente vale primeiro; sem ele, o padrão do Easy App. */
export const enderecoEfetivo = (salvo: string | null | undefined) => (salvo && salvo.trim() ? salvo.trim() : ENDERECO_PADRAO_IZI)

export class ErroIzi extends Error {}

type Buscar = typeof fetch

/**
 * Cliente do servidor MCP do izi (Easy App): JSON-RPC 2.0 sobre HTTPS, com a chave no cabeçalho.
 * Cada chamada vale por si só, sem sessão.
 */
export class ClienteIzi {
  private proximoId = 1
  constructor(
    private readonly endereco: string,
    private readonly chave: string,
    private readonly buscar: Buscar = fetch,
  ) {}

  private async rpc(metodo: string, parametros?: unknown): Promise<unknown> {
    let resposta: Response
    try {
      resposta = await this.buscar(this.endereco, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.chave}`,
          "Content-Type": "application/json",
          Accept: "application/json, text/event-stream",
          "MCP-Protocol-Version": VERSAO_MCP,
        },
        body: JSON.stringify({ jsonrpc: "2.0", id: this.proximoId++, method: metodo, params: parametros }),
        signal: AbortSignal.timeout(90_000),
      })
    } catch {
      throw new ErroTemporario("sem conexão com o izi")
    }
    if (resposta.status === 401 || resposta.status === 403) {
      throw new ErroIzi("O izi recusou a chave ou o endereço. Confira em Configurações.")
    }
    if (resposta.status === 429 || resposta.status >= 500) throw new ErroTemporario(`izi indisponível no momento (HTTP ${resposta.status})`)
    if (!resposta.ok) throw new ErroIzi(`O izi respondeu HTTP ${resposta.status}`)
    const texto = await resposta.text()
    // Alguns servidores respondem em fluxo de eventos: a mensagem vem na linha "data:".
    const json = texto.trimStart().startsWith("{") ? texto : (texto.split("\n").find((l) => l.startsWith("data:")) ?? "").slice(5)
    let corpo: { result?: unknown; error?: { message?: string } }
    try {
      corpo = JSON.parse(json)
    } catch {
      throw new ErroIzi("O izi respondeu algo que não é JSON. O endereço é o do servidor MCP?")
    }
    if (corpo.error) throw new ErroIzi(corpo.error.message ?? "erro do izi")
    return corpo.result
  }

  /** Confere endereço e chave sem gastar nada. */
  async inicializar() {
    return this.rpc("initialize", { protocolVersion: VERSAO_MCP, capabilities: {}, clientInfo: { name: "clonador", version: "0.1.0" } })
  }

  /** Chama uma ferramenta e devolve o JSON que ela respondeu (ou `{ texto }` se não for JSON). */
  async ferramenta<T = Record<string, unknown>>(nome: string, argumentos: Record<string, unknown> = {}): Promise<T> {
    const r = (await this.rpc("tools/call", { name: nome, arguments: argumentos })) as {
      isError?: boolean
      content?: { type?: string; text?: string }[]
    }
    const texto = (r?.content ?? []).map((c) => c.text ?? "").join("\n")
    if (r?.isError) throw new ErroIzi(texto.slice(0, 300) || "O izi recusou o pedido.")
    try {
      return JSON.parse(texto) as T
    } catch {
      return { texto } as T
    }
  }
}

/** Cliente com o endereço e a chave guardados em Configurações (ou no ambiente). */
export async function clienteIziConfigurado(): Promise<ClienteIzi> {
  const [chave, salvo] = await Promise.all([obterSegredo("izi"), obterSegredo("izi_endereco")])
  if (!chave) throw new ErroIzi("O izi não está configurado. Cole a chave em Configurações.")
  const endereco = enderecoEfetivo(salvo)
  if (!enderecoPermitido(endereco)) throw new ErroIzi("O endereço do izi precisa começar com https://.")
  return new ClienteIzi(endereco, chave)
}

// ---- Leitura das respostas ----
// O formato exato das respostas de geração e de acompanhamento ainda não foi conferido com uma execução real.
// Por isso a leitura procura os campos de forma tolerante e, se não achar, a mensagem de erro mostra o que veio.

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i

export function idDaExecucao(resposta: unknown): string | null {
  if (resposta && typeof resposta === "object") {
    const r = resposta as Record<string, unknown>
    for (const chave of ["id", "run_id", "execution_id", "execucao_id"]) {
      if (typeof r[chave] === "string" && UUID.test(r[chave] as string)) return r[chave] as string
    }
  }
  return JSON.stringify(resposta ?? {}).match(UUID)?.[0] ?? null
}

export type EstadoIzi = "pendente" | "andando" | "pronto" | "falhou" | "cancelado" | "aguardando_aprovacao"

export function estadoDaExecucao(resposta: unknown): { estado: EstadoIzi; erro?: string; creditos?: number; saidas: string[] } {
  const r = (resposta ?? {}) as Record<string, unknown>
  const bruto = String(r.status ?? "").toLowerCase()
  const estado: EstadoIzi =
    bruto === "succeeded" || bruto === "completed" ? "pronto"
    : bruto === "failed" ? "falhou"
    : bruto === "cancelled" || bruto === "canceled" ? "cancelado"
    : bruto === "needs_approval" ? "aguardando_aprovacao"
    : bruto === "queued" ? "pendente"
    : "andando"
  const saidas = new Set<string>()
  const procurar = (v: unknown, dentroDeSaidas: boolean, profundidade: number) => {
    if (profundidade > 6 || v === null || v === undefined) return
    if (typeof v === "string") {
      if (dentroDeSaidas && /^https:\/\//.test(v)) saidas.add(v)
    } else if (Array.isArray(v)) {
      for (const x of v) procurar(x, dentroDeSaidas, profundidade + 1)
    } else if (typeof v === "object") {
      for (const [k, x] of Object.entries(v)) procurar(x, dentroDeSaidas || /^(outputs?|saidas?|resultados?|results?)$/i.test(k), profundidade + 1)
    }
  }
  procurar(resposta, false, 0)
  let creditos: number | undefined
  const achar = (v: unknown, profundidade: number) => {
    if (profundidade > 6 || creditos !== undefined || !v || typeof v !== "object") return
    for (const [k, x] of Object.entries(v as Record<string, unknown>)) {
      if ((k === "charged_credits" || k === "credits" || k === "creditos") && typeof x === "number") creditos = x
      else achar(x, profundidade + 1)
    }
  }
  achar(resposta, 0)
  const erroBruto = r.error ?? (r.steps as { error?: unknown }[] | undefined)?.find((s) => s?.error)?.error
  return { estado, saidas: [...saidas], creditos, erro: typeof erroBruto === "string" && erroBruto ? erroBruto : undefined }
}
