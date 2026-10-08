import { randomUUID } from "node:crypto"
import { and, asc, eq, inArray, sql } from "drizzle-orm"
import { orcamentoUsdDia } from "../../ajustes"
import { gastoDoDia } from "../../custos"
import { db } from "../../db"
import { t } from "../../i18n"
import { doProjeto, projetoAtual } from "../../projeto-atual"
import { chavesConfiguradas, conferirLimite, enfileirarEm, type Executor } from "../pesquisa/acoes-comum"
import { criarBuscaDePaginas } from "../pesquisa/acoes-google"
import { ehNumeroDePagina, estimarLeituraDeAnuncios, palavrasDoPedido } from "../pesquisa/anuncios"
import { ehPaisBusca, limparTermo } from "../pesquisa/google"
import type { StatusLeituraPagina } from "../pesquisa/google-tipos"
import { buscasGoogle, paginasGoogle, pedidos } from "../pesquisa/schema"
import {
  ANUNCIOS_NA_BUSCA_OPCOES,
  ANUNCIOS_NA_BUSCA_PADRAO,
  ANUNCIOS_NA_PAGINA_OPCOES,
  ANUNCIOS_NA_PAGINA_PADRAO,
  CONCORRENTES_COM_BUSCA_PADRAO,
  custoDaSintese,
  estimarFase2,
  estimarFunil,
  gastoDesde,
  gastoDoFunil,
  tetoDoFunil,
} from "./estimativa"
import { ANUNCIOS_POR_OFERTA_OPCOES, ANUNCIOS_POR_OFERTA_PADRAO, anunciosParaEstudar, resumoDoEstudo } from "./estudo"
import { cancelarPendentes, reviver, tarefasDoTipo, tarefasParadas, temTarefaViva, ZUMBI_APOS_MIN } from "./fila"
import { MAX_TENTATIVAS_DA_TAREFA } from "./jobs/avancar"
import { carregarAnunciosDoPedido } from "./mapa"
import { anunciosQueContam, dominiosDasOfertas, dominiosDosConcorrentes, rankearAnunciantes } from "./ranking"
import { EM_ANDAMENTO, funilCandidatos, funilConcorrentes, funis, modoDoFunil, partePorAnuncios, type EstadoDoFunil, type OpcoesDoFunil } from "./schema"
import { falhaDaExecucaoNoApify, falhaPorFaltaDeAnuncios, mensagemSemAnuncios, mensagemSemCandidatos } from "./sem-anuncios"
import { termoSeguro } from "./termo"
import { alvosSemResposta, custoDaTransparencia } from "./transparencia"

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

/**
 * Os avisos da estimativa: chave que falta, outro funil em andamento, limite do dia que não comporta e o que muda sem o Jev. Texto para
 * a pessoa, já traduzido. No modo `anuncios`, o que bloqueia a criação é só a Fase 1 (a busca de anúncios); a Fase 2 é conferida quando
 * a pessoa confirma quem entra, e a estimativa avisa desde já se o limite do dia vai ser pouco para ela.
 */
export async function estimativaDoFunil(opcoes: OpcoesDoFunil) {
  const { etapas, totalUsd, fase1Usd, fase2Usd } = estimarFunil(opcoes)
  const chaves = await chavesConfiguradas()
  const hojeUsd = await gastoDoDia()
  const limite = await orcamentoUsdDia()
  const avisos: string[] = []
  if (!chaves.apify) avisos.push(t("pesquisa.chaves.faltaApify"))
  if ((opcoes.lerPaginas || opcoes.sintese) && !chaves.openrouter) avisos.push(t("funil.faltaOpenrouter"))
  if (await haFunilEmAndamento(db)) avisos.push(t("funil.jaHaFunilEmAndamento"))
  if (opcoes.concorrentes > CONCORRENTES_COM_BUSCA_PADRAO && modoDoFunil(opcoes) === "google") avisos.push(t("funil.avisoAteN", { n: opcoes.concorrentes }))
  if (fase1Usd !== null && fase2Usd !== null) {
    if (hojeUsd + fase1Usd > limite) avisos.push(t("funil.limiteDoDiaColheita", { limite: limite.toFixed(2), hoje: hojeUsd.toFixed(2), custo: fase1Usd.toFixed(2) }))
    else if (hojeUsd + totalUsd > limite) avisos.push(t("funil.avisoFase2", { limite: limite.toFixed(2), custo: fase2Usd.toFixed(2) }))
  } else if (hojeUsd + totalUsd > limite) avisos.push(t("funil.limiteDoDia", { limite: limite.toFixed(2), hoje: hojeUsd.toFixed(2), custo: totalUsd.toFixed(2) }))
  if (!chaves.jev && modoDoFunil(opcoes) === "google") avisos.push(t("funil.semJev"))
  return {
    modo: modoDoFunil(opcoes),
    etapas,
    totalUsd,
    fase1Usd,
    fase2Usd,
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
 *
 * No modo `anuncios`, `termo` leva de 1 a 3 palavras separadas por vírgula (como o pedido de anúncios da Pesquisa), e só o custo da
 * Fase 1 (a busca de anúncios) é conferido contra o limite do dia: a Fase 2 é conferida quando a pessoa confirma quem entra.
 * No modo `pessoa`, `anunciante` é a página escolhida (o número, só dígitos de 5 a 25, e o nome), `termo` leva o nome dela e a Fase 1
 * puxa os anúncios ativos dessa página (30, 50 ou 100).
 */
export async function criarFunil(dados: { termo: string; pais: string } & OpcoesDoFunil): Promise<{ ok: true; id: string } | Recusa> {
  const modo = modoDoFunil(dados)
  let termo: string
  let anunciante: OpcoesDoFunil["anunciante"]
  if (modo === "pessoa") {
    const id = dados.anunciante?.id.trim() ?? ""
    const nome = (dados.anunciante?.nome ?? "").replace(/\s+/g, " ").trim().slice(0, 200)
    if (!ehNumeroDePagina(id) || nome.length < 1) return recusa(400, t("funil.corpoInvalido"))
    anunciante = { id, nome }
    // O nome da página vira o termo do funil (lista, busca de páginas); sem um termo que a Pesquisa aceite, o próprio nome, cortado.
    const limpo = limparTermo(dados.termo) ?? limparTermo(nome)
    if (!limpo) return recusa(400, t("pesquisa.google.termoInvalido"))
    termo = limpo
    if (dados.anunciosNaBusca !== undefined && !(ANUNCIOS_NA_PAGINA_OPCOES as readonly number[]).includes(dados.anunciosNaBusca)) return recusa(400, t("funil.corpoInvalido"))
    if (dados.anunciosPorOferta !== undefined && !(ANUNCIOS_POR_OFERTA_OPCOES as readonly number[]).includes(dados.anunciosPorOferta)) return recusa(400, t("funil.corpoInvalido"))
  } else if (modo === "anuncios") {
    const palavras = palavrasDoPedido(dados.termo)
    if (palavras.length === 0) return recusa(400, t("pesquisa.pedidos.semPalavra"))
    // O termo guardado é o das palavras unidas por ", ", e é com ele que o resto do caminho trabalha: confere a regra da Pesquisa (até 200
    // caracteres e 32 palavras) ANTES de pagar a Fase 1, e não depois, quando só a confirmação a recusaria.
    const unido = limparTermo(palavras.join(", "))
    if (!unido) return recusa(400, t("pesquisa.google.termoInvalido"))
    termo = unido
    if (dados.anunciosNaBusca !== undefined && !(ANUNCIOS_NA_BUSCA_OPCOES as readonly number[]).includes(dados.anunciosNaBusca)) return recusa(400, t("funil.corpoInvalido"))
  } else {
    const limpo = limparTermo(dados.termo)
    if (!limpo) return recusa(400, t("pesquisa.google.termoInvalido"))
    termo = limpo
  }
  const pais = dados.pais.trim().toLowerCase()
  if (!ehPaisBusca(pais)) return recusa(400, t("pesquisa.google.paisInvalido"))

  const chaves = await chavesConfiguradas()
  if (!chaves.apify) return recusa(409, t("pesquisa.chaves.faltaApify"))
  if ((dados.lerPaginas || dados.sintese) && !chaves.openrouter) return recusa(409, t("funil.faltaOpenrouter"))
  if (await haFunilEmAndamento(db)) return recusa(409, t("funil.jaHaFunilEmAndamento"))

  const opcoes: OpcoesDoFunil = {
    modo,
    concorrentes: dados.concorrentes,
    anuncios: dados.anuncios,
    anunciosPorConcorrente: dados.anunciosPorConcorrente,
    lerPaginas: dados.lerPaginas,
    sintese: dados.sintese,
    ...(modo === "anuncios" ? { anunciosNaBusca: dados.anunciosNaBusca ?? ANUNCIOS_NA_BUSCA_PADRAO, cruzarComGoogle: dados.cruzarComGoogle ?? true } : {}),
    ...(modo === "pessoa"
      ? { anunciosNaBusca: dados.anunciosNaBusca ?? ANUNCIOS_NA_PAGINA_PADRAO, anunciante, estudarAnuncios: dados.estudarAnuncios ?? true, anunciosPorOferta: dados.anunciosPorOferta ?? ANUNCIOS_POR_OFERTA_PADRAO, cruzarComGoogle: dados.cruzarComGoogle ?? true }
      : {}),
  }
  const { totalUsd, fase1Usd } = estimarFunil(opcoes)
  const hoje = await gastoDoDia()
  const limite = await orcamentoUsdDia()
  if (fase1Usd !== null) {
    if (hoje + fase1Usd > limite) return recusa(409, t("funil.limiteDoDiaColheita", { limite: limite.toFixed(2), hoje: hoje.toFixed(2), custo: fase1Usd.toFixed(2) }))
  } else if (hoje + totalUsd > limite) return recusa(409, t("funil.limiteDoDia", { limite: limite.toFixed(2), hoje: hoje.toFixed(2), custo: totalUsd.toFixed(2) }))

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

  // Modo `pessoa`, `cruzando`: a consulta ao Transparency Center é uma tarefa só, marcada em `busca_cruzamento_id` (veja `passoCruzandoPessoa`).
  // A parada com `runId` já pagou o Apify: é revivida e retoma a mesma execução. A que parou antes de iniciar (ou sumiu) solta a marca, e o
  // passo pede a consulta de novo. Os domínios que já têm resposta (inclusive `falhou`) nunca são consultados outra vez.
  if (etapa === "cruzando" && modoDoFunil(funil.opcoes) === "pessoa" && funil.buscaCruzamentoId) {
    const [parada] = await tarefasParadas("consultar_transparencia", "cruzamentoId", [funil.buscaCruzamentoId], tx)
    if (parada?.runId) await reviveTodas([parada])
    else if (!(await temTarefaViva("consultar_transparencia", "cruzamentoId", [funil.buscaCruzamentoId], tx, ZUMBI_APOS_MIN))) {
      mudou(await tx.update(funis).set({ buscaCruzamentoId: null }).where(funilDoProjeto(funil.id)).returning({ id: funis.id }))
    }
  }

  // `buscando` (modo google) e `cruzando` (modo anuncios) são uma busca no Google: a diferença é em que coluna do funil ela mora.
  if (etapa === "buscando" || (etapa === "cruzando" && modoDoFunil(funil.opcoes) !== "pessoa")) {
    const buscaDaEtapa = etapa === "buscando" ? funil.buscaId : funil.buscaCruzamentoId
    if (buscaDaEtapa) {
      const [busca] = await tx.select({ status: buscasGoogle.status }).from(buscasGoogle).where(and(eq(buscasGoogle.id, buscaDaEtapa), doProjeto(buscasGoogle.espacoId)))
      let refazer = emFalha && (!busca || busca.status === "falhou")
      if (busca?.status === "buscando") {
        const [parada] = await tarefasParadas("buscar_google", "buscaId", [buscaDaEtapa], tx)
        if (parada?.runId) await reviveTodas([parada])
        else if (parada) refazer = true
      }
      if (refazer) mudou(await tx.update(funis).set(etapa === "buscando" ? { buscaId: null } : { buscaCruzamentoId: null }).where(funilDoProjeto(funil.id)).returning({ id: funis.id }))
    }
  }

  if (etapa === "colhendo" && funil.pedidoId) {
    // O pedido de anúncios pela palavra. Coletado nunca se repete; o que falhou por não haver anúncios também não (a Meta já o mostrou vazio,
    // e o "Continuar" desse caso nem chega aqui: responde 409). A tarefa de coleta parada que JÁ tem `runId` (o Apify foi iniciado e cobrou)
    // é revivida, mesmo com o pedido `falhou` por um erro depois disso (ao baixar os anúncios, por exemplo): o pedido volta a `coletando` e
    // a mesma execução é retomada, sem pagar outra. É refeito, uma vez por clique, o pedido cuja tarefa nunca chegou ao Apify (ou sumiu) e o
    // que o Apify deu como falhado (retomar daria a mesma falha).
    const [pedido] = await tx.select({ status: pedidos.status, erro: pedidos.erro }).from(pedidos).where(and(eq(pedidos.id, funil.pedidoId), doProjeto(pedidos.espacoId)))
    const semAnuncios = pedido?.status === "falhou" && falhaPorFaltaDeAnuncios(pedido.erro)
    let refazer = emFalha && (!pedido || (pedido.status === "falhou" && !semAnuncios))
    if (pedido && !semAnuncios && pedido.status !== "coletado") {
      const [parada] = await tarefasParadas("coletar_anuncios", "pedidoId", [funil.pedidoId], tx)
      const viva = await temTarefaViva("coletar_anuncios", "pedidoId", [funil.pedidoId], tx, ZUMBI_APOS_MIN)
      // A execução que o próprio Apify deu como falhada não adianta retomar (daria a mesma falha): ela segue o caminho do pedido refeito.
      if (parada?.runId && !(pedido.status === "falhou" && falhaDaExecucaoNoApify(pedido.erro))) {
        if (pedido.status === "falhou") mudou(await tx.update(pedidos).set({ status: "coletando", erro: null, atualizadoEm: new Date() }).where(and(eq(pedidos.id, funil.pedidoId), doProjeto(pedidos.espacoId))).returning({ id: pedidos.id }))
        await reviveTodas([parada])
        refazer = false
      } else if (pedido.status === "coletando") {
        if (parada || !viva) refazer = true
      } else if (viva) {
        // Uma tentativa da coleta ainda anda: pedir outro pedido seria pagar duas vezes.
        refazer = false
      }
    }
    if (refazer) mudou(await tx.update(funis).set({ pedidoId: null }).where(funilDoProjeto(funil.id)).returning({ id: funis.id }))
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
 * O funil dos modos `anuncios` e `pessoa` falhou por não haver o que mapear (e repetir não adianta)? Devolve o conselho que o "Continuar" dá no lugar
 * de pagar de novo, ou nulo quando vale tentar:
 * - em `colhendo`, o pedido falhou porque a Meta não devolveu anúncio algum (um erro do Apify, ao contrário, vale tentar de novo);
 * - em `escolhendo`, o ranking dos anúncios que já estão guardados não tem nenhum candidato (gratuito de refazer, mas daria o mesmo).
 */
async function falhaSemAnuncios(ex: Executor, funil: typeof funis.$inferSelect, etapa: EstadoDoFunil): Promise<string | null> {
  if (!funil.pedidoId) return null
  const modo = modoDoFunil(funil.opcoes)
  if (etapa === "colhendo") {
    const [pedido] = await ex.select({ status: pedidos.status, erro: pedidos.erro }).from(pedidos).where(and(eq(pedidos.id, funil.pedidoId), doProjeto(pedidos.espacoId)))
    return pedido?.status === "falhou" && falhaPorFaltaDeAnuncios(pedido.erro) ? mensagemSemAnuncios(modo) : null
  }
  if (etapa === "escolhendo") {
    const anuncios = await carregarAnunciosDoPedido(funil.pedidoId)
    if (rankearAnunciantes(anuncios, new Date(), modo === "pessoa" ? "destino" : "anunciante").candidatos.length > 0) return null
    return anunciosQueContam(anuncios) === 0 ? mensagemSemAnuncios(modo) : mensagemSemCandidatos(modo)
  }
  return null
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
      // A pausa do modo `anuncios`: o funil não parou, espera a pessoa. Quem destrava é o "Confirmar", não o "Continuar".
      if (funil.estado === "aguardando") return recusa(409, t("funil.aguardandoEscolha"))
      const etapa = falhou ? funil.etapa : funil.estado
      if (!etapa) return recusa(409, t("funil.soContinuaFalhado"))

      // Modos `anuncios` e `pessoa`, funil que falhou por não haver o que mapear: repetir não muda o resultado, e o pedido de anúncios é pago.
      if (falhou && partePorAnuncios(modoDoFunil(funil.opcoes))) {
        const semAnuncios = await falhaSemAnuncios(tx, funil, etapa)
        if (semAnuncios) return recusa(409, semAnuncios)
      }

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
    // Cancelar na pausa: o que o projeto gastou com outras coisas enquanto a pessoa decidia (a mesma conta do "Confirmar") nunca é do funil.
    const [antes] = await tx.select({ estado: funis.estado, atualizadoEm: funis.atualizadoEm }).from(funis).where(funilDoProjeto(id)).for("update")
    const foraUsd = antes?.estado === "aguardando" ? await gastoDesde(antes.atualizadoEm) : 0
    const [cancelado] = await tx
      .update(funis)
      .set({ estado: "cancelado", etapa: sql`${funis.estado}`, concluidoEm: new Date(), atualizadoEm: new Date(), gastoForaUsd: sql`${funis.gastoForaUsd} + ${foraUsd.toFixed(6)}` })
      .where(and(funilDoProjeto(id), inArray(funis.estado, [...EM_ANDAMENTO])))
      .returning()
    if (!cancelado) return null
    const buscaId = cancelado.buscaId
    const concorrentes = await tx.select({ paginaId: funilConcorrentes.paginaId, pedidoId: funilConcorrentes.pedidoId }).from(funilConcorrentes).where(eq(funilConcorrentes.funilId, id))
    const paginaIds = concorrentes.flatMap((c) => (c.paginaId ? [c.paginaId] : []))
    // No modo `anuncios` o pedido é um só, do funil (a pausa `aguardando` não tem nada na fila, e o cancelamento só fecha o funil).
    const pedidoIds = [...concorrentes.flatMap((c) => (c.pedidoId ? [c.pedidoId] : [])), ...(cancelado.pedidoId ? [cancelado.pedidoId] : [])]

    // A busca do cruzamento, ainda na fila e sem execução do Apify, é tirada como qualquer outra busca. No modo `pessoa` é a consulta ao Google.
    if (cancelado.buscaCruzamentoId) {
      await cancelarPendentes(tx, "consultar_transparencia", "cruzamentoId", [cancelado.buscaCruzamentoId], MOTIVO_DO_CANCELAMENTO)
      const cruzamento = await cancelarPendentes(tx, "buscar_google", "buscaId", [cancelado.buscaCruzamentoId], MOTIVO_DO_CANCELAMENTO)
      if (cruzamento.length > 0) await tx.update(buscasGoogle).set({ status: "falhou", erro: MOTIVO_DO_CANCELAMENTO, atualizadoEm: new Date() }).where(and(eq(buscasGoogle.id, cancelado.buscaCruzamentoId), eq(buscasGoogle.status, "buscando")))
    }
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

/** Os candidatos que a pessoa marcou e o que a Fase 2 custa para eles. */
interface Escolha {
  escolhidos: (typeof funilCandidatos.$inferSelect)[]
  /** Os que entram por uma página (os únicos que custam varredura e leitura), com o endereço dela. */
  comPagina: { candidato: typeof funilCandidatos.$inferSelect; url: string }[]
  /** O que a Fase 2 custa para estes escolhidos. */
  custoFase2: number
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Confere a escolha da pessoa, igual para quem confirma e para quem só quer saber o custo: de 1 até `concorrentes` ids, todos candidatos
 * DESTE funil (id repetido conta uma vez). Nada é escrito.
 */
async function conferirEscolha(ex: Executor, funil: typeof funis.$inferSelect, candidatoIds: string[]): Promise<Recusa | ({ ok: true } & Escolha)> {
  const ids = [...new Set(candidatoIds)]
  const max = funil.opcoes.concorrentes
  const invalida = recusa(400, t("funil.escolhaInvalida", { max }))
  if (ids.length < 1 || ids.length > max || ids.some((i) => !UUID.test(i))) return invalida
  const escolhidos = (await ex.select().from(funilCandidatos).where(and(eq(funilCandidatos.funilId, funil.id), inArray(funilCandidatos.id, ids)))).sort((a, b) => a.posicao - b.posicao)
  // Id que não é candidato deste funil (de outro funil, ou que não existe) recusa a escolha inteira.
  if (escolhidos.length !== ids.length) return invalida
  const comPagina = escolhidos.flatMap((c) => (c.entrada.tipo === "pagina" ? [{ candidato: c, url: c.entrada.url }] : []))
  return { ok: true, escolhidos, comPagina, custoFase2: estimarFase2(funil.opcoes, escolhidos.length, comPagina.length) }
}

/**
 * Modo `anuncios`: quanto a Fase 2 custa para os candidatos que a pessoa marcou, e se o limite do dia a comporta, ANTES de ela confirmar.
 * É a mesma conta do `confirmarFunil` (só quem tem página custa varredura e leitura; `estimarFase2`) e a mesma regra do limite do dia:
 * `passaLimite` é verdadeiro quando a Fase 2 PASSA do limite do dia (e o Confirmar recusaria com 409). Só vale na pausa.
 */
export async function fase2DoFunil(id: string, candidatoIds: string[]): Promise<({ ok: true; fase2Usd: number; hojeUsd: number; orcamentoUsdDia: number; passaLimite: boolean }) | Recusa> {
  const [funil] = await db.select().from(funis).where(funilDoProjeto(id))
  if (!funil) return recusa(404, t("funil.naoEncontrado"))
  if (funil.estado !== "aguardando") return recusa(409, t("funil.soConfirmaAguardando"))
  const escolha = await conferirEscolha(db, funil, candidatoIds)
  if (!escolha.ok) return escolha
  const hojeUsd = await gastoDoDia()
  const limite = await orcamentoUsdDia()
  return { ok: true, fase2Usd: escolha.custoFase2, hojeUsd, orcamentoUsdDia: limite, passaLimite: hojeUsd + escolha.custoFase2 > limite }
}

/**
 * Modo `anuncios`: a pessoa escolheu quem entra no funil. Grava os escolhidos como concorrentes, cria a "busca de páginas" com as
 * páginas de entrada deles (a Pesquisa varre e lê sobre ela, sem consultar o Google), confere o teto do funil e o limite do dia para a
 * Fase 2 e põe o funil em `varrendo`, tudo numa transação com a tarefa que o enfileira. Se o teto já estourou ou a Fase 2 não cabe no
 * limite, nada muda: o funil continua em `aguardando`. O funil fica travado até o fim da transação, então dois cliques ao mesmo tempo
 * passam um de cada vez, e o segundo vê que o funil já saiu da pausa.
 *
 * Quem entra por WhatsApp ou checkout vira concorrente sem página: a varredura e a leitura o ignoram, e o checkout nunca é aberto.
 */
export async function confirmarFunil(id: string, candidatoIds: string[]): Promise<{ ok: true } | Recusa> {
  return db.transaction(async (tx) => {
    const [funil] = await tx.select().from(funis).where(funilDoProjeto(id)).for("update")
    if (!funil) return recusa(404, t("funil.naoEncontrado"))
    if (funil.estado !== "aguardando") return recusa(409, t("funil.soConfirmaAguardando"))

    const escolha = await conferirEscolha(tx, funil, candidatoIds)
    if (!escolha.ok) return escolha
    const { escolhidos, comPagina, custoFase2 } = escolha

    // O gasto da Fase 1 já passou do teto do funil (por exemplo, a coleta custou bem mais que o previsto): não se começa a Fase 2. O
    // gasto conta até a hora em que o funil parou, e não o que o projeto gasta com outras coisas enquanto a pessoa decide.
    if (funil.estimativaUsd !== null && (await gastoDoFunil(funil, funil.atualizadoEm)) > tetoDoFunil(Number(funil.estimativaUsd))) return recusa(409, t("funil.tetoJaEstourado"))
    const passou = await conferirLimite(custoFase2)
    if (passou) return recusa(409, t("funil.limiteDoDiaFase2", { limite: passou.limite.toFixed(2), hoje: passou.hoje.toFixed(2), custo: custoFase2.toFixed(2) }))

    let buscaId: string | null = null
    const paginaPorUrl = new Map<string, string>()
    if (comPagina.length > 0) {
      buscaId = randomUUID()
      // A busca de páginas nunca recebe o termo do funil como está: a Pesquisa o recusaria se fosse longo, e a confirmação falharia sempre.
      const r = await criarBuscaDePaginas({ id: buscaId, termo: termoSeguro(funil.termo), pais: funil.pais, paginas: comPagina.map((p) => ({ url: p.url, titulo: p.candidato.nome })) }, { tx })
      if (!r.ok) return recusa(r.status, r.erro)
      for (const p of await tx.select({ id: paginasGoogle.id, url: paginasGoogle.url }).from(paginasGoogle).where(eq(paginasGoogle.buscaId, buscaId))) paginaPorUrl.set(p.url, p.id)
    }

    const ids = escolhidos.map((c) => c.id)
    await tx.update(funilCandidatos).set({ escolhido: false }).where(eq(funilCandidatos.funilId, id))
    await tx.update(funilCandidatos).set({ escolhido: true }).where(and(eq(funilCandidatos.funilId, id), inArray(funilCandidatos.id, ids)))
    // No modo `pessoa` o concorrente é uma oferta e se chama pelo destino (`host/caminho`), que já é único; no `anuncios`, pelo domínio da entrada.
    const dominios = modoDoFunil(funil.opcoes) === "pessoa" ? dominiosDasOfertas(escolhidos.map((c) => ({ nome: c.nome, posicao: c.posicao }))) : dominiosDosConcorrentes(escolhidos.map((c) => ({ anuncianteId: c.anuncianteId, entrada: c.entrada })))
    await tx.insert(funilConcorrentes).values(
      escolhidos.map((c, ordem) => ({
        funilId: id,
        dominio: dominios[ordem]!,
        posicao: c.posicao,
        paginaId: c.entrada.tipo === "pagina" ? (paginaPorUrl.get(c.entrada.url) ?? null) : null,
        ordem,
        candidatoId: c.id,
      })),
    )
    // O que o projeto gastou enquanto a pessoa decidia (outra atividade, que não é do funil) não conta contra o teto dele.
    const foraUsd = await gastoDesde(funil.atualizadoEm)
    await tx
      .update(funis)
      .set({ estado: "varrendo", etapa: "varrendo", buscaId, gastoForaUsd: sql`${funis.gastoForaUsd} + ${foraUsd.toFixed(6)}`, atualizadoEm: new Date() })
      .where(and(funilDoProjeto(id), eq(funis.estado, "aguardando")))
    await enfileirarEm(tx, "funil_avancar", { funilId: id }, { maxTentativas: MAX_TENTATIVAS_DA_TAREFA })
    return { ok: true } as const
  })
}

/**
 * Estuda os anúncios das ofertas de um funil do modo `pessoa` que já está pronto (e que foi feito sem o estudo): reabre o funil na etapa
 * de leitura, onde as tarefas da Pesquisa leem cada anúncio como na página Anúncios, e depois ele refaz o resumo com o que foi lido. Só gasta
 * o que o estudo e o resumo custam; nada é coletado de novo. O gasto de outra atividade do projeto desde que o funil terminou não conta contra ele.
 */
export async function estudarAnunciosDoFunil(id: string, porOferta = ANUNCIOS_POR_OFERTA_PADRAO): Promise<{ ok: true } | Recusa> {
  if (!(ANUNCIOS_POR_OFERTA_OPCOES as readonly number[]).includes(porOferta)) return recusa(400, t("funil.corpoInvalido"))
  const chaves = await chavesConfiguradas()
  if (!chaves.openrouter) return recusa(409, t("funil.faltaOpenrouter"))
  try {
    return await db.transaction(async (tx) => {
      const [funil] = await tx.select().from(funis).where(funilDoProjeto(id)).for("update")
      if (!funil) return recusa(404, t("funil.naoEncontrado"))
      if (modoDoFunil(funil.opcoes) !== "pessoa") return recusa(409, t("funil.estudoSoPessoa"))
      if (funil.estado !== "pronto") return recusa(409, t("funil.estudoSoDepoisDePronto"))
      if (await haFunilEmAndamento(tx, funil.id)) return recusa(409, t("funil.jaHaFunilEmAndamento"))

      const opcoes: OpcoesDoFunil = { ...funil.opcoes, estudarAnuncios: true, anunciosPorOferta: porOferta }
      const alvo = await anunciosParaEstudar({ id: funil.id, pedidoId: funil.pedidoId, opcoes })
      const resumo = resumoDoEstudo(alvo)
      if (resumo.aEstudar === 0) return recusa(409, t("funil.nadaParaEstudar"))
      const custo = resumo.custoUsd + (opcoes.sintese ? custoDaSintese(alvo.length > 0 ? new Set(alvo.map((a) => a.concorrenteId)).size : 0, "pessoa") : 0)
      const hoje = await gastoDoDia()
      const limite = await orcamentoUsdDia()
      if (hoje + custo > limite) return recusa(409, t("funil.limiteDoDia", { limite: limite.toFixed(2), hoje: hoje.toFixed(2), custo: custo.toFixed(2) }))

      const foraUsd = await gastoDesde(funil.concluidoEm ?? funil.atualizadoEm)
      await tx
        .update(funis)
        .set({
          estado: "lendo",
          etapa: "lendo",
          erro: null,
          concluidoEm: null,
          sinteseStatus: "nenhuma",
          opcoes,
          // O teto acompanha o que o estudo e o resumo novo vão custar, para não parar um funil legítimo.
          estimativaUsd: (Number(funil.estimativaUsd ?? 0) + custo).toFixed(4),
          gastoForaUsd: sql`${funis.gastoForaUsd} + ${foraUsd.toFixed(6)}`,
          atualizadoEm: new Date(),
        })
        .where(funilDoProjeto(id))
      await enfileirarEm(tx, "funil_avancar", { funilId: id }, { maxTentativas: MAX_TENTATIVAS_DA_TAREFA })
      return { ok: true } as const
    })
  } catch (e) {
    if (ehViolacaoDeUnico(e)) return recusa(409, t("funil.jaHaFunilEmAndamento"))
    throw e
  }
}

/**
 * Consulta o Google (Transparency Center) para as ofertas de um funil do modo `pessoa` que já está pronto e foi feito sem essa etapa (ou em
 * que a consulta não respondeu): reabre o funil na etapa do Google e, se ele tem resumo, o refaz com o que o Google mostrou. Só paga os
 * domínios que ainda não têm resposta (US$ 0,04 no máximo cada) e o resumo novo; nada é coletado de novo.
 */
export async function consultarGoogleDoFunil(id: string): Promise<{ ok: true } | Recusa> {
  const chaves = await chavesConfiguradas()
  if (!chaves.apify) return recusa(409, t("pesquisa.chaves.faltaApify"))
  try {
    return await db.transaction(async (tx) => {
      const [funil] = await tx.select().from(funis).where(funilDoProjeto(id)).for("update")
      if (!funil) return recusa(404, t("funil.naoEncontrado"))
      if (modoDoFunil(funil.opcoes) !== "pessoa") return recusa(409, t("funil.googleSoPessoa"))
      if (funil.estado !== "pronto") return recusa(409, t("funil.googleSoDepoisDePronto"))
      if (await haFunilEmAndamento(tx, funil.id)) return recusa(409, t("funil.jaHaFunilEmAndamento"))
      if (funil.opcoes.sintese && !chaves.openrouter) return recusa(409, t("funil.faltaOpenrouter"))

      const concorrentes = await tx.select({ id: funilConcorrentes.id, candidatoId: funilConcorrentes.candidatoId, google: funilConcorrentes.google }).from(funilConcorrentes).where(eq(funilConcorrentes.funilId, funil.id)).orderBy(asc(funilConcorrentes.ordem))
      const candidatos = await tx.select({ id: funilCandidatos.id, entrada: funilCandidatos.entrada }).from(funilCandidatos).where(eq(funilCandidatos.funilId, funil.id))
      const entradaDe = new Map(candidatos.map((c) => [c.id, c.entrada]))
      const pendentes = alvosSemResposta(concorrentes.map((c) => ({ id: c.id, entrada: c.candidatoId ? (entradaDe.get(c.candidatoId) ?? null) : null, google: c.google })), true)
      if (pendentes.length === 0) return recusa(409, t("funil.nadaParaConsultarNoGoogle"))

      const custo = custoDaTransparencia(pendentes.length) + (funil.opcoes.sintese ? custoDaSintese(concorrentes.length, "pessoa") : 0)
      const hoje = await gastoDoDia()
      const limite = await orcamentoUsdDia()
      if (hoje + custo > limite) return recusa(409, t("funil.limiteDoDia", { limite: limite.toFixed(2), hoje: hoje.toFixed(2), custo: custo.toFixed(2) }))

      // A resposta que falhou sai, para o passo pedir esse domínio de novo; a que já veio fica.
      for (const c of concorrentes) {
        if (c.google?.transparencia?.status !== "falhou") continue
        const { transparencia: _, ...resto } = c.google
        await tx.update(funilConcorrentes).set({ google: resto }).where(eq(funilConcorrentes.id, c.id))
      }
      const foraUsd = await gastoDesde(funil.concluidoEm ?? funil.atualizadoEm)
      await tx
        .update(funis)
        .set({
          estado: "cruzando",
          etapa: "cruzando",
          erro: null,
          concluidoEm: null,
          buscaCruzamentoId: null,
          ...(funil.opcoes.sintese ? { sinteseStatus: "nenhuma" as const } : {}),
          opcoes: { ...funil.opcoes, cruzarComGoogle: true },
          // O teto acompanha o que a consulta e o resumo novo vão custar, para não parar um funil legítimo.
          estimativaUsd: (Number(funil.estimativaUsd ?? 0) + custo).toFixed(4),
          gastoForaUsd: sql`${funis.gastoForaUsd} + ${foraUsd.toFixed(6)}`,
          atualizadoEm: new Date(),
        })
        .where(funilDoProjeto(id))
      await enfileirarEm(tx, "funil_avancar", { funilId: id }, { maxTentativas: MAX_TENTATIVAS_DA_TAREFA })
      return { ok: true } as const
    })
  } catch (e) {
    if (ehViolacaoDeUnico(e)) return recusa(409, t("funil.jaHaFunilEmAndamento"))
    throw e
  }
}
