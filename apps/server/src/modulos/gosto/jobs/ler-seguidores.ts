import { and, eq, inArray, isNull } from "drizzle-orm"
import { orcamentoUsdDia } from "../../../ajustes"
import { gastoDoDia } from "../../../custos"
import { db } from "../../../db"
import { custos, tarefas } from "../../../db/schema"
import { t } from "../../../i18n"
import { doProjeto, projetoAtual } from "../../../projeto-atual"
import { ErroTemporario, type Tarefa } from "../../../queue"
import { baixarItens, esperarColeta } from "../../../providers/apify"
import { recalcularSugestoes, travarContas } from "../dados"
import { ausenteProvaQueNaoExiste, custoDeSeguidores, tetoDoLote } from "../estimativa"
import { iniciarPerfis, lerPerfis } from "../providers/apify-perfis"
import { gostoContas } from "../schema"

/** Folga ao baixar o resultado: o ator pode devolver mais de uma linha por conta. */
const PERFIS_A_MAIS = 50

const MODELO_DO_CUSTO = "instagram-profile-scraper"

interface Carga {
  contaIds?: string[]
  /** Guardados assim que a execução começa: se o servidor cair, a tarefa retoma a mesma execução em vez de pagar outra. */
  runId?: string
  tetoUsd?: number
}

/**
 * Acerta a linha de custo da execução: atualiza a que já existe (a provisória, gravada quando a execução começou) ou, se não houver,
 * cria. `usd` é o total que o Apify fechou; sem ele (a conta ainda não fechou), a linha fica como está.
 */
async function acertarCusto(runId: string, usd: number | undefined, estimativaUsd: number) {
  const operacao = `coletar:${runId}`
  const onde = and(eq(custos.provedor, "apify"), eq(custos.operacao, operacao), doProjeto(custos.espacoId))
  const [existente] = await db.select({ id: custos.id }).from(custos).where(onde)
  const real = typeof usd === "number" && usd > 0 ? usd : undefined
  if (existente) {
    if (real !== undefined) await db.update(custos).set({ usd: real.toFixed(6) }).where(eq(custos.id, existente.id))
    return
  }
  await db.insert(custos).values({ espacoId: projetoAtual(), provedor: "apify", modelo: MODELO_DO_CUSTO, operacao, usd: (real ?? estimativaUsd).toFixed(6) })
}

/**
 * Lê os seguidores de um lote de contas (até 50) numa execução só do Apify. Cada tarefa é independente: a falha de um lote não
 * derruba os outros. O custo é gravado como `apify` / `coletar:<runId>`, o padrão que a conferência de custos do núcleo corrige
 * depois com o total que o Apify fechou, e a linha nasce JUNTO com o runId (provisória, com a estimativa do lote): se a espera
 * falhar, o dinheiro gasto já está registrado. Depois da espera a mesma linha recebe o total do Apify.
 */
export async function lerSeguidores(tarefa: Tarefa) {
  const carga = tarefa.carga as Carga
  if (!carga.contaIds?.length) throw new Error(t("gosto.tarefa.semContas"))

  // Só as contas deste projeto que ainda não foram lidas (uma conta apagada, ou lida por outro caminho, não se paga de novo).
  const contas = await db
    .select({ id: gostoContas.id, usuario: gostoContas.usuario })
    .from(gostoContas)
    .where(and(doProjeto(gostoContas.espacoId), inArray(gostoContas.id, carga.contaIds), isNull(gostoContas.seguidoresEm)))

  let { runId, tetoUsd } = carga
  if (!runId) {
    if (contas.length === 0) return
    const gasto = await gastoDoDia()
    const limite = await orcamentoUsdDia()
    if (gasto + custoDeSeguidores(contas.length) > limite) {
      throw new ErroTemporario(t("nucleo.fila.orcamentoAtingido", { gasto: gasto.toFixed(3), limite: limite.toFixed(3) }), 3600, false)
    }
    tetoUsd = tetoDoLote(contas.length)
    const novoRunId = (await iniciarPerfis(contas.map((c) => c.usuario), tetoUsd)).id
    runId = novoRunId
    // A linha de custo provisória e o runId na carga nascem juntos (nada de rede no meio): ou os dois ficam, ou nenhum.
    await db.transaction(async (tx) => {
      await tx.insert(custos).values({ espacoId: projetoAtual(), provedor: "apify", modelo: MODELO_DO_CUSTO, operacao: `coletar:${novoRunId}`, usd: custoDeSeguidores(contas.length).toFixed(6) })
      await tx.update(tarefas).set({ carga: { ...carga, runId: novoRunId, tetoUsd } }).where(eq(tarefas.id, tarefa.id))
    })
  }

  const fim = await esperarColeta(runId)
  await acertarCusto(runId, fim.usageTotalUsd, custoDeSeguidores(contas.length))
  // Retomada em que todas as contas já foram gravadas (o servidor caiu no fim): só faltava acertar o custo.
  if (contas.length === 0) return

  const { perfis, comErro, erroSemUsuario } = lerPerfis(fim.status === "FAILED" ? [] : await baixarItens(fim.defaultDatasetId, contas.length + PERFIS_A_MAIS))
  if (perfis.size === 0) throw new Error(t(fim.status === "SUCCEEDED" ? "gosto.apify.vazio" : "gosto.apify.falhou"))

  const podeMarcarAusentes = ausenteProvaQueNaoExiste({
    status: fim.status,
    perfisValidos: perfis.size,
    erroSemUsuario,
    usageUsd: fim.usageTotalUsd,
    tetoUsd: tetoUsd ?? tetoDoLote(carga.contaIds.length),
  })

  const agora = new Date()
  await db.transaction(async (tx) => {
    await travarContas(tx)
    for (const conta of contas) {
      const p = perfis.get(conta.usuario)
      const onde = and(eq(gostoContas.id, conta.id), doProjeto(gostoContas.espacoId))
      if (p) {
        await tx
          .update(gostoContas)
          .set({ ...(p.nome ? { nome: p.nome } : {}), seguidores: p.seguidores, seguidoresEm: agora, seguidoresStatus: "ok", empresa: p.empresa, verificada: p.verificada, privada: p.privada, categoria: p.categoria })
          .where(onde)
      } else if (podeMarcarAusentes && !comErro.has(conta.usuario)) {
        // A execução foi um sucesso de verdade e esta conta não veio, sem erro: não existe mais, ou é inalcançável. Marcada como lida,
        // para não ser cobrada de novo.
        await tx.update(gostoContas).set({ seguidores: null, seguidoresEm: agora, seguidoresStatus: "nao_encontrada" }).where(onde)
      }
      // Qualquer outro caso (parou no teto, erro do ator, resultado parcial) deixa a conta sem leitura, e um novo pedido a alcança.
    }
  })
  await recalcularSugestoes(contas.map((c) => c.id))
}
