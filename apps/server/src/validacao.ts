import { config } from "./config"
import { t } from "./i18n"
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
    if (!r) return indisponivel(t("nucleo.validacao.semConexao", { servico: "OpenRouter" }))
    if (r.ok) return { ok: true }
    if ([401, 403].includes(r.status)) return recusada(t("nucleo.validacao.chaveRecusada", { servico: "OpenRouter" }))
    return indisponivel(t("nucleo.validacao.erroDoServico", { servico: "OpenRouter", status: r.status }))
  }
  if (provedor === "apify") {
    const r = await pedir("https://api.apify.com/v2/users/me", { headers: { Authorization: `Bearer ${valor}` } })
    if (!r) return indisponivel(t("nucleo.validacao.semConexao", { servico: "Apify" }))
    if (r.ok) return { ok: true }
    if ([401, 403].includes(r.status)) return recusada(t("nucleo.validacao.tokenRecusado", { servico: "Apify" }))
    return indisponivel(t("nucleo.validacao.erroDoServico", { servico: "Apify", status: r.status }))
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
  if (!r) return indisponivel(t("nucleo.validacao.semConexao", { servico: "Jev" }))
  if (r.ok) return { ok: true }
  if ([401, 403].includes(r.status)) return recusada(t("nucleo.validacao.chaveRecusada", { servico: "Jev" }))
  return indisponivel(t("nucleo.validacao.erroDoServico", { servico: "Jev", status: r.status }))
}

/** Confere a chave chamando o saldo do izi, que não gasta nada. O endereço é o padrão do Easy App, salvo se vier outro. */
async function validarIzi(chave: string, enderecoInformado?: string): Promise<ResultadoValidacao> {
  const endereco = enderecoEfetivo(enderecoInformado)
  if (!enderecoPermitido(endereco)) return recusada(t("nucleo.izi.enderecoHttps"))
  try {
    const c = new ClienteIzi(endereco, chave)
    await c.inicializar()
    await c.ferramenta("izi_saldo")
    return { ok: true }
  } catch (e) {
    if (e instanceof ErroTemporario) return indisponivel(t("nucleo.validacao.semConexao", { servico: "izi" }))
    if (e instanceof ErroIzi) return recusada(e.message)
    return indisponivel(t("nucleo.validacao.iziFalha"))
  }
}
