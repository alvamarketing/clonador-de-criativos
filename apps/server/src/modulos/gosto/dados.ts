import { and, asc, desc, eq, inArray, notInArray, sql } from "drizzle-orm"
import { db } from "../../db"
import { tarefas } from "../../db/schema"
import { doProjeto, projetoAtual } from "../../projeto-atual"
import { acompanhados, perfis } from "../pesquisa/schema"
import { ceder } from "./ceder"
import { analisar, LEGENDA_MINIMA_PARA_CLASSIFICAR, type ContaParaAnalise, type ItemParaAnalise } from "./analise"
import { paraContaGosto, type AgregadoDeClassificacao } from "./contas"
import { chavesDoGosto } from "./estimativa"
import type { ResultadoDaLeitura } from "./importar"
import { montarItensDaConta, LIMITE_DE_ITENS_DA_CONTA, ORDEM_DOS_TIPOS, TIPOS_SEM_CONTEUDO, type ItensDaConta, type LinhaDeItem } from "./itens-da-conta"
import { chaveDoUsuario, contarAcompanhadas, ligacoesPorUsuario, type PerfilDaPesquisa } from "./ligacao"
import { calcularPontos, totalDeInteracoes } from "./pontos"
import { gostoArquivos, gostoContas, gostoItens } from "./schema"
import { classeEfetiva, sugerirClasse } from "./sugestao"
import type { AnaliseGosto, Classe, Contagens, ContaGosto, TipoInteracao } from "./tipos"

/** Tudo o que o módulo lê e grava no banco. Toda consulta e todo insert leva o projeto: `doProjeto` e `projetoAtual`. */

export type Executor = Pick<typeof db, "select" | "insert" | "update" | "delete" | "execute">

export const emPartes = <T>(lista: T[], tamanho: number): T[][] => {
  const partes: T[][] = []
  for (let i = 0; i < lista.length; i += tamanho) partes.push(lista.slice(i, i + tamanho))
  return partes
}

/**
 * Trava as contas do projeto até o fim da transação. Toda escrita que mexe em várias contas de uma vez (importar, refazer sugestões,
 * aceitar sugestões, apagar, gravar um lote de seguidores) pede esta trava primeiro: assim duas delas nunca ficam esperando uma pela
 * outra em ordem trocada (deadlock). Escrita numa conta só não precisa dela.
 */
export const travarContas = (ex: Executor) => ex.execute(sql`select pg_advisory_xact_lock(hashtext(${`gosto_contas:${projetoAtual()}`}))`)

/** O texto da legenda tem o que classificar? É a mesma conta de `temLegendaParaClassificar`, feita no banco (a legenda já é guardada sem espaços nas pontas). */
export const legendaElegivel = sql`char_length(${gostoItens.legenda}) >= ${LEGENDA_MINIMA_PARA_CLASSIFICAR}`

// ---- importar -------------------------------------------------------------------------------------------------------------------

export interface ResultadoDaGravacao {
  arquivoId: string
  itens: { total: number; novos: number }
  contas: { total: number; novas: number }
  periodo: { inicio: string | null; fim: string | null }
}

/**
 * Grava a leitura de um arquivo. É idempotente: reimportar o mesmo arquivo não duplica nada, e o que a pessoa já decidiu, os
 * seguidores lidos e a classificação dos itens existentes ficam como estão. Uma publicação que mudou de dono passa para a conta nova.
 * As contagens, os pontos e a última interação de todas as contas do projeto são recalculados a partir dos itens (a conta que perdeu
 * itens também muda), a conta que ficou sem item e sem decisão some, e no fim a sugestão de todas é refeita.
 */
export async function gravarImportacao(leitura: ResultadoDaLeitura, arquivo: { nome: string; tamanhoBytes: number }): Promise<ResultadoDaGravacao> {
  const espacoId = projetoAtual()
  const gravado = await db.transaction(async (tx) => {
    // Duas importações ao mesmo tempo no mesmo projeto esperam uma pela outra.
    await travarContas(tx)

    const jaExistiam = new Set<string>()
    for (const parte of emPartes(leitura.contas.map((c) => c.usuario), 1000)) {
      const linhas = await tx.select({ usuario: gostoContas.usuario }).from(gostoContas).where(and(doProjeto(gostoContas.espacoId), inArray(gostoContas.usuario, parte)))
      for (const l of linhas) jaExistiam.add(l.usuario)
    }

    const idPorUsuario = new Map<string, string>()
    for (const parte of emPartes(leitura.contas, 500)) {
      const linhas = await tx
        .insert(gostoContas)
        .values(parte.map((c) => ({ espacoId, usuario: c.usuario, nome: c.nome })))
        .onConflictDoUpdate({
          target: [gostoContas.espacoId, gostoContas.usuario],
          // O nome que o Apify trouxe vale mais que o da exportação: só troca o nome de conta que ainda não foi lida.
          set: { nome: sql`case when ${gostoContas.seguidoresEm} is not null then ${gostoContas.nome} else coalesce(excluded.nome, ${gostoContas.nome}) end` },
        })
        .returning({ id: gostoContas.id, usuario: gostoContas.usuario })
      for (const l of linhas) idPorUsuario.set(l.usuario, l.id)
      await ceder()
    }

    let novos = 0
    for (const parte of emPartes(leitura.itens, 500)) {
      const linhas = await tx
        .insert(gostoItens)
        .values(
          parte.map((i) => ({
            espacoId,
            contaId: idPorUsuario.get(i.usuario)!,
            tipo: i.tipo,
            formato: i.formato,
            url: i.url,
            interagiuEm: i.interagiuEm,
            legenda: i.legenda,
            hashtags: i.hashtags,
          })),
        )
        .onConflictDoUpdate({
          target: [gostoItens.espacoId, gostoItens.tipo, gostoItens.url],
          // Item que já existe: fica a data mais recente e a legenda que já estava, e o dono passa a ser o que o arquivo diz (a conta
          // antiga perde a interação no recálculo abaixo). A classificação e o carimbo da fila não são tocados.
          set: {
            contaId: sql`excluded.conta_id`,
            interagiuEm: sql`greatest(${gostoItens.interagiuEm}, excluded.interagiu_em)`,
            legenda: sql`case when ${gostoItens.legenda} = '' then excluded.legenda else ${gostoItens.legenda} end`,
            hashtags: sql`case when ${gostoItens.hashtags} = '[]'::jsonb then excluded.hashtags else ${gostoItens.hashtags} end`,
          },
        })
        // xmax é zero na linha recém-inserida e diferente de zero na que o conflito atualizou.
        .returning({ nova: sql<boolean>`(xmax = 0)` })
      novos += linhas.filter((l) => l.nova).length
      await ceder()
    }

    // Conta que ficou sem nenhum item (todos mudaram de dono) e sem decisão da pessoa não tem mais por que existir. Com decisão fica.
    await tx.delete(gostoContas).where(and(doProjeto(gostoContas.espacoId), sql`${gostoContas.decisao} is null`, sql`not exists (select 1 from ${gostoItens} where ${gostoItens.contaId} = ${gostoContas.id})`))
    // Recalcula todas as contas do projeto, e não só as do arquivo: a que perdeu um item para outra também muda.
    const todas = await tx.select({ id: gostoContas.id }).from(gostoContas).where(doProjeto(gostoContas.espacoId))
    await recalcularContagens(tx, todas.map((c) => c.id))

    const [registro] = await tx
      .insert(gostoArquivos)
      .values({
        espacoId,
        nome: arquivo.nome,
        tamanhoBytes: arquivo.tamanhoBytes,
        periodoInicio: leitura.periodo.inicio,
        periodoFim: leitura.periodo.fim,
        itensTotal: leitura.itens.length,
        itensNovos: novos,
      })
      .returning({ id: gostoArquivos.id })

    return {
      arquivoId: registro!.id,
      itens: { total: leitura.itens.length, novos },
      contas: { total: leitura.contas.length, novas: leitura.contas.filter((c) => !jaExistiam.has(c.usuario)).length },
      periodo: { inicio: leitura.periodo.inicio?.toISOString() ?? null, fim: leitura.periodo.fim?.toISOString() ?? null },
    }
  })
  await recalcularSugestoes()
  return gravado
}

/** Grava contagens, pontos e última interação de várias contas com UM UPDATE (e não um por conta: 20 mil contas seriam 20 mil idas ao banco). */
async function gravarContagensEmLote(ex: Executor, linhas: { id: string; contagens: Contagens; pontos: number; ultima: Date | null }[]): Promise<void> {
  if (linhas.length === 0) return
  const valores = linhas.map((l) => sql`(${l.id}::uuid, ${JSON.stringify(l.contagens)}::text, ${l.pontos.toFixed(2)}::text, ${l.ultima ? l.ultima.toISOString() : null}::text)`)
  await ex.execute(sql`
    update ${gostoContas} as c
    set contagens = v.contagens::jsonb, pontos = v.pontos::numeric, ultima_interacao = v.ultima::timestamptz
    from (values ${sql.join(valores, sql`, `)}) as v(id, contagens, pontos, ultima)
    where c.id = v.id and c.espaco_id = ${projetoAtual()}`)
}

/** Refaz as contagens, os pontos e a última interação das contas a partir dos itens (nunca soma por cima do que já estava). */
export async function recalcularContagens(ex: Executor, contaIds: string[]): Promise<void> {
  for (const parte of emPartes(contaIds, 500)) {
    const linhas = await ex
      .select({
        contaId: gostoItens.contaId,
        tipo: gostoItens.tipo,
        n: sql<number>`count(*)::int`,
        ultima: sql<Date>`max(${gostoItens.interagiuEm})`.mapWith(gostoItens.interagiuEm),
      })
      .from(gostoItens)
      .where(and(doProjeto(gostoItens.espacoId), inArray(gostoItens.contaId, parte)))
      .groupBy(gostoItens.contaId, gostoItens.tipo)
    const porConta = new Map<string, { contagens: Contagens; ultima: Date | null }>()
    for (const l of linhas) {
      const atual = porConta.get(l.contaId) ?? { contagens: {}, ultima: null }
      atual.contagens[l.tipo as TipoInteracao] = l.n
      if (atual.ultima === null || l.ultima > atual.ultima) atual.ultima = l.ultima
      porConta.set(l.contaId, atual)
    }
    await gravarContagensEmLote(
      ex,
      parte.map((id) => {
        const { contagens, ultima } = porConta.get(id) ?? { contagens: {}, ultima: null }
        return { id, contagens, pontos: calcularPontos(contagens), ultima }
      }),
    )
    await ceder()
  }
}

// ---- sugestão -------------------------------------------------------------------------------------------------------------------

/** Quantos itens de cada conta já foram classificados, e quantos deles são relato pessoal. Sem `contaIds`, de todas as contas do projeto. */
export async function agregadosDeClassificacao(ex: Executor, contaIds?: string[]): Promise<Map<string, AgregadoDeClassificacao>> {
  const agregados = new Map<string, AgregadoDeClassificacao>()
  for (const parte of contaIds ? emPartes(contaIds, 1000) : [undefined]) {
    const linhas = await ex
      .select({
        contaId: gostoItens.contaId,
        classificados: sql<number>`(count(*) filter (where ${gostoItens.classificacao} is not null))::int`,
        pessoais: sql<number>`(count(*) filter (where ${gostoItens.classificacao}->>'natureza' = 'relato_pessoal'))::int`,
        incertos: sql<number>`(count(*) filter (where ${gostoItens.classificacao}->>'natureza' = 'incerto'))::int`,
      })
      .from(gostoItens)
      .where(and(doProjeto(gostoItens.espacoId), parte ? inArray(gostoItens.contaId, parte) : undefined))
      .groupBy(gostoItens.contaId)
    for (const l of linhas) agregados.set(l.contaId, { classificados: l.classificados, pessoais: l.pessoais, incertos: l.incertos })
  }
  return agregados
}

/**
 * Refaz a sugestão das contas (todas, sem `contaIds`). Só grava `sugestao` e `sugestao_motivos`, e só onde mudou: a decisão da pessoa
 * nunca é tocada. Cada grupo de contas é travado enquanto se calcula (`for update`), para duas classificações ao mesmo tempo não
 * deixarem uma sugestão velha por cima de uma nova. Devolve quantas contas mudaram.
 */
export async function recalcularSugestoes(contaIds?: string[]): Promise<number> {
  const ids = contaIds ?? (await db.select({ id: gostoContas.id }).from(gostoContas).where(doProjeto(gostoContas.espacoId))).map((l) => l.id)
  let mudaram = 0
  for (const parte of emPartes(ids, 200)) {
    mudaram += await db.transaction(async (tx) => {
      await travarContas(tx)
      const contas = await tx
        .select()
        .from(gostoContas)
        .where(and(doProjeto(gostoContas.espacoId), inArray(gostoContas.id, parte)))
        .orderBy(gostoContas.id)
        .for("update")
      const agregados = await agregadosDeClassificacao(tx, parte)
      const mudadas: { id: string; sugestao: string | null; motivos: string[] }[] = []
      for (const c of contas) {
        const a = agregados.get(c.id)
        // Item com natureza `incerto` não diz nada sobre ser pessoal ou não: fica fora do denominador dos limiares.
        const r = sugerirClasse({ seguidores: c.seguidores, verificada: c.verificada, empresa: c.empresa, contagens: c.contagens, classificados: (a?.classificados ?? 0) - (a?.incertos ?? 0), pessoais: a?.pessoais ?? 0 })
        if (r.sugestao === c.sugestao && JSON.stringify(r.motivos) === JSON.stringify(c.sugestaoMotivos)) continue
        mudadas.push({ id: c.id, sugestao: r.sugestao, motivos: r.motivos })
      }
      if (mudadas.length > 0) {
        const valores = mudadas.map((m) => sql`(${m.id}::uuid, ${m.sugestao}::text, ${JSON.stringify(m.motivos)}::text)`)
        await tx.execute(sql`
          update ${gostoContas} as c
          set sugestao = v.sugestao, sugestao_motivos = v.motivos::jsonb
          from (values ${sql.join(valores, sql`, `)}) as v(id, sugestao, motivos)
          where c.id = v.id and c.espaco_id = ${projetoAtual()}`)
      }
      const n = mudadas.length
      return n
    })
  }
  return mudaram
}

// ---- contas ---------------------------------------------------------------------------------------------------------------------

/**
 * Os perfis do Instagram do projeto na Pesquisa (Redes sociais), os mais antigos primeiro, cada um com o acompanhado e a etiqueta dele.
 * Sem `usuarios` (@ em minúsculo), todos. A junção é sempre do projeto atual, nas duas pontas: o mesmo @ em outro projeto é outra conta.
 */
export async function perfisDoInstagram(ex: Executor, usuarios?: string[]): Promise<PerfilDaPesquisa[]> {
  const minusculo = sql`lower(${perfis.usuario})`
  const saida: PerfilDaPesquisa[] = []
  for (const parte of usuarios ? emPartes(usuarios, 1000) : [undefined]) {
    const linhas = await ex
      .select({ id: perfis.id, usuario: perfis.usuario, acompanhadoId: acompanhados.id, etiquetaId: acompanhados.etiquetaId })
      .from(perfis)
      .leftJoin(acompanhados, and(eq(acompanhados.id, perfis.acompanhadoId), doProjeto(acompanhados.espacoId)))
      .where(and(doProjeto(perfis.espacoId), eq(perfis.plataforma, "instagram"), parte && inArray(minusculo, parte)))
      .orderBy(asc(perfis.criadoEm), asc(perfis.id))
    saida.push(...linhas)
  }
  return saida
}

export async function listarContas(): Promise<ContaGosto[]> {
  const linhas = await db.select().from(gostoContas).where(doProjeto(gostoContas.espacoId))
  const agregados = await agregadosDeClassificacao(db)
  const ligacoes = ligacoesPorUsuario(await perfisDoInstagram(db))
  return linhas.map((l) => paraContaGosto(l, agregados.get(l.id), ligacoes.get(chaveDoUsuario(l.usuario))))
}

/** A conta, se for do projeto atual. De outro projeto vale como inexistente. */
export async function contaDoProjeto(id: string): Promise<ContaGosto | null> {
  const [linha] = await db.select().from(gostoContas).where(and(eq(gostoContas.id, id), doProjeto(gostoContas.espacoId)))
  if (!linha) return null
  const ligacoes = ligacoesPorUsuario(await perfisDoInstagram(db, [chaveDoUsuario(linha.usuario)]))
  return paraContaGosto(linha, (await agregadosDeClassificacao(db, [id])).get(id), ligacoes.get(chaveDoUsuario(linha.usuario)))
}

/** A posição do tipo na ordem da lista, feita no banco para ele cortar nos primeiros itens. Os tipos vêm de uma constante, nunca do pedido. */
const posicaoDoTipoNoBanco = sql`case ${gostoItens.tipo} ${sql.join(ORDEM_DOS_TIPOS.map((tipo, i) => sql`when ${tipo} then ${i}::int`), sql` `)} else ${ORDEM_DOS_TIPOS.length}::int end`

/**
 * O que a pessoa viu, curtiu e salvou de uma conta (o painel "Ver os conteúdos"). Só lê o que já está em `gosto_itens`: sem serviço externo.
 * A conta e cada item levam o projeto: uma conta de outro projeto é "não encontrada" (nulo), e um item de outro projeto nunca entra,
 * nem se estiver preso ao id desta conta.
 */
export async function itensDaConta(id: string): Promise<ItensDaConta | null> {
  const [conta] = await db
    .select({ id: gostoContas.id, usuario: gostoContas.usuario, nome: gostoContas.nome, seguidores: gostoContas.seguidores })
    .from(gostoContas)
    .where(and(eq(gostoContas.id, id), doProjeto(gostoContas.espacoId)))
  if (!conta) return null
  const daConta = and(doProjeto(gostoItens.espacoId), eq(gostoItens.contaId, id))
  const contagens = await db.select({ tipo: gostoItens.tipo, n: sql<number>`count(*)::int` }).from(gostoItens).where(daConta).groupBy(gostoItens.tipo)
  const linhas: LinhaDeItem[] = await db
    .select({
      id: gostoItens.id,
      tipo: gostoItens.tipo,
      formato: gostoItens.formato,
      url: gostoItens.url,
      interagiuEm: gostoItens.interagiuEm,
      legenda: gostoItens.legenda,
      hashtags: gostoItens.hashtags,
      classificacao: gostoItens.classificacao,
    })
    .from(gostoItens)
    .where(and(daConta, notInArray(gostoItens.tipo, [...TIPOS_SEM_CONTEUDO])))
    .orderBy(posicaoDoTipoNoBanco, desc(gostoItens.interagiuEm), asc(gostoItens.id))
    .limit(LIMITE_DE_ITENS_DA_CONTA)
  const porTipo: Contagens = {}
  for (const c of contagens) porTipo[c.tipo as TipoInteracao] = c.n
  return montarItensDaConta({ conta, linhas, porTipo })
}

/**
 * O que a pessoa viu, curtiu e salvou de uma pessoa ou negócio da Pesquisa (uma etiqueta): acha o @ do Instagram dele entre as contas
 * da etiqueta e devolve os itens da conta do Meu gosto com esse @. Sem Instagram, ou sem a conta no Meu gosto, devolve nulo. O projeto
 * filtra os perfis, então uma etiqueta de outro projeto também dá nulo; quem chama confere se a etiqueta existe.
 */
export async function itensDaEtiqueta(etiquetaId: string): Promise<ItensDaConta | null> {
  const doInstagram = await db
    .select({ usuario: perfis.usuario })
    .from(perfis)
    .where(and(doProjeto(perfis.espacoId), eq(perfis.etiquetaId, etiquetaId), eq(perfis.plataforma, "instagram")))
  if (doInstagram.length === 0) return null
  const [conta] = await db
    .select({ id: gostoContas.id })
    .from(gostoContas)
    .where(and(doProjeto(gostoContas.espacoId), inArray(gostoContas.usuario, doInstagram.map((p) => chaveDoUsuario(p.usuario)))))
    .orderBy(desc(gostoContas.pontos), asc(gostoContas.id))
    .limit(1)
  return conta ? itensDaConta(conta.id) : null
}

/** Grava (ou apaga, com null) a decisão da pessoa. Devolve a conta, ou null se ela não for deste projeto. */
export async function decidirConta(id: string, decisao: Classe | null): Promise<ContaGosto | null> {
  const atualizadas = await db
    .update(gostoContas)
    .set({ decisao, decididaEm: decisao === null ? null : new Date() })
    .where(and(eq(gostoContas.id, id), doProjeto(gostoContas.espacoId)))
    .returning({ id: gostoContas.id })
  return atualizadas.length === 0 ? null : contaDoProjeto(id)
}

/** A decisão passa a ser a sugestão, nas contas que ainda não têm decisão e têm sugestão. Nunca mexe numa decisão que já existe. */
export async function aceitarSugestoes(): Promise<number> {
  return db.transaction(async (tx) => {
    await travarContas(tx)
    const alteradas = await tx
      .update(gostoContas)
      .set({ decisao: sql`${gostoContas.sugestao}`, decididaEm: new Date() })
      .where(and(doProjeto(gostoContas.espacoId), sql`${gostoContas.decisao} is null`, sql`${gostoContas.sugestao} is not null`))
      .returning({ id: gostoContas.id })
    return alteradas.length
  })
}

// ---- estado ---------------------------------------------------------------------------------------------------------------------

/** Há tarefa deste tipo na fila ou rodando, neste projeto? */
async function temTarefaViva(tipo: string): Promise<boolean> {
  const [linha] = await db
    .select({ id: tarefas.id })
    .from(tarefas)
    .where(and(doProjeto(tarefas.espacoId), eq(tarefas.tipo, tipo), inArray(tarefas.status, ["pendente", "rodando"])))
    .limit(1)
  return linha !== undefined
}

export async function estadoDoGosto() {
  const [arquivo] = await db.select().from(gostoArquivos).where(doProjeto(gostoArquivos.espacoId)).orderBy(desc(gostoArquivos.importadoEm)).limit(1)
  const contas = await db
    .select({
      usuario: gostoContas.usuario,
      decisao: gostoContas.decisao,
      sugestao: gostoContas.sugestao,
      seguidores: gostoContas.seguidores,
      seguidoresEm: gostoContas.seguidoresEm,
      contagens: gostoContas.contagens,
    })
    .from(gostoContas)
    .where(doProjeto(gostoContas.espacoId))
  const [itens] = await db
    .select({
      total: sql<number>`count(*)::int`,
      inicio: sql<Date | null>`min(${gostoItens.interagiuEm})`.mapWith(gostoItens.interagiuEm),
      fim: sql<Date | null>`max(${gostoItens.interagiuEm})`.mapWith(gostoItens.interagiuEm),
      elegiveis: sql<number>`(count(*) filter (where ${legendaElegivel}))::int`,
      feitos: sql<number>`(count(*) filter (where ${legendaElegivel} and ${gostoItens.classificacao} is not null))::int`,
    })
    .from(gostoItens)
    .where(doProjeto(gostoItens.espacoId))

  const resumo = { contas: contas.length, interesse: 0, relacao: 0, ignorar: 0, semDecisao: 0, comSugestao: 0, comSeguidores: 0, semSeguidoresLidos: 0, recorrentesSemSeguidores: 0, acompanhadas: 0, interesseSemAcompanhar: 0 }
  for (const c of contas) {
    const classe = classeEfetiva(c.decisao, c.sugestao)
    if (classe === null) resumo.semDecisao += 1
    else resumo[classe] += 1
    if (c.decisao === null && c.sugestao !== null) resumo.comSugestao += 1
    if (c.seguidores !== null) resumo.comSeguidores += 1
    if (c.seguidoresEm === null) {
      resumo.semSeguidoresLidos += 1
      if (totalDeInteracoes(c.contagens) >= 2) resumo.recorrentesSemSeguidores += 1
    }
  }
  // Quem já é acompanhado vem da Pesquisa (o mesmo @ em Redes sociais), não de uma marca guardada aqui.
  const { acompanhadas, interesseSemAcompanhar } = contarAcompanhadas(contas, ligacoesPorUsuario(await perfisDoInstagram(db)))
  resumo.acompanhadas = acompanhadas
  resumo.interesseSemAcompanhar = interesseSemAcompanhar

  return {
    arquivo: arquivo
      ? {
          id: arquivo.id,
          nome: arquivo.nome,
          importadoEm: arquivo.importadoEm.toISOString(),
          // O período e os totais são do que está guardado agora (somando as importações), não só do último arquivo.
          periodoInicio: itens?.inicio?.toISOString() ?? null,
          periodoFim: itens?.fim?.toISOString() ?? null,
          itens: itens?.total ?? 0,
          contas: contas.length,
        }
      : null,
    resumo,
    classificacao: { elegiveis: itens?.elegiveis ?? 0, feitos: itens?.feitos ?? 0 },
    trabalhando: { seguidores: await temTarefaViva("gosto_ler_seguidores"), classificacao: await temTarefaViva("gosto_classificar_item") },
    chaves: await chavesDoGosto(),
  }
}

// ---- análise --------------------------------------------------------------------------------------------------------------------

export async function analisarGosto(incluirSemDecisao: boolean): Promise<AnaliseGosto> {
  const contas = await db
    .select({
      id: gostoContas.id,
      usuario: gostoContas.usuario,
      nome: gostoContas.nome,
      seguidores: gostoContas.seguidores,
      contagens: gostoContas.contagens,
      pontos: gostoContas.pontos,
      decisao: gostoContas.decisao,
      sugestao: gostoContas.sugestao,
    })
    .from(gostoContas)
    .where(doProjeto(gostoContas.espacoId))
  const itens = await db
    .select({
      contaId: gostoItens.contaId,
      tipo: gostoItens.tipo,
      formato: gostoItens.formato,
      url: gostoItens.url,
      interagiuEm: gostoItens.interagiuEm,
      legenda: gostoItens.legenda,
      hashtags: gostoItens.hashtags,
      classificacao: gostoItens.classificacao,
    })
    .from(gostoItens)
    .where(doProjeto(gostoItens.espacoId))
  const paraAnalise: ContaParaAnalise[] = contas.map((c) => ({ ...c, pontos: Number(c.pontos) }))
  return analisar(paraAnalise, itens satisfies ItemParaAnalise[], { incluirSemDecisao })
}

// ---- apagar ---------------------------------------------------------------------------------------------------------------------

/** Apaga tudo do projeto: importações, contas e itens. A fila e os custos já gravados ficam (o dinheiro gasto continua gasto). */
export async function apagarTudo(): Promise<void> {
  await db.transaction(async (tx) => {
    await travarContas(tx)
    await tx.delete(gostoItens).where(doProjeto(gostoItens.espacoId))
    await tx.delete(gostoContas).where(doProjeto(gostoContas.espacoId))
    await tx.delete(gostoArquivos).where(doProjeto(gostoArquivos.espacoId))
  })
}
