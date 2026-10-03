import { and, eq } from "drizzle-orm"
import { config } from "./config"
import { db, ESPACO_PADRAO } from "./db"
import { ajustes } from "./db/schema"

const CHAVE_ORCAMENTO = "orcamento_usd_dia"

/** Valores aceitos para o limite diário, em dólares. */
export const ORCAMENTO_MINIMO = 0.1
export const ORCAMENTO_MAXIMO = 1000

/** Limite de gasto por dia. O que a pessoa salvou no app vale; sem isso, vale ORCAMENTO_USD_DIA do ambiente. */
export async function orcamentoUsdDia(): Promise<number> {
  const [linha] = await db
    .select({ valor: ajustes.valor })
    .from(ajustes)
    .where(and(eq(ajustes.espacoId, ESPACO_PADRAO), eq(ajustes.chave, CHAVE_ORCAMENTO)))
  const salvo = linha ? Number(linha.valor) : NaN
  return Number.isFinite(salvo) && salvo > 0 ? salvo : config.orcamentoUsdDia
}

export async function origemDoOrcamento(): Promise<"app" | "ambiente"> {
  const [linha] = await db
    .select({ valor: ajustes.valor })
    .from(ajustes)
    .where(and(eq(ajustes.espacoId, ESPACO_PADRAO), eq(ajustes.chave, CHAVE_ORCAMENTO)))
  return linha ? "app" : "ambiente"
}

export async function definirOrcamentoUsdDia(valor: number) {
  const texto = String(Math.round(valor * 100) / 100)
  await db
    .insert(ajustes)
    .values({ espacoId: ESPACO_PADRAO, chave: CHAVE_ORCAMENTO, valor: texto })
    .onConflictDoUpdate({ target: [ajustes.espacoId, ajustes.chave], set: { valor: texto, atualizadoEm: new Date() } })
}
