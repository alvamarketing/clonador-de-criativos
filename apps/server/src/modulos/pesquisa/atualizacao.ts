import { and, eq, inArray, sql } from "drizzle-orm"
import { db } from "../../db"
import { tarefas } from "../../db/schema"
import { doProjeto } from "../../projeto-atual"
import { enfileirar } from "../../queue"
import { perfis, publicacoes } from "./schema"
import { ehPlataforma, redeDe, type Plataforma } from "./redes"

const DIA_MS = 86_400_000

/** O Apify para sozinho neste valor, mesmo que a coleta tente gastar mais: 3 vezes a estimativa, no mínimo US$ 0,05. */
export function tetoDaColeta(plataforma: Plataforma, limite: number, atualizacao: boolean): number {
  return Math.max(0.05, Math.round(redeDe(plataforma).estimar(limite, atualizacao).coletaUsd * 3 * 1000) / 1000)
}

/**
 * De que data em diante buscar na atualização: a da publicação mais nova que já temos, menos 2 dias
 * (as últimas publicações ganham números novos). Sem nenhuma publicação datada, não há como filtrar: busca as mais recentes.
 */
export async function dataDaAtualizacao(perfilId: string): Promise<Date | null> {
  const [linha] = await db
    .select({ ultima: sql<Date | null>`max(${publicacoes.publicadoEm})` })
    .from(publicacoes)
    .where(and(eq(publicacoes.perfilId, perfilId), doProjeto(publicacoes.espacoId)))
  if (!linha?.ultima) return null
  return new Date(new Date(linha.ultima).getTime() - 2 * DIA_MS)
}

/** Já existe uma coleta desta conta na fila ou rodando? Duas ao mesmo tempo gastariam em dobro por nada. */
export async function coletaEmAndamento(perfilId: string): Promise<boolean> {
  const [linha] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(tarefas)
    .where(and(eq(tarefas.tipo, "coletar_perfil"), doProjeto(tarefas.espacoId), inArray(tarefas.status, ["pendente", "rodando"]), sql`${tarefas.carga}->>'perfilId' = ${perfilId}`))
  return (linha?.n ?? 0) > 0
}

export interface ContaParaColetar {
  id: string
  usuario: string
  plataforma: string
}

/** Põe na fila a coleta do que é novo numa conta. Devolve null se já há uma coleta dela andando. */
export async function enfileirarAtualizacao(conta: ContaParaColetar, limite: number): Promise<{ tarefaId: string } | null> {
  const plataforma: Plataforma = ehPlataforma(conta.plataforma) ? conta.plataforma : "instagram"
  if (await coletaEmAndamento(conta.id)) return null
  const desde = await dataDaAtualizacao(conta.id)
  const tarefa = await enfileirar("coletar_perfil", {
    perfilId: conta.id,
    usuario: conta.usuario,
    plataforma,
    limite,
    tetoUsd: tetoDaColeta(plataforma, limite, desde !== null),
    desde: desde ? desde.toISOString() : null,
  })
  return { tarefaId: tarefa.id }
}

/** Estimativa de atualizar um conjunto de contas: soma de cada uma. Conta que ainda não tem publicação datada conta como coleta inteira. */
export function estimarAtualizacao(contas: { plataforma: string; comData: boolean }[], limite: number) {
  let coletaUsd = 0
  let leituraUsd = 0
  for (const c of contas) {
    const e = redeDe(ehPlataforma(c.plataforma) ? c.plataforma : "instagram").estimar(limite, c.comData)
    coletaUsd += e.coletaUsd
    leituraUsd += e.leituraUsd
  }
  const r = (n: number) => Math.round(n * 10_000) / 10_000
  return { coletaUsd: r(coletaUsd), leituraUsd: r(leituraUsd), totalUsd: r(coletaUsd + leituraUsd) }
}

export async function contasDoAcompanhado(acompanhadoId: string) {
  return db.select().from(perfis).where(and(eq(perfis.acompanhadoId, acompanhadoId), doProjeto(perfis.espacoId))).orderBy(perfis.criadoEm)
}
