import { zValidator } from "@hono/zod-validator"
import { Hono } from "hono"
import { z } from "zod"
import { t } from "../i18n"
import { executarGanchos } from "../servicos"
import { clienteIziConfigurado, enderecoPermitido } from "../providers/izi"
import { guardarSegredo, NOMES_PROVEDORES, removerSegredo, statusSegredos } from "../segredos"
import { validarChave } from "../validacao"

const parametro = z.object({ provedor: z.enum(NOMES_PROVEDORES) })
const corpo = z.object({ valor: z.string().trim().min(8).max(500), endereco: z.string().trim().max(500).optional() })

export const configuracoes = new Hono()

// Nada aqui devolve o valor de uma chave. Só diz se existe e de onde vem.
configuracoes.use("*", async (c, next) => {
  await next()
  c.header("Cache-Control", "no-store")
})

configuracoes.get("/", async (c) => c.json(await statusSegredos()))

configuracoes.put(
  "/:provedor",
  zValidator("param", parametro),
  // Resposta de erro genérica de propósito: a mensagem padrão de validação poderia repetir o que foi enviado.
  zValidator("json", corpo, (r, c) => (r.success ? undefined : c.json({ erro: t("nucleo.config.chaveCompleta") }, 400))),
  async (c) => {
    const { provedor } = c.req.valid("param")
    const { valor, endereco } = c.req.valid("json")
    if (provedor === "izi" && endereco && !enderecoPermitido(endereco)) {
      return c.json({ erro: t("nucleo.izi.enderecoHttps") }, 400)
    }
    const teste = await validarChave(provedor, valor, endereco)
    if (!teste.ok) return c.json({ erro: teste.motivo }, teste.temporario ? 502 : 422)
    await guardarSegredo(provedor, valor)
    if (provedor === "izi" && endereco) await guardarSegredo("izi_endereco", endereco)
    // Quem se interessa pela chave nova (a Pesquisa, com o Jev) reage pelo gancho. O que já foi lido passa a ser classificado.
    const reacoes = await executarGanchos("chave.salva", provedor)
    const classificacoesNaFila = reacoes.reduce((soma, r) => soma + (r?.classificacoesNaFila ?? 0), 0)
    return c.json({ ok: true, provedor, configurada: true, fonte: "app", classificacoesNaFila })
  },
)

configuracoes.delete("/:provedor", zValidator("param", parametro), async (c) => {
  const { provedor } = c.req.valid("param")
  await removerSegredo(provedor)
  if (provedor === "izi") await removerSegredo("izi_endereco")
  return c.json({ ok: true })
})

/** Saldo e limites da chave do izi, para mostrar no cartão. Não devolve a chave nem o endereço. */
configuracoes.get("/izi/saldo", async (c) => {
  try {
    const r = await (await clienteIziConfigurado()).ferramenta<{
      available_credits?: number
      balance_credits?: number
      limits?: { daily?: number; per_run?: number }
    }>("izi_saldo")
    return c.json({
      disponivel: r.available_credits ?? r.balance_credits ?? null,
      limiteDia: r.limits?.daily ?? null,
      limitePorExecucao: r.limits?.per_run ?? null,
    })
  } catch (e) {
    return c.json({ erro: e instanceof Error ? e.message : t("nucleo.config.saldoFalhou") }, 502)
  }
})
