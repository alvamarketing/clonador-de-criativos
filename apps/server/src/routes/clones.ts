import { zValidator } from "@hono/zod-validator"
import { and, desc, eq, sql } from "drizzle-orm"
import { Hono } from "hono"
import { readFile, rm } from "node:fs/promises"
import { extname } from "node:path"
import { z } from "zod"
import { orcamentoUsdDia } from "../ajustes"
import { config } from "../config"
import { db, ESPACO_PADRAO } from "../db"
import { cloneImagens, clones, custos, marcas, perfis, publicacoes, tarefas, type TextoDaLamina } from "../db/schema"
import { estimarGeracao, GERADORES, nivelDoGerador, obterGerador } from "../geracao/geradores"
import { PROPORCOES } from "../geracao/niveis"
import { descreverFalhaDoPlano, interpretarPlano, montarPromptPlano, temPendencia } from "../geracao/plano"
import { laminasOriginais } from "../geracao/referencia"
import { arquivoDaReferencia } from "../jobs/gerar-imagem"
import { gastoDoDia } from "../jobs/ler-publicacao"
import { caminhoSeguro } from "../midia"
import { gerarJson } from "../providers/openrouter"
import { clienteIziConfigurado } from "../providers/izi"
import { enfileirar } from "../queue"
import { statusSegredos } from "../segredos"
import { montarZip } from "../zip"

const idParam = z.object({ id: z.string().uuid() })
const laminaParam = z.object({ id: z.string().uuid(), lamina: z.coerce.number().int().min(1).max(10) })
const MIME: Record<string, string> = { ".jpg": "image/jpeg", ".png": "image/png", ".webp": "image/webp" }

export const rotasClones = new Hono()

type Publicacao = typeof publicacoes.$inferSelect
type Marca = typeof marcas.$inferSelect

/** Pede ao modelo de texto os textos novos para a marca e registra o custo. */
async function sugerirPlano(pub: Publicacao, marca: Marca, anterior: TextoDaLamina[] = []): Promise<TextoDaLamina[]> {
  const originais = laminasOriginais(pub)
  const leitura = pub.leitura as { resumo?: string; anatomia?: { t?: string; tipo?: string; texto?: string }[] } | null
  const resumo = leitura?.resumo ?? ""
  const estrutura = (leitura?.anatomia ?? []).slice(0, 12).map((a) => `${a.t ?? ""} (${a.tipo ?? ""}): ${a.texto ?? ""}`)
  const r = await gerarJson(
    montarPromptPlano(
      { nome: marca.nome, oQueVende: marca.oQueVende, publico: marca.publico, oferta: marca.oferta, tom: marca.tom, cores: marca.cores },
      originais,
      resumo,
      estrutura,
    ),
  )
  await db.insert(custos).values({
    espacoId: ESPACO_PADRAO,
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
  const [clone] = await db.select().from(clones).where(eq(clones.id, id))
  if (!clone) return null
  const [marca] = await db.select({ id: marcas.id, nome: marcas.nome }).from(marcas).where(eq(marcas.id, clone.marcaId))
  const imagens = await db.select().from(cloneImagens).where(eq(cloneImagens.cloneId, id)).orderBy(cloneImagens.lamina)
  const [ref] = await db
    .select({ formato: publicacoes.formato, usuario: perfis.usuario, perfilId: perfis.id, laminas: publicacoes.laminasCaminhos })
    .from(publicacoes)
    .innerJoin(perfis, eq(perfis.id, publicacoes.perfilId))
    .where(eq(publicacoes.id, clone.publicacaoId))
  return {
    ...clone,
    marca,
    referencia: ref ? { formato: ref.formato, usuario: ref.usuario, perfilId: ref.perfilId, laminas: Math.max(ref.laminas.length, 1) } : null,
    imagens: imagens.map(({ caminho, ...resto }) => ({ ...resto, usd: Number(resto.usd), temArquivo: Boolean(caminho) })),
  }
}

rotasClones.get("/clones", zValidator("query", z.object({ publicacaoId: z.string().uuid().optional() })), async (c) => {
  const { publicacaoId } = c.req.valid("query")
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
    .where(publicacaoId ? eq(clones.publicacaoId, publicacaoId) : undefined)
    .orderBy(desc(clones.criadoEm))
    .limit(200)
  return c.json(
    lista.map((l) => ({
      ...l,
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
    r.success ? undefined : c.json({ erro: "Escolha a referência e a marca." }, 400),
  ),
  async (c) => {
    const { publicacaoId, marcaId, gerador: pedido } = c.req.valid("json")
    const [pub] = await db.select().from(publicacoes).where(eq(publicacoes.id, publicacaoId))
    const [marca] = await db.select().from(marcas).where(eq(marcas.id, marcaId))
    if (!pub || !marca) return c.json({ erro: "Referência ou marca não encontrada." }, 404)
    if (pub.formato === "video") return c.json({ erro: "Clone de vídeo ainda não existe." }, 409)
    if (pub.statusLeitura !== "lida" || !pub.leitura) return c.json({ erro: "Essa publicação ainda não foi lida. Espere a leitura terminar." }, 409)
    if (!arquivoDaReferencia(pub, 1)) return c.json({ erro: "A imagem da referência não está guardada. Peça a análise de novo." }, 409)
    // A sugestão de textos usa o OpenRouter. Se ele falhar (sem créditos, sem chave, limite), o clone nasce com os textos
    // originais copiados e a pessoa reescreve à mão: o fluxo não trava por causa dessa etapa.
    let plano: TextoDaLamina[]
    let avisoPlano: string | null = null
    try {
      plano = await sugerirPlano(pub, marca)
    } catch (e) {
      plano = laminasOriginais(pub).map((o) => ({ n: o.n, original: o.texto, texto: o.texto, incluir: true }))
      avisoPlano = `Não consegui pedir a sugestão de textos (${descreverFalhaDoPlano(e)}). Copiei os textos originais: reescreva cada lâmina na voz da sua marca.`
    }
    // Sem pedido, usa o OpenRouter. O izi só entra sozinho quando é o único configurado.
    const gerador =
      pedido ??
      ((await GERADORES.openrouter.situacao()).configurado ? "openrouter" : (await GERADORES.izi.situacao()).configurado ? "izi" : "openrouter")
    const [novo] = await db
      .insert(clones)
      .values({ espacoId: ESPACO_PADRAO, publicacaoId, marcaId, plano, gerador, qualidade: GERADORES[gerador].nivelPadrao })
      .returning()
    return c.json({ ...(await visao(novo!.id)), avisoPlano }, 201)
  },
)

/** Apaga um criativo: o pedido, as imagens guardadas e as tarefas que ainda esperavam por ele. O que já foi gasto continua em Custos. */
rotasClones.delete("/clones/:id", zValidator("param", idParam), async (c) => {
  const { id } = c.req.valid("param")
  const [clone] = await db.select({ id: clones.id, status: clones.status }).from(clones).where(eq(clones.id, id))
  if (!clone) return c.json({ erro: "criativo não encontrado" }, 404)
  if (clone.status === "gerando") return c.json({ erro: "Espere a geração terminar para apagar este criativo." }, 409)
  await db.delete(tarefas).where(and(eq(tarefas.tipo, "gerar_imagem"), eq(tarefas.status, "pendente"), sql`${tarefas.carga}->>'cloneId' = ${id}`))
  await db.delete(clones).where(eq(clones.id, id))
  await rm(caminhoSeguro(`clones/${id}`), { recursive: true, force: true })
  return c.json({ ok: true })
})

rotasClones.get("/clones/:id", zValidator("param", idParam), async (c) => {
  const v = await visao(c.req.valid("param").id)
  return v ? c.json(v) : c.json({ erro: "clone não encontrado" }, 404)
})

const corpoEdicao = z.object({
  plano: z.array(z.object({ n: z.number().int().min(1).max(10), texto: z.string().max(500), incluir: z.boolean() })).optional(),
  gerador: z.enum(["openrouter", "izi"]).optional(),
  qualidade: z.string().max(40).optional(),
  proporcao: z.enum(PROPORCOES).optional(),
})

rotasClones.put("/clones/:id", zValidator("param", idParam), zValidator("json", corpoEdicao, (r, c) => (r.success ? undefined : c.json({ erro: "Dados inválidos." }, 400))), async (c) => {
  const { id } = c.req.valid("param")
  const dados = c.req.valid("json")
  const [clone] = await db.select().from(clones).where(eq(clones.id, id))
  if (!clone) return c.json({ erro: "clone não encontrado" }, 404)
  if (clone.status === "gerando") return c.json({ erro: "Espere a geração terminar para editar." }, 409)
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
  if (!gerador.niveis.some((n) => n.id === qualidade)) return c.json({ erro: "Esse nível não existe neste gerador." }, 400)
  await db
    .update(clones)
    .set({ plano, gerador: gerador.id, qualidade, proporcao: dados.proporcao ?? clone.proporcao, atualizadoEm: sql`now()` })
    .where(eq(clones.id, id))
  return c.json(await visao(id))
})

rotasClones.post("/clones/:id/sugerir", zValidator("param", idParam), async (c) => {
  const { id } = c.req.valid("param")
  const [clone] = await db.select().from(clones).where(eq(clones.id, id))
  if (!clone) return c.json({ erro: "clone não encontrado" }, 404)
  if (clone.status === "gerando") return c.json({ erro: "Espere a geração terminar para pedir nova sugestão." }, 409)
  const [pub] = await db.select().from(publicacoes).where(eq(publicacoes.id, clone.publicacaoId))
  const [marca] = await db.select().from(marcas).where(eq(marcas.id, clone.marcaId))
  try {
    const plano = await sugerirPlano(pub!, marca!, clone.plano)
    await db.update(clones).set({ plano, atualizadoEm: sql`now()` }).where(eq(clones.id, id))
    return c.json(await visao(id))
  } catch (e) {
    return c.json({ erro: `Não consegui pedir nova sugestão: ${descreverFalhaDoPlano(e)}. Os textos atuais ficam como estão.` }, 502)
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
  const [clone] = await db.select().from(clones).where(eq(clones.id, c.req.valid("param").id))
  if (!clone) return c.json({ erro: "clone não encontrado" }, 404)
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
  zValidator("json", z.object({ autorizoAte: z.number().positive() }), (r, c) => (r.success ? undefined : c.json({ erro: "Falta a autorização do gasto." }, 400))),
  async (c) => {
    const { id } = c.req.valid("param")
    const { autorizoAte } = c.req.valid("json")
    const [clone] = await db.select().from(clones).where(eq(clones.id, id))
    if (!clone) return c.json({ erro: "clone não encontrado" }, 404)
    if (clone.status === "gerando") return c.json({ erro: "Esta geração já está andando." }, 409)
    const e = await estimativaDoClone(clone)
    const unidade = e.gerador.unidade === "usd" ? "US$" : "créditos"
    const fmt = (n: number) => (e.gerador.unidade === "usd" ? n.toFixed(2) : String(n))
    if (!e.situacao.configurado) return c.json({ erro: e.situacao.motivo ?? "O gerador não está configurado." }, 409)
    if (e.imagens === 0) return c.json({ erro: "Escolha ao menos uma lâmina." }, 409)
    if (e.pendentes.length) return c.json({ erro: `Preencha o que está marcado como [PREENCHER] na lâmina ${e.pendentes.join(", ")}.` }, 409)
    if (e.total > autorizoAte + 0.0001) return c.json({ erro: `O custo mudou para ${unidade === "US$" ? "US$ " : ""}${fmt(e.total)}${unidade === "créditos" ? " créditos" : ""}. Confira e autorize de novo.` }, 409)
    if (e.gerador.unidade === "usd" && e.hojeUsd + e.total > e.orcamentoUsdDia) {
      return c.json(
        {
          erro: `O limite de gasto do dia (US$ ${e.orcamentoUsdDia.toFixed(2)}) não comporta esta geração: já foram US$ ${e.hojeUsd.toFixed(2)} hoje e ela custa cerca de US$ ${e.total.toFixed(2)}. Tire lâminas, escolha um nível mais barato ou aumente o limite em Custos.`,
        },
        409,
      )
    }
    if (e.izi) {
      if (e.total > e.izi.disponivel) return c.json({ erro: `Faltam créditos no izi: a geração custa ${fmt(e.total)} e o saldo é ${fmt(e.izi.disponivel)}.` }, 409)
      if (e.izi.limitePorExecucao !== null && e.custoPorImagem > e.izi.limitePorExecucao) {
        return c.json({ erro: `A chave do izi limita cada execução a ${e.izi.limitePorExecucao} créditos e esta imagem custa ${fmt(e.custoPorImagem)}. Aumente o limite da chave no izi.` }, 409)
      }
    }
    const incluidas = clone.plano.filter((l) => l.incluir)
    for (const l of incluidas) {
      await db
        .insert(cloneImagens)
        .values({ espacoId: ESPACO_PADRAO, cloneId: id, lamina: l.n, texto: l.texto })
        .onConflictDoUpdate({
          target: [cloneImagens.cloneId, cloneImagens.lamina],
          set: { status: "pendente", caminho: null, aprovada: false, erro: null, texto: l.texto, atualizadoEm: sql`now()` },
        })
    }
    await db.update(clones).set({ status: "gerando", erro: null, atualizadoEm: sql`now()` }).where(eq(clones.id, id))
    // A primeira lâmina sai antes e vira a âncora de estilo das outras.
    await enfileirar("gerar_imagem", { cloneId: id, lamina: Math.min(...incluidas.map((l) => l.n)) })
    return c.json({ ok: true, imagens: incluidas.length, total: e.total, unidade: e.gerador.unidade }, 202)
  },
)

rotasClones.get("/clones/:id/imagens/:lamina", zValidator("param", laminaParam), async (c) => {
  const { id, lamina } = c.req.valid("param")
  const [img] = await db.select().from(cloneImagens).where(and(eq(cloneImagens.cloneId, id), eq(cloneImagens.lamina, lamina)))
  if (!img?.caminho) return c.json({ erro: "imagem não encontrada" }, 404)
  try {
    return c.body(new Uint8Array(await readFile(caminhoSeguro(img.caminho))), 200, {
      "Content-Type": MIME[extname(img.caminho)] ?? "image/png",
      "Cache-Control": "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
    })
  } catch {
    return c.json({ erro: "imagem não encontrada" }, 404)
  }
})

rotasClones.post("/clones/:id/imagens/:lamina/aprovar", zValidator("param", laminaParam), async (c) => {
  const { id, lamina } = c.req.valid("param")
  const [img] = await db.select().from(cloneImagens).where(and(eq(cloneImagens.cloneId, id), eq(cloneImagens.lamina, lamina)))
  if (!img || img.status !== "pronta") return c.json({ erro: "Só dá para aprovar imagem pronta." }, 409)
  await db.update(cloneImagens).set({ aprovada: !img.aprovada }).where(eq(cloneImagens.id, img.id))
  return c.json({ aprovada: !img.aprovada })
})

rotasClones.post("/clones/:id/imagens/:lamina/regerar", zValidator("param", laminaParam), async (c) => {
  const { id, lamina } = c.req.valid("param")
  const [clone] = await db.select().from(clones).where(eq(clones.id, id))
  const [img] = await db.select().from(cloneImagens).where(and(eq(cloneImagens.cloneId, id), eq(cloneImagens.lamina, lamina)))
  if (!clone || !img) return c.json({ erro: "imagem não encontrada" }, 404)
  if (img.status === "gerando" || img.status === "pendente") return c.json({ erro: "Esta imagem já está na fila." }, 409)
  const gerador = obterGerador(clone.gerador)
  const custo = estimarGeracao(gerador, clone.qualidade, 1).total
  if (gerador.unidade === "usd") {
    const hoje = await gastoDoDia()
    const limiteDoDia = await orcamentoUsdDia()
    if (hoje + custo > limiteDoDia) {
      return c.json({ erro: `O limite de gasto do dia não comporta mais esta imagem (US$ ${custo.toFixed(2)}).` }, 409)
    }
  }
  const plano = clone.plano.find((l) => l.n === lamina)
  await db
    .update(cloneImagens)
    .set({ status: "pendente", aprovada: false, erro: null, texto: plano?.texto ?? img.texto, atualizadoEm: sql`now()` })
    .where(eq(cloneImagens.id, img.id))
  await db.update(clones).set({ status: "gerando", atualizadoEm: sql`now()` }).where(eq(clones.id, id))
  await enfileirar("gerar_imagem", { cloneId: id, lamina })
  return c.json({ ok: true, custo, unidade: gerador.unidade }, 202)
})

rotasClones.get("/clones/:id/baixar", zValidator("param", idParam), async (c) => {
  const { id } = c.req.valid("param")
  const imagens = await db
    .select()
    .from(cloneImagens)
    .where(and(eq(cloneImagens.cloneId, id), eq(cloneImagens.aprovada, true), eq(cloneImagens.status, "pronta")))
    .orderBy(cloneImagens.lamina)
  if (imagens.length === 0) return c.json({ erro: "Aprove ao menos uma imagem para baixar." }, 409)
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
