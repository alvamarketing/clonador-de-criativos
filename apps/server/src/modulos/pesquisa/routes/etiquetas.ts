import { zValidator } from "@hono/zod-validator"
import { and, eq } from "drizzle-orm"
import { Hono } from "hono"
import { z } from "zod"
import { db } from "../../../db"
import { t } from "../../../i18n"
import { doProjeto } from "../../../projeto-atual"
import { enfileirarTipos, juntarEtiquetas, listarEtiquetas, obterEtiqueta, sincronizarEtiquetas } from "../etiquetas"
import { etiquetas } from "../schema"

const idParam = z.object({ id: z.string().uuid() })
const verOcultas = z.enum(["0", "1", "true", "false"])

const corpoEdicao = z.object({
  nome: z.string().trim().min(1).max(80).optional(),
  tipo: z.enum(["pessoa", "negocio"]).nullable().optional(),
  oculta: z.boolean().optional(),
})
const corpoJuntar = z.object({ comId: z.string().uuid() })

export const rotasEtiquetas = new Hono()

/** A lista sincroniza antes de responder, para uma coleta que acabou de terminar já aparecer. Falha na sincronização não derruba a lista. */
rotasEtiquetas.get("/etiquetas", zValidator("query", z.object({ ocultas: verOcultas.optional() })), async (c) => {
  const { ocultas } = c.req.valid("query")
  try {
    await sincronizarEtiquetas()
  } catch (e) {
    console.error("[etiquetas]", e instanceof Error ? e.message : e)
  }
  return c.json(await listarEtiquetas({ ocultas: ocultas === "1" || ocultas === "true" }))
})

rotasEtiquetas.get("/etiquetas/:id", zValidator("param", idParam), async (c) => {
  const etiqueta = await obterEtiqueta(c.req.valid("param").id)
  return etiqueta ? c.json(etiqueta) : c.json({ erro: t("pesquisa.etiquetas.naoEncontrada") }, 404)
})

/** Quem escreve o nome, escolhe o tipo ou oculta e desoculta à mão passa a mandar: o app nunca mais mexe nisso sozinho. */
rotasEtiquetas.patch(
  "/etiquetas/:id",
  zValidator("param", idParam),
  zValidator("json", corpoEdicao, (r, c) => (r.success ? undefined : c.json({ erro: t("pesquisa.etiquetas.corpoInvalido") }, 400))),
  async (c) => {
    const { id } = c.req.valid("param")
    const dados = c.req.valid("json")
    const mudancas: Partial<typeof etiquetas.$inferInsert> = {}
    if (dados.nome !== undefined) Object.assign(mudancas, { nome: dados.nome, nomeManual: true })
    if (dados.tipo !== undefined) Object.assign(mudancas, { tipo: dados.tipo, tipoManual: true })
    // Desocultar também é escolha da pessoa: o app não esconde de novo.
    if (dados.oculta !== undefined) Object.assign(mudancas, { oculta: dados.oculta, ocultaManual: true })
    // Etiqueta de outro projeto é "não encontrada", igual a um id que não existe: nunca revela que existe lá.
    const gravadas =
      Object.keys(mudancas).length > 0
        ? await db.update(etiquetas).set(mudancas).where(and(eq(etiquetas.id, id), doProjeto(etiquetas.espacoId))).returning({ id: etiquetas.id })
        : await db.select({ id: etiquetas.id }).from(etiquetas).where(and(eq(etiquetas.id, id), doProjeto(etiquetas.espacoId)))
    if (gravadas.length === 0) return c.json({ erro: t("pesquisa.etiquetas.naoEncontrada") }, 404)
    // Etiqueta que passa a aparecer ainda sem tipo (nasceu oculta) entra na classificação; a que já tem tipo, ou tarefa na fila, é pulada.
    if (dados.oculta === false) await enfileirarTipos([id])
    return c.json(await obterEtiqueta(id))
  },
)

rotasEtiquetas.post(
  "/etiquetas/:id/juntar",
  zValidator("param", idParam),
  zValidator("json", corpoJuntar, (r, c) => (r.success ? undefined : c.json({ erro: t("pesquisa.etiquetas.juntarCorpoInvalido") }, 400))),
  async (c) => {
    const { id } = c.req.valid("param")
    const { comId } = c.req.valid("json")
    const resultado = await juntarEtiquetas(id, comId)
    if (resultado === "nao_encontrada") return c.json({ erro: t("pesquisa.etiquetas.naoEncontrada") }, 404)
    if (resultado === "mesma") return c.json({ erro: t("pesquisa.etiquetas.juntarComElaMesma") }, 400)
    return c.json(await obterEtiqueta(comId))
  },
)
