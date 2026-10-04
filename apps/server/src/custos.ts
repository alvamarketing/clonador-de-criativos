import { and, eq, sql } from "drizzle-orm"
import { db } from "./db"
import { custos } from "./db/schema"
import { projetoAtual } from "./projeto-atual"

const DESDE_O_INICIO_DO_DIA = sql`${custos.criadoEm} >= date_trunc('day', now() at time zone 'utc') at time zone 'utc'`

/**
 * Quanto o app já gastou hoje, em dólares, somando TODOS os projetos. O limite diário é do app inteiro (a carteira é uma só), por isso
 * este número não filtra por projeto. O dia conta em horário universal (UTC).
 */
export async function gastoDoDia() {
  const [linha] = await db
    .select({ total: sql<string>`coalesce(sum(${custos.usd}), 0)` })
    .from(custos)
    .where(DESDE_O_INICIO_DO_DIA)
  return Number(linha?.total ?? 0)
}

/** Quanto o projeto atual gastou hoje, em dólares (a parte do limite diário que é dele). */
export async function gastoDoDiaDoProjeto() {
  const [linha] = await db
    .select({ total: sql<string>`coalesce(sum(${custos.usd}), 0)` })
    .from(custos)
    .where(and(DESDE_O_INICIO_DO_DIA, eq(custos.espacoId, projetoAtual())))
  return Number(linha?.total ?? 0)
}
