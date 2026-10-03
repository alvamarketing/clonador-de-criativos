import { and, eq, lte, sql } from "drizzle-orm"
import { db, ESPACO_PADRAO } from "./db"
import { t } from "./i18n"
import { tarefas } from "./db/schema"

export type Tarefa = typeof tarefas.$inferSelect
export type Handler = (tarefa: Tarefa) => Promise<void>

/** Falha que passa sozinha (Google sobrecarregado, limite de uso, orçamento do dia). A tarefa volta para a fila. */
export class ErroTemporario extends Error {
  constructor(
    mensagem: string,
    /** Segundos até a próxima tentativa. Sem valor, usa o recuo padrão. */
    readonly esperaSeg?: number,
    /** Falso quando a espera não deve gastar uma das tentativas (ex.: orçamento do dia). */
    readonly contaTentativa = true,
  ) {
    super(mensagem)
  }
}

/** Recuo crescente entre tentativas: 15 s, 30 s, 60 s... até 10 min. */
export function recuoSeg(tentativa: number) {
  return Math.min(15 * 2 ** Math.max(0, tentativa - 1), 600)
}

export async function enfileirar(
  tipo: string,
  carga: Record<string, unknown> = {},
  opcoes: { maxTentativas?: number } = {},
) {
  const [linha] = await db
    .insert(tarefas)
    .values({ espacoId: ESPACO_PADRAO, tipo, carga, maxTentativas: opcoes.maxTentativas ?? 5 })
    .returning()
  return linha!
}

/** Pega a próxima tarefa pendente. `SKIP LOCKED` faz dois operários nunca pegarem a mesma. */
export async function reivindicar(): Promise<Tarefa | null> {
  return db.transaction(async (tx) => {
    const [proxima] = await tx
      .select()
      .from(tarefas)
      .where(and(eq(tarefas.status, "pendente"), lte(tarefas.rodarApos, sql`now()`)))
      .orderBy(tarefas.criadoEm)
      .limit(1)
      .for("update", { skipLocked: true })
    if (!proxima) return null
    const [rodando] = await tx
      .update(tarefas)
      .set({ status: "rodando", tentativas: proxima.tentativas + 1, atualizadoEm: sql`now()` })
      .where(eq(tarefas.id, proxima.id))
      .returning()
    return rodando ?? null
  })
}

/** Tarefas que ficaram "rodando" porque o servidor caiu voltam para a fila. */
export async function recuperarTravadas() {
  const voltaram = await db
    .update(tarefas)
    .set({ status: "pendente", atualizadoEm: sql`now()` })
    .where(and(eq(tarefas.status, "rodando"), lte(tarefas.atualizadoEm, sql`now() - interval '15 minutes'`)))
    .returning({ id: tarefas.id })
  return voltaram.length
}

async function executar(tarefa: Tarefa, handlers: Record<string, Handler>) {
  const handler = handlers[tarefa.tipo]
  try {
    if (!handler) throw new Error(t("nucleo.fila.tipoDesconhecido", { tipo: tarefa.tipo }))
    await handler(tarefa)
    await db
      .update(tarefas)
      .set({ status: "concluida", erro: null, atualizadoEm: sql`now()` })
      .where(eq(tarefas.id, tarefa.id))
  } catch (e) {
    const mensagem = e instanceof Error ? e.message : String(e)
    if (e instanceof ErroTemporario) {
      const tentativas = e.contaTentativa ? tarefa.tentativas : tarefa.tentativas - 1
      if (tentativas >= tarefa.maxTentativas) {
        await marcarFalha(tarefa, tentativas, mensagem)
        return
      }
      const espera = e.esperaSeg ?? recuoSeg(tarefa.tentativas)
      await db
        .update(tarefas)
        .set({
          status: "pendente",
          tentativas,
          erro: mensagem,
          rodarApos: sql`now() + make_interval(secs => ${espera})`,
          atualizadoEm: sql`now()`,
        })
        .where(eq(tarefas.id, tarefa.id))
      return
    }
    await marcarFalha(tarefa, tarefa.tentativas, mensagem)
  }
}

async function marcarFalha(tarefa: Tarefa, tentativas: number, erro: string) {
  await db
    .update(tarefas)
    .set({ status: "falhou", tentativas, erro, atualizadoEm: sql`now()` })
    .where(eq(tarefas.id, tarefa.id))
}

const dormir = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Liga `quantidade` operários. Devolve uma função que os desliga esperando o trabalho atual acabar. */
export function iniciarOperarios(handlers: Record<string, Handler>, quantidade: number) {
  let ativo = true
  const lacos = Array.from({ length: quantidade }, async () => {
    while (ativo) {
      let tarefa: Tarefa | null = null
      try {
        tarefa = await reivindicar()
      } catch (e) {
        console.error("[fila] erro ao pegar tarefa:", e instanceof Error ? e.message : e)
      }
      if (!tarefa) {
        await dormir(2000)
        continue
      }
      await executar(tarefa, handlers)
    }
  })
  return async () => {
    ativo = false
    await Promise.all(lacos)
  }
}
