import { and, asc, eq, inArray, isNull } from "drizzle-orm"
import { db } from "../../../db"
import { t } from "../../../i18n"
import { doProjeto } from "../../../projeto-atual"
import { gerarJson } from "../../../providers/openrouter"
import type { Tarefa } from "../../../queue"
import { obterSegredo } from "../../../segredos"
import { ETIQUETAS_POR_LOTE, interpretarTiposDasEtiquetas, montarPromptDasEtiquetas, origemPelaPrioridade } from "../etiquetas-tipo"
import { etiquetas, type TipoDeEtiqueta } from "../schema"
import { conferirOrcamento, registrarCusto } from "./google-comum"

/** O lote inteiro custa por volta de US$ 0,0002: o teto serve só para conferir o limite do dia antes de gastar. */
const ESTIMATIVA_USD = 0.001

/**
 * Descobre, numa chamada só ao modelo de texto, se cada etiqueta do lote (até 40) é de uma PESSOA ou de um NEGÓCIO, e grava os tipos.
 * Pula a etiqueta que sumiu, a que a pessoa já classificou (ou apagou o tipo) e a que já tem tipo. Sem nenhuma a classificar, ou sem a
 * chave do OpenRouter, não faz nada e não falha. Valor inválido ou faltando na resposta deixa só aquela etiqueta em branco, e o
 * custo da chamada é registrado uma vez.
 */
export async function classificarEtiquetas(tarefa: Tarefa) {
  const { etiquetaIds } = tarefa.carga as { etiquetaIds?: unknown }
  if (!Array.isArray(etiquetaIds) || etiquetaIds.length === 0) throw new Error(t("pesquisa.jobs.semEtiquetaIds"))
  const ids = etiquetaIds.filter((id): id is string => typeof id === "string").slice(0, ETIQUETAS_POR_LOTE)

  const pendentes = await db
    .select({ id: etiquetas.id, nome: etiquetas.nome, prioridade: etiquetas.nomePrioridade })
    .from(etiquetas)
    .where(and(inArray(etiquetas.id, ids), doProjeto(etiquetas.espacoId), isNull(etiquetas.tipo), eq(etiquetas.tipoManual, false)))
    .orderBy(asc(etiquetas.criadoEm), asc(etiquetas.id))
  if (pendentes.length === 0) return
  if (!(await obterSegredo("openrouter"))) return

  await conferirOrcamento(ESTIMATIVA_USD)
  const resposta = await gerarJson(montarPromptDasEtiquetas(pendentes.map((e) => ({ nome: e.nome, origem: origemPelaPrioridade(e.prioridade) }))))
  await registrarCusto({
    provedor: "openrouter",
    modelo: resposta.modelo,
    operacao: "classificar_etiquetas",
    usd: resposta.usd,
    tokensEntrada: resposta.tokensEntrada,
    tokensSaida: resposta.tokensSaida,
  })

  const tipos = interpretarTiposDasEtiquetas(resposta.texto, pendentes.length)
  for (const tipo of ["pessoa", "negocio"] as const satisfies readonly TipoDeEtiqueta[]) {
    const doTipo = pendentes.filter((_, i) => tipos[i] === tipo).map((e) => e.id)
    if (doTipo.length === 0) continue
    // Só grava se a pessoa não escolheu o tipo enquanto o modelo respondia.
    await db
      .update(etiquetas)
      .set({ tipo })
      .where(and(inArray(etiquetas.id, doTipo), doProjeto(etiquetas.espacoId), eq(etiquetas.tipoManual, false), isNull(etiquetas.tipo)))
  }
}
