import { and, eq, isNull, or, sql } from "drizzle-orm"
import { orcamentoUsdDia } from "../../../ajustes"
import { gastoDoDia } from "../../../custos"
import { db } from "../../../db"
import { custos } from "../../../db/schema"
import { t } from "../../../i18n"
import { doProjeto, projetoAtual } from "../../../projeto-atual"
import { ErroTemporario, type Tarefa } from "../../../queue"
import { chamarJev, DIMENSOES, MODELO_JEV, USD_POR_TOKEN_JEV, type RespostaJev } from "../../../providers/jev"
import { temLegendaParaClassificar } from "../analise"
import { recalcularSugestoes } from "../dados"
import { USD_POR_ITEM_CLASSIFICADO } from "../estimativa"
import { CONFIANCA_MINIMA, estadoParaOJev, OPCOES_VALIDAS, PERGUNTAS_DO_GOSTO } from "../perguntas"
import { gostoItens } from "../schema"
import type { Classificacao } from "../tipos"

/** A resposta do Jev numa pergunta de escolha, já conferida: opção que não existe, ou confiança baixa, vira `incerto`. */
function escolhaConferida(r: RespostaJev, pergunta: string): { valor: string; confianca: number } | null {
  const a = r.answers?.[pergunta]
  if (a?.type !== "choice") return null
  const confianca = Math.round(a.confidence * 1000) / 1000
  const valida = OPCOES_VALIDAS[pergunta]?.has(a.choice) === true
  return { valor: valida && confianca >= CONFIANCA_MINIMA ? a.choice : "incerto", confianca }
}

/** Por quanto tempo uma tarefa reserva o item enquanto fala com o Jev. Menos que a recuperação de tarefa travada do núcleo (15 minutos). */
export const RESERVA_DO_ITEM_MIN = 10

/**
 * Reserva o item para esta tarefa, de forma atômica e sem segurar transação durante a chamada ao Jev: um UPDATE condicional move o
 * carimbo `classificando_em` para o futuro, e só uma das tarefas do mesmo item vence (a outra enxerga a reserva e sai). O carimbo
 * posto pelo pedido é da hora do pedido, portanto já está no passado. Quem reservou e falhou devolve a reserva em `liberarItem`.
 */
async function reservarItem(itemId: string): Promise<boolean> {
  const reservados = await db
    .update(gostoItens)
    .set({ classificandoEm: sql`now() + make_interval(mins => ${RESERVA_DO_ITEM_MIN})` })
    .where(and(eq(gostoItens.id, itemId), doProjeto(gostoItens.espacoId), isNull(gostoItens.classificacao), or(isNull(gostoItens.classificandoEm), sql`${gostoItens.classificandoEm} <= now()`)))
    .returning({ id: gostoItens.id })
  return reservados.length === 1
}

/** A tarefa falhou: o carimbo volta a ser "agora" (vale 20 minutos como o de um pedido) e a reserva some. */
async function liberarItem(itemId: string): Promise<void> {
  await db
    .update(gostoItens)
    .set({ classificandoEm: sql`now()` })
    .where(and(eq(gostoItens.id, itemId), doProjeto(gostoItens.espacoId), isNull(gostoItens.classificacao)))
}

/**
 * Classifica UM item: o Jev recebe só a legenda (até 1.500 caracteres, com as menções @ trocadas por @conta) e o formato, e responde
 * a natureza e as oito dimensões da Pesquisa. Idempotente: item apagado ou já classificado não gasta nada, e duas tarefas do mesmo
 * item nunca chamam o Jev juntas (veja `reservarItem`). O custo (estimado até ser medido) é gravado como `jev` / `classificar_gosto`
 * assim que a chamada volta, e a sugestão da conta é refeita no fim.
 */
export async function classificarItem(tarefa: Tarefa) {
  const { itemId } = tarefa.carga as { itemId?: string }
  if (!itemId) throw new Error(t("gosto.tarefa.semItem"))
  const [item] = await db.select().from(gostoItens).where(and(eq(gostoItens.id, itemId), doProjeto(gostoItens.espacoId)))
  if (!item || item.classificacao) return
  if (!temLegendaParaClassificar(item.legenda)) {
    await db.update(gostoItens).set({ classificandoEm: null }).where(eq(gostoItens.id, item.id))
    return
  }

  const gasto = await gastoDoDia()
  const limite = await orcamentoUsdDia()
  if (gasto + USD_POR_ITEM_CLASSIFICADO > limite) {
    throw new ErroTemporario(t("nucleo.fila.orcamentoAtingido", { gasto: gasto.toFixed(3), limite: limite.toFixed(3) }), 3600, false)
  }
  if (!(await reservarItem(item.id))) return

  try {
    const r = await chamarJev(estadoParaOJev(item.legenda, item.formato), PERGUNTAS_DO_GOSTO)
    const tokens = r.usage?.input_tokens ?? 0
    const modelo = r.model ?? MODELO_JEV
    await db.insert(custos).values({ espacoId: projetoAtual(), provedor: "jev", modelo, operacao: "classificar_gosto", tokensEntrada: tokens, tokensSaida: 0, usd: (tokens * USD_POR_TOKEN_JEV).toFixed(6) })

    const natureza = escolhaConferida(r, "natureza")
    const labels: Classificacao["labels"] = {}
    for (const dimensao of DIMENSOES) {
      const e = escolhaConferida(r, dimensao)
      if (e) labels[dimensao] = e
    }
    // Sem nenhuma resposta de escolha o Jev não classificou nada: a tarefa falha (e tenta de novo) em vez de gravar uma classificação vazia.
    if (!natureza && Object.keys(labels).length === 0) throw new Error(t("gosto.jev.semResposta"))

    const classificacao: Classificacao = { natureza: natureza?.valor ?? "incerto", labels, modelo }
    await db.update(gostoItens).set({ classificacao, classificadoEm: new Date(), classificandoEm: null }).where(and(eq(gostoItens.id, item.id), doProjeto(gostoItens.espacoId)))
  } catch (e) {
    await liberarItem(item.id)
    throw e
  }
  await recalcularSugestoes([item.contaId])
}
