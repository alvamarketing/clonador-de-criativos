import type { MiddlewareHandler } from "hono"
import { t } from "../i18n"

const LOCAIS = new Set(["localhost", "127.0.0.1", "[::1]"])
const extras = (process.env.HOSTS_PERMITIDOS ?? "").split(",").map((h) => h.trim()).filter(Boolean)

const permitido = (host: string) => LOCAIS.has(host) || extras.includes(host)

/**
 * Sem login, só a própria máquina pode falar com a API. Confere o endereço pedido e a origem da página,
 * o que barra sites de fora tentando usar o seu navegador para chegar no servidor.
 */
export const guardaLocal: MiddlewareHandler = async (c, next) => {
  const host = (c.req.header("host") ?? "").replace(/:\d+$/, "")
  if (!permitido(host)) return c.json({ erro: t("nucleo.guarda.enderecoNaoPermitido") }, 403)
  const origem = c.req.header("origin")
  if (origem) {
    let hostOrigem = ""
    try {
      hostOrigem = new URL(origem).hostname
      if (hostOrigem.includes(":")) hostOrigem = `[${hostOrigem}]`
    } catch {
      return c.json({ erro: t("nucleo.guarda.origemInvalida") }, 403)
    }
    if (!permitido(hostOrigem)) return c.json({ erro: t("nucleo.guarda.origemNaoPermitida") }, 403)
  }
  await next()
}
