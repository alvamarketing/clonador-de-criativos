import { and, eq } from "drizzle-orm"
import { db } from "../../../db"
import { custos, tarefas } from "../../../db/schema"
import { baixarItens, esperarColeta } from "../../../providers/apify"
import { doProjeto, projetoAtual } from "../../../projeto-atual"
import type { Tarefa } from "../../../queue"
import { conferirOrcamento } from "../../pesquisa/jobs/google-comum"
import { iniciarTransparencia } from "../providers/apify-transparencia"
import { EM_ANDAMENTO, funilConcorrentes, funis, type GoogleDoConcorrente } from "../schema"
import {
  ANUNCIOS_POR_DOMINIO,
  custoDaTransparencia,
  normalizarTransparencia,
  resumirTransparencia,
  transparenciaQueFalhou,
  type AlvoDaTransparencia,
} from "../transparencia"

interface Carga {
  funilId: string
  cruzamentoId: string
  alvos: AlvoDaTransparencia[]
  tetoUsd: number
  /** Guardado assim que a consulta começa: se o servidor cair, a tarefa retoma a mesma consulta em vez de pagar outra. */
  runId?: string
}

const operacaoDoCusto = (runId: string) => `transparencia:${runId}`

async function jaCobrada(runId: string) {
  const [linha] = await db.select({ id: custos.id }).from(custos).where(and(eq(custos.operacao, operacaoDoCusto(runId)), doProjeto(custos.espacoId)))
  return Boolean(linha)
}

/**
 * `consultar_transparencia`: pergunta ao Transparency Center do Google, pelo Apify, quais anúncios existem para o domínio de cada oferta
 * e guarda o resumo em `funil_concorrentes.google.transparencia`. Não abre página nenhuma: só lê o que o ator devolve.
 *
 * Nunca derruba o funil por falta de resposta: se a execução do Apify falhou, cada domínio fica marcado como `falhou` (não consultado) e o
 * funil segue. O que é erro de verdade (chave recusada, sem crédito) sobe e a fila tenta de novo; esgotadas as tentativas, o funil mostra
 * o motivo e o "Continuar" retoma a mesma execução, se ela já existe.
 */
export async function consultarTransparencia(tarefa: Tarefa) {
  const carga = tarefa.carga as unknown as Carga
  let runId = carga.runId
  if (!runId) {
    // Funil cancelado, falhado ou apagado antes de a consulta começar: nada foi pago ainda, então nada se paga agora.
    const [funil] = await db.select({ estado: funis.estado }).from(funis).where(and(eq(funis.id, carga.funilId), doProjeto(funis.espacoId)))
    if (!funil || !EM_ANDAMENTO.includes(funil.estado)) return
    await conferirOrcamento(custoDaTransparencia(carga.alvos.length))
    const execucao = await iniciarTransparencia({ dominios: carga.alvos.map((a) => a.dominio), tetoUsd: carga.tetoUsd })
    runId = execucao.id
    await db.update(tarefas).set({ carga: { ...carga, runId } }).where(eq(tarefas.id, tarefa.id))
  }

  const fim = await esperarColeta(runId)
  const deuCerto = fim.status === "SUCCEEDED"
  const linhas = deuCerto ? await baixarItens(fim.defaultDatasetId, carga.alvos.length * ANUNCIOS_POR_DOMINIO) : []

  if (!(await jaCobrada(runId))) {
    await db.insert(custos).values({
      espacoId: projetoAtual(),
      provedor: "apify",
      modelo: "google-ads-transparency-scraper",
      operacao: operacaoDoCusto(runId),
      // Se o Apify ainda não fechou a conta, registra o teto da consulta (mais alto) em vez de zero.
      usd: (fim.usageTotalUsd || custoDaTransparencia(carga.alvos.length)).toFixed(6),
    })
  }

  const anuncios = normalizarTransparencia(linhas)
  for (const alvo of carga.alvos) {
    // Sem resposta do ator e sem nenhum anúncio lido, o domínio fica "não consultado": "sem anúncios" seria afirmar o que não se sabe.
    const resumo = !deuCerto && anuncios.length === 0 ? transparenciaQueFalhou(alvo.dominio) : resumirTransparencia(anuncios, alvo.dominio, carga.alvos.length)
    for (const id of alvo.concorrenteIds) {
      const [atual] = await db.select({ google: funilConcorrentes.google }).from(funilConcorrentes).where(eq(funilConcorrentes.id, id))
      const base: GoogleDoConcorrente = atual?.google ?? { anunciosPagos: false, posicao: null }
      await db.update(funilConcorrentes).set({ google: { ...base, transparencia: resumo } }).where(eq(funilConcorrentes.id, id))
    }
  }
}
