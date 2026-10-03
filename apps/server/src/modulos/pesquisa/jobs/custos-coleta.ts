import { eq } from "drizzle-orm"
import { db } from "../../../db"
import { custos } from "../../../db/schema"

/** Evita cobrar duas vezes a mesma coleta quando a tarefa roda de novo depois de uma queda. */
export async function coletaJaCobrada(runId: string) {
  const [linha] = await db.select({ id: custos.id }).from(custos).where(eq(custos.operacao, `coletar:${runId}`))
  return Boolean(linha)
}
