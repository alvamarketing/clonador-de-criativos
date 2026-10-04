import { zValidator } from "@hono/zod-validator"
import { and, desc, eq, inArray, sql } from "drizzle-orm"
import { readFile } from "node:fs/promises"
import { Hono } from "hono"
import { z } from "zod"
import { orcamentoUsdDia } from "../ajustes"
import { config } from "../config"
import { db } from "../db"
import { custos, tarefas } from "../db/schema"
import { gastoDoDia, gastoDoDiaDoProjeto } from "../custos"
import { projetoAtual } from "../projeto-atual"
import { caminhoSeguro } from "../midia"
import { enfileirar } from "../queue"
import { statusSegredos } from "../segredos"
import { configuracoes } from "./config"
import { rotasAjustes } from "./ajustes"
import { rotasAparencia } from "./aparencia"
import type { ModuloCarregado } from "../modulos"
import { escopoDeProjeto } from "./escopo-de-projeto"
import { rotasProjetos } from "./projetos"
import { guardaLocal } from "./guarda"

const idParam = z.object({ id: z.string().uuid() })

export const api = new Hono()
api.use("*", guardaLocal)
// Abre o projeto de cada requisição (cabeçalho X-Projeto). Fica aqui, e não em index.ts, para valer também nos testes.
api.use("*", escopoDeProjeto)

const instalados: ModuloCarregado[] = []

/** Põe as rotas de cada módulo dentro de /api (atrás da guarda local). Chamar de novo com o mesmo módulo não monta duas vezes. */
export function montarApi(modulos: ModuloCarregado[]) {
  for (const m of modulos) {
    if (instalados.some((i) => i.id === m.id)) continue
    instalados.push(m)
    if (m.rotas) api.route("/", m.rotas)
  }
  return api
}

/** Quais módulos estão instalados. A tela usa isto para montar o menu e esconder o que depende de módulo que não existe. */
api.get("/modulos", (c) => c.json(instalados.map(({ id, nome, versao, descricao, depende }) => ({ id, nome, versao, descricao, depende }))))
api.route("/config", configuracoes)
api.route("/", rotasAjustes)
api.route("/", rotasAparencia)
api.route("/", rotasProjetos)
// As rotas dos módulos instalados entram aqui, montadas pelo carregador (index.ts), já atrás da guarda local.

api.get("/saude", async (c) => {
  await db.execute(sql`select 1`)
  return c.json({
    ok: true,
    chaves: Object.fromEntries((await statusSegredos()).map((s) => [s.provedor, s.configurada])),
    modeloLeitura: config.openrouter.modeloLeitura,
    orcamentoUsdDia: await orcamentoUsdDia(),
  })
})

/** A fila do projeto atual: o que está esperando, rodando, concluído ou com erro nele. */
api.get("/fila", async (c) => {
  const doProjeto = eq(tarefas.espacoId, projetoAtual())
  const porStatus = await db
    .select({ status: tarefas.status, total: sql<number>`count(*)::int` })
    .from(tarefas)
    .where(doProjeto)
    .groupBy(tarefas.status)
  const recentesComErro = await db
    .select({ id: tarefas.id, tipo: tarefas.tipo, status: tarefas.status, tentativas: tarefas.tentativas, erro: tarefas.erro })
    .from(tarefas)
    .where(and(doProjeto, sql`${tarefas.erro} is not null`))
    .orderBy(desc(tarefas.atualizadoEm))
    .limit(10)
  return c.json({ porStatus, recentesComErro })
})

/**
 * Os custos do projeto atual; com `?escopo=todos`, de todos os projetos. O gasto de hoje e o limite diário são do app inteiro
 * (a carteira é uma só): `hojeUsd` soma tudo, `hojeDoProjetoUsd` é a parte do projeto atual.
 */
api.get("/custos", async (c) => {
  const todos = c.req.query("escopo") === "todos"
  const doEscopo = todos ? undefined : eq(custos.espacoId, projetoAtual())
  const porProvedor = await db
    .select({
      provedor: custos.provedor,
      chamadas: sql<number>`count(*)::int`,
      usd: sql<string>`coalesce(sum(${custos.usd}), 0)`,
      creditos: sql<string>`coalesce(sum(${custos.creditos}), 0)`,
    })
    .from(custos)
    .where(doEscopo)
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
    .where(doEscopo)
    .groupBy(custos.provedor, sql`split_part(${custos.operacao}, ':', 1)`)
    .orderBy(desc(sql`coalesce(sum(${custos.usd}), 0)`))
  const porDia = await db
    .select({
      dia: sql<string>`to_char(date_trunc('day', ${custos.criadoEm} at time zone 'utc'), 'YYYY-MM-DD')`,
      usd: sql<string>`coalesce(sum(${custos.usd}), 0)`,
    })
    .from(custos)
    .where(and(doEscopo, sql`${custos.criadoEm} >= now() - interval '14 days'`))
    .groupBy(sql`date_trunc('day', ${custos.criadoEm} at time zone 'utc')`)
    .orderBy(sql`date_trunc('day', ${custos.criadoEm} at time zone 'utc')`)
  const [mes] = await db
    .select({ usd: sql<string>`coalesce(sum(${custos.usd}), 0)` })
    .from(custos)
    .where(and(doEscopo, sql`${custos.criadoEm} >= date_trunc('month', now() at time zone 'utc') at time zone 'utc'`))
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
    .where(doEscopo)
    .orderBy(desc(custos.criadoEm))
    .limit(30)
  return c.json({
    escopo: todos ? "todos" : "projeto",
    hojeUsd: await gastoDoDia(),
    hojeDoProjetoUsd: await gastoDoDiaDoProjeto(),
    mesUsd: Number(mes?.usd ?? 0),
    orcamentoUsdDia: await orcamentoUsdDia(),
    porProvedor: porProvedor.map((l) => ({ ...l, usd: Number(l.usd), creditos: Number(l.creditos) })),
    porOperacao: porOperacao.map((l) => ({ ...l, usd: Number(l.usd) })),
    porDia: porDia.map((l) => ({ ...l, usd: Number(l.usd) })),
    recentes: recentes.map((l) => ({ ...l, usd: Number(l.usd), creditos: l.creditos === null ? null : Number(l.creditos) })),
  })
})
