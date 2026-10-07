import { zValidator } from "@hono/zod-validator"
import { and, desc, eq, inArray, sql } from "drizzle-orm"
import { Hono } from "hono"
import { z } from "zod"
import { db } from "../../../db"
import { t } from "../../../i18n"
import { doProjeto } from "../../../projeto-atual"
import { cancelarFunil, confirmarFunil, continuarFunil, criarFunil, estimativaDoFunil, fase2DoFunil } from "../acoes"
import {
  ANUNCIOS_NA_BUSCA_PADRAO,
  ANUNCIOS_POR_CONCORRENTE_MAX,
  ANUNCIOS_POR_CONCORRENTE_MIN,
  ANUNCIOS_POR_CONCORRENTE_PADRAO,
  CONCORRENTES_MAX,
  CONCORRENTES_MIN,
  CONCORRENTES_PADRAO,
  gastoDoFunil,
} from "../estimativa"
import { carregarAnunciosDoPedido, carregarDadosDoFunil, montarEtapas } from "../mapa"
import { rankearAnunciantes } from "../ranking"
import { funilConcorrentes, funis, modoDoFunil, type OpcoesDoFunil } from "../schema"

const idParam = z.object({ id: z.string().uuid() })

const concorrentes = z.number().int().min(CONCORRENTES_MIN).max(CONCORRENTES_MAX)
const anunciosPorConcorrente = z.number().int().min(ANUNCIOS_POR_CONCORRENTE_MIN).max(ANUNCIOS_POR_CONCORRENTE_MAX)

const modo = z.enum(["anuncios", "google"])
/** Modo `anuncios`: quantos anúncios pedir à Meta pela palavra. */
const ANUNCIOS_NA_BUSCA = [50, 100, 200]
const anunciosNaBuscaValido = (v: unknown) => typeof v === "number" && ANUNCIOS_NA_BUSCA.includes(v)

const corpoFunil = z
  .object({
    termo: z.string().trim().min(2).max(200),
    pais: z.string().default("br"),
    // A API assume `google` quando o modo falta, para não quebrar quem já a usa. A tela sempre manda o modo.
    modo: modo.default("google"),
    concorrentes: concorrentes.default(CONCORRENTES_PADRAO),
    // No modo `anuncios`, `anuncios` e `anunciosPorConcorrente` são ignorados: a Fase 1 é sempre a busca de anúncios pela palavra.
    anuncios: z.boolean().default(true),
    anunciosPorConcorrente: anunciosPorConcorrente.default(ANUNCIOS_POR_CONCORRENTE_PADRAO),
    lerPaginas: z.boolean().default(true),
    sintese: z.boolean().default(true),
    // Só vale no modo `anuncios` (50, 100 ou 200): no modo `google` o campo é ignorado, seja qual for o valor.
    anunciosNaBusca: z.unknown().optional(),
    cruzarComGoogle: z.boolean().default(true),
  })
  .superRefine((c, ctx) => {
    if (c.modo === "anuncios" && c.anunciosNaBusca !== undefined && !anunciosNaBuscaValido(c.anunciosNaBusca)) ctx.addIssue({ code: "custom", path: ["anunciosNaBusca"], message: "50, 100 ou 200" })
  })
  .transform((c) => ({ ...c, anunciosNaBusca: c.modo === "anuncios" && anunciosNaBuscaValido(c.anunciosNaBusca) ? (c.anunciosNaBusca as number) : ANUNCIOS_NA_BUSCA_PADRAO }))

/** O corpo de `POST /funis/:id/confirmar`: os ids dos candidatos que entram no funil. */
const corpoConfirmar = z.object({ candidatos: z.array(z.string().uuid()).min(1).max(CONCORRENTES_MAX) })

const booleano = (padrao: "true" | "false") => z.enum(["true", "false"]).default(padrao).transform((v) => v === "true")

/** A estimativa não precisa da palavra nem do país (o custo não depende deles): só das quantidades e das opções. */
const consultaEstimativa = z
  .object({
    modo: modo.default("google"),
    concorrentes: z.coerce.number().pipe(concorrentes).default(CONCORRENTES_PADRAO),
    anuncios: booleano("true"),
    anunciosPorConcorrente: z.coerce.number().pipe(anunciosPorConcorrente).default(ANUNCIOS_POR_CONCORRENTE_PADRAO),
    lerPaginas: booleano("true"),
    sintese: booleano("true"),
    anunciosNaBusca: z.string().optional(),
    cruzarComGoogle: booleano("true"),
  })
  .superRefine((q, ctx) => {
    if (q.modo === "anuncios" && q.anunciosNaBusca !== undefined && !anunciosNaBuscaValido(Number(q.anunciosNaBusca))) ctx.addIssue({ code: "custom", path: ["anunciosNaBusca"], message: "50, 100 ou 200" })
  })
  .transform((q) => ({ ...q, anunciosNaBusca: q.modo === "anuncios" && q.anunciosNaBusca !== undefined ? Number(q.anunciosNaBusca) : ANUNCIOS_NA_BUSCA_PADRAO }))

export const rotasFunis = new Hono()

/**
 * Até quando se conta o gasto do funil: o fim dele, ou, na pausa `aguardando` (que pode durar horas), a hora em que ele parou. O que o
 * projeto gasta com outras coisas enquanto a pessoa decide não é do funil.
 */
const fimDaConta = (f: { estado: string; atualizadoEm: Date; concluidoEm: Date | null }) => (f.estado === "aguardando" ? f.atualizadoEm : f.concluidoEm)

/** "Este funil, se for do projeto atual." De outro projeto o funil não aparece: as rotas respondem "não encontrado", nunca "proibido". */
const funilDoProjeto = (id: string) => and(eq(funis.id, id), doProjeto(funis.espacoId))

const corpoInvalido = (r: { success: boolean }, c: { json: (corpo: unknown, status: 400) => Response }) => (r.success ? undefined : c.json({ erro: t("funil.corpoInvalido") }, 400))

rotasFunis.get("/funis/estimativa", zValidator("query", consultaEstimativa, corpoInvalido), async (c) => {
  const q = c.req.valid("query")
  const opcoes: OpcoesDoFunil = {
    modo: q.modo,
    concorrentes: q.concorrentes,
    anuncios: q.anuncios,
    anunciosPorConcorrente: q.anunciosPorConcorrente,
    lerPaginas: q.lerPaginas,
    sintese: q.sintese,
    ...(q.modo === "anuncios" ? { anunciosNaBusca: q.anunciosNaBusca, cruzarComGoogle: q.cruzarComGoogle } : {}),
  }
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
        modo: modoDoFunil(l.opcoes),
        estado: l.estado,
        etapa: l.etapa,
        erro: l.erro,
        estimativaUsd: l.estimativaUsd === null ? null : Number(l.estimativaUsd),
        criadoEm: l.criadoEm,
        concorrentes: quantos.get(l.id) ?? 0,
        gastoUsd: await gastoDoFunil(l, fimDaConta(l)),
      }))
    )
  )
})

rotasFunis.get("/funis/:id", zValidator("param", idParam), async (c) => {
  const { id } = c.req.valid("param")
  const [funil] = await db.select().from(funis).where(funilDoProjeto(id))
  if (!funil) return c.json({ erro: t("funil.naoEncontrado") }, 404)

  const dados = await carregarDadosDoFunil(funil)
  const candidatos = dados.candidatos ?? []
  // Quantos anunciantes ficaram de fora do ranking por não levarem a página, WhatsApp nem checkout. Sai dos mesmos anúncios, por código:
  // o ranking não guarda os descartados.
  const descartados = candidatos.length > 0 && funil.pedidoId ? rankearAnunciantes(await carregarAnunciosDoPedido(funil.pedidoId)).descartados : 0
  return c.json({
    funil: {
      id: funil.id,
      termo: funil.termo,
      pais: funil.pais,
      modo: modoDoFunil(funil.opcoes),
      opcoes: funil.opcoes,
      estado: funil.estado,
      etapa: funil.etapa,
      erro: funil.erro,
      buscaId: funil.buscaId,
      estimativaUsd: funil.estimativaUsd === null ? null : Number(funil.estimativaUsd),
      gastoUsd: await gastoDoFunil(funil, fimDaConta(funil)),
      sinteseStatus: funil.sinteseStatus,
      criadoEm: funil.criadoEm,
      atualizadoEm: funil.atualizadoEm,
      concluidoEm: funil.concluidoEm,
    },
    etapas: montarEtapas(dados, funil),
    // `anunciante` e `google` só existem no modo `anuncios`; no `google` vão nulos.
    concorrentes: dados.concorrentes.map((x) => ({ ...x, anunciante: x.anunciante ?? null, google: x.google ?? null })),
    candidatos,
    descartados,
    sintese: funil.sintese,
  })
})

/** Modo `anuncios`: a pessoa escolheu quem entra no funil (ids de `candidatos`), e o funil sai da pausa. */
rotasFunis.post(
  "/funis/:id/confirmar",
  zValidator("param", idParam),
  zValidator("json", corpoConfirmar, (r, c) => (r.success ? undefined : c.json({ erro: t("funil.escolhaInvalida", { max: CONCORRENTES_MAX }) }, 400))),
  async (c) => {
    const r = await confirmarFunil(c.req.valid("param").id, c.req.valid("json").candidatos)
    if (!r.ok) return c.json({ erro: r.erro }, r.status)
    return c.json({ ok: true }, 202)
  },
)

/**
 * Modo `anuncios`, na pausa: quanto a Fase 2 custa para os candidatos que a pessoa marcou (`?candidatos=id,id`) e se o limite do dia a
 * comporta, antes de ela confirmar. É a mesma conta e a mesma regra do `POST /funis/:id/confirmar`. `passaLimite` verdadeiro quer dizer
 * que a Fase 2 PASSA do limite do dia (o Confirmar recusaria). 404 sem funil no projeto; 409 fora da pausa; 400 para a escolha inválida.
 */
rotasFunis.get("/funis/:id/fase2", zValidator("param", idParam), async (c) => {
  const ids = (c.req.queries("candidatos") ?? []).flatMap((v) => v.split(",")).map((v) => v.trim()).filter(Boolean)
  const r = await fase2DoFunil(c.req.valid("param").id, ids)
  if (!r.ok) return c.json({ erro: r.erro }, r.status)
  return c.json({ fase2Usd: r.fase2Usd, hojeUsd: r.hojeUsd, orcamentoUsdDia: r.orcamentoUsdDia, passaLimite: r.passaLimite })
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
