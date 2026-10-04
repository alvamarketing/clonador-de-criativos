import { and, eq } from "drizzle-orm"
import { db } from "../../../db"
import { custos } from "../../../db/schema"
import { doProjeto } from "../../../projeto-atual"

/** Evita cobrar duas vezes a mesma coleta quando a tarefa roda de novo depois de uma queda. Olha só os custos do projeto da tarefa. */
export async function coletaJaCobrada(runId: string) {
  const [linha] = await db.select({ id: custos.id }).from(custos).where(and(eq(custos.operacao, `coletar:${runId}`), doProjeto(custos.espacoId)))
  return Boolean(linha)
}
