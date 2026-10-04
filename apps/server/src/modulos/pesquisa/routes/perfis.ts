import { zValidator } from "@hono/zod-validator"
import { and, desc, eq, inArray, ne, sql } from "drizzle-orm"
import { readFile } from "node:fs/promises"
import { Hono } from "hono"
import { z } from "zod"
import { db } from "../../../db"
import { t } from "../../../i18n"
import { tarefas } from "../../../db/schema"
import { caminhoSeguro } from "../../../midia"
import { doProjeto } from "../../../projeto-atual"
import { enfileirar } from "../../../queue"
import { taxaDeEngajamento } from "../engajamento"
import { perfis, publicacoes } from "../schema"

const idParam = z.object({ id: z.string().uuid() })

/** Contas das redes sociais, publicações e as capas e lâminas guardadas. */
export const rotasPerfis = new Hono()

rotasPerfis.get("/perfis", async (c) => {
  const linhas = await db
    .select({
      id: perfis.id,
      plataforma: perfis.plataforma,
      usuario: perfis.usuario,
      nome: perfis.nome,
      seguidores: perfis.seguidores,
      coletadoEm: perfis.coletadoEm,
      acompanhadoId: perfis.acompanhadoId,
      fotoCaminho: perfis.fotoCaminho,
      totalPublicacoes: sql<number>`count(${publicacoes.id})::int`,
      lidas: sql<number>`count(*) filter (where ${publicacoes.statusLeitura} = 'lida')::int`,
      videos: sql<number>`count(*) filter (where ${publicacoes.formato} = 'video')::int`,
      imagens: sql<number>`count(*) filter (where ${publicacoes.formato} = 'imagem')::int`,
      carrosseis: sql<number>`count(*) filter (where ${publicacoes.formato} = 'carrossel')::int`,
      notaMedia: sql<number | null>`avg(${publicacoes.nota})::float`,
    })
    .from(perfis)
    .leftJoin(publicacoes, eq(publicacoes.perfilId, perfis.id))
    // Anunciantes da Ad Library (plataforma "meta_ads") aparecem em Anúncios, não aqui.
    .where(and(doProjeto(perfis.espacoId), ne(perfis.plataforma, "meta_ads")))
    .groupBy(perfis.id)
    .orderBy(desc(perfis.criadoEm))
  return c.json(linhas.map(({ fotoCaminho, ...resto }) => ({ ...resto, fotoUrl: fotoCaminho ? `/api/perfis/${resto.id}/foto` : null })))
})

rotasPerfis.get("/perfis/:id", zValidator("param", idParam), async (c) => {
  const { id } = c.req.valid("param")
  const [perfil] = await db.select().from(perfis).where(and(eq(perfis.id, id), doProjeto(perfis.espacoId)))
  if (!perfil) return c.json({ erro: t("pesquisa.perfis.naoEncontrado") }, 404)
  const pubs = await db
    .select()
    .from(publicacoes)
    .where(eq(publicacoes.perfilId, id))
    .orderBy(desc(publicacoes.publicadoEm))
  const [coleta] = await db
    .select({ status: tarefas.status, erro: tarefas.erro })
    .from(tarefas)
    .where(and(eq(tarefas.tipo, "coletar_perfil"), sql`${tarefas.carga}->>'perfilId' = ${id}`))
    .orderBy(desc(tarefas.criadoEm))
    .limit(1)
  const [fila] = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(tarefas)
    .where(and(inArray(tarefas.status, ["pendente", "rodando"]), sql`${tarefas.carga}->>'perfilId' = ${id}`))
  return c.json({
    ...perfil,
    fotoUrl: perfil.fotoCaminho ? `/api/perfis/${perfil.id}/foto` : null,
    // Interações por seguidor no dia da coleta: sem seguidores guardados, não há taxa.
    publicacoes: pubs.map((p) => ({ ...p, taxaEngajamento: taxaDeEngajamento(p.curtidas, p.comentarios, p.seguidoresNaColeta) })),
    progresso: {
      emAndamento: fila?.total ?? 0,
      erroColeta: coleta?.status === "falhou" ? (coleta.erro ?? t("pesquisa.perfis.coletaFalhou")) : null,
      falhas: pubs.filter((p) => p.statusLeitura === "falhou").length,
    },
  })
})

rotasPerfis.get(
  "/publicacoes/:id/lamina/:n",
  zValidator("param", z.object({ id: z.string().uuid(), n: z.coerce.number().int().min(1).max(10) })),
  async (c) => {
    const { id, n } = c.req.valid("param")
    const [pub] = await db.select({ laminas: publicacoes.laminasCaminhos }).from(publicacoes).where(eq(publicacoes.id, id))
    const caminho = pub?.laminas[n - 1]
    if (!caminho) return c.json({ erro: t("pesquisa.laminas.naoEncontrada") }, 404)
    try {
      const bytes = await readFile(caminhoSeguro(caminho))
      return c.body(new Uint8Array(bytes), 200, {
        "Content-Type": "image/jpeg",
        "Cache-Control": "private, max-age=86400",
        "X-Content-Type-Options": "nosniff",
      })
    } catch {
      return c.json({ erro: t("pesquisa.laminas.naoEncontrada") }, 404)
    }
  },
)

rotasPerfis.get("/publicacoes/:id/capa", zValidator("param", idParam), async (c) => {
  const { id } = c.req.valid("param")
  const [pub] = await db.select({ capa: publicacoes.capaCaminho }).from(publicacoes).where(eq(publicacoes.id, id))
  if (!pub?.capa) return c.json({ erro: t("pesquisa.capas.semCapa") }, 404)
  try {
    const bytes = await readFile(caminhoSeguro(pub.capa))
    return c.body(new Uint8Array(bytes), 200, {
      "Content-Type": "image/jpeg",
      "Cache-Control": "private, max-age=86400",
      "X-Content-Type-Options": "nosniff",
    })
  } catch {
    return c.json({ erro: t("pesquisa.capas.naoEncontrada") }, 404)
  }
})

rotasPerfis.post("/publicacoes/:id/ler", zValidator("param", idParam), async (c) => {
  const { id } = c.req.valid("param")
  const [pub] = await db
    .select({ id: publicacoes.id, perfilId: publicacoes.perfilId })
    .from(publicacoes)
    .where(and(eq(publicacoes.id, id), doProjeto(publicacoes.espacoId)))
  if (!pub) return c.json({ erro: t("pesquisa.publicacoes.naoEncontrada") }, 404)
  const tarefa = await enfileirar("ler_publicacao", { perfilId: pub.perfilId, publicacaoId: id, forcar: true })
  return c.json({ tarefaId: tarefa.id }, 202)
})

rotasPerfis.post("/publicacoes/:id/classificar", zValidator("param", idParam), async (c) => {
  const { id } = c.req.valid("param")
  const [pub] = await db
    .select({ id: publicacoes.id, perfilId: publicacoes.perfilId })
    .from(publicacoes)
    .where(and(eq(publicacoes.id, id), doProjeto(publicacoes.espacoId)))
  if (!pub) return c.json({ erro: t("pesquisa.publicacoes.naoEncontrada") }, 404)
  const tarefa = await enfileirar("classificar_publicacao", { perfilId: pub.perfilId, publicacaoId: id })
  return c.json({ tarefaId: tarefa.id }, 202)
})

