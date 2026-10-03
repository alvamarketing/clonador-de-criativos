import { zValidator } from "@hono/zod-validator"
import { and, desc, eq, inArray, sql } from "drizzle-orm"
import { readFile } from "node:fs/promises"
import { Hono } from "hono"
import { z } from "zod"
import { orcamentoUsdDia } from "../ajustes"
import { config } from "../config"
import { db } from "../db"
import { custos, perfis, publicacoes, tarefas } from "../db/schema"
import { gastoDoDia } from "../jobs/ler-publicacao"
import { caminhoSeguro } from "../midia"
import { enfileirar } from "../queue"
import { statusSegredos } from "../segredos"
import { analises } from "./analises"
import { rotasClones } from "./clones"
import { configuracoes } from "./config"
import { rotasAjustes } from "./ajustes"
import { rotasMarcas } from "./marcas"
import { rotasPedidos } from "./pedidos"
import { guardaLocal } from "./guarda"

const idParam = z.object({ id: z.string().uuid() })

export const api = new Hono()
api.use("*", guardaLocal)
api.route("/config", configuracoes)
api.route("/analises", analises)
api.route("/", rotasMarcas)
api.route("/", rotasClones)
api.route("/", rotasPedidos)
api.route("/", rotasAjustes)

api.get("/saude", async (c) => {
  await db.execute(sql`select 1`)
  return c.json({
    ok: true,
    chaves: Object.fromEntries((await statusSegredos()).map((s) => [s.provedor, s.configurada])),
    modeloLeitura: config.openrouter.modeloLeitura,
    orcamentoUsdDia: await orcamentoUsdDia(),
  })
})

api.get("/perfis", async (c) => {
  const linhas = await db
    .select({
      id: perfis.id,
      plataforma: perfis.plataforma,
      usuario: perfis.usuario,
      nome: perfis.nome,
      seguidores: perfis.seguidores,
      coletadoEm: perfis.coletadoEm,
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
    .where(eq(perfis.plataforma, "instagram"))
    .groupBy(perfis.id)
    .orderBy(desc(perfis.criadoEm))
  return c.json(linhas)
})

api.get("/perfis/:id", zValidator("param", idParam), async (c) => {
  const { id } = c.req.valid("param")
  const [perfil] = await db.select().from(perfis).where(eq(perfis.id, id))
  if (!perfil) return c.json({ erro: "perfil não encontrado" }, 404)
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
    publicacoes: pubs,
    progresso: {
      emAndamento: fila?.total ?? 0,
      erroColeta: coleta?.status === "falhou" ? (coleta.erro ?? "A coleta falhou.") : null,
      falhas: pubs.filter((p) => p.statusLeitura === "falhou").length,
    },
  })
})

api.get(
  "/publicacoes/:id/lamina/:n",
  zValidator("param", z.object({ id: z.string().uuid(), n: z.coerce.number().int().min(1).max(10) })),
  async (c) => {
    const { id, n } = c.req.valid("param")
    const [pub] = await db.select({ laminas: publicacoes.laminasCaminhos }).from(publicacoes).where(eq(publicacoes.id, id))
    const caminho = pub?.laminas[n - 1]
    if (!caminho) return c.json({ erro: "lâmina não encontrada" }, 404)
    try {
      const bytes = await readFile(caminhoSeguro(caminho))
      return c.body(new Uint8Array(bytes), 200, {
        "Content-Type": "image/jpeg",
        "Cache-Control": "private, max-age=86400",
        "X-Content-Type-Options": "nosniff",
      })
    } catch {
      return c.json({ erro: "lâmina não encontrada" }, 404)
    }
  },
)

api.get("/publicacoes/:id/capa", zValidator("param", idParam), async (c) => {
  const { id } = c.req.valid("param")
  const [pub] = await db.select({ capa: publicacoes.capaCaminho }).from(publicacoes).where(eq(publicacoes.id, id))
  if (!pub?.capa) return c.json({ erro: "sem capa" }, 404)
  try {
    const bytes = await readFile(caminhoSeguro(pub.capa))
    return c.body(new Uint8Array(bytes), 200, {
      "Content-Type": "image/jpeg",
      "Cache-Control": "private, max-age=86400",
      "X-Content-Type-Options": "nosniff",
    })
  } catch {
    return c.json({ erro: "capa não encontrada" }, 404)
  }
})

api.post("/publicacoes/:id/ler", zValidator("param", idParam), async (c) => {
  const { id } = c.req.valid("param")
  const [pub] = await db
    .select({ id: publicacoes.id, perfilId: publicacoes.perfilId })
    .from(publicacoes)
    .where(eq(publicacoes.id, id))
  if (!pub) return c.json({ erro: "publicação não encontrada" }, 404)
  const tarefa = await enfileirar("ler_publicacao", { perfilId: pub.perfilId, publicacaoId: id, forcar: true })
  return c.json({ tarefaId: tarefa.id }, 202)
})

api.post("/publicacoes/:id/classificar", zValidator("param", idParam), async (c) => {
  const { id } = c.req.valid("param")
  const [pub] = await db
    .select({ id: publicacoes.id, perfilId: publicacoes.perfilId })
    .from(publicacoes)
    .where(eq(publicacoes.id, id))
  if (!pub) return c.json({ erro: "publicação não encontrada" }, 404)
  const tarefa = await enfileirar("classificar_publicacao", { perfilId: pub.perfilId, publicacaoId: id })
  return c.json({ tarefaId: tarefa.id }, 202)
})

api.get("/fila", async (c) => {
  const porStatus = await db
    .select({ status: tarefas.status, total: sql<number>`count(*)::int` })
    .from(tarefas)
    .groupBy(tarefas.status)
  const recentesComErro = await db
    .select({ id: tarefas.id, tipo: tarefas.tipo, status: tarefas.status, tentativas: tarefas.tentativas, erro: tarefas.erro })
    .from(tarefas)
    .where(sql`${tarefas.erro} is not null`)
    .orderBy(desc(tarefas.atualizadoEm))
    .limit(10)
  return c.json({ porStatus, recentesComErro })
})

api.get("/custos", async (c) => {
  const porProvedor = await db
    .select({
      provedor: custos.provedor,
      chamadas: sql<number>`count(*)::int`,
      usd: sql<string>`coalesce(sum(${custos.usd}), 0)`,
      creditos: sql<string>`coalesce(sum(${custos.creditos}), 0)`,
    })
    .from(custos)
    .groupBy(custos.provedor)
    .orderBy(desc(sql`coalesce(sum(${custos.usd}), 0)`))
  // A operação de coleta leva o número da execução ("coletar:abc"): para somar, fica só a parte antes dos dois pontos.
  const porOperacao = await db
    .select({
      provedor: custos.provedor,
      operacao: sql<string>`split_part(${custos.operacao}, ':', 1)`,
      chamadas: sql<number>`count(*)::int`,
      usd: sql<string>`coalesce(sum(${custos.usd}), 0)`,
    })
    .from(custos)
    .groupBy(custos.provedor, sql`split_part(${custos.operacao}, ':', 1)`)
    .orderBy(desc(sql`coalesce(sum(${custos.usd}), 0)`))
  const porDia = await db
    .select({
      dia: sql<string>`to_char(date_trunc('day', ${custos.criadoEm} at time zone 'utc'), 'YYYY-MM-DD')`,
      usd: sql<string>`coalesce(sum(${custos.usd}), 0)`,
    })
    .from(custos)
    .where(sql`${custos.criadoEm} >= now() - interval '14 days'`)
    .groupBy(sql`date_trunc('day', ${custos.criadoEm} at time zone 'utc')`)
    .orderBy(sql`date_trunc('day', ${custos.criadoEm} at time zone 'utc')`)
  const [mes] = await db
    .select({ usd: sql<string>`coalesce(sum(${custos.usd}), 0)` })
    .from(custos)
    .where(sql`${custos.criadoEm} >= date_trunc('month', now() at time zone 'utc') at time zone 'utc'`)
  const recentes = await db
    .select({
      id: custos.id,
      provedor: custos.provedor,
      modelo: custos.modelo,
      operacao: sql<string>`split_part(${custos.operacao}, ':', 1)`,
      usd: custos.usd,
      creditos: custos.creditos,
      criadoEm: custos.criadoEm,
    })
    .from(custos)
    .orderBy(desc(custos.criadoEm))
    .limit(30)
  return c.json({
    hojeUsd: await gastoDoDia(),
    mesUsd: Number(mes?.usd ?? 0),
    orcamentoUsdDia: await orcamentoUsdDia(),
    porProvedor: porProvedor.map((l) => ({ ...l, usd: Number(l.usd), creditos: Number(l.creditos) })),
    porOperacao: porOperacao.map((l) => ({ ...l, usd: Number(l.usd) })),
    porDia: porDia.map((l) => ({ ...l, usd: Number(l.usd) })),
    recentes: recentes.map((l) => ({ ...l, usd: Number(l.usd), creditos: l.creditos === null ? null : Number(l.creditos) })),
  })
})
