import { and, desc, isNull, or, sql } from "drizzle-orm"
import { db } from "../../db"
import { tarefas } from "../../db/schema"
import { t } from "../../i18n"
import { doProjeto, projetoAtual } from "../../projeto-atual"
import { emPartes, legendaElegivel, travarContas, type Executor } from "./dados"
import { estimativaDaClassificacao, estimativaDeSeguidores, PERFIS_POR_EXECUCAO, passaDoLimite } from "./estimativa"
import { totalDeInteracoes } from "./pontos"
import { gostoContas, gostoItens } from "./schema"
import type { Estimativa } from "./tipos"

/**
 * Os dois passos pagos: ler seguidores (Apify) e classificar o conteúdo (Jev). A pessoa clica com o custo à vista; aqui se confere o
 * que a estimativa mostrou (chave e limite do dia) e se enfileira. Nada gasta antes disso, e um segundo clique não paga de novo.
 */

export const TAREFA_SEGUIDORES = "gosto_ler_seguidores"
export const TAREFA_CLASSIFICAR = "gosto_classificar_item"

/** Por quanto tempo o carimbo "na fila" de um item vale: depois disso, um novo pedido o enfileira de novo (a tarefa pode ter se perdido). */
export const VALIDADE_DO_CARIMBO_MIN = 20

export const ESCOPOS = ["recorrentes", "todas"] as const
export type Escopo = (typeof ESCOPOS)[number]

/** Uma recusa: o status HTTP e a mensagem que a rota devolve. */
export interface Recusa {
  ok: false
  status: 409
  erro: string
}
const recusa = (erro: string): Recusa => ({ ok: false, status: 409, erro })

const mensagemDoLimite = (e: Estimativa) => t("gosto.limiteDoDia", { limite: e.orcamentoUsdDia.toFixed(2), hoje: e.hojeUsd.toFixed(2), custo: e.totalUsd.toFixed(2) })

// ---- seguidores -----------------------------------------------------------------------------------------------------------------

/** As contas que estão num lote de seguidores na fila ou rodando: não entram em outro. */
const contasEmLoteAtivo = () =>
  sql`select jsonb_array_elements_text(${tarefas.carga}->'contaIds') from ${tarefas} where ${tarefas.tipo} = ${TAREFA_SEGUIDORES} and ${tarefas.status} in ('pendente', 'rodando') and ${tarefas.espacoId} = ${projetoAtual()}`

/**
 * Os ids das contas que o pedido alcança, as mais pesadas primeiro: sem seguidores lidos (uma conta "não encontrada" já foi lida e
 * não é cobrada de novo) e fora de lote ativo. `recorrentes` são as com duas ou mais interações.
 */
export async function contasParaLerSeguidores(escopo: Escopo, ex: Executor = db): Promise<string[]> {
  const linhas = await ex
    .select({ id: gostoContas.id, contagens: gostoContas.contagens, pontos: gostoContas.pontos, usuario: gostoContas.usuario })
    .from(gostoContas)
    .where(and(doProjeto(gostoContas.espacoId), isNull(gostoContas.seguidoresEm), sql`${gostoContas.id}::text not in (${contasEmLoteAtivo()})`))
    .orderBy(desc(gostoContas.pontos), gostoContas.usuario)
  return linhas.filter((l) => escopo === "todas" || totalDeInteracoes(l.contagens) >= 2).map((l) => l.id)
}

export async function estimarSeguidores(escopo: Escopo): Promise<Estimativa> {
  return estimativaDeSeguidores((await contasParaLerSeguidores(escopo)).length)
}

/** Confere a chave do Apify e o limite do dia e enfileira os lotes de até `PERFIS_POR_EXECUCAO` contas. Sem nada a ler, devolve zero tarefas. */
export async function pedirSeguidores(escopo: Escopo): Promise<{ ok: true; tarefas: number } | Recusa> {
  const alvo = await contasParaLerSeguidores(escopo)
  if (alvo.length === 0) return { ok: true, tarefas: 0 }
  const estimativa = await estimativaDeSeguidores(alvo.length)
  if (!estimativa.chaves.apify) return recusa(t("gosto.faltaApify"))
  if (passaDoLimite(estimativa)) return recusa(mensagemDoLimite(estimativa))

  const espacoId = projetoAtual()
  const criadas = await db.transaction(async (tx) => {
    // Dois cliques ao mesmo tempo esperam um pelo outro: o segundo já enxerga os lotes do primeiro e não enfileira as mesmas contas.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`gosto_seguidores:${espacoId}`}))`)
    const contaIds = await contasParaLerSeguidores(escopo, tx)
    const lotes = emPartes(contaIds, PERFIS_POR_EXECUCAO)
    if (lotes.length > 0) await tx.insert(tarefas).values(lotes.map((ids) => ({ espacoId, tipo: TAREFA_SEGUIDORES, carga: { contaIds: ids }, maxTentativas: 5 })))
    return lotes.length
  })
  return { ok: true, tarefas: criadas }
}

// ---- classificação --------------------------------------------------------------------------------------------------------------

/** O item já tem uma tarefa de classificação na fila ou rodando? Então um novo pedido não o enfileira de novo, nem com o carimbo vencido. */
const itemComTarefaViva = () =>
  sql`exists (select 1 from ${tarefas} where ${tarefas.tipo} = ${TAREFA_CLASSIFICAR} and ${tarefas.status} in ('pendente', 'rodando') and ${tarefas.espacoId} = ${projetoAtual()} and ${tarefas.carga}->>'itemId' = ${gostoItens.id}::text)`

/**
 * Item que ainda pede classificação: tem legenda, não foi classificado, não tem tarefa viva e não foi carimbado há menos de 20
 * minutos (um item cuja tarefa falhou espera o carimbo vencer antes de ser pedido de novo).
 */
const itemPendente = () =>
  and(
    doProjeto(gostoItens.espacoId),
    isNull(gostoItens.classificacao),
    legendaElegivel,
    or(isNull(gostoItens.classificandoEm), sql`${gostoItens.classificandoEm} < now() - make_interval(mins => ${VALIDADE_DO_CARIMBO_MIN})`),
    sql`not ${itemComTarefaViva()}`,
  )

export async function contarParaClassificar(): Promise<number> {
  const [linha] = await db.select({ n: sql<number>`count(*)::int` }).from(gostoItens).where(itemPendente())
  return linha?.n ?? 0
}

export async function estimarClassificacao(): Promise<Estimativa> {
  return estimativaDaClassificacao(await contarParaClassificar())
}

/**
 * Confere a chave do Jev e o limite do dia, carimba os itens como "na fila" e enfileira uma tarefa por item. O carimbo e a tarefa
 * nascem na mesma transação, e o UPDATE só pega item sem carimbo válido: um segundo clique logo depois não enfileira nada.
 */
export async function pedirClassificacao(): Promise<{ ok: true; tarefas: number } | Recusa> {
  const quantidade = await contarParaClassificar()
  if (quantidade === 0) return { ok: true, tarefas: 0 }
  const estimativa = await estimativaDaClassificacao(quantidade)
  if (!estimativa.chaves.jev) return recusa(t("gosto.faltaJev"))
  if (passaDoLimite(estimativa)) return recusa(mensagemDoLimite(estimativa))

  const espacoId = projetoAtual()
  const criadas = await db.transaction(async (tx) => {
    // Importar, apagar e pedir a classificação mexem em muitos itens de uma vez: esperam a vez uns dos outros (senão, deadlock).
    await travarContas(tx)
    const pegos = await tx.update(gostoItens).set({ classificandoEm: sql`now()` }).where(itemPendente()).returning({ id: gostoItens.id })
    for (const parte of emPartes(pegos, 500)) await tx.insert(tarefas).values(parte.map((p) => ({ espacoId, tipo: TAREFA_CLASSIFICAR, carga: { itemId: p.id }, maxTentativas: 5 })))
    return pegos.length
  })
  return { ok: true, tarefas: criadas }
}
