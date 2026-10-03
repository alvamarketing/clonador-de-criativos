import { config } from "./config"
import { ClienteIzi, enderecoEfetivo, enderecoPermitido, ErroIzi } from "./providers/izi"
import { ErroTemporario } from "./queue"
import type { Provedor } from "./segredos"

export type ResultadoValidacao = { ok: true } | { ok: false; motivo: string; temporario: boolean }

const recusada = (motivo: string): ResultadoValidacao => ({ ok: false, motivo, temporario: false })
const indisponivel = (motivo: string): ResultadoValidacao => ({ ok: false, motivo, temporario: true })

async function pedir(url: string, init: RequestInit): Promise<Response | null> {
  try {
    return await fetch(url, { ...init, signal: AbortSignal.timeout(20_000) })
  } catch {
    return null
  }
}

/**
 * Confere se a chave é aceita pelo serviço antes de guardar, com a chamada mais barata possível.
 * Nunca devolve nem registra o valor da chave.
 */
export async function validarChave(provedor: Provedor, valor: string, endereco?: string): Promise<ResultadoValidacao> {
  if (provedor === "izi") return validarIzi(valor, endereco)
  if (provedor === "openrouter") {
    // /key só descreve a chave: não gasta nada e recusa chave errada.
    const r = await pedir(`${config.openrouter.base}/key`, { headers: { Authorization: `Bearer ${valor}` } })
    if (!r) return indisponivel("Não consegui falar com o OpenRouter agora. Tente de novo em instantes.")
    if (r.ok) return { ok: true }
    if ([401, 403].includes(r.status)) return recusada("O OpenRouter não aceitou essa chave.")
    return indisponivel(`O OpenRouter respondeu com erro ${r.status}. Tente de novo em instantes.`)
  }
  if (provedor === "apify") {
    const r = await pedir("https://api.apify.com/v2/users/me", { headers: { Authorization: `Bearer ${valor}` } })
    if (!r) return indisponivel("Não consegui falar com o Apify agora. Tente de novo em instantes.")
    if (r.ok) return { ok: true }
    if ([401, 403].includes(r.status)) return recusada("O Apify não aceitou esse token.")
    return indisponivel(`O Apify respondeu com erro ${r.status}. Tente de novo em instantes.`)
  }
  // Jev: uma pergunta mínima, que custa uma fração de centavo.
  const r = await pedir("https://api.typesafe.ai/v1/systemone", {
    method: "POST",
    headers: { Authorization: `Bearer ${valor}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      state: { texto: "teste de conexão" },
      model: "jev-1.13.0",
      questions: {
        q: { type: "noul", instructions: "O texto menciona conexão?", criteria: { true: "Sim", false: "Não" } },
      },
    }),
  })
  if (!r) return indisponivel("Não consegui falar com o Jev agora. Tente de novo em instantes.")
  if (r.ok) return { ok: true }
  if ([401, 403].includes(r.status)) return recusada("O Jev não aceitou essa chave.")
  return indisponivel(`O Jev respondeu com erro ${r.status}. Tente de novo em instantes.`)
}

/** Confere a chave chamando o saldo do izi, que não gasta nada. O endereço é o padrão do Easy App, salvo se vier outro. */
async function validarIzi(chave: string, enderecoInformado?: string): Promise<ResultadoValidacao> {
  const endereco = enderecoEfetivo(enderecoInformado)
  if (!enderecoPermitido(endereco)) return recusada("O endereço do izi precisa começar com https://.")
  try {
    const c = new ClienteIzi(endereco, chave)
    await c.inicializar()
    await c.ferramenta("izi_saldo")
    return { ok: true }
  } catch (e) {
    if (e instanceof ErroTemporario) return indisponivel("Não consegui falar com o izi agora. Tente de novo em instantes.")
    if (e instanceof ErroIzi) return recusada(e.message)
    return indisponivel("Não consegui validar a conexão com o izi.")
  }
}
