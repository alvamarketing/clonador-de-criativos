import { zValidator } from "@hono/zod-validator"
import { and, desc, eq, inArray, sql } from "drizzle-orm"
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
import { statusSegredos } from "../../../segredos"
import { enfileirar } from "../../../queue"
import { estimativaMensalUsd, INTERVALOS_DE_AGENDA, LIMITE_MAXIMO_DA_AGENDA, LIMITE_MINIMO_DA_AGENDA } from "../agenda"
import {
  contasDoAcompanhado,
  coletaEmAndamento,
  dataDaAtualizacao,
  enfileirarAtualizacao,
  estimarAtualizacao,
  tetoDaColeta,
} from "../atualizacao"
import { estatisticasPorConta, type EstatisticasDaConta } from "../engajamento"
import { SEM_SELOS, selosDeEtiquetaUnica } from "../etiquetas"
import { ehPlataforma, PLATAFORMAS, redeDe, type Plataforma } from "../redes"
import { acompanhados, agendas, perfis, publicacoes } from "../schema"

const idParam = z.object({ id: z.string().uuid() })
const limite = z.number().int().min(1).max(50)

export const rotasAcompanhados = new Hono()

type Conta = typeof perfis.$inferSelect

/** O acompanhado, se for do projeto atual. De outro projeto vale como inexistente: as rotas respondem "não encontrado", nunca "proibido". */
async function acompanhadoDoProjeto(id: string) {
  const [linha] = await db.select().from(acompanhados).where(and(eq(acompanhados.id, id), doProjeto(acompanhados.espacoId)))
  return linha
}

async function chaves() {
  return Object.fromEntries((await statusSegredos()).map((s) => [s.provedor, s.configurada])) as Record<string, boolean>
}

async function estatisticas(perfilIds: string[]) {
  if (perfilIds.length === 0) return new Map<string, EstatisticasDaConta>()
  const pubs = await db
    .select({
      perfilId: publicacoes.perfilId,
      formato: publicacoes.formato,
      curtidas: publicacoes.curtidas,
      comentarios: publicacoes.comentarios,
      seguidoresNaColeta: publicacoes.seguidoresNaColeta,
      nota: publicacoes.nota,
    })
    .from(publicacoes)
    .where(inArray(publicacoes.perfilId, perfilIds))
  return estatisticasPorConta(pubs)
}

const vazia: EstatisticasDaConta = { total: 0, videos: 0, imagens: 0, carrosseis: 0, notaMedia: null, taxaMediana: null, melhorFormato: null }

function resumoDaConta(c: Conta, e: EstatisticasDaConta | undefined) {
  const s = e ?? vazia
  return {
    id: c.id,
    plataforma: c.plataforma,
    usuario: c.usuario,
    nome: c.nome,
    seguidores: c.seguidores,
    seguidoresEm: c.seguidoresEm,
    coletadoEm: c.coletadoEm,
    fotoUrl: c.fotoCaminho ? `/api/perfis/${c.id}/foto` : null,
    totalPublicacoes: s.total,
    videos: s.videos,
    imagens: s.imagens,
    carrosseis: s.carrosseis,
    notaMedia: s.notaMedia,
    taxaEngajamento: s.taxaMediana,
    melhorFormato: s.melhorFormato,
  }
}

function agendaPublica(a: typeof agendas.$inferSelect | undefined, contas: Conta[]) {
  if (!a) return null
  return {
    ativa: a.ativa,
    intervaloDias: a.intervaloDias,
    limitePorConta: a.limitePorConta,
    proximaEm: a.proximaEm,
    ultimaEm: a.ultimaEm,
    estimativaMensalUsd: estimativaMensalUsd(contas, a.intervaloDias, a.limitePorConta),
  }
}

async function montar(linhas: (typeof acompanhados.$inferSelect)[]) {
  if (linhas.length === 0) return []
  const ids = linhas.map((l) => l.id)
  const contas = await db.select().from(perfis).where(inArray(perfis.acompanhadoId, ids)).orderBy(perfis.criadoEm)
  const stats = await estatisticas(contas.map((c) => c.id))
  const agds = await db.select().from(agendas).where(inArray(agendas.acompanhadoId, ids))
  return linhas.map((a) => {
    const minhas = contas.filter((c) => c.acompanhadoId === a.id)
    return {
      id: a.id,
      nome: a.nome,
      fotoUrl: a.fotoCaminho ? `/api/acompanhados/${a.id}/foto` : null,
      criadoEm: a.criadoEm,
      contas: minhas.map((c) => resumoDaConta(c, stats.get(c.id))),
      agenda: agendaPublica(agds.find((g) => g.acompanhadoId === a.id), minhas),
    }
  })
}

rotasAcompanhados.get("/acompanhados", zValidator("query", z.object({ etiqueta: z.string().uuid().optional() })), async (c) => {
  const { etiqueta } = c.req.valid("query")
  const linhas = await db
    .select()
    .from(acompanhados)
    .where(and(doProjeto(acompanhados.espacoId), etiqueta ? eq(acompanhados.etiquetaId, etiqueta) : undefined))
    .orderBy(desc(acompanhados.criadoEm))
  const selos = await selosDeEtiquetaUnica(linhas)
  return c.json((await montar(linhas)).map((a) => ({ ...a, ...(selos.get(a.id) ?? SEM_SELOS) })))
})

rotasAcompanhados.get("/acompanhados/:id", zValidator("param", idParam), async (c) => {
  const { id } = c.req.valid("param")
  const linha = await acompanhadoDoProjeto(id)
  if (!linha) return c.json({ erro: t("pesquisa.acompanhados.naoEncontrado") }, 404)
  const [detalhe] = await montar([linha])
  // O que está andando agora em cada conta, para a tela acompanhar sozinha.
  const contas = await contasDoAcompanhado(id)
  const andamento = contas.length
    ? await db
        .select({ perfilId: sql<string>`${tarefas.carga}->>'perfilId'`, total: sql<number>`count(*)::int` })
        .from(tarefas)
        .where(and(inArray(tarefas.status, ["pendente", "rodando"]), inArray(sql`${tarefas.carga}->>'perfilId'`, contas.map((x) => x.id))))
        .groupBy(sql`${tarefas.carga}->>'perfilId'`)
    : []
  const erros = contas.length
    ? await db
        .select({ perfilId: sql<string>`${tarefas.carga}->>'perfilId'`, status: tarefas.status, erro: tarefas.erro, criadoEm: tarefas.criadoEm })
        .from(tarefas)
        .where(and(eq(tarefas.tipo, "coletar_perfil"), inArray(sql`${tarefas.carga}->>'perfilId'`, contas.map((x) => x.id))))
        .orderBy(desc(tarefas.criadoEm))
    : []
  return c.json({
    ...detalhe!,
    contas: detalhe!.contas.map((conta) => ({
      ...conta,
      emAndamento: andamento.find((a) => a.perfilId === conta.id)?.total ?? 0,
      // Só conta como erro a coleta mais recente da conta, e só se ela falhou.
      erroColeta: (() => {
        const ultima = erros.find((e) => e.perfilId === conta.id)
        return ultima?.status === "falhou" ? (ultima.erro ?? t("pesquisa.perfis.coletaFalhou")) : null
      })(),
    })),
  })
})

rotasAcompanhados.get("/acompanhados/:id/foto", zValidator("param", idParam), async (c) => {
  const { id } = c.req.valid("param")
  const [linha] = await db.select({ foto: acompanhados.fotoCaminho }).from(acompanhados).where(eq(acompanhados.id, id))
  return servirFoto(c, linha?.foto ?? null)
})

rotasAcompanhados.get("/perfis/:id/foto", zValidator("param", idParam), async (c) => {
  const { id } = c.req.valid("param")
  const [linha] = await db.select({ foto: perfis.fotoCaminho }).from(perfis).where(eq(perfis.id, id))
  return servirFoto(c, linha?.foto ?? null)
})

async function servirFoto(c: { json: (o: unknown, s: 404) => Response; body: (d: Uint8Array, s: 200, h: Record<string, string>) => Response }, caminho: string | null) {
  if (!caminho) return c.json({ erro: t("pesquisa.fotos.semFoto") }, 404)
  try {
    const bytes = await readFile(caminhoSeguro(caminho))
    return c.body(new Uint8Array(bytes), 200, {
      "Content-Type": "image/jpeg",
      "Cache-Control": "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
    })
  } catch {
    return c.json({ erro: t("pesquisa.fotos.semFoto") }, 404)
  }
}

// ---- Adicionar uma rede a um acompanhado ----

const corpoConta = z.object({ plataforma: z.enum(PLATAFORMAS as [Plataforma, ...Plataforma[]]), usuario: z.string().max(300), limite: limite.default(20) })

rotasAcompanhados.post(
  "/acompanhados/:id/contas",
  zValidator("param", idParam),
  zValidator("json", corpoConta, (r, c) => (r.success ? undefined : c.json({ erro: t("pesquisa.acompanhados.corpoInvalido") }, 400))),
  async (c) => {
    const { id } = c.req.valid("param")
    const { plataforma, usuario: bruto, limite: n } = c.req.valid("json")
    const dono = await acompanhadoDoProjeto(id)
    if (!dono) return c.json({ erro: t("pesquisa.acompanhados.naoEncontrado") }, 404)
    const rede = redeDe(plataforma)
    const usuario = rede.limparUsuario(bruto)
    if (!usuario) return c.json({ erro: t("pesquisa.redes.usuarioInvalido", { rede: t(`pesquisa.redes.nome.${plataforma}`) }) }, 400)
    const ja = await db.select({ id: perfis.id }).from(perfis).where(and(doProjeto(perfis.espacoId), eq(perfis.acompanhadoId, id), eq(perfis.plataforma, plataforma)))
    if (ja.length > 0) return c.json({ erro: t("pesquisa.redes.jaTem", { rede: t(`pesquisa.redes.nome.${plataforma}`) }) }, 409)
    // Só conta deste projeto: a mesma conta em outro projeto é outra linha, que esta rota nunca encontra nem move.
    const [existente] = await db.select().from(perfis).where(and(doProjeto(perfis.espacoId), eq(perfis.plataforma, plataforma), eq(perfis.usuario, usuario)))
    if (existente?.acompanhadoId && existente.acompanhadoId !== id) {
      return c.json({ erro: t("pesquisa.redes.contaDeOutro", { rede: t(`pesquisa.redes.nome.${plataforma}`), usuario }) }, 409)
    }

    const erroDeGasto = await conferirChavesEGasto([{ plataforma, comData: false }], n)
    if (erroDeGasto) return c.json({ erro: erroDeGasto.erro }, erroDeGasto.status)

    let contaId = existente?.id
    if (contaId) await db.update(perfis).set({ acompanhadoId: id }).where(and(eq(perfis.id, contaId), doProjeto(perfis.espacoId)))
    else {
      const [nova] = await db
        .insert(perfis)
        .values({ espacoId: projetoAtual(), acompanhadoId: id, plataforma, usuario, nome: usuario })
        .returning({ id: perfis.id })
      contaId = nova!.id
    }
    const tarefa = await enfileirar("coletar_perfil", {
      perfilId: contaId,
      usuario,
      plataforma,
      limite: n,
      tetoUsd: tetoDaColeta(plataforma, n, false),
      desde: null,
    })
    return c.json({ perfilId: contaId, tarefaId: tarefa.id, estimativa: estimarAtualizacao([{ plataforma, comData: false }], n) }, 202)
  },
)

/** Confere as chaves e o limite do dia antes de gastar. Devolve a mensagem de erro, ou null se pode seguir. */
async function conferirChavesEGasto(contas: { plataforma: string; comData: boolean }[], n: number) {
  const k = await chaves()
  if (!k.apify) return { erro: t("pesquisa.chaves.faltaApify"), status: 409 as const }
  const estimativa = estimarAtualizacao(contas, n)
  if (estimativa.leituraUsd > 0 && !k.openrouter) return { erro: t("pesquisa.analises.faltaOpenrouter"), status: 409 as const }
  const hoje = await gastoDoDia()
  const limiteDoDia = await orcamentoUsdDia()
  if (hoje + estimativa.totalUsd > limiteDoDia) {
    return {
      erro: t("pesquisa.analises.limiteDoDia", { limite: limiteDoDia.toFixed(2), hoje: hoje.toFixed(2), custo: estimativa.totalUsd.toFixed(2) }),
      status: 409 as const,
    }
  }
  return null
}

// ---- Estimativas ----

/** Estimativa de adicionar uma rede nova (coleta inteira) ou de atualizar as contas de um acompanhado. */
rotasAcompanhados.get(
  "/atualizacoes/estimativa",
  zValidator("query", z.object({ limite: z.coerce.number().pipe(limite), plataforma: z.enum(PLATAFORMAS as [Plataforma, ...Plataforma[]]).optional(), acompanhadoId: z.string().uuid().optional(), contaId: z.string().uuid().optional() })),
  async (c) => {
    const q = c.req.valid("query")
    let contas: { plataforma: string; comData: boolean }[] = []
    if (q.plataforma) contas = [{ plataforma: q.plataforma, comData: false }]
    else {
      const alvo = q.contaId
        ? await db.select().from(perfis).where(and(eq(perfis.id, q.contaId), doProjeto(perfis.espacoId)))
        : q.acompanhadoId && (await acompanhadoDoProjeto(q.acompanhadoId))
          ? await contasDoAcompanhado(q.acompanhadoId)
          : []
      for (const conta of alvo) contas.push({ plataforma: conta.plataforma, comData: (await dataDaAtualizacao(conta.id)) !== null })
    }
    const k = await chaves()
    return c.json({
      ...estimarAtualizacao(contas, q.limite),
      contas: contas.length,
      hojeUsd: await gastoDoDia(),
      orcamentoUsdDia: await orcamentoUsdDia(),
      chaves: k,
    })
  },
)

// ---- Atualizar ----

const corpoAtualizar = z.object({ limite: limite.default(20) })

async function atualizarContas(contas: Conta[], n: number) {
  const comData = await Promise.all(contas.map(async (c) => ({ plataforma: c.plataforma, comData: (await dataDaAtualizacao(c.id)) !== null })))
  const falha = await conferirChavesEGasto(comData, n)
  if (falha) return { ok: false, erro: falha.erro, status: falha.status } as const
  let iniciadas = 0
  let jaAndando = 0
  for (const conta of contas) {
    if (await enfileirarAtualizacao(conta, n)) iniciadas++
    else jaAndando++
  }
  return { ok: true, iniciadas, jaAndando, estimativa: estimarAtualizacao(comData, n) } as const
}

rotasAcompanhados.post(
  "/acompanhados/:id/atualizar",
  zValidator("param", idParam),
  zValidator("json", corpoAtualizar, (r, c) => (r.success ? undefined : c.json({ erro: t("pesquisa.acompanhados.corpoInvalido") }, 400))),
  async (c) => {
    const { id } = c.req.valid("param")
    const { limite: n } = c.req.valid("json")
    const dono = await acompanhadoDoProjeto(id)
    if (!dono) return c.json({ erro: t("pesquisa.acompanhados.naoEncontrado") }, 404)
    const contas = await contasDoAcompanhado(id)
    if (contas.length === 0) return c.json({ erro: t("pesquisa.atualizar.semContas") }, 409)
    const r = await atualizarContas(contas, n)
    if (!r.ok) return c.json({ erro: r.erro }, r.status)
    return c.json(r, 202)
  },
)

rotasAcompanhados.post(
  "/perfis/:id/atualizar",
  zValidator("param", idParam),
  zValidator("json", corpoAtualizar, (r, c) => (r.success ? undefined : c.json({ erro: t("pesquisa.acompanhados.corpoInvalido") }, 400))),
  async (c) => {
    const { id } = c.req.valid("param")
    const { limite: n } = c.req.valid("json")
    const [conta] = await db.select().from(perfis).where(and(eq(perfis.id, id), doProjeto(perfis.espacoId)))
    if (!conta || conta.plataforma === "meta_ads") return c.json({ erro: t("pesquisa.perfis.naoEncontrado") }, 404)
    if (await coletaEmAndamento(id)) return c.json({ iniciadas: 0, jaAndando: 1 }, 202)
    const r = await atualizarContas([conta], n)
    if (!r.ok) return c.json({ erro: r.erro }, r.status)
    return c.json(r, 202)
  },
)

// ---- Agenda ----

const corpoAgenda = z.object({
  intervaloDias: z.number().int().refine((v) => (INTERVALOS_DE_AGENDA as readonly number[]).includes(v)),
  limitePorConta: z.number().int().min(LIMITE_MINIMO_DA_AGENDA).max(LIMITE_MAXIMO_DA_AGENDA).default(10),
  ativa: z.boolean().default(true),
})

rotasAcompanhados.put(
  "/acompanhados/:id/agenda",
  zValidator("param", idParam),
  zValidator("json", corpoAgenda, (r, c) => (r.success ? undefined : c.json({ erro: t("pesquisa.agenda.invalida", { minimo: LIMITE_MINIMO_DA_AGENDA, maximo: LIMITE_MAXIMO_DA_AGENDA }) }, 400))),
  async (c) => {
    const { id } = c.req.valid("param")
    const dados = c.req.valid("json")
    const dono = await acompanhadoDoProjeto(id)
    if (!dono) return c.json({ erro: t("pesquisa.acompanhados.naoEncontrado") }, 404)
    const contas = await contasDoAcompanhado(id)
    if (contas.length === 0) return c.json({ erro: t("pesquisa.atualizar.semContas") }, 409)
    const [atual] = await db.select().from(agendas).where(eq(agendas.acompanhadoId, id))
    // A próxima atualização conta a partir de agora quando a agenda nasce, volta a ligar ou muda de intervalo.
    const recomecar = !atual || !atual.ativa || atual.intervaloDias !== dados.intervaloDias
    const proximaEm = recomecar ? new Date(Date.now() + dados.intervaloDias * 86_400_000) : atual!.proximaEm
    await db
      .insert(agendas)
      .values({ acompanhadoId: id, ...dados, proximaEm })
      .onConflictDoUpdate({ target: agendas.acompanhadoId, set: { ...dados, proximaEm } })
    const [salva] = await db.select().from(agendas).where(eq(agendas.acompanhadoId, id))
    return c.json(agendaPublica(salva, contas))
  },
)

rotasAcompanhados.delete("/acompanhados/:id/agenda", zValidator("param", idParam), async (c) => {
  const { id } = c.req.valid("param")
  // A agenda não guarda o projeto: só se mexe nela depois de conferir que o acompanhado é do projeto atual.
  if (!(await acompanhadoDoProjeto(id))) return c.json({ erro: t("pesquisa.acompanhados.naoEncontrado") }, 404)
  await db.delete(agendas).where(eq(agendas.acompanhadoId, id))
  return c.json({ ok: true })
})

/** Tira um acompanhado da lista. As publicações já lidas somem junto; ler de novo custaria de novo, por isso a tela confirma antes. */
rotasAcompanhados.delete("/acompanhados/:id", zValidator("param", idParam), async (c) => {
  const { id } = c.req.valid("param")
  if (!(await acompanhadoDoProjeto(id))) return c.json({ erro: t("pesquisa.acompanhados.naoEncontrado") }, 404)
  const contas = await contasDoAcompanhado(id)
  if (contas.length > 0) await db.delete(perfis).where(and(inArray(perfis.id, contas.map((x) => x.id)), doProjeto(perfis.espacoId)))
  await db.delete(acompanhados).where(and(eq(acompanhados.id, id), doProjeto(acompanhados.espacoId)))
  return c.json({ ok: true })
})
