import { sql } from "drizzle-orm"
import { db } from "./db"
import { custos } from "./db/schema"

/** Quanto o app já gastou hoje, em dólares. O dia conta em horário universal (UTC). */
export async function gastoDoDia() {
  const [linha] = await db
    .select({ total: sql<string>`coalesce(sum(${custos.usd}), 0)` })
    .from(custos)
    .where(sql`${custos.criadoEm} >= date_trunc('day', now() at time zone 'utc') at time zone 'utc'`)
  return Number(linha?.total ?? 0)
}
