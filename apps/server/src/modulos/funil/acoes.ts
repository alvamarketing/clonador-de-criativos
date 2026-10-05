import { and, eq, inArray, sql } from "drizzle-orm"
import { orcamentoUsdDia } from "../../ajustes"
import { gastoDoDia } from "../../custos"
import { db } from "../../db"
import { t } from "../../i18n"
import { doProjeto, projetoAtual } from "../../projeto-atual"
import { chavesConfiguradas, enfileirarEm, type Executor } from "../pesquisa/acoes-comum"
import { ehPaisBusca, limparTermo } from "../pesquisa/google"
import type { StatusLeituraPagina } from "../pesquisa/google-tipos"
import { buscasGoogle, paginasGoogle, pedidos } from "../pesquisa/schema"
import { CONCORRENTES_COM_BUSCA_PADRAO, estimarFunil, gastoDesde, gastoDoFunil, tetoDoFunil } from "./estimativa"
import { cancelarPendentes, reviver, tarefasDoTipo, tarefasParadas, temTarefaViva, ZUMBI_APOS_MIN } from "./fila"
import { EM_ANDAMENTO, MAX_TENTATIVAS_DA_TAREFA } from "./jobs/avancar"
import { funilConcorrentes, funis, type EstadoDoFunil, type OpcoesDoFunil } from "./schema"

/** Uma recusa: o status HTTP e a mensagem que a rota devolve. */
export interface Recusa {
  ok: false
  status: 400 | 404 | 409
  erro: string
}
const recusa = (status: Recusa["status"], erro: string): Recusa => ({ ok: false, status, erro })

const funilDoProjeto = (id: string) => and(eq(funis.id, id), doProjeto(funis.espacoId))

/** O motivo que o funil dá às tarefas e aos pedidos da Pesquisa que ele tira da fila ao ser cancelado. */
const MOTIVO_DO_CANCELAMENTO = "Cancelado pelo funil"

/** Há outro funil do projeto em andamento? Só um por vez: dois ao mesmo tempo dobrariam o gasto sem a pessoa ver. */
async function haFunilEmAndamento(ex: Pick<Executor, "select">, menosEste?: string): Promise<boolean> {
  const linhas = await ex.select({ id: funis.id }).from(funis).where(and(doProjeto(funis.espacoId), inArray(funis.estado, [...EM_ANDAMENTO])))
  return linhas.some((l) => l.id !== menosEste)
}

/** O banco recusou por causa do índice único "um funil em andamento por projeto" (duas chamadas ao mesmo tempo)? */
function ehViolacaoDeUnico(e: unknown): boolean {
  const causa = (e as { cause?: { code?: string } } | null)?.cause ?? (e as { code?: string } | null)
  return causa?.code === "23505"
}

/** Os avisos da estimativa: chave que falta, outro funil em andamento, limite do dia que não comporta e o que muda sem o Jev. Texto para a pessoa, já traduzido. */
export async function estimativaDoFunil(opcoes: OpcoesDoFunil) {
  const { etapas, totalUsd } = estimarFunil(opcoes)
  const chaves = await chavesConfiguradas()
  const hojeUsd = await gastoDoDia()
  const limite = await orcamentoUsdDia()
  const avisos: string[] = []
  if (!chaves.apify) avisos.push(t("pesquisa.chaves.faltaApify"))
  if ((opcoes.lerPaginas || opcoes.sintese) && !chaves.openrouter) avisos.push(t("funil.faltaOpenrouter"))
  if (await haFunilEmAndamento(db)) avisos.push(t("funil.jaHaFunilEmAndamento"))
  if (opcoes.concorrentes > CONCORRENTES_COM_BUSCA_PADRAO) avisos.push(t("funil.avisoAteN", { n: opcoes.concorrentes }))
  if (hojeUsd + totalUsd > limite) avisos.push(t("funil.limiteDoDia", { limite: limite.toFixed(2), hoje: hojeUsd.toFixed(2), custo: totalUsd.toFixed(2) }))
  if (!chaves.jev) avisos.push(t("funil.semJev"))
  return {
    etapas,
    totalUsd,
    hojeUsd,
    orcamentoUsdDia: limite,
    chaves: { apify: Boolean(chaves.apify), openrouter: Boolean(chaves.openrouter), jev: Boolean(chaves.jev) },
    avisos,
  }
}

/**
 * Cria o funil e enfileira o primeiro passo. É o clique da pessoa, com o custo à vista, que autoriza o gasto: aqui se confere o que a
 * estimativa mostrou (chaves e limite do dia) e que não há outro funil em andamento no projeto. O funil e a tarefa nascem na mesma
 * transação, e o índice único do banco segura a corrida de dois cliques ao mesmo tempo.
 */
export async function criarFunil(dados: { termo: string; pais: string } & OpcoesDoFunil): Promise<{ ok: true; id: string } | Recusa> {
  const termo = limparTermo(dados.termo)
  if (!termo) return recusa(400, t("pesquisa.google.termoInvalido"))
  const pais = dados.pais.trim().toLowerCase()
  if (!ehPaisBusca(pais)) return recusa(400, t("pesquisa.google.paisInvalido"))

  const chaves = await chavesConfiguradas()
  if (!chaves.apify) return recusa(409, t("pesquisa.chaves.faltaApify"))
  if ((dados.lerPaginas || dados.sintese) && !chaves.openrouter) return recusa(409, t("funil.faltaOpenrouter"))
  if (await haFunilEmAndamento(db)) return recusa(409, t("funil.jaHaFunilEmAndamento"))

  const opcoes: OpcoesDoFunil = {
    concorrentes: dados.concorrentes,
    anuncios: dados.anuncios,
    anunciosPorConcorrente: dados.anunciosPorConcorrente,
    lerPaginas: dados.lerPaginas,
    sintese: dados.sintese,
  }
  const { totalUsd } = estimarFunil(opcoes)
  const hoje = await gastoDoDia()
  const limite = await orcamentoUsdDia()
  if (hoje + totalUsd > limite) return recusa(409, t("funil.limiteDoDia", { limite: limite.toFixed(2), hoje: hoje.toFixed(2), custo: totalUsd.toFixed(2) }))

  try {
    const id = await db.transaction(async (tx) => {
      const [funil] = await tx.insert(funis).values({ espacoId: projetoAtual(), termo, pais, opcoes, estimativaUsd: totalUsd.toFixed(4) }).returning({ id: funis.id })
      await enfileirarEm(tx, "funil_avancar", { funilId: funil!.id }, { maxTentativas: MAX_TENTATIVAS_DA_TAREFA })
      return funil!.id
    })
    return { ok: true, id }
  } catch (e) {
    if (ehViolacaoDeUnico(e)) return recusa(409, t("funil.jaHaFunilEmAndamento"))
    throw e
  }
}

/** O que `reabrir` fez: quantas tarefas da Pesquisa voltaram à fila, e se mexeu em alguma página, pedido ou busca. */
interface Reaberto {
  revividas: number
  mexeu: boolean
}

/**
 * Reabre o que parou na etapa, sem nunca pagar duas vezes o que já começou:
 * - a tarefa da Pesquisa parada (esgotou as tentativas, ou ficou `rodando` há mais de 15 minutos por causa de uma queda) que JÁ tem
 *   execução do Apify na carga (`runId`, a execução já foi iniciada e paga) é REVIVIDA: a mesma tarefa volta à fila e o job a retoma
 *   pelo `runId`, sem pagar de novo. Na varredura, as páginas dela voltam a `varrendo`;
 * - sem `runId` (a execução nunca chegou ao Apify), o que ela tratava é recriado: busca nova, páginas fechadas de novo, pedido novo;
 * - o que a Pesquisa ainda faz (tarefa na fila ou rodando há pouco) fica como está: reabrir seria pagar duas vezes;
 * - só no funil que FALHOU: o que falhou de verdade (a busca, a página que não abriu, a leitura que não saiu, a síntese) volta a poder
 *   ser tentado, uma vez por clique. O pedido que já foi coletado, ou que "falhou" por não haver anúncios, nunca se repete. Num funil
 *   que anda (só a tarefa dele sumiu, ou a da Pesquisa é um zumbi) nada que falhou é refeito: falha de verdade é decisão do clique em
 *   um funil que parou.
 */
async function reabrir(tx: Executor, funil: typeof funis.$inferSelect, etapa: EstadoDoFunil, emFalha: boolean): Promise<Reaberto> {
  const saida: Reaberto = { revividas: 0, mexeu: false }
  const reviveTodas = async (paradas: { id: string }[]) => {
    await reviver(tx, paradas.map((p) => p.id))
    saida.revividas += paradas.length
  }
  /** Conta o que um UPDATE mudou de verdade. */
  const mudou = (linhas: unknown[]) => {
    if (linhas.length > 0) saida.mexeu = true
  }

  if (etapa === "buscando" && funil.buscaId) {
    const [busca] = await tx.select({ status: buscasGoogle.status }).from(buscasGoogle).where(and(eq(buscasGoogle.id, funil.buscaId), doProjeto(buscasGoogle.espacoId)))
    let refazer = emFalha && (!busca || busca.status === "falhou")
    if (busca?.status === "buscando") {
      const [parada] = await tarefasParadas("buscar_google", "buscaId", [funil.buscaId], tx)
      if (parada?.runId) await reviveTodas([parada])
      else if (parada) refazer = true
    }
    if (refazer) mudou(await tx.update(funis).set({ buscaId: null }).where(funilDoProjeto(funil.id)).returning({ id: funis.id }))
  }

  if ((etapa === "varrendo" || etapa === "lendo") && funil.buscaId) {
    const buscaId = funil.buscaId
    const paginaIds = (await tx.select({ paginaId: funilConcorrentes.paginaId }).from(funilConcorrentes).where(eq(funilConcorrentes.funilId, funil.id))).flatMap((c) => (c.paginaId ? [c.paginaId] : []))
    if (paginaIds.length > 0) {
      const dosConcorrentes = and(inArray(paginasGoogle.id, paginaIds), eq(paginasGoogle.buscaId, buscaId))
      const semTexto = sql`${paginasGoogle.texto} is null`
      const comTexto = sql`${paginasGoogle.texto} is not null`
      const idDe = (linhas: { id: string }[]) => linhas.map((l) => l.id)
      if (etapa === "varrendo") {
        const [parada] = await tarefasParadas("varrer_paginas_google", "buscaId", [buscaId], tx)
        const viva = await temTarefaViva("varrer_paginas_google", "buscaId", [buscaId], tx, ZUMBI_APOS_MIN)
        let aRefazer: StatusLeituraPagina[] = [...(emFalha ? (["falhou"] as const) : []), ...(viva ? [] : (["varrendo"] as const))]
        if (parada?.runId) {
          // A varredura já abriu o Apify (e pagou): ela é revivida, e as páginas dela, que a falha marcou, voltam a `varrendo`.
          const dela = Array.isArray(parada.carga.paginaIds) ? (parada.carga.paginaIds as string[]).filter((p) => paginaIds.includes(p)) : []
          if (dela.length > 0) mudou(await tx.update(paginasGoogle).set({ statusLeitura: "varrendo", erro: null }).where(and(inArray(paginasGoogle.id, dela), eq(paginasGoogle.buscaId, buscaId), semTexto, inArray(paginasGoogle.statusLeitura, ["falhou", "varrendo"]))).returning({ id: paginasGoogle.id }))
          await reviveTodas([parada])
          // O que falhou e não é dela recomeça fechado; as dela já voltaram a `varrendo`.
          const naoDela = paginaIds.filter((p) => !dela.includes(p))
          if (emFalha && naoDela.length > 0) mudou(await tx.update(paginasGoogle).set({ statusLeitura: "nao_lida", erro: null }).where(and(inArray(paginasGoogle.id, naoDela), eq(paginasGoogle.buscaId, buscaId), semTexto, eq(paginasGoogle.statusLeitura, "falhou"))).returning({ id: paginasGoogle.id }))
          aRefazer = []
        }
        if (aRefazer.length > 0) mudou(await tx.update(paginasGoogle).set({ statusLeitura: "nao_lida", erro: null }).where(and(dosConcorrentes, semTexto, inArray(paginasGoogle.statusLeitura, aRefazer))).returning({ id: paginasGoogle.id }))
      } else {
        // A leitura não chama o Apify (as páginas já foram abertas): as tarefas paradas voltam à fila como estão, e o que elas já gravaram não se repete.
        const naFila = idDe(await tx.select({ id: paginasGoogle.id }).from(paginasGoogle).where(and(dosConcorrentes, eq(paginasGoogle.statusLeitura, "na_fila"))))
        const lendo = idDe(await tx.select({ id: paginasGoogle.id }).from(paginasGoogle).where(and(dosConcorrentes, eq(paginasGoogle.statusLeitura, "lendo"))))
        const voltam: string[] = []
        if (naFila.length > 0) {
          // A leitura vai em lotes (uma tarefa por lote): cada tarefa parada é revivida pelas páginas dela que ainda esperam, e uma página
          // nunca fica com duas tarefas (a mais nova vale). As páginas na fila que nenhuma tarefa cobre voltam a `varrida`.
          const dosLotes = await tarefasDoTipo("ler_paginas_google", "buscaId", [buscaId], tx)
          const doLote = (t: { carga: Record<string, unknown> }) => (Array.isArray(t.carga.paginaIds) ? (t.carga.paginaIds as string[]) : [])
          const cobertas = new Set<string>(dosLotes.filter((t) => t.viva).flatMap(doLote))
          for (const parada of dosLotes.filter((t) => t.parada).sort((a, b) => b.criadoEm.getTime() - a.criadoEm.getTime())) {
            const dela = doLote(parada).filter((p) => naFila.includes(p) && !cobertas.has(p))
            if (dela.length === 0) continue
            await reviveTodas([parada])
            for (const p of dela) cobertas.add(p)
          }
          voltam.push(...naFila.filter((p) => !cobertas.has(p)))
        }
        if (lendo.length > 0) {
          const paradas = await tarefasParadas("descrever_pagina_google", "paginaId", lendo, tx)
          await reviveTodas(paradas)
          for (const pagina of lendo) {
            if (paradas.some((p) => p.valor === pagina)) continue
            if (!(await temTarefaViva("descrever_pagina_google", "paginaId", [pagina], tx, ZUMBI_APOS_MIN))) voltam.push(pagina)
          }
        }
        // Falhou depois de abrir (com texto): volta a varrida, para a leitura tentar de novo. A que ficou sem nenhuma tarefa também.
        if (emFalha) voltam.push(...idDe(await tx.select({ id: paginasGoogle.id }).from(paginasGoogle).where(and(dosConcorrentes, comTexto, eq(paginasGoogle.statusLeitura, "falhou")))))
        if (voltam.length > 0) mudou(await tx.update(paginasGoogle).set({ statusLeitura: "varrida", erro: null }).where(inArray(paginasGoogle.id, voltam)).returning({ id: paginasGoogle.id }))
      }
    }
  }

  if (etapa === "anuncios") {
    // O pedido que ficou `coletando` e cuja tarefa parou: com `runId` a tarefa é revivida (o Apify já foi iniciado); sem ele, é um pedido
    // novo. O que falhou ou já foi coletado nunca se repete: um site sem anúncios também "falha" na Pesquisa, e pagar de novo não o mudaria.
    const concorrentes = await tx.select({ id: funilConcorrentes.id, pedidoId: funilConcorrentes.pedidoId }).from(funilConcorrentes).where(eq(funilConcorrentes.funilId, funil.id))
    const ids = concorrentes.flatMap((c) => (c.pedidoId ? [c.pedidoId] : []))
    const coletando = ids.length > 0 ? (await tx.select({ id: pedidos.id }).from(pedidos).where(and(inArray(pedidos.id, ids), eq(pedidos.status, "coletando"), doProjeto(pedidos.espacoId)))).map((p) => p.id) : []
    const paradas = await tarefasParadas("coletar_anuncios", "pedidoId", coletando, tx)
    await reviveTodas(paradas.filter((p) => p.runId))
    for (const pedido of coletando) {
      const parada = paradas.find((p) => p.valor === pedido)
      if (parada?.runId) continue
      if (!parada && (await temTarefaViva("coletar_anuncios", "pedidoId", [pedido], tx, ZUMBI_APOS_MIN))) continue
      mudou(await tx.update(funilConcorrentes).set({ pedidoId: null }).where(and(eq(funilConcorrentes.funilId, funil.id), eq(funilConcorrentes.pedidoId, pedido))).returning({ id: funilConcorrentes.id }))
    }
  }

  if (etapa === "sintetizando" && emFalha) {
    mudou(await tx.update(funis).set({ sinteseStatus: "nenhuma" }).where(and(funilDoProjeto(funil.id), inArray(funis.sinteseStatus, ["falhou", "gerando"]))).returning({ id: funis.id }))
  }
  return saida
}

/**
 * Volta o funil para a etapa em que ele parou e põe o passo na fila. Vale para o funil que falhou e para o que ficou parado em andamento
 * (a tarefa dele sumiu, ou a da Pesquisa que ele espera é um zumbi de uma queda). O que já foi pago e deu certo nunca se repete, e a
 * execução do Apify que já começou é retomada, não refeita (veja `reabrir`).
 *
 * O gasto do funil que falhou é medido até a hora da falha (e o teto vale para ele); ao continuar, o que o app gastou entre a falha e o
 * clique, que é de outra atividade do projeto, entra em `gasto_fora_usd` e nunca conta contra o funil.
 */
export async function continuarFunil(id: string): Promise<{ ok: true } | Recusa> {
  try {
    return await db.transaction(async (tx) => {
      // O funil fica travado até o fim da transação: dois cliques ao mesmo tempo passam um de cada vez, e o segundo já vê o que o primeiro fez.
      const [funil] = await tx.select().from(funis).where(funilDoProjeto(id)).for("update")
      if (!funil) return recusa(404, t("funil.naoEncontrado"))
      const falhou = funil.estado === "falhou"
      if (!falhou && !EM_ANDAMENTO.includes(funil.estado)) return recusa(409, t("funil.soContinuaFalhado"))
      const etapa = falhou ? funil.etapa : funil.estado
      if (!etapa) return recusa(409, t("funil.soContinuaFalhado"))

      if (falhou && funil.estimativaUsd !== null && (await gastoDoFunil(funil, funil.concluidoEm)) > tetoDoFunil(Number(funil.estimativaUsd))) {
        return recusa(409, t("funil.tetoJaEstourado"))
      }
      if (falhou && (await haFunilEmAndamento(tx, funil.id))) return recusa(409, t("funil.jaHaFunilEmAndamento"))

      const funilVivo = await temTarefaViva("funil_avancar", "funilId", [id], tx, ZUMBI_APOS_MIN)
      if (falhou) {
        const foraUsd = await gastoDesde(funil.concluidoEm ?? funil.atualizadoEm)
        await tx
          .update(funis)
          .set({ estado: etapa, erro: null, concluidoEm: null, gastoForaUsd: sql`${funis.gastoForaUsd} + ${foraUsd.toFixed(6)}`, atualizadoEm: new Date() })
          .where(funilDoProjeto(id))
      }
      const reaberto = await reabrir(tx, funil, etapa, falhou)
      // Funil em andamento com a tarefa viva e nada parado na Pesquisa: não há o que continuar.
      if (!falhou && funilVivo && reaberto.revividas === 0 && !reaberto.mexeu) return recusa(409, t("funil.soContinuaFalhado"))
      if (!funilVivo) {
        const [parada] = await tarefasParadas("funil_avancar", "funilId", [id], tx)
        if (parada) await reviver(tx, [parada.id])
        else await enfileirarEm(tx, "funil_avancar", { funilId: id }, { maxTentativas: MAX_TENTATIVAS_DA_TAREFA })
      }
      if (!falhou) await tx.update(funis).set({ atualizadoEm: new Date() }).where(funilDoProjeto(id))
      return { ok: true } as const
    })
  } catch (e) {
    // Continuar um funil que falhou, com outro já em andamento no projeto: o índice único do banco recusa.
    if (ehViolacaoDeUnico(e)) return recusa(409, t("funil.jaHaFunilEmAndamento"))
    throw e
  }
}

/**
 * Impede qualquer passo novo, e segura o que ainda não começou: as tarefas da Pesquisa deste funil ainda na fila e sem execução do
 * Apify (busca, varredura, leitura, coleta de anúncios) viram `falhou` ("Cancelado pelo funil"), e o que elas tratavam volta ao que era
 * (a busca e o pedido ficam `falhou`; as páginas, fechadas ou varridas). As que já têm `runId` seguem: o gasto foi feito, e o resultado
 * fica guardado na Pesquisa. A tarefa do funil que já estava na fila vê `cancelado` e não faz nada.
 */
export async function cancelarFunil(id: string): Promise<{ ok: true } | Recusa> {
  const funil = await db.transaction(async (tx) => {
    const [cancelado] = await tx
      .update(funis)
      .set({ estado: "cancelado", etapa: sql`${funis.estado}`, concluidoEm: new Date(), atualizadoEm: new Date() })
      .where(and(funilDoProjeto(id), inArray(funis.estado, [...EM_ANDAMENTO])))
      .returning()
    if (!cancelado) return null
    const buscaId = cancelado.buscaId
    const concorrentes = await tx.select({ paginaId: funilConcorrentes.paginaId, pedidoId: funilConcorrentes.pedidoId }).from(funilConcorrentes).where(eq(funilConcorrentes.funilId, id))
    const paginaIds = concorrentes.flatMap((c) => (c.paginaId ? [c.paginaId] : []))
    const pedidoIds = concorrentes.flatMap((c) => (c.pedidoId ? [c.pedidoId] : []))

    if (buscaId) {
      const busca = await cancelarPendentes(tx, "buscar_google", "buscaId", [buscaId], MOTIVO_DO_CANCELAMENTO)
      if (busca.length > 0) await tx.update(buscasGoogle).set({ status: "falhou", erro: MOTIVO_DO_CANCELAMENTO, atualizadoEm: new Date() }).where(and(eq(buscasGoogle.id, buscaId), eq(buscasGoogle.status, "buscando")))
      const noPasso = (carga: Record<string, unknown>) => (Array.isArray(carga.paginaIds) ? (carga.paginaIds as string[]) : [])
      for (const carga of await cancelarPendentes(tx, "varrer_paginas_google", "buscaId", [buscaId], MOTIVO_DO_CANCELAMENTO)) {
        const ids = noPasso(carga)
        if (ids.length > 0) await tx.update(paginasGoogle).set({ statusLeitura: "nao_lida", erro: null }).where(and(inArray(paginasGoogle.id, ids), eq(paginasGoogle.statusLeitura, "varrendo")))
      }
      for (const carga of await cancelarPendentes(tx, "ler_paginas_google", "buscaId", [buscaId], MOTIVO_DO_CANCELAMENTO)) {
        const ids = noPasso(carga)
        if (ids.length > 0) await tx.update(paginasGoogle).set({ statusLeitura: "varrida", erro: null }).where(and(inArray(paginasGoogle.id, ids), eq(paginasGoogle.statusLeitura, "na_fila")))
      }
    }
    for (const carga of await cancelarPendentes(tx, "descrever_pagina_google", "paginaId", paginaIds, MOTIVO_DO_CANCELAMENTO)) {
      if (typeof carga.paginaId === "string") await tx.update(paginasGoogle).set({ statusLeitura: "varrida", erro: null }).where(and(eq(paginasGoogle.id, carga.paginaId), eq(paginasGoogle.statusLeitura, "lendo")))
    }
    for (const carga of await cancelarPendentes(tx, "coletar_anuncios", "pedidoId", pedidoIds, MOTIVO_DO_CANCELAMENTO)) {
      if (typeof carga.pedidoId === "string") await tx.update(pedidos).set({ status: "falhou", erro: MOTIVO_DO_CANCELAMENTO, atualizadoEm: new Date() }).where(and(eq(pedidos.id, carga.pedidoId), eq(pedidos.status, "coletando")))
    }
    return cancelado
  })
  if (funil) return { ok: true }
  const [existe] = await db.select({ id: funis.id }).from(funis).where(funilDoProjeto(id))
  return existe ? recusa(409, t("funil.soCancelaEmAndamento")) : recusa(404, t("funil.naoEncontrado"))
}
