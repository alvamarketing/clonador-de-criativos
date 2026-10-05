import { zValidator } from "@hono/zod-validator"
import { and, desc, eq, inArray, isNotNull, isNull, ne, sql } from "drizzle-orm"
import { readFile } from "node:fs/promises"
import { Hono } from "hono"
import { z } from "zod"
import { orcamentoUsdDia } from "../../../ajustes"
import { gastoDoDia } from "../../../custos"
import { db } from "../../../db"
import { tarefas } from "../../../db/schema"
import { t } from "../../../i18n"
import { caminhoSeguro } from "../../../midia"
import { doProjeto, projetoAtual } from "../../../projeto-atual"
import { enfileirar } from "../../../queue"
import { statusSegredos } from "../../../segredos"
import { servico } from "../../../servicos"
import {
  aplicaTiraRuido,
  contarPadroes,
  ehPaisBusca,
  estimarBuscaGoogle,
  estimarLeituraDePaginas,
  estimarModelo,
  estimarReleitura,
  estimarVarredura,
  idiomaDoPais,
  limparTermo,
  paginasAReler,
  paginasAVarrer,
  PAGINAS_MINIMAS_DO_MODELO,
  PAGINAS_POR_LEITURA_MAX,
  PAISES_BUSCA,
  RESULTADOS_MAX,
  RESULTADOS_MIN,
  STATUS_QUE_SE_VARREM,
  USD,
  type ClassificacaoDaPagina,
} from "../google"
import { tipoDaCaptura } from "../captura-da-pagina"
import { buscaDaEtiqueta, SEM_SELOS, selosDeBuscas } from "../etiquetas"
import { buscasGoogle, paginasGoogle, publicacoes } from "../schema"
import { nomesDeMarcas } from "./pedidos"

const idParam = z.object({ id: z.string().uuid() })
const resultados = z.number().int().min(RESULTADOS_MIN).max(RESULTADOS_MAX).refine((n) => n % 10 === 0)

const corpoBusca = z.object({
  termo: z.string().trim().min(2).max(200),
  pais: z.string().default("br"),
  resultados: resultados.default(30),
  comAnuncios: z.boolean().default(true),
  /** Padrão: ligado no Brasil. Nos outros países os sufixos de governo, faculdade e tribunal não fazem sentido. */
  tiraRuido: z.boolean().optional(),
  marcaId: z.string().uuid().optional(),
})

export const rotasGoogle = new Hono()

/** "Esta busca, se for do projeto atual." De outro projeto a busca não aparece: as rotas respondem "não encontrada", nunca "proibido". */
const buscaDoProjeto = (id: string) => and(eq(buscasGoogle.id, id), doProjeto(buscasGoogle.espacoId))

/** A leitura funda aceita página ainda não lida, que falhou ou que a varredura já abriu. */
const STATUS_QUE_SE_LEEM = ["nao_lida", "falhou", "varrida"] as const
/** Páginas cuja marca de leitura pode mudar: as que a leitura funda aceita e as que a varredura está abrindo agora (a marca antiga não deve ir para dentro do "Ler N"). */
const STATUS_QUE_ACEITAM_ESCOLHA = [...STATUS_QUE_SE_LEEM, "varrendo"] as const
/** O texto da página já está guardado (a varredura ou a leitura anterior a abriu): a leitura funda não paga a coleta de novo. */
const jaAberta = sql<boolean>`(${paginasGoogle.texto} is not null)`
/** Só o indicador: o texto (até 60 KB por página) nunca sai nas listas. */
const temTexto = sql<boolean>`(${paginasGoogle.texto} is not null)`
/** Só o indicador: o caminho do print mora em `storage/` e nunca sai pela API (a imagem sai pela rota `/captura`). */
const temCaptura = sql<boolean>`(${paginasGoogle.capturaCaminho} is not null)`

async function chavesConfiguradas() {
  return Object.fromEntries((await statusSegredos()).map((s) => [s.provedor, s.configurada])) as Record<string, boolean>
}

async function conferirLimite(custoUsd: number): Promise<{ limite: number; hoje: number } | null> {
  const hoje = await gastoDoDia()
  const limite = await orcamentoUsdDia()
  return hoje + custoUsd > limite ? { limite, hoje } : null
}

rotasGoogle.get(
  "/buscas-google/estimativa",
  zValidator("query", z.object({ resultados: z.coerce.number().pipe(resultados), comAnuncios: z.enum(["true", "false"]).default("true") })),
  async (c) => {
    const q = c.req.valid("query")
    return c.json({
      ...estimarBuscaGoogle(q.resultados, q.comAnuncios === "true"),
      hojeUsd: await gastoDoDia(),
      orcamentoUsdDia: await orcamentoUsdDia(),
      chaves: await chavesConfiguradas(),
      paises: PAISES_BUSCA.map((codigo) => ({ codigo, idioma: idiomaDoPais(codigo) })),
    })
  },
)

rotasGoogle.post(
  "/buscas-google",
  zValidator("json", corpoBusca, (r, c) => (r.success ? undefined : c.json({ erro: t("pesquisa.google.corpoInvalido") }, 400))),
  async (c) => {
    const dados = c.req.valid("json")
    const termo = limparTermo(dados.termo)
    if (!termo) return c.json({ erro: t("pesquisa.google.termoInvalido") }, 400)
    if (!ehPaisBusca(dados.pais)) return c.json({ erro: t("pesquisa.google.paisInvalido") }, 400)

    const chaves = await chavesConfiguradas()
    if (!chaves.apify) return c.json({ erro: t("pesquisa.chaves.faltaApify") }, 409)
    if (!chaves.openrouter) return c.json({ erro: t("pesquisa.google.faltaOpenrouter") }, 409)
    if (dados.marcaId) {
      // A marca é do módulo Criação. Sem ele instalado, a busca não guarda marca.
      const existe = servico("marcas.existe")
      if (!existe) return c.json({ erro: t("pesquisa.pedidos.marcaPrecisaCriacao") }, 409)
      if (!(await existe(dados.marcaId))) return c.json({ erro: t("pesquisa.pedidos.marcaNaoEncontrada") }, 404)
    }

    const estimativa = estimarBuscaGoogle(dados.resultados, dados.comAnuncios)
    const passou = await conferirLimite(estimativa.totalUsd)
    if (passou) {
      return c.json({ erro: t("pesquisa.google.limiteDoDia", { limite: passou.limite.toFixed(2), hoje: passou.hoje.toFixed(2), custo: estimativa.totalUsd.toFixed(2) }) }, 409)
    }

    const [busca] = await db
      .insert(buscasGoogle)
      .values({
        espacoId: projetoAtual(),
        termo,
        pais: dados.pais,
        idioma: idiomaDoPais(dados.pais),
        resultados: dados.resultados,
        comAnuncios: dados.comAnuncios,
        // O valor efetivo: só é verdadeiro se a consulta de fato ganha os `-site:` (país, opção e limite de palavras).
        tiraRuido: aplicaTiraRuido(termo, dados.pais, dados.tiraRuido ?? true),
        marcaId: dados.marcaId ?? null,
        estimativaUsd: estimativa.totalUsd.toFixed(4),
      })
      .returning()
    // O Apify para sozinho neste valor, mesmo que a busca tente gastar mais.
    await enfileirar("buscar_google", { buscaId: busca!.id, tetoUsd: tetoDaBusca(estimativa.totalUsd) })
    return c.json({ id: busca!.id }, 202)
  },
)

/** Teto de gasto da busca: uma vez e meia a estimativa. O provider ainda sobe para o mínimo que o Apify aceita. */
const tetoDaBusca = (estimativaUsd: number) => Math.max(0.05, Math.round(estimativaUsd * 1.5 * 1000) / 1000)

/** Tenta de novo uma busca que falhou (sem crédito no Apify, chave recusada, instabilidade). Só vale para busca falhada. */
rotasGoogle.post("/buscas-google/:id/repetir", zValidator("param", idParam), async (c) => {
  const { id } = c.req.valid("param")
  const [busca] = await db.select().from(buscasGoogle).where(buscaDoProjeto(id))
  if (!busca) return c.json({ erro: t("pesquisa.google.naoEncontrada") }, 404)
  if (busca.status !== "falhou") return c.json({ erro: t("pesquisa.google.soFalhadaRepete") }, 409)

  const chaves = await chavesConfiguradas()
  if (!chaves.apify) return c.json({ erro: t("pesquisa.chaves.faltaApify") }, 409)
  if (!chaves.openrouter) return c.json({ erro: t("pesquisa.google.faltaOpenrouter") }, 409)
  const estimativa = estimarBuscaGoogle(busca.resultados, busca.comAnuncios)
  const passou = await conferirLimite(estimativa.totalUsd)
  if (passou) {
    return c.json({ erro: t("pesquisa.google.limiteDoDia", { limite: passou.limite.toFixed(2), hoje: passou.hoje.toFixed(2), custo: estimativa.totalUsd.toFixed(2) }) }, 409)
  }

  await db.delete(paginasGoogle).where(eq(paginasGoogle.buscaId, id))
  await db
    .update(buscasGoogle)
    // As páginas velhas foram apagadas, então o Modelo que saiu delas também vai.
    .set({ status: "buscando", erro: null, anunciosPagos: [], modelo: null, modeloStatus: "nenhum", modeloErro: null, tiraRuido: aplicaTiraRuido(busca.termo, busca.pais, busca.tiraRuido), atualizadoEm: new Date() })
    .where(buscaDoProjeto(id))
  await enfileirar("buscar_google", { buscaId: id, tetoUsd: tetoDaBusca(estimativa.totalUsd) })
  return c.json({ ok: true }, 202)
})

rotasGoogle.get("/buscas-google", zValidator("query", z.object({ etiqueta: z.string().uuid().optional() })), async (c) => {
  const { etiqueta } = c.req.valid("query")
  const linhas = await db
    .select({
      busca: buscasGoogle,
      paginas: sql<number>`count(${paginasGoogle.id})::int`,
      escolhidas: sql<number>`count(*) filter (where ${paginasGoogle.escolhida})::int`,
      lidas: sql<number>`count(*) filter (where ${paginasGoogle.statusLeitura} = 'lida')::int`,
      lendo: sql<number>`count(*) filter (where ${paginasGoogle.statusLeitura} in ('na_fila', 'lendo'))::int`,
      varrendo: sql<number>`count(*) filter (where ${paginasGoogle.statusLeitura} = 'varrendo')::int`,
    })
    .from(buscasGoogle)
    .leftJoin(paginasGoogle, eq(paginasGoogle.buscaId, buscasGoogle.id))
    .where(and(doProjeto(buscasGoogle.espacoId), etiqueta ? buscaDaEtiqueta(etiqueta) : undefined))
    .groupBy(buscasGoogle.id)
    .orderBy(desc(buscasGoogle.criadoEm))
  const nomes = await nomesDeMarcas(linhas.map((l) => l.busca.marcaId))
  const selos = await selosDeBuscas(linhas.map((l) => l.busca.id))
  return c.json(
    linhas.map(({ busca, ...resto }) => ({
      id: busca.id,
      termo: busca.termo,
      pais: busca.pais,
      resultados: busca.resultados,
      tiraRuido: busca.tiraRuido,
      status: busca.status,
      erro: busca.erro,
      sinteseStatus: busca.sinteseStatus,
      modeloStatus: busca.modeloStatus,
      estimativaUsd: busca.estimativaUsd === null ? null : Number(busca.estimativaUsd),
      marcaNome: busca.marcaId ? (nomes[busca.marcaId] ?? null) : null,
      criadoEm: busca.criadoEm,
      ...resto,
      ...(selos.get(busca.id) ?? SEM_SELOS),
    })),
  )
})

/** Quantos anúncios que o projeto já guardou levam a cada domínio. Cruza o Google com os pedidos de anúncios, sem gastar nada. */
async function anunciosPorDominio(dominios: string[]): Promise<Map<string, { total: number; ativos: number }>> {
  if (dominios.length === 0) return new Map()
  const dominio = sql<string>`${publicacoes.anuncio}->>'dominio'`
  const linhas = await db
    .select({ dominio, total: sql<number>`count(*)::int`, ativos: sql<number>`count(*) filter (where ${publicacoes.anuncio}->>'ativo' = 'true')::int` })
    .from(publicacoes)
    .where(and(doProjeto(publicacoes.espacoId), isNotNull(publicacoes.anuncio), inArray(dominio, dominios)))
    .groupBy(dominio)
  return new Map(linhas.map((l) => [l.dominio, { total: l.total, ativos: l.ativos }]))
}

rotasGoogle.get("/buscas-google/:id", zValidator("param", idParam), async (c) => {
  const { id } = c.req.valid("param")
  const [busca] = await db.select().from(buscasGoogle).where(buscaDoProjeto(id))
  if (!busca) return c.json({ erro: t("pesquisa.google.naoEncontrada") }, 404)

  const linhas = await db
    .select({
      id: paginasGoogle.id,
      posicao: paginasGoogle.posicao,
      url: paginasGoogle.url,
      dominio: paginasGoogle.dominio,
      titulo: paginasGoogle.titulo,
      trecho: paginasGoogle.trecho,
      tipo: paginasGoogle.tipo,
      tipoConfianca: paginasGoogle.tipoConfianca,
      escolhida: paginasGoogle.escolhida,
      statusLeitura: paginasGoogle.statusLeitura,
      erro: paginasGoogle.erro,
      links: paginasGoogle.links,
      precos: paginasGoogle.precos,
      sinalDeCompra: paginasGoogle.sinalDeCompra,
      varridaEm: paginasGoogle.varridaEm,
      temTexto,
      temCaptura,
      leitura: paginasGoogle.leitura,
      classificacao: paginasGoogle.classificacao,
      rotulos: paginasGoogle.rotulos,
    })
    .from(paginasGoogle)
    .where(eq(paginasGoogle.buscaId, id))
    .orderBy(paginasGoogle.posicao)

  const cruzamento = await anunciosPorDominio([...new Set(linhas.map((l) => l.dominio))])
  const paginas = linhas.map((l) => ({ ...l, anunciosNoApp: cruzamento.get(l.dominio) ?? { total: 0, ativos: 0 } }))
  const lidas = paginas.filter((p) => p.statusLeitura === "lida")
  const chaves = await chavesConfiguradas()
  const [classificando] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(tarefas)
    .where(and(eq(tarefas.tipo, "classificar_resultados_google"), sql`${tarefas.carga}->>'buscaId' = ${id}`, inArray(tarefas.status, ["pendente", "rodando"])))

  return c.json({
    busca: {
      id: busca.id,
      termo: busca.termo,
      pais: busca.pais,
      idioma: busca.idioma,
      resultados: busca.resultados,
      comAnuncios: busca.comAnuncios,
      tiraRuido: busca.tiraRuido,
      marcaId: busca.marcaId,
      marcaNome: busca.marcaId ? ((await nomesDeMarcas([busca.marcaId]))[busca.marcaId] ?? null) : null,
      status: busca.status,
      erro: busca.erro,
      estimativaUsd: busca.estimativaUsd === null ? null : Number(busca.estimativaUsd),
      anunciosPagos: busca.anunciosPagos,
      sinteseStatus: busca.sinteseStatus,
      sintese: busca.sintese,
      sinteseErro: busca.sinteseErro,
      modeloStatus: busca.modeloStatus,
      modeloErro: busca.modeloErro,
      criadoEm: busca.criadoEm,
    },
    /** O Modelo de página, ou nulo enquanto não foi gerado. */
    modelo: busca.modelo,
    paginas,
    padroes: contarPadroes(lidas.map((p) => ({ posicao: p.posicao, classificacao: p.classificacao as ClassificacaoDaPagina | null }))),
    progresso: {
      buscando: busca.status === "buscando",
      classificando: (classificando?.n ?? 0) > 0,
      lendo: paginas.filter((p) => p.statusLeitura === "na_fila" || p.statusLeitura === "lendo").length,
      lidas: lidas.length,
      falhas: paginas.filter((p) => p.statusLeitura === "falhou").length,
      gerandoSintese: busca.sinteseStatus === "gerando",
    },
    chaves: { jev: Boolean(chaves.jev) },
  })
})

/**
 * O print da página inteira (JPEG ou PNG). Rota de arquivo, como a foto de perfil: o `<img>` e o link que a abrem em outra aba não
 * mandam o cabeçalho do projeto, então ela não filtra por projeto e acha o arquivo pelos ids (uuid). A página tem de ser da busca do
 * endereço, e sem print, sem página ou com o arquivo sumido a resposta é a mesma 404.
 */
rotasGoogle.get("/buscas-google/:id/paginas/:paginaId/captura", zValidator("param", z.object({ id: z.string().uuid(), paginaId: z.string().uuid() })), async (c) => {
  const { id, paginaId } = c.req.valid("param")
  const [pagina] = await db.select({ caminho: paginasGoogle.capturaCaminho }).from(paginasGoogle).where(and(eq(paginasGoogle.id, paginaId), eq(paginasGoogle.buscaId, id)))
  if (!pagina?.caminho) return c.json({ erro: t("pesquisa.google.capturaNaoEncontrada") }, 404)
  try {
    const bytes = await readFile(caminhoSeguro(pagina.caminho))
    // O tipo vem dos bytes, não do nome do arquivo.
    const tipo = tipoDaCaptura(bytes)
    if (!tipo) return c.json({ erro: t("pesquisa.google.capturaNaoEncontrada") }, 404)
    return c.body(new Uint8Array(bytes), 200, { "Content-Type": tipo, "Cache-Control": "private, max-age=86400", "X-Content-Type-Options": "nosniff" })
  } catch {
    return c.json({ erro: t("pesquisa.google.capturaNaoEncontrada") }, 404)
  }
})

/** Troca quais páginas estão marcadas para leitura. Páginas já lidas ou em leitura não mudam; as varridas mudam, porque é delas que a leitura funda parte, e as que estão sendo varridas também. */
rotasGoogle.put(
  "/buscas-google/:id/escolha",
  zValidator("param", idParam),
  zValidator("json", z.object({ paginaIds: z.array(z.string().uuid()).max(RESULTADOS_MAX) }), (r, c) => (r.success ? undefined : c.json({ erro: t("pesquisa.google.corpoInvalido") }, 400))),
  async (c) => {
    const { id } = c.req.valid("param")
    const { paginaIds } = c.req.valid("json")
    const [busca] = await db.select({ id: buscasGoogle.id }).from(buscasGoogle).where(buscaDoProjeto(id))
    if (!busca) return c.json({ erro: t("pesquisa.google.naoEncontrada") }, 404)
    const mudaveis = and(eq(paginasGoogle.buscaId, id), inArray(paginasGoogle.statusLeitura, STATUS_QUE_ACEITAM_ESCOLHA))
    await db.update(paginasGoogle).set({ escolhida: false }).where(mudaveis)
    if (paginaIds.length > 0) await db.update(paginasGoogle).set({ escolhida: true }).where(and(mudaveis, inArray(paginasGoogle.id, paginaIds)))
    return c.json({ ok: true })
  },
)

rotasGoogle.get("/buscas-google/:id/estimativa-leitura", zValidator("param", idParam), async (c) => {
  const { id } = c.req.valid("param")
  const [busca] = await db.select().from(buscasGoogle).where(buscaDoProjeto(id))
  if (!busca) return c.json({ erro: t("pesquisa.google.naoEncontrada") }, 404)
  const paginas = await db.select({ escolhida: paginasGoogle.escolhida, status: paginasGoogle.statusLeitura, aberta: jaAberta }).from(paginasGoogle).where(eq(paginasGoogle.buscaId, id))
  const doLote = paginas.filter((p) => p.escolhida && (STATUS_QUE_SE_LEEM as readonly string[]).includes(p.status))
  const aLer = doLote.length
  const lidasAntes = paginas.filter((p) => p.status === "lida").length
  const comSintese = (busca.sinteseStatus === "nenhuma" || busca.sinteseStatus === "falhou") && lidasAntes + aLer >= 2
  return c.json({
    paginas: aLer,
    maximo: PAGINAS_POR_LEITURA_MAX,
    ...estimarLeituraDePaginas(aLer, comSintese, doLote.filter((p) => p.aberta).length),
    hojeUsd: await gastoDoDia(),
    orcamentoUsdDia: await orcamentoUsdDia(),
    chaves: await chavesConfiguradas(),
  })
})

/** Manda ler as páginas marcadas. É aqui que o gasto maior acontece, por isso a pessoa vê a estimativa antes. */
rotasGoogle.post("/buscas-google/:id/ler", zValidator("param", idParam), async (c) => {
  const { id } = c.req.valid("param")
  const [busca] = await db.select().from(buscasGoogle).where(buscaDoProjeto(id))
  if (!busca) return c.json({ erro: t("pesquisa.google.naoEncontrada") }, 404)
  if (busca.status !== "buscado") return c.json({ erro: t("pesquisa.google.buscaNaoPronta") }, 409)

  const chaves = await chavesConfiguradas()
  if (!chaves.apify) return c.json({ erro: t("pesquisa.chaves.faltaApify") }, 409)
  if (!chaves.openrouter) return c.json({ erro: t("pesquisa.google.faltaOpenrouter") }, 409)

  const todas = await db
    .select({ id: paginasGoogle.id, escolhida: paginasGoogle.escolhida, statusLeitura: paginasGoogle.statusLeitura, aberta: jaAberta })
    .from(paginasGoogle)
    .where(eq(paginasGoogle.buscaId, id))
    .orderBy(paginasGoogle.posicao)
  const aLer = todas.filter((p) => p.escolhida && (STATUS_QUE_SE_LEEM as readonly string[]).includes(p.statusLeitura))
  if (aLer.length === 0) return c.json({ erro: t("pesquisa.google.nenhumaEscolhida") }, 400)
  if (aLer.length > PAGINAS_POR_LEITURA_MAX) return c.json({ erro: t("pesquisa.google.muitasPaginas", { max: PAGINAS_POR_LEITURA_MAX }) }, 400)

  const lidasAntes = todas.filter((p) => p.statusLeitura === "lida").length
  const comSintese = (busca.sinteseStatus === "nenhuma" || busca.sinteseStatus === "falhou") && lidasAntes + aLer.length >= 2
  const estimativa = estimarLeituraDePaginas(aLer.length, comSintese, aLer.filter((p) => p.aberta).length)
  const passou = await conferirLimite(estimativa.totalUsd)
  if (passou) {
    return c.json({ erro: t("pesquisa.google.limiteDoDiaLeitura", { limite: passou.limite.toFixed(2), hoje: passou.hoje.toFixed(2), custo: estimativa.totalUsd.toFixed(2) }) }, 409)
  }

  // Reserva as páginas no próprio UPDATE: dois cliques seguidos não enfileiram nem cobram a mesma página duas vezes.
  const reservadas = new Set(
    (
      await db
        .update(paginasGoogle)
        .set({ statusLeitura: "na_fila", erro: null })
        .where(and(inArray(paginasGoogle.id, aLer.map((p) => p.id)), inArray(paginasGoogle.statusLeitura, STATUS_QUE_SE_LEEM)))
        .returning({ id: paginasGoogle.id })
    ).map((p) => p.id),
  )
  if (reservadas.size === 0) return c.json({ erro: t("pesquisa.google.nenhumaEscolhida") }, 400)
  const doLote = aLer.filter((p) => reservadas.has(p.id))
  // O Apify para sozinho neste valor, mesmo que a leitura tente gastar mais. Só as páginas ainda fechadas entram na conta da coleta.
  const coletaUsd = estimarLeituraDePaginas(doLote.length, false, doLote.filter((p) => p.aberta).length).coletaUsd
  await enfileirar("ler_paginas_google", { buscaId: id, paginaIds: doLote.map((p) => p.id), tetoUsd: Math.max(0.1, Math.round(coletaUsd * 2 * 1000) / 1000) })
  return c.json({ ok: true, paginas: doLote.length }, 202)
})

/** O custo de varrer as páginas relevantes que ainda não foram abertas. Varrida, lida ou em andamento não entram. */
rotasGoogle.get("/buscas-google/:id/estimativa-varredura", zValidator("param", idParam), async (c) => {
  const { id } = c.req.valid("param")
  const [busca] = await db.select({ id: buscasGoogle.id }).from(buscasGoogle).where(buscaDoProjeto(id))
  if (!busca) return c.json({ erro: t("pesquisa.google.naoEncontrada") }, 404)
  const paginas = await db.select({ id: paginasGoogle.id, tipo: paginasGoogle.tipo, statusLeitura: paginasGoogle.statusLeitura, temTexto }).from(paginasGoogle).where(eq(paginasGoogle.buscaId, id))
  const aVarrer = paginasAVarrer(paginas).length
  return c.json({
    paginas: aVarrer,
    ...estimarVarredura(aVarrer),
    hojeUsd: await gastoDoDia(),
    orcamentoUsdDia: await orcamentoUsdDia(),
    chaves: await chavesConfiguradas(),
  })
})

const corpoVarredura = z.object({ paginaIds: z.array(z.string().uuid()).max(RESULTADOS_MAX).optional() })

/** Abre as páginas relevantes só pelo Apify (sem modelo, sem Jev, sem síntese) para achar checkout, WhatsApp e preço antes da leitura funda. */
rotasGoogle.post("/buscas-google/:id/varrer", zValidator("param", idParam), async (c) => {
  const { id } = c.req.valid("param")
  const [busca] = await db.select({ status: buscasGoogle.status }).from(buscasGoogle).where(buscaDoProjeto(id))
  if (!busca) return c.json({ erro: t("pesquisa.google.naoEncontrada") }, 404)
  if (busca.status !== "buscado") return c.json({ erro: t("pesquisa.google.buscaNaoPronta") }, 409)
  // O corpo é opcional: sem ele, varre todas as que valem.
  const corpo = corpoVarredura.safeParse(await c.req.json().catch(() => ({})))
  if (!corpo.success) return c.json({ erro: t("pesquisa.google.corpoInvalido") }, 400)

  if (!(await chavesConfiguradas()).apify) return c.json({ erro: t("pesquisa.chaves.faltaApify") }, 409)

  const todas = await db.select({ id: paginasGoogle.id, tipo: paginasGoogle.tipo, statusLeitura: paginasGoogle.statusLeitura, temTexto }).from(paginasGoogle).where(eq(paginasGoogle.buscaId, id)).orderBy(paginasGoogle.posicao)
  const candidatas = paginasAVarrer(todas, corpo.data.paginaIds)
  if (candidatas.length === 0) return c.json({ erro: t("pesquisa.google.nadaParaVarrer") }, 400)

  const custo = estimarVarredura(candidatas.length)
  const passou = await conferirLimite(custo.totalUsd)
  if (passou) {
    return c.json({ erro: t("pesquisa.google.limiteDoDiaVarredura", { limite: passou.limite.toFixed(2), hoje: passou.hoje.toFixed(2), custo: custo.totalUsd.toFixed(2) }) }, 409)
  }

  // Reivindica as páginas no próprio UPDATE: dois cliques seguidos não varrem (nem cobram) a mesma página duas vezes, e página que
  // já tem texto guardado nunca é aberta de novo.
  const reivindicadas = await db
    .update(paginasGoogle)
    .set({ statusLeitura: "varrendo", erro: null })
    .where(and(inArray(paginasGoogle.id, candidatas), inArray(paginasGoogle.statusLeitura, [...STATUS_QUE_SE_VARREM]), isNull(paginasGoogle.texto)))
    .returning({ id: paginasGoogle.id })
  if (reivindicadas.length === 0) return c.json({ erro: t("pesquisa.google.nadaParaVarrer") }, 400)

  // O Apify para sozinho neste valor, mesmo que a coleta tente gastar mais.
  const tetoUsd = Math.max(0.1, Math.round(estimarVarredura(reivindicadas.length).coletaUsd * 2 * 1000) / 1000)
  await enfileirar("varrer_paginas_google", { buscaId: id, paginaIds: reivindicadas.map((p) => p.id), tetoUsd })
  return c.json({ paginas: reivindicadas.length, tetoUsd }, 202)
})

/** A releitura parte do texto guardado: só vale página lida que ainda o tem. Só o indicador de texto sai, nunca o texto. */
const linhasParaReler = (id: string) =>
  db.select({ id: paginasGoogle.id, statusLeitura: paginasGoogle.statusLeitura, leitura: paginasGoogle.leitura, temTexto }).from(paginasGoogle).where(eq(paginasGoogle.buscaId, id)).orderBy(paginasGoogle.posicao)

/** O custo de reler as páginas lidas com a leitura nova: só o modelo de leitura, sobre o texto que já está guardado. */
rotasGoogle.get("/buscas-google/:id/estimativa-releitura", zValidator("param", idParam), async (c) => {
  const { id } = c.req.valid("param")
  const [busca] = await db.select({ id: buscasGoogle.id }).from(buscasGoogle).where(buscaDoProjeto(id))
  if (!busca) return c.json({ erro: t("pesquisa.google.naoEncontrada") }, 404)
  const aReler = paginasAReler(await linhasParaReler(id)).length
  return c.json({
    paginas: aReler,
    ...estimarReleitura(aReler),
    hojeUsd: await gastoDoDia(),
    orcamentoUsdDia: await orcamentoUsdDia(),
    chaves: await chavesConfiguradas(),
  })
})

const corpoReleitura = z.object({ paginaIds: z.array(z.string().uuid()).max(RESULTADOS_MAX).optional() })

/**
 * Relê as páginas já lidas com a leitura nova (seções, perguntas, bônus), sem abrir nada de novo: nenhuma chamada ao Apify nem ao
 * Jev, e o fim da releitura não dispara a síntese nem o Modelo. Só custa o modelo de leitura, e só o clique dispara.
 */
rotasGoogle.post("/buscas-google/:id/reler", zValidator("param", idParam), async (c) => {
  const { id } = c.req.valid("param")
  const [busca] = await db.select({ id: buscasGoogle.id }).from(buscasGoogle).where(buscaDoProjeto(id))
  if (!busca) return c.json({ erro: t("pesquisa.google.naoEncontrada") }, 404)
  // O corpo é opcional: sem ele, relê as lidas que ainda não têm a leitura nova.
  const corpo = corpoReleitura.safeParse(await c.req.json().catch(() => ({})))
  if (!corpo.success) return c.json({ erro: t("pesquisa.google.corpoInvalido") }, 400)

  if (!(await chavesConfiguradas()).openrouter) return c.json({ erro: t("pesquisa.google.faltaOpenrouter") }, 409)

  const linhas = await linhasParaReler(id)
  const candidatas = paginasAReler(linhas, corpo.data.paginaIds)
  if (candidatas.length === 0) return c.json({ erro: t("pesquisa.google.nadaParaReler") }, 400)

  const custo = estimarReleitura(candidatas.length)
  const passou = await conferirLimite(custo.totalUsd)
  if (passou) {
    return c.json({ erro: t("pesquisa.google.limiteDoDiaReleitura", { limite: passou.limite.toFixed(2), hoje: passou.hoje.toFixed(2), custo: custo.totalUsd.toFixed(2) }) }, 409)
  }

  // Reserva as páginas no próprio UPDATE: dois cliques seguidos não relêem (nem cobram) a mesma página duas vezes. A leitura é
  // zerada para a tarefa chamar o modelo; a classificação do Jev fica. A leitura de antes vai na carga da tarefa, para voltar se a
  // releitura falhar.
  const reservadas = await db
    .update(paginasGoogle)
    .set({ statusLeitura: "lendo", leitura: null, erro: null })
    .where(and(inArray(paginasGoogle.id, candidatas), eq(paginasGoogle.statusLeitura, "lida"), isNotNull(paginasGoogle.texto)))
    .returning({ id: paginasGoogle.id })
  if (reservadas.length === 0) return c.json({ erro: t("pesquisa.google.nadaParaReler") }, 400)

  const anteriores = new Map(linhas.map((l) => [l.id, l.leitura]))
  // No máximo 2 tentativas por página: cada uma é paga (o modelo de leitura), e uma resposta torta não deve ser paga 5 vezes.
  for (const p of reservadas) await enfileirar("descrever_pagina_google", { paginaId: p.id, reler: true, leituraAnterior: anteriores.get(p.id) ?? null }, { maxTentativas: 2 })
  return c.json({ ok: true, paginas: reservadas.length }, 202)
})

/** As páginas lidas (com leitura) de uma busca: é delas que o Modelo de página nasce. */
const lidasDaBusca = async (id: string) => {
  const [{ lidas } = { lidas: 0 }] = await db
    .select({ lidas: sql<number>`count(*)::int` })
    .from(paginasGoogle)
    .where(and(eq(paginasGoogle.buscaId, id), eq(paginasGoogle.statusLeitura, "lida"), isNotNull(paginasGoogle.leitura)))
  return lidas
}

/** O custo do Modelo de página: uma chamada ao modelo forte, de preço fixo. Sem 2 páginas lidas não há o que gerar. */
rotasGoogle.get("/buscas-google/:id/estimativa-modelo", zValidator("param", idParam), async (c) => {
  const { id } = c.req.valid("param")
  const [busca] = await db.select({ id: buscasGoogle.id }).from(buscasGoogle).where(buscaDoProjeto(id))
  if (!busca) return c.json({ erro: t("pesquisa.google.naoEncontrada") }, 404)
  const lidas = await lidasDaBusca(id)
  return c.json({
    paginas: lidas,
    minimo: PAGINAS_MINIMAS_DO_MODELO,
    ...estimarModelo(lidas),
    hojeUsd: await gastoDoDia(),
    orcamentoUsdDia: await orcamentoUsdDia(),
    chaves: await chavesConfiguradas(),
  })
})

/** Gera (ou refaz) o Modelo de página com as páginas lidas até agora. Só o clique dispara, e a pessoa vê o custo antes. */
rotasGoogle.post("/buscas-google/:id/modelo", zValidator("param", idParam), async (c) => {
  const { id } = c.req.valid("param")
  const [busca] = await db.select().from(buscasGoogle).where(buscaDoProjeto(id))
  if (!busca) return c.json({ erro: t("pesquisa.google.naoEncontrada") }, 404)
  if (busca.modeloStatus === "gerando") return c.json({ erro: t("pesquisa.google.modeloEmAndamento") }, 409)
  if ((await lidasDaBusca(id)) < PAGINAS_MINIMAS_DO_MODELO) return c.json({ erro: t("pesquisa.google.poucasPaginasModelo") }, 409)
  if (!(await chavesConfiguradas()).openrouter) return c.json({ erro: t("pesquisa.google.faltaOpenrouter") }, 409)
  const passou = await conferirLimite(USD.modelo)
  if (passou) {
    return c.json({ erro: t("pesquisa.google.limiteDoDiaModelo", { limite: passou.limite.toFixed(2), hoje: passou.hoje.toFixed(2), custo: USD.modelo.toFixed(2) }) }, 409)
  }
  // Reivindica no próprio UPDATE: dois cliques seguidos não geram (nem cobram) o Modelo duas vezes.
  const reivindicada = await db
    .update(buscasGoogle)
    .set({ modeloStatus: "gerando", modeloErro: null, atualizadoEm: new Date() })
    .where(and(buscaDoProjeto(id), ne(buscasGoogle.modeloStatus, "gerando")))
    .returning({ id: buscasGoogle.id })
  if (reivindicada.length === 0) return c.json({ erro: t("pesquisa.google.modeloEmAndamento") }, 409)
  // Cada tentativa é paga (o modelo forte): no máximo 2.
  await enfileirar("gerar_modelo_google", { buscaId: id }, { maxTentativas: 2 })
  return c.json({ ok: true }, 202)
})

/** Refaz a síntese com as páginas lidas até agora. */
rotasGoogle.post("/buscas-google/:id/sintese", zValidator("param", idParam), async (c) => {
  const { id } = c.req.valid("param")
  const [busca] = await db.select().from(buscasGoogle).where(buscaDoProjeto(id))
  if (!busca) return c.json({ erro: t("pesquisa.google.naoEncontrada") }, 404)
  if (busca.sinteseStatus === "gerando") return c.json({ erro: t("pesquisa.google.sinteseEmAndamento") }, 409)
  const [{ lidas } = { lidas: 0 }] = await db
    .select({ lidas: sql<number>`count(*)::int` })
    .from(paginasGoogle)
    .where(and(eq(paginasGoogle.buscaId, id), eq(paginasGoogle.statusLeitura, "lida")))
  if (lidas < 2) return c.json({ erro: t("pesquisa.google.poucasPaginas") }, 409)
  if (!(await chavesConfiguradas()).openrouter) return c.json({ erro: t("pesquisa.google.faltaOpenrouter") }, 409)
  const passou = await conferirLimite(USD.sintese)
  if (passou) {
    return c.json({ erro: t("pesquisa.google.limiteDoDiaLeitura", { limite: passou.limite.toFixed(2), hoje: passou.hoje.toFixed(2), custo: USD.sintese.toFixed(2) }) }, 409)
  }
  await db.update(buscasGoogle).set({ sinteseStatus: "gerando", sinteseErro: null, atualizadoEm: new Date() }).where(buscaDoProjeto(id))
  await enfileirar("sintetizar_google", { buscaId: id }, { maxTentativas: 2 })
  return c.json({ ok: true }, 202)
})

rotasGoogle.delete("/buscas-google/:id", zValidator("param", idParam), async (c) => {
  const { id } = c.req.valid("param")
  // Busca de outro projeto é "não encontrada", igual a um id que não existe: nunca revela que existe lá.
  const apagadas = await db.delete(buscasGoogle).where(buscaDoProjeto(id)).returning({ id: buscasGoogle.id })
  if (apagadas.length === 0) return c.json({ erro: t("pesquisa.google.naoEncontrada") }, 404)
  return c.json({ ok: true })
})
