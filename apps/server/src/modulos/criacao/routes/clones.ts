import { zValidator } from "@hono/zod-validator"
import { and, desc, eq, sql } from "drizzle-orm"
import { Hono } from "hono"
import { readFile, rm } from "node:fs/promises"
import { extname } from "node:path"
import { z } from "zod"
import { orcamentoUsdDia } from "../../../ajustes"
import { config } from "../../../config"
import { db } from "../../../db"
import { doProjeto, projetoAtual } from "../../../projeto-atual"
import { cloneImagens, clones, marcas, type TextoDaLamina } from "../schema"
import { custos, tarefas } from "../../../db/schema"
import { SEM_SELOS, selosDeEtiquetaUnica } from "../../pesquisa/etiquetas"
import { perfis, publicacoes } from "../../pesquisa/schema"
import { estimarGeracao, GERADORES, nivelDoGerador, obterGerador } from "../geracao/geradores"
import { PROPORCOES } from "../geracao/niveis"
import { descreverFalhaDoPlano, interpretarPlano, montarPromptPlano, temPendencia } from "../geracao/plano"
import { laminasOriginais } from "../geracao/referencia"
import { arquivoDaReferencia } from "../jobs/gerar-imagem"
import { gastoDoDia } from "../../../custos"
import { caminhoSeguro } from "../../../midia"
import { gerarJson } from "../../../providers/openrouter"
import { clienteIziConfigurado } from "../../../providers/izi"
import { enfileirar } from "../../../queue"
import { statusSegredos } from "../../../segredos"
import { montarZip } from "../zip"
import { nomeDoIdiomaParaEscrever } from "../../../idioma"
import { t } from "../../../i18n"

const idParam = z.object({ id: z.string().uuid() })
const laminaParam = z.object({ id: z.string().uuid(), lamina: z.coerce.number().int().min(1).max(10) })
const MIME: Record<string, string> = { ".jpg": "image/jpeg", ".png": "image/png", ".webp": "image/webp" }

export const rotasClones = new Hono()

type Publicacao = typeof publicacoes.$inferSelect
type Marca = typeof marcas.$inferSelect

/** Filtros "este registro, e só se for do projeto atual": registro de outro projeto some como se não existisse (404). */
const cloneDoProjeto = (id: string) => and(eq(clones.id, id), doProjeto(clones.espacoId))
const marcaDoProjeto = (id: string) => and(eq(marcas.id, id), doProjeto(marcas.espacoId))
const publicacaoDoProjeto = (id: string) => and(eq(publicacoes.id, id), doProjeto(publicacoes.espacoId))
const imagemDoProjeto = (cloneId: string, lamina: number) =>
  and(eq(cloneImagens.cloneId, cloneId), eq(cloneImagens.lamina, lamina), doProjeto(cloneImagens.espacoId))

/** Pede ao modelo de texto os textos novos para a marca e registra o custo. */
async function sugerirPlano(pub: Publicacao, marca: Marca, anterior: TextoDaLamina[] = []): Promise<TextoDaLamina[]> {
  const originais = laminasOriginais(pub)
  const leitura = pub.leitura as { idioma?: string; resumo?: string; anatomia?: { t?: string; tipo?: string; texto?: string }[] } | null
  const resumo = leitura?.resumo ?? ""
  const estrutura = (leitura?.anatomia ?? []).slice(0, 12).map((a) => `${a.t ?? ""} (${a.tipo ?? ""}): ${a.texto ?? ""}`)
  const r = await gerarJson(
    montarPromptPlano(
      { nome: marca.nome, oQueVende: marca.oQueVende, publico: marca.publico, oferta: marca.oferta, tom: marca.tom, cores: marca.cores },
      originais,
      resumo,
      estrutura,
      nomeDoIdiomaParaEscrever(leitura?.idioma),
    ),
  )
  await db.insert(custos).values({
    espacoId: projetoAtual(),
    provedor: "openrouter",
    modelo: r.modelo,
    operacao: "plano_clone",
    tokensEntrada: r.tokensEntrada,
    tokensSaida: r.tokensSaida,
    usd: r.usd.toFixed(6),
    publicacaoId: pub.id,
  })
  const interpretado = interpretarPlano(r.texto, originais)
  if (!interpretado.ok) throw new Error(interpretado.erro)
  return interpretado.plano.map((p) => ({
    n: p.n,
    original: originais.find((o) => o.n === p.n)?.texto ?? "",
    texto: p.texto,
    incluir: anterior.find((a) => a.n === p.n)?.incluir ?? true,
    ...(p.alerta ? { alerta: p.alerta } : {}),
  }))
}

async function visao(id: string) {
  const [clone] = await db.select().from(clones).where(cloneDoProjeto(id))
  if (!clone) return null
  const [marca] = await db.select({ id: marcas.id, nome: marcas.nome }).from(marcas).where(marcaDoProjeto(clone.marcaId))
  const imagens = await db
    .select()
    .from(cloneImagens)
    .where(and(eq(cloneImagens.cloneId, id), doProjeto(cloneImagens.espacoId)))
    .orderBy(cloneImagens.lamina)
  const [ref] = await db
    .select({ formato: publicacoes.formato, usuario: perfis.usuario, perfilId: perfis.id, laminas: publicacoes.laminasCaminhos })
    .from(publicacoes)
    .innerJoin(perfis, eq(perfis.id, publicacoes.perfilId))
    .where(publicacaoDoProjeto(clone.publicacaoId))
  return {
    ...clone,
    marca,
    referencia: ref ? { formato: ref.formato, usuario: ref.usuario, perfilId: ref.perfilId, laminas: Math.max(ref.laminas.length, 1) } : null,
    imagens: imagens.map(({ caminho, ...resto }) => ({ ...resto, usd: Number(resto.usd), temArquivo: Boolean(caminho) })),
  }
}

rotasClones.get("/clones", zValidator("query", z.object({ publicacaoId: z.string().uuid().optional(), etiqueta: z.string().uuid().optional() })), async (c) => {
  const { publicacaoId, etiqueta } = c.req.valid("query")
  const imgs = db
    .select({
      cloneId: cloneImagens.cloneId,
      total: sql<number>`count(*)::int`.as("total"),
      prontas: sql<number>`count(*) filter (where ${cloneImagens.status} = 'pronta')::int`.as("prontas"),
      aprovadas: sql<number>`count(*) filter (where ${cloneImagens.aprovada})::int`.as("aprovadas"),
      usd: sql<string>`coalesce(sum(${cloneImagens.usd}) filter (where ${cloneImagens.custoUnidade} = 'usd'), 0)`.as("usd"),
      creditos: sql<string>`coalesce(sum(${cloneImagens.usd}) filter (where ${cloneImagens.custoUnidade} = 'creditos'), 0)`.as("creditos"),
    })
    .from(cloneImagens)
    .where(doProjeto(cloneImagens.espacoId))
    .groupBy(cloneImagens.cloneId)
    .as("imgs")
  const lista = await db
    .select({
      id: clones.id,
      status: clones.status,
      gerador: clones.gerador,
      qualidade: clones.qualidade,
      criadoEm: clones.criadoEm,
      marca: marcas.nome,
      publicacaoId: clones.publicacaoId,
      perfilId: perfis.id,
      referenciaFormato: publicacoes.formato,
      referenciaPlataforma: perfis.plataforma,
      referenciaNome: perfis.nome,
      referenciaUsuario: perfis.usuario,
      // Só para achar os selos: o criativo tem a etiqueta da conta da referência. Não vai na resposta.
      etiquetaId: perfis.etiquetaId,
      imagens: imgs.total,
      prontas: imgs.prontas,
      aprovadas: imgs.aprovadas,
      usd: imgs.usd,
      creditos: imgs.creditos,
    })
    .from(clones)
    .innerJoin(marcas, eq(marcas.id, clones.marcaId))
    .innerJoin(publicacoes, eq(publicacoes.id, clones.publicacaoId))
    .innerJoin(perfis, eq(perfis.id, publicacoes.perfilId))
    .leftJoin(imgs, eq(imgs.cloneId, clones.id))
    .where(and(doProjeto(clones.espacoId), publicacaoId ? eq(clones.publicacaoId, publicacaoId) : undefined, etiqueta ? eq(perfis.etiquetaId, etiqueta) : undefined))
    .orderBy(desc(clones.criadoEm))
    .limit(200)
  const selos = await selosDeEtiquetaUnica(lista.map((l) => ({ id: l.id, etiquetaId: l.etiquetaId })))
  return c.json(
    lista.map(({ etiquetaId: _etiquetaId, ...l }) => ({
      ...l,
      ...(selos.get(l.id) ?? SEM_SELOS),
      imagens: l.imagens ?? 0,
      prontas: l.prontas ?? 0,
      aprovadas: l.aprovadas ?? 0,
      usd: Number(l.usd ?? 0),
      creditos: Number(l.creditos ?? 0),
    })),
  )
})

rotasClones.post(
  "/clones",
  zValidator("json", z.object({ publicacaoId: z.string().uuid(), marcaId: z.string().uuid(), gerador: z.enum(["openrouter", "izi"]).optional() }), (r, c) =>
    r.success ? undefined : c.json({ erro: t("criacao.clones.escolhaReferenciaMarca") }, 400),
  ),
  async (c) => {
    const { publicacaoId, marcaId, gerador: pedido } = c.req.valid("json")
    // A referência (da Pesquisa) e a marca precisam ser deste projeto; de outro projeto, é como se não existissem.
    const [pub] = await db.select().from(publicacoes).where(publicacaoDoProjeto(publicacaoId))
    const [marca] = await db.select().from(marcas).where(marcaDoProjeto(marcaId))
    if (!pub || !marca) return c.json({ erro: t("criacao.clones.referenciaOuMarcaNaoEncontrada") }, 404)
    if (pub.formato === "video") return c.json({ erro: t("criacao.clones.videoNaoExiste") }, 409)
    if (pub.statusLeitura !== "lida" || !pub.leitura) return c.json({ erro: t("criacao.clones.semLeitura") }, 409)
    if (!arquivoDaReferencia(pub, 1)) return c.json({ erro: t("criacao.clones.semImagemDaReferencia") }, 409)
    // A sugestão de textos usa o OpenRouter. Se ele falhar (sem créditos, sem chave, limite), o clone nasce com os textos
    // originais copiados e a pessoa reescreve à mão: o fluxo não trava por causa dessa etapa.
    let plano: TextoDaLamina[]
    let avisoPlano: string | null = null
    try {
      plano = await sugerirPlano(pub, marca)
    } catch (e) {
      plano = laminasOriginais(pub).map((o) => ({ n: o.n, original: o.texto, texto: o.texto, incluir: true }))
      avisoPlano = t("criacao.clones.avisoPlano", { motivo: descreverFalhaDoPlano(e) })
    }
    // Sem pedido, usa o OpenRouter. O izi só entra sozinho quando é o único configurado.
    const gerador =
      pedido ??
      ((await GERADORES.openrouter.situacao()).configurado ? "openrouter" : (await GERADORES.izi.situacao()).configurado ? "izi" : "openrouter")
    const [novo] = await db
      .insert(clones)
      .values({ espacoId: projetoAtual(), publicacaoId, marcaId, plano, gerador, qualidade: GERADORES[gerador].nivelPadrao })
      .returning()
    return c.json({ ...(await visao(novo!.id)), avisoPlano }, 201)
  },
)

/** Apaga um criativo: o pedido, as imagens guardadas e as tarefas que ainda esperavam por ele. O que já foi gasto continua em Custos. */
rotasClones.delete("/clones/:id", zValidator("param", idParam), async (c) => {
  const { id } = c.req.valid("param")
  const [clone] = await db.select({ id: clones.id, status: clones.status }).from(clones).where(cloneDoProjeto(id))
  if (!clone) return c.json({ erro: t("criacao.clones.criativoNaoEncontrado") }, 404)
  if (clone.status === "gerando") return c.json({ erro: t("criacao.clones.esperarParaApagar") }, 409)
  await db.delete(tarefas).where(and(eq(tarefas.tipo, "gerar_imagem"), eq(tarefas.status, "pendente"), sql`${tarefas.carga}->>'cloneId' = ${id}`))
  await db.delete(clones).where(cloneDoProjeto(id))
  await rm(caminhoSeguro(`clones/${id}`), { recursive: true, force: true })
  return c.json({ ok: true })
})

rotasClones.get("/clones/:id", zValidator("param", idParam), async (c) => {
  const v = await visao(c.req.valid("param").id)
  return v ? c.json(v) : c.json({ erro: t("criacao.clones.cloneNaoEncontrado") }, 404)
})

const corpoEdicao = z.object({
  plano: z.array(z.object({ n: z.number().int().min(1).max(10), texto: z.string().max(500), incluir: z.boolean() })).optional(),
  gerador: z.enum(["openrouter", "izi"]).optional(),
  qualidade: z.string().max(40).optional(),
  proporcao: z.enum(PROPORCOES).optional(),
})

rotasClones.put("/clones/:id", zValidator("param", idParam), zValidator("json", corpoEdicao, (r, c) => (r.success ? undefined : c.json({ erro: t("criacao.erro.dadosInvalidos") }, 400))), async (c) => {
  const { id } = c.req.valid("param")
  const dados = c.req.valid("json")
  const [clone] = await db.select().from(clones).where(cloneDoProjeto(id))
  if (!clone) return c.json({ erro: t("criacao.clones.cloneNaoEncontrado") }, 404)
  if (clone.status === "gerando") return c.json({ erro: t("criacao.clones.esperarParaEditar") }, 409)
  const plano = dados.plano
    ? clone.plano.map((l) => {
        const novo = dados.plano!.find((x) => x.n === l.n)
        return novo ? { ...l, texto: novo.texto, incluir: novo.incluir } : l
      })
    : clone.plano
  const gerador = obterGerador(dados.gerador ?? clone.gerador)
  const trocouGerador = gerador.id !== clone.gerador
  // Nível que o gerador não tem mais (como o "rapido" do izi, que saiu) cai no padrão em vez de travar a edição.
  const nivelAtual = gerador.niveis.some((n) => n.id === clone.qualidade) ? clone.qualidade : gerador.nivelPadrao
  const qualidade = dados.qualidade ?? (trocouGerador ? gerador.nivelPadrao : nivelAtual)
  if (!gerador.niveis.some((n) => n.id === qualidade)) return c.json({ erro: t("criacao.clones.nivelInexistente") }, 400)
  await db
    .update(clones)
    .set({ plano, gerador: gerador.id, qualidade, proporcao: dados.proporcao ?? clone.proporcao, atualizadoEm: sql`now()` })
    .where(cloneDoProjeto(id))
  return c.json(await visao(id))
})

rotasClones.post("/clones/:id/sugerir", zValidator("param", idParam), async (c) => {
  const { id } = c.req.valid("param")
  const [clone] = await db.select().from(clones).where(cloneDoProjeto(id))
  if (!clone) return c.json({ erro: t("criacao.clones.cloneNaoEncontrado") }, 404)
  if (clone.status === "gerando") return c.json({ erro: t("criacao.clones.esperarParaSugerir") }, 409)
  const [pub] = await db.select().from(publicacoes).where(publicacaoDoProjeto(clone.publicacaoId))
  const [marca] = await db.select().from(marcas).where(marcaDoProjeto(clone.marcaId))
  try {
    const plano = await sugerirPlano(pub!, marca!, clone.plano)
    await db.update(clones).set({ plano, atualizadoEm: sql`now()` }).where(cloneDoProjeto(id))
    return c.json(await visao(id))
  } catch (e) {
    return c.json({ erro: t("criacao.clones.sugestaoFalhou", { motivo: descreverFalhaDoPlano(e) }) }, 502)
  }
})

async function estimativaDoClone(clone: typeof clones.$inferSelect) {
  const incluidas = clone.plano.filter((l) => l.incluir)
  const gerador = obterGerador(clone.gerador)
  const e = estimarGeracao(gerador, clone.qualidade, incluidas.length)
  const situacao = await gerador.situacao()
  // No izi, saldo e limites da chave vêm de lá. Se a consulta falhar, a tela só não mostra esses números.
  let izi: { disponivel: number; limiteDia: number | null; limitePorExecucao: number | null } | null = null
  if (gerador.id === "izi" && situacao.configurado) {
    try {
      const r = await (await clienteIziConfigurado()).ferramenta<{ available_credits?: number; limits?: { daily?: number; per_run?: number } }>("izi_saldo")
      izi = { disponivel: Number(r.available_credits ?? 0), limiteDia: r.limits?.daily ?? null, limitePorExecucao: r.limits?.per_run ?? null }
    } catch {
      izi = null
    }
  }
  return {
    gerador: { id: gerador.id, nome: gerador.nome, unidade: gerador.unidade },
    nivel: e.nivel,
    imagens: incluidas.length,
    custoPorImagem: e.porImagem,
    total: e.total,
    pendentes: incluidas.filter((l) => temPendencia(l.texto)).map((l) => l.n),
    situacao,
    hojeUsd: await gastoDoDia(),
    orcamentoUsdDia: await orcamentoUsdDia(),
    izi,
  }
}

rotasClones.get("/clones/:id/estimativa", zValidator("param", idParam), async (c) => {
  const [clone] = await db.select().from(clones).where(cloneDoProjeto(c.req.valid("param").id))
  if (!clone) return c.json({ erro: t("criacao.clones.cloneNaoEncontrado") }, 404)
  return c.json(await estimativaDoClone(clone))
})

rotasClones.get("/geradores", async (c) =>
  c.json({
    geradores: await Promise.all(
      Object.values(GERADORES).map(async (g) => ({
        id: g.id,
        nome: g.nome,
        unidade: g.unidade,
        nivelPadrao: g.nivelPadrao,
        niveis: g.niveis,
        situacao: await g.situacao(),
      })),
    ),
    proporcoes: PROPORCOES,
  }),
)

rotasClones.post(
  "/clones/:id/gerar",
  zValidator("param", idParam),
  zValidator("json", z.object({ autorizoAte: z.number().positive() }), (r, c) => (r.success ? undefined : c.json({ erro: t("criacao.clones.faltaAutorizacao") }, 400))),
  async (c) => {
    const { id } = c.req.valid("param")
    const { autorizoAte } = c.req.valid("json")
    const [clone] = await db.select().from(clones).where(cloneDoProjeto(id))
    if (!clone) return c.json({ erro: t("criacao.clones.cloneNaoEncontrado") }, 404)
    if (clone.status === "gerando") return c.json({ erro: t("criacao.clones.jaGerando") }, 409)
    const e = await estimativaDoClone(clone)
    const fmt = (n: number) => (e.gerador.unidade === "usd" ? n.toFixed(2) : String(n))
    if (!e.situacao.configurado) return c.json({ erro: e.situacao.motivo ?? t("criacao.gerador.naoConfigurado") }, 409)
    if (e.imagens === 0) return c.json({ erro: t("criacao.clones.escolhaLamina") }, 409)
    if (e.pendentes.length) return c.json({ erro: t("criacao.clones.pendentes", { count: e.pendentes.length, lista: e.pendentes.join(", ") }) }, 409)
    if (e.total > autorizoAte + 0.0001) {
      const erro =
        e.gerador.unidade === "usd"
          ? t("criacao.clones.custoMudouUsd", { valor: fmt(e.total) })
          : t("criacao.clones.custoMudouCreditos", { count: e.total, valor: fmt(e.total) })
      return c.json({ erro }, 409)
    }
    if (e.gerador.unidade === "usd" && e.hojeUsd + e.total > e.orcamentoUsdDia) {
      return c.json(
        {
          erro: t("criacao.clones.limiteDoDia", { limite: e.orcamentoUsdDia.toFixed(2), hoje: e.hojeUsd.toFixed(2), total: e.total.toFixed(2) }),
        },
        409,
      )
    }
    if (e.izi) {
      if (e.total > e.izi.disponivel) return c.json({ erro: t("criacao.clones.faltamCreditos", { custo: fmt(e.total), saldo: fmt(e.izi.disponivel) }) }, 409)
      if (e.izi.limitePorExecucao !== null && e.custoPorImagem > e.izi.limitePorExecucao) {
        return c.json({ erro: t("criacao.clones.limiteDaChave", { count: e.izi.limitePorExecucao, limite: String(e.izi.limitePorExecucao), custo: fmt(e.custoPorImagem) }) }, 409)
      }
    }
    const incluidas = clone.plano.filter((l) => l.incluir)
    for (const l of incluidas) {
      await db
        .insert(cloneImagens)
        .values({ espacoId: projetoAtual(), cloneId: id, lamina: l.n, texto: l.texto })
        .onConflictDoUpdate({
          target: [cloneImagens.cloneId, cloneImagens.lamina],
          set: { status: "pendente", caminho: null, aprovada: false, erro: null, texto: l.texto, atualizadoEm: sql`now()` },
        })
    }
    await db.update(clones).set({ status: "gerando", erro: null, atualizadoEm: sql`now()` }).where(cloneDoProjeto(id))
    // A primeira lâmina sai antes e vira a âncora de estilo das outras.
    await enfileirar("gerar_imagem", { cloneId: id, lamina: Math.min(...incluidas.map((l) => l.n)) })
    return c.json({ ok: true, imagens: incluidas.length, total: e.total, unidade: e.gerador.unidade }, 202)
  },
)

// Rota de arquivo: o navegador a pede por <img> sem o cabeçalho do projeto, então busca só pelo id (um uuid), sem filtro de projeto.
rotasClones.get("/clones/:id/imagens/:lamina", zValidator("param", laminaParam), async (c) => {
  const { id, lamina } = c.req.valid("param")
  const [img] = await db.select().from(cloneImagens).where(and(eq(cloneImagens.cloneId, id), eq(cloneImagens.lamina, lamina)))
  if (!img?.caminho) return c.json({ erro: t("criacao.clones.imagemNaoEncontrada") }, 404)
  try {
    return c.body(new Uint8Array(await readFile(caminhoSeguro(img.caminho))), 200, {
      "Content-Type": MIME[extname(img.caminho)] ?? "image/png",
      "Cache-Control": "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
    })
  } catch {
    return c.json({ erro: t("criacao.clones.imagemNaoEncontrada") }, 404)
  }
})

rotasClones.post("/clones/:id/imagens/:lamina/aprovar", zValidator("param", laminaParam), async (c) => {
  const { id, lamina } = c.req.valid("param")
  const [img] = await db.select().from(cloneImagens).where(imagemDoProjeto(id, lamina))
  if (!img) return c.json({ erro: t("criacao.clones.imagemNaoEncontrada") }, 404)
  if (img.status !== "pronta") return c.json({ erro: t("criacao.clones.aprovarSoPronta") }, 409)
  await db.update(cloneImagens).set({ aprovada: !img.aprovada }).where(and(eq(cloneImagens.id, img.id), doProjeto(cloneImagens.espacoId)))
  return c.json({ aprovada: !img.aprovada })
})

rotasClones.post("/clones/:id/imagens/:lamina/regerar", zValidator("param", laminaParam), async (c) => {
  const { id, lamina } = c.req.valid("param")
  const [clone] = await db.select().from(clones).where(cloneDoProjeto(id))
  const [img] = await db.select().from(cloneImagens).where(imagemDoProjeto(id, lamina))
  if (!clone || !img) return c.json({ erro: t("criacao.clones.imagemNaoEncontrada") }, 404)
  if (img.status === "gerando" || img.status === "pendente") return c.json({ erro: t("criacao.clones.imagemNaFila") }, 409)
  const gerador = obterGerador(clone.gerador)
  const custo = estimarGeracao(gerador, clone.qualidade, 1).total
  if (gerador.unidade === "usd") {
    const hoje = await gastoDoDia()
    const limiteDoDia = await orcamentoUsdDia()
    if (hoje + custo > limiteDoDia) {
      return c.json({ erro: t("criacao.clones.limiteDoDiaImagem", { custo: custo.toFixed(2) }) }, 409)
    }
  }
  const plano = clone.plano.find((l) => l.n === lamina)
  await db
    .update(cloneImagens)
    .set({ status: "pendente", aprovada: false, erro: null, texto: plano?.texto ?? img.texto, atualizadoEm: sql`now()` })
    .where(and(eq(cloneImagens.id, img.id), doProjeto(cloneImagens.espacoId)))
  await db.update(clones).set({ status: "gerando", atualizadoEm: sql`now()` }).where(cloneDoProjeto(id))
  await enfileirar("gerar_imagem", { cloneId: id, lamina })
  return c.json({ ok: true, custo, unidade: gerador.unidade }, 202)
})

// Rota de arquivo (download): sem filtro de projeto pelo mesmo motivo da imagem acima.
rotasClones.get("/clones/:id/baixar", zValidator("param", idParam), async (c) => {
  const { id } = c.req.valid("param")
  const imagens = await db
    .select()
    .from(cloneImagens)
    .where(and(eq(cloneImagens.cloneId, id), eq(cloneImagens.aprovada, true), eq(cloneImagens.status, "pronta")))
    .orderBy(cloneImagens.lamina)
  if (imagens.length === 0) return c.json({ erro: t("criacao.clones.aprovarParaBaixar") }, 409)
  const arquivos = await Promise.all(
    imagens.map(async (i) => ({
      nome: `lamina-${String(i.lamina).padStart(2, "0")}${extname(i.caminho ?? ".png")}`,
      dados: new Uint8Array(await readFile(caminhoSeguro(i.caminho!))),
    })),
  )
  return c.body(new Uint8Array(montarZip(arquivos)), 200, {
    "Content-Type": "application/zip",
    "Content-Disposition": `attachment; filename="clone-${id.slice(0, 8)}.zip"`,
  })
})
