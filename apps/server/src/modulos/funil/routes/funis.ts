import { zValidator } from "@hono/zod-validator"
import { and, desc, eq, sql } from "drizzle-orm"
import { Hono } from "hono"
import { z } from "zod"
import { db } from "../../../db"
import { custos } from "../../../db/schema"
import { t } from "../../../i18n"
import { doProjeto } from "../../../projeto-atual"
import { cancelarFunil, continuarFunil, criarFunil, estimativaDoFunil } from "../acoes"
import {
  ANUNCIOS_POR_CONCORRENTE_MAX,
  ANUNCIOS_POR_CONCORRENTE_MIN,
  ANUNCIOS_POR_CONCORRENTE_PADRAO,
  CONCORRENTES_MAX,
  CONCORRENTES_MIN,
  CONCORRENTES_PADRAO,
  gastoDoFunil,
} from "../estimativa"
import { carregarDadosDoFunil, montarEtapas } from "../mapa"
import { funilConcorrentes, funis, type OpcoesDoFunil } from "../schema"

const idParam = z.object({ id: z.string().uuid() })

const concorrentes = z.number().int().min(CONCORRENTES_MIN).max(CONCORRENTES_MAX)
const anunciosPorConcorrente = z.number().int().min(ANUNCIOS_POR_CONCORRENTE_MIN).max(ANUNCIOS_POR_CONCORRENTE_MAX)

const corpoFunil = z.object({
  termo: z.string().trim().min(2).max(200),
  pais: z.string().default("br"),
  concorrentes: concorrentes.default(CONCORRENTES_PADRAO),
  anuncios: z.boolean().default(true),
  anunciosPorConcorrente: anunciosPorConcorrente.default(ANUNCIOS_POR_CONCORRENTE_PADRAO),
  lerPaginas: z.boolean().default(true),
  sintese: z.boolean().default(true),
})

const booleano = (padrao: "true" | "false") => z.enum(["true", "false"]).default(padrao).transform((v) => v === "true")

/** A estimativa não precisa da palavra nem do país (o custo não depende deles): só das quantidades e das opções. */
const consultaEstimativa = z.object({
  concorrentes: z.coerce.number().pipe(concorrentes).default(CONCORRENTES_PADRAO),
  anuncios: booleano("true"),
  anunciosPorConcorrente: z.coerce.number().pipe(anunciosPorConcorrente).default(ANUNCIOS_POR_CONCORRENTE_PADRAO),
  lerPaginas: booleano("true"),
  sintese: booleano("true"),
})

export const rotasFunis = new Hono()

/** "Este funil, se for do projeto atual." De outro projeto o funil não aparece: as rotas respondem "não encontrado", nunca "proibido". */
const funilDoProjeto = (id: string) => and(eq(funis.id, id), doProjeto(funis.espacoId))

const corpoInvalido = (r: { success: boolean }, c: { json: (corpo: unknown, status: 400) => Response }) => (r.success ? undefined : c.json({ erro: t("funil.corpoInvalido") }, 400))

rotasFunis.get("/funis/estimativa", zValidator("query", consultaEstimativa, corpoInvalido), async (c) => {
  const q = c.req.valid("query")
  const opcoes: OpcoesDoFunil = { concorrentes: q.concorrentes, anuncios: q.anuncios, anunciosPorConcorrente: q.anunciosPorConcorrente, lerPaginas: q.lerPaginas, sintese: q.sintese }
  return c.json(await estimativaDoFunil(opcoes))
})

rotasFunis.post("/funis", zValidator("json", corpoFunil, corpoInvalido), async (c) => {
  const r = await criarFunil(c.req.valid("json"))
  if (!r.ok) return c.json({ erro: r.erro }, r.status)
  return c.json({ id: r.id }, 202)
})

rotasFunis.get("/funis", async (c) => {
  // O gasto é o do projeto desde que o funil começou (até onde ele parou, se parou), menos o que o app gastou fora dele enquanto estava
  // parado. O livro de custos não sabe de funil, então a conta inclui qualquer outro gasto do projeto nesse período.
  const gasto = sql<string>`greatest(0, (select coalesce(sum(${custos.usd}), 0) from ${custos} where ${custos.espacoId} = ${funis.espacoId} and ${custos.criadoEm} >= ${funis.criadoEm} and ${custos.criadoEm} <= coalesce(${funis.concluidoEm}, now())) - ${funis.gastoForaUsd})`
  const linhas = await db
    .select({
      id: funis.id,
      termo: funis.termo,
      pais: funis.pais,
      estado: funis.estado,
      etapa: funis.etapa,
      erro: funis.erro,
      estimativaUsd: funis.estimativaUsd,
      criadoEm: funis.criadoEm,
      concorrentes: sql<number>`(select count(*)::int from ${funilConcorrentes} where ${funilConcorrentes.funilId} = ${funis.id})`,
      gastoUsd: gasto,
    })
    .from(funis)
    .where(doProjeto(funis.espacoId))
    .orderBy(desc(funis.criadoEm))
  return c.json(linhas.map((l) => ({ ...l, estimativaUsd: l.estimativaUsd === null ? null : Number(l.estimativaUsd), gastoUsd: Number(l.gastoUsd) })))
})

rotasFunis.get("/funis/:id", zValidator("param", idParam), async (c) => {
  const { id } = c.req.valid("param")
  const [funil] = await db.select().from(funis).where(funilDoProjeto(id))
  if (!funil) return c.json({ erro: t("funil.naoEncontrado") }, 404)

  const dados = await carregarDadosDoFunil(funil)
  return c.json({
    funil: {
      id: funil.id,
      termo: funil.termo,
      pais: funil.pais,
      opcoes: funil.opcoes,
      estado: funil.estado,
      etapa: funil.etapa,
      erro: funil.erro,
      buscaId: funil.buscaId,
      estimativaUsd: funil.estimativaUsd === null ? null : Number(funil.estimativaUsd),
      gastoUsd: await gastoDoFunil(funil, funil.concluidoEm),
      sinteseStatus: funil.sinteseStatus,
      criadoEm: funil.criadoEm,
      atualizadoEm: funil.atualizadoEm,
      concluidoEm: funil.concluidoEm,
    },
    etapas: montarEtapas(dados, funil),
    concorrentes: dados.concorrentes,
    sintese: funil.sintese,
  })
})

rotasFunis.post("/funis/:id/continuar", zValidator("param", idParam), async (c) => {
  const r = await continuarFunil(c.req.valid("param").id)
  if (!r.ok) return c.json({ erro: r.erro }, r.status)
  return c.json({ ok: true }, 202)
})

rotasFunis.post("/funis/:id/cancelar", zValidator("param", idParam), async (c) => {
  const r = await cancelarFunil(c.req.valid("param").id)
  if (!r.ok) return c.json({ erro: r.erro }, r.status)
  return c.json({ ok: true })
})

/** Tira o funil da lista. Os dados da Pesquisa (a busca, as páginas, os pedidos de anúncios) ficam guardados: ler de novo custaria de novo. */
rotasFunis.delete("/funis/:id", zValidator("param", idParam), async (c) => {
  const { id } = c.req.valid("param")
  // Funil de outro projeto é "não encontrado", igual a um id que não existe: nunca revela que existe lá.
  const apagados = await db.delete(funis).where(funilDoProjeto(id)).returning({ id: funis.id })
  if (apagados.length === 0) return c.json({ erro: t("funil.naoEncontrado") }, 404)
  return c.json({ ok: true })
})
