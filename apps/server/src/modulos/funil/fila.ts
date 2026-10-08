import { and, eq, inArray, sql } from "drizzle-orm"
import { db } from "../../db"
import { tarefas, type StatusTarefa } from "../../db/schema"
import { doProjeto } from "../../projeto-atual"
import type { Executor } from "../pesquisa/acoes-comum"

/**
 * O funil espera pelo que a Pesquisa faz na fila dela. Estas perguntas sobre a fila separam "ainda anda" de "parou de vez":
 * uma tarefa da Pesquisa que esgotou as tentativas (a Apify fora do ar, por exemplo) deixa a busca, as páginas ou o pedido no meio do
 * caminho, sem marcá-los como falhados, e o funil ficaria esperando para sempre. O mesmo vale para a tarefa que ficou `rodando` por
 * causa de uma queda do servidor (um zumbi).
 */

/** Em que campo da carga a tarefa guarda o que ela trata. */
export type CampoDaCarga = "buscaId" | "paginaId" | "pedidoId" | "funilId" | "publicacaoId" | "cruzamentoId"

/** Os tipos de tarefa que o funil espera ou revive. */
export type TipoDeEspera = "buscar_google" | "varrer_paginas_google" | "ler_paginas_google" | "descrever_pagina_google" | "coletar_anuncios" | "baixar_midia" | "ler_publicacao" | "classificar_publicacao" | "funil_avancar" | "consultar_transparencia"

/** Uma tarefa `rodando` há mais que isto (sem tocar em `atualizado_em`) é um zumbi: a fila a devolve depois de 15 minutos na subida. */
export const ZUMBI_APOS_MIN = 15

export type Leitor = Pick<Executor, "select">

const daCarga = (campo: CampoDaCarga) => sql<string>`${tarefas.carga}->>${sql.raw(`'${campo}'`)}`

const tarefasDe = (tipo: TipoDeEspera, campo: CampoDaCarga, valores: string[], status: StatusTarefa[]) =>
  and(eq(tarefas.tipo, tipo), doProjeto(tarefas.espacoId), inArray(daCarga(campo), valores), inArray(tarefas.status, status))

/**
 * Há uma tarefa deste tipo, para algum destes valores, na fila ou rodando? Com `zumbiAposMin`, a que está `rodando` há mais que isso
 * não conta (foi uma queda, e quem a recupera é a fila ou o "Continuar").
 */
export async function temTarefaViva(tipo: TipoDeEspera, campo: CampoDaCarga, valores: string[], ex: Leitor = db, zumbiAposMin?: number): Promise<boolean> {
  if (valores.length === 0) return false
  const viva =
    zumbiAposMin === undefined
      ? inArray(tarefas.status, ["pendente", "rodando"])
      : sql`(${tarefas.status} = 'pendente' or (${tarefas.status} = 'rodando' and ${tarefas.atualizadoEm} > now() - make_interval(mins => ${zumbiAposMin})))`
  const [achada] = await ex
    .select({ id: tarefas.id })
    .from(tarefas)
    .where(and(eq(tarefas.tipo, tipo), doProjeto(tarefas.espacoId), inArray(daCarga(campo), valores), viva))
    .limit(1)
  return Boolean(achada)
}

/**
 * A tarefa que cuidava disto parou de vez? Nenhuma na fila nem rodando e alguma falhada: devolve o erro dela (texto vazio quando ela não
 * guardou nenhum). Nulo quando a espera faz sentido, porque a tarefa anda ou nunca existiu.
 */
export async function motivoDaTarefaParada(tipo: TipoDeEspera, campo: CampoDaCarga, valores: string[]): Promise<string | null> {
  if (valores.length === 0 || (await temTarefaViva(tipo, campo, valores))) return null
  const [falhada] = await db.select({ erro: tarefas.erro }).from(tarefas).where(tarefasDe(tipo, campo, valores, ["falhou"])).limit(1)
  return falhada ? (falhada.erro ?? "") : null
}

export interface TarefaDaFila {
  id: string
  /** O valor da carga a que ela se refere (o id da busca, da página ou do pedido). */
  valor: string
  carga: Record<string, unknown>
  criadoEm: Date
  /** Na fila, ou rodando há menos de 15 minutos. */
  viva: boolean
  /** Falhou, ou ficou `rodando` há mais de 15 minutos (um zumbi). */
  parada: boolean
  /** A execução do Apify desta tarefa, quando ela já chegou a iniciar uma (e a pagar). */
  runId: string | null
}

/** Cada tarefa de um tipo (na fila, rodando ou falhada) para estes valores, já dita viva ou parada. */
export async function tarefasDoTipo(tipo: TipoDeEspera, campo: CampoDaCarga, valores: string[], ex: Leitor = db): Promise<TarefaDaFila[]> {
  if (valores.length === 0) return []
  const linhas = await ex
    .select({ id: tarefas.id, status: tarefas.status, carga: tarefas.carga, valor: daCarga(campo), criadoEm: tarefas.criadoEm, atualizadoEm: tarefas.atualizadoEm })
    .from(tarefas)
    .where(tarefasDe(tipo, campo, valores, ["pendente", "rodando", "falhou"]))
  const limite = Date.now() - ZUMBI_APOS_MIN * 60_000
  return linhas.map((l) => {
    const zumbi = l.status === "rodando" && l.atualizadoEm.getTime() <= limite
    return {
      id: l.id,
      valor: l.valor,
      carga: l.carga,
      criadoEm: l.criadoEm,
      viva: l.status === "pendente" || (l.status === "rodando" && !zumbi),
      parada: l.status === "falhou" || zumbi,
      runId: typeof l.carga.runId === "string" && l.carga.runId ? l.carga.runId : null,
    }
  })
}

export type TarefaParada = TarefaDaFila

/**
 * As tarefas paradas de um tipo, uma por valor: as que `falhou` ou ficaram `rodando` há mais de 15 minutos, quando NENHUMA outra do
 * mesmo valor anda (na fila, ou rodando há menos de 15 minutos). Dessas, a mais recente de cada valor.
 */
export async function tarefasParadas(tipo: TipoDeEspera, campo: CampoDaCarga, valores: string[], ex: Leitor = db): Promise<TarefaParada[]> {
  const porValor = new Map<string, TarefaDaFila[]>()
  for (const l of await tarefasDoTipo(tipo, campo, valores, ex)) porValor.set(l.valor, [...(porValor.get(l.valor) ?? []), l])
  const saida: TarefaParada[] = []
  for (const grupo of porValor.values()) {
    if (grupo.some((l) => l.viva)) continue
    const mais = grupo.filter((l) => l.parada).sort((a, b) => b.criadoEm.getTime() - a.criadoEm.getTime())[0]
    if (mais) saida.push(mais)
  }
  return saida
}

/** Devolve as tarefas à fila, como novas (sem tentativas gastas e prontas já). A mesma tarefa continua de onde parou: com `runId` na carga, o job retoma a execução do Apify em vez de pagar outra. */
export async function reviver(ex: Pick<Executor, "update">, ids: string[]) {
  if (ids.length === 0) return
  await ex
    .update(tarefas)
    .set({ status: "pendente", tentativas: 0, erro: null, rodarApos: sql`now()`, atualizadoEm: sql`now()` })
    .where(and(inArray(tarefas.id, ids), inArray(tarefas.status, ["falhou", "rodando"])))
}

/**
 * Tira da fila as tarefas ainda `pendente` e SEM execução do Apify (o gasto não começou): viram `falhou`, com o motivo. As que já têm
 * `runId` continuam (o gasto foi feito, e o resultado fica guardado). Devolve a carga de cada uma que saiu.
 */
export async function cancelarPendentes(ex: Pick<Executor, "select" | "update">, tipo: TipoDeEspera, campo: CampoDaCarga, valores: string[], motivo: string): Promise<Record<string, unknown>[]> {
  if (valores.length === 0) return []
  const linhas = await ex
    .select({ id: tarefas.id, carga: tarefas.carga })
    .from(tarefas)
    .where(and(tarefasDe(tipo, campo, valores, ["pendente"]), sql`${tarefas.carga}->>'runId' is null`))
  if (linhas.length === 0) return []
  const saidas = await ex
    .update(tarefas)
    .set({ status: "falhou", erro: motivo, atualizadoEm: sql`now()` })
    .where(and(inArray(tarefas.id, linhas.map((l) => l.id)), eq(tarefas.status, "pendente")))
    .returning({ id: tarefas.id })
  const foram = new Set(saidas.map((s) => s.id))
  return linhas.filter((l) => foram.has(l.id)).map((l) => l.carga)
}
