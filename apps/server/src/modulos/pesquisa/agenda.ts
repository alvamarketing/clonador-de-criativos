import { and, eq, isNull, lte } from "drizzle-orm"
import { db } from "../../db"
import { espacos } from "../../db/schema"
import { rodarNoProjeto } from "../../projeto-atual"
import { acompanhados, agendas } from "./schema"
import { contasDoAcompanhado, enfileirarAtualizacao, estimarAtualizacao } from "./atualizacao"

const DIA_MS = 86_400_000

/** De quantos em quantos dias a atualização automática pode rodar. */
export const INTERVALOS_DE_AGENDA = [1, 7, 14, 30] as const
export const LIMITE_MINIMO_DA_AGENDA = 3
export const LIMITE_MAXIMO_DA_AGENDA = 50

/**
 * Estimativa de gasto por mês de uma agenda, no pior caso (cada atualização traz o máximo de publicações pedido).
 * Na prática costuma ser menos, porque só vem o que é novo.
 */
export function estimativaMensalUsd(contas: { plataforma: string }[], intervaloDias: number, limitePorConta: number): number {
  const porVez = estimarAtualizacao(contas.map((c) => ({ plataforma: c.plataforma, comData: true })), limitePorConta).totalUsd
  return Math.round((30 / intervaloDias) * porVez * 100) / 100
}

/**
 * Roda as atualizações que venceram. Uma agenda vencida roda uma vez só, mesmo que o servidor tenha ficado dias desligado,
 * e a próxima conta a partir de agora. A coleta de cada conta respeita o limite de gasto do dia: se estourou, espera.
 */
export async function verificarAgendas(agora = new Date()): Promise<number> {
  // Cada agenda roda dentro do projeto do acompanhado dela; projeto arquivado não atualiza nada.
  const vencidas = await db
    .select({ agenda: agendas, projetoId: acompanhados.espacoId })
    .from(agendas)
    .innerJoin(acompanhados, eq(acompanhados.id, agendas.acompanhadoId))
    .innerJoin(espacos, eq(espacos.id, acompanhados.espacoId))
    .where(and(eq(agendas.ativa, true), lte(agendas.proximaEm, agora), isNull(espacos.arquivadoEm)))
  let rodadas = 0
  for (const { agenda, projetoId } of vencidas) {
    await rodarNoProjeto(projetoId, async () => {
      const contas = await contasDoAcompanhado(agenda.acompanhadoId)
      for (const conta of contas) await enfileirarAtualizacao(conta, agenda.limitePorConta)
      await db
        .update(agendas)
        .set({ ultimaEm: agora, proximaEm: new Date(agora.getTime() + agenda.intervaloDias * DIA_MS) })
        .where(eq(agendas.acompanhadoId, agenda.acompanhadoId))
    })
    rodadas++
  }
  return rodadas
}

let relogio: NodeJS.Timeout | null = null

/** Liga o relógio da agenda: confere a cada 10 minutos (a primeira vez, 30 segundos depois de ligar). Não prende o processo. */
export function iniciarAgenda() {
  if (relogio || process.env.VITEST) return
  const conferir = () => void verificarAgendas().catch((e: unknown) => console.error("[agenda]", e instanceof Error ? e.message : e))
  setTimeout(conferir, 30_000).unref()
  relogio = setInterval(conferir, 10 * 60_000)
  relogio.unref()
}
