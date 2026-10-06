import { zValidator } from "@hono/zod-validator"
import { and, desc, eq, inArray, sql } from "drizzle-orm"
import { Hono } from "hono"
import { z } from "zod"
import { db } from "../../../db"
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
  const linhas = await db.select().from(funis).where(doProjeto(funis.espacoId)).orderBy(desc(funis.criadoEm))
  // Sem subconsulta: o Drizzle escreve a coluna da tabela de fora sem o nome da tabela, e ela passa a apontar para a de dentro
  // (o gasto somava tudo o que veio antes do funil e a contagem de concorrentes dava 0).
  const contagens = linhas.length
    ? await db
        .select({ funilId: funilConcorrentes.funilId, total: sql<number>`count(*)::int` })
        .from(funilConcorrentes)
        .where(inArray(funilConcorrentes.funilId, linhas.map((l) => l.id)))
        .groupBy(funilConcorrentes.funilId)
    : []
  const quantos = new Map(contagens.map((x) => [x.funilId, x.total]))
  return c.json(
    await Promise.all(
      linhas.map(async (l) => ({
        id: l.id,
        termo: l.termo,
        pais: l.pais,
        estado: l.estado,
        etapa: l.etapa,
        erro: l.erro,
        estimativaUsd: l.estimativaUsd === null ? null : Number(l.estimativaUsd),
        criadoEm: l.criadoEm,
        concorrentes: quantos.get(l.id) ?? 0,
        gastoUsd: await gastoDoFunil(l, l.concluidoEm),
      }))
    )
  )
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
