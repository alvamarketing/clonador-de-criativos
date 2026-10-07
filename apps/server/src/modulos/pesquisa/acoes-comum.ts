import { and, eq, sql } from "drizzle-orm"
import { orcamentoUsdDia } from "../../ajustes"
import { gastoDoDia } from "../../custos"
import { db } from "../../db"
import { tarefas } from "../../db/schema"
import { projetoAtual, doProjeto } from "../../projeto-atual"
import { statusSegredos } from "../../segredos"
import { buscasGoogle, paginasGoogle } from "./schema"

/**
 * Peças comuns das ações da Pesquisa (criar busca, varrer, ler, pedir anúncios). As rotas e o módulo Funil chamam as mesmas funções,
 * então a regra de cada gasto (chaves, limite do dia, reserva das páginas) mora num lugar só.
 */

/** Quem executa as escritas de uma ação: o banco, ou uma transação que quem chama já abriu (o Funil, para reservar e enfileirar de uma vez). */
export type Executor = Pick<typeof db, "select" | "insert" | "update" | "delete">

/** O que quem chama pode combinar com a ação. */
export interface Contexto {
  /** Transação aberta por quem chama. Sem ela, a ação abre a própria: a reserva e a tarefa na fila nascem juntas ou nenhuma nasce. */
  tx?: Executor
}

export type CodigoDeErro =
  | "corpo_invalido"
  | "termo_invalido"
  | "site_invalido"
  | "pagina_invalida"
  | "sem_palavra"
  | "pais_invalido"
  | "sem_paginas"
  | "falta_apify"
  | "falta_openrouter"
  | "marca_precisa_criacao"
  | "marca_nao_encontrada"
  | "limite_do_dia"
  | "nao_encontrada"
  | "busca_nao_pronta"
  | "nada_para_varrer"
  | "nenhuma_escolhida"
  | "muitas_paginas"
  | "pedido_nao_coletado"
  | "sem_enderecos_de_midia"

/** Uma recusa: o status HTTP, a mensagem e o código que a rota devolve (o código serve a quem chama sem ser rota). */
export interface FalhaDeAcao {
  ok: false
  status: 400 | 404 | 409
  codigo: CodigoDeErro
  erro: string
}

export type ResultadoDeAcao<T> = ({ ok: true } & T) | FalhaDeAcao

export const falha = (status: FalhaDeAcao["status"], codigo: CodigoDeErro, erro: string): FalhaDeAcao => ({ ok: false, status, codigo, erro })

/** Roda `funcao` na transação de quem chama; sem ela, abre uma. */
export function emTransacao<T>(contexto: Contexto, funcao: (ex: Executor) => Promise<T>): Promise<T> {
  return contexto.tx ? funcao(contexto.tx) : db.transaction((tx) => funcao(tx))
}

/** Põe uma tarefa na fila dentro da transação dada. É o `enfileirar` do núcleo, mas na mesma transação da reserva que a motivou. */
export async function enfileirarEm(ex: Executor, tipo: string, carga: Record<string, unknown>, opcoes: { maxTentativas?: number } = {}) {
  await ex.insert(tarefas).values({ espacoId: projetoAtual(), tipo, carga, maxTentativas: opcoes.maxTentativas ?? 5 })
}

export async function chavesConfiguradas() {
  return Object.fromEntries((await statusSegredos()).map((s) => [s.provedor, s.configurada])) as Record<string, boolean>
}

/** O gasto passaria do limite do dia? Devolve o limite e o gasto de hoje quando passa. */
export async function conferirLimite(custoUsd: number): Promise<{ limite: number; hoje: number } | null> {
  const hoje = await gastoDoDia()
  const limite = await orcamentoUsdDia()
  return hoje + custoUsd > limite ? { limite, hoje } : null
}

/** Teto de gasto da busca: uma vez e meia a estimativa. O provider ainda sobe para o mínimo que o Apify aceita. */
export const tetoDaBusca = (estimativaUsd: number) => Math.max(0.05, Math.round(estimativaUsd * 1.5 * 1000) / 1000)

/** "Esta busca, se for do projeto atual." De outro projeto a busca não aparece: as rotas respondem "não encontrada", nunca "proibido". */
export const buscaDoProjeto = (id: string) => and(eq(buscasGoogle.id, id), doProjeto(buscasGoogle.espacoId))

/** A leitura funda aceita página ainda não lida, que falhou ou que a varredura já abriu. */
export const STATUS_QUE_SE_LEEM = ["nao_lida", "falhou", "varrida"] as const
/** Páginas cuja marca de leitura pode mudar: as que a leitura funda aceita e as que a varredura está abrindo agora (a marca antiga não deve ir para dentro do "Ler N"). */
export const STATUS_QUE_ACEITAM_ESCOLHA = [...STATUS_QUE_SE_LEEM, "varrendo"] as const
/** O texto da página já está guardado (a varredura ou a leitura anterior a abriu): a leitura funda não paga a coleta de novo. */
export const jaAberta = sql<boolean>`(${paginasGoogle.texto} is not null)`
/** Só o indicador: o texto (até 60 KB por página) nunca sai nas listas. */
export const temTexto = sql<boolean>`(${paginasGoogle.texto} is not null)`
