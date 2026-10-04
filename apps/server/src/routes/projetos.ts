import { zValidator } from "@hono/zod-validator"
import { sql } from "drizzle-orm"
import { Hono } from "hono"
import { z } from "zod"
import { db, ESPACO_PADRAO } from "../db"
import { custos, espacos } from "../db/schema"
import { t } from "../i18n"
import { listarProjetos, obterProjeto, type Projeto } from "../projetos"

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const idParam = z.object({ id: z.string().regex(UUID) })
const nome = z.string().trim().min(1).max(60)
const corpoNovo = z.object({ nome })
const corpoAjuste = z
  .object({ nome: nome.optional(), arquivado: z.boolean().optional() })
  .refine((c) => c.nome !== undefined || c.arquivado !== undefined)

export const rotasProjetos = new Hono()

/** O projeto como a tela o recebe. `principal` é o primeiro projeto (o que já existia antes de haver vários). */
const paraTela = (p: Projeto, gastoUsd = 0) => ({
  id: p.id,
  nome: p.nome,
  arquivado: p.arquivadoEm !== null,
  principal: p.id === ESPACO_PADRAO,
  criadoEm: p.criadoEm,
  gastoUsd,
})

async function gastosPorProjeto(): Promise<Map<string, number>> {
  const linhas = await db
    .select({ id: custos.espacoId, usd: sql<string>`coalesce(sum(${custos.usd}), 0)` })
    .from(custos)
    .groupBy(custos.espacoId)
  return new Map(linhas.map((l) => [l.id, Number(l.usd)]))
}

const mesmoNome = (a: string, b: string) => a.trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase()

/** Todos os projetos, ativos e arquivados, do mais antigo ao mais novo, cada um com o que já gastou. Vale para o app inteiro. */
rotasProjetos.get("/projetos", async (c) => {
  const gastos = await gastosPorProjeto()
  return c.json((await listarProjetos()).map((p) => paraTela(p, gastos.get(p.id) ?? 0)))
})

rotasProjetos.post(
  "/projetos",
  zValidator("json", corpoNovo, (r, c) => (r.success ? undefined : c.json({ erro: t("nucleo.projeto.nomeInvalido") }, 400))),
  async (c) => {
    const { nome: novo } = c.req.valid("json")
    const ativos = (await listarProjetos()).filter((p) => p.arquivadoEm === null)
    if (ativos.some((p) => mesmoNome(p.nome, novo))) return c.json({ erro: t("nucleo.projeto.nomeJaExiste") }, 409)
    const [criado] = await db.insert(espacos).values({ nome: novo }).returning()
    return c.json(paraTela(criado!), 201)
  },
)

/** Renomeia, arquiva ou desarquiva. Arquivar não apaga nada: os dados ficam guardados. Sempre sobra ao menos um projeto ativo. */
rotasProjetos.patch(
  "/projetos/:id",
  zValidator("param", idParam, (r, c) => (r.success ? undefined : c.json({ erro: t("nucleo.projeto.invalido") }, 400))),
  zValidator("json", corpoAjuste, (r, c) => (r.success ? undefined : c.json({ erro: t("nucleo.projeto.ajusteInvalido") }, 400))),
  async (c) => {
    const { id } = c.req.valid("param")
    const ajuste = c.req.valid("json")
    const atual = await obterProjeto(id)
    if (!atual) return c.json({ erro: t("nucleo.projeto.naoEncontrado") }, 404)

    const todos = await listarProjetos()
    const ativos = todos.filter((p) => p.arquivadoEm === null)
    const arquivando = ajuste.arquivado === true && atual.arquivadoEm === null
    const desarquivando = ajuste.arquivado === false && atual.arquivadoEm !== null
    if (arquivando && ativos.length <= 1) return c.json({ erro: t("nucleo.projeto.ultimoAtivo") }, 409)

    const nomeFinal = ajuste.nome ?? atual.nome
    const ficaAtivo = atual.arquivadoEm === null ? !arquivando : desarquivando
    // Dois projetos ativos não podem ter o mesmo nome: vale ao renomear e ao desarquivar.
    if (ficaAtivo && ativos.some((p) => p.id !== id && mesmoNome(p.nome, nomeFinal))) return c.json({ erro: t("nucleo.projeto.nomeJaExiste") }, 409)

    const mudancas: Partial<typeof espacos.$inferInsert> = {}
    if (ajuste.nome !== undefined) mudancas.nome = ajuste.nome
    if (arquivando) mudancas.arquivadoEm = new Date()
    if (desarquivando) mudancas.arquivadoEm = null
    if (Object.keys(mudancas).length > 0) await db.update(espacos).set(mudancas).where(sql`${espacos.id} = ${id}`)
    const depois = (await obterProjeto(id))!
    return c.json(paraTela(depois, (await gastosPorProjeto()).get(id) ?? 0))
  },
)
