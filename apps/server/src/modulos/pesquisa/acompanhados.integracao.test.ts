/**
 * Acompanhados, outras redes, atualização e agenda, de ponta a ponta: API e banco de verdade, com o Apify de mentira.
 * As linhas que o Apify "devolve" seguem o formato publicado no README de cada ator (conferido em 3 de outubro de 2026).
 * Como rodar: veja testes/ajuda-integracao.ts.
 */
import { mkdir, writeFile } from "node:fs/promises"
import { dirname } from "node:path"
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import { bancoLigado, exigirBancoDeTeste, iniciarApp, limparTabelas, rodarTarefa } from "../../testes/ajuda-integracao"

exigirBancoDeTeste()

const apify = vi.hoisted(() => ({
  chamar: vi.fn(),
  esperarColeta: vi.fn(),
  baixarItens: vi.fn(),
  conjuntos: {} as Record<string, unknown[]>,
  pedidos: [] as { caminho: string; corpo: Record<string, unknown> }[],
  contador: 0,
}))
vi.mock("../../providers/apify", () => ({ chamar: apify.chamar, esperarColeta: apify.esperarColeta, baixarItens: apify.baixarItens }))
vi.mock("../../midia", async (original) => ({
  ...(await original<typeof import("../../midia")>()),
  // Em vez de baixar de verdade, grava um arquivo pequeno no lugar.
  baixarSeguro: vi.fn(async (_endereco: string, destino: string) => {
    await mkdir(dirname(destino), { recursive: true })
    await writeFile(destino, Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]))
  }),
}))

const tiktok = (id: string, curtidas: number, publicado: string, extra: Record<string, unknown> = {}) => ({
  id,
  text: `Vídeo ${id} #fyp`,
  createTimeISO: publicado,
  authorMeta: { name: "apifytech", nickName: "Apify", avatar: "https://p16-sign.tiktokcdn.com/a.jpeg", fans: 852 },
  diggCount: curtidas,
  commentCount: 8,
  playCount: 5400,
  videoMeta: { duration: 31, coverUrl: "https://p16-sign.tiktokcdn.com/c.jpeg" },
  webVideoUrl: `https://www.tiktok.com/@apifytech/video/${id}`,
  mediaUrls: [`https://api.apify.com/v2/key-value-stores/x/records/${id}.mp4`],
  ...extra,
})

const instagram = (codigo: string, curtidas: number, publicado: string) => ({
  shortCode: codigo,
  type: "Image",
  url: `https://www.instagram.com/p/${codigo}/`,
  caption: `Post ${codigo}`,
  likesCount: curtidas,
  commentsCount: 10,
  timestamp: publicado,
  displayUrl: `https://scontent.cdninstagram.com/${codigo}.jpg`,
  ownerFullName: "Pedro Sobral",
})

describe.skipIf(!bancoLigado)("Acompanhados: redes, atualização e agenda", () => {
  let pedir: Awaited<ReturnType<typeof iniciarApp>>["pedir"]
  let db: Awaited<ReturnType<typeof iniciarApp>>["db"]
  let schema: typeof import("../../db/schema") & typeof import("./schema")
  let coletarPerfil: typeof import("./jobs/coletar-perfil").coletarPerfil
  let verificarAgendas: typeof import("./agenda").verificarAgendas
  let segredos: typeof import("../../segredos")
  let eq: typeof import("drizzle-orm").eq
  let desc: typeof import("drizzle-orm").desc

  const json = async <T = Record<string, unknown>>(r: Response) => (await r.json()) as T
  const analisar = async (corpo: Record<string, unknown>) => {
    const r = await pedir("/analises", { method: "POST", body: JSON.stringify(corpo) })
    return { status: r.status, corpo: await json<{ perfilId?: string; acompanhadoId?: string; erro?: string; tarefaId?: string }>(r) }
  }
  /** Roda a coleta mais recente que está na fila e a tira dela, como o operário faria. */
  const rodarUltimaColeta = async () => {
    const [tarefa] = await db.select().from(schema.tarefas).where(eq(schema.tarefas.tipo, "coletar_perfil")).orderBy(desc(schema.tarefas.criadoEm)).limit(1)
    await rodarTarefa(tarefa!, coletarPerfil)
    await db.update(schema.tarefas).set({ status: "concluida" }).where(eq(schema.tarefas.id, tarefa!.id))
    return tarefa!
  }

  beforeAll(async () => {
    ;({ pedir, db } = await iniciarApp(["pesquisa"]))
    schema = { ...(await import("../../db/schema")), ...(await import("./schema")) }
    ;({ eq, desc } = await import("drizzle-orm"))
    ;({ coletarPerfil } = await import("./jobs/coletar-perfil"))
    ;({ verificarAgendas } = await import("./agenda"))
    segredos = await import("../../segredos")
    await segredos.guardarSegredo("apify", "token-de-teste-123")
    await segredos.guardarSegredo("openrouter", "chave-de-teste-123")
  })

  beforeEach(async () => {
    await limparTabelas(["etiquetas", "agendas", "pedidos", "pedido_anuncios", "publicacoes", "perfis", "acompanhados", "tarefas", "custos", "ajustes"])
    apify.conjuntos = {}
    apify.pedidos = []
    apify.contador = 0
    apify.chamar.mockReset().mockImplementation(async (caminho: string, init?: RequestInit) => {
      apify.pedidos.push({ caminho, corpo: init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {} })
      const n = ++apify.contador
      return { data: { id: `run-${n}`, status: "RUNNING", defaultDatasetId: `ds-${n}` } }
    })
    apify.esperarColeta.mockReset().mockImplementation(async (id: string) => ({ id, status: "SUCCEEDED", defaultDatasetId: id.replace("run", "ds"), usageTotalUsd: 0.0123 }))
    apify.baixarItens.mockReset().mockImplementation(async (dataset: string) => apify.conjuntos[dataset] ?? [])
  })

  it("TikTok: cria o acompanhado, coleta, guarda seguidores e foto, e calcula a taxa de engajamento pelos seguidores da coleta", async () => {
    const r = await analisar({ plataforma: "tiktok", usuario: "@apifytech", limite: 5 })
    expect(r.status).toBe(202)
    expect(r.corpo.acompanhadoId).toBeTruthy()
    apify.conjuntos["ds-1"] = [tiktok("7353646097262202145", 120, "2026-09-20T10:00:00Z"), tiktok("7353646097262202146", 40, "2026-09-25T10:00:00Z")]
    const tarefa = await rodarUltimaColeta()
    expect(tarefa.carga).toMatchObject({ plataforma: "tiktok", usuario: "apifytech", desde: null })

    // um pedido só ao Apify (o TikTok traz seguidores e foto junto), com o vídeo baixado e sem filtro de data
    expect(apify.pedidos).toHaveLength(1)
    expect(apify.pedidos[0]!.caminho).toContain("clockworks~tiktok-profile-scraper")
    expect(apify.pedidos[0]!.corpo).toMatchObject({ profiles: ["apifytech"], resultsPerPage: 5, shouldDownloadVideos: true })
    expect(apify.pedidos[0]!.corpo).not.toHaveProperty("oldestPostDateUnified")

    const lista = await json<{ id: string; nome: string; fotoUrl: string | null; contas: { plataforma: string; seguidores: number; totalPublicacoes: number; taxaEngajamento: number; fotoUrl: string | null }[] }[]>(await pedir("/acompanhados"))
    expect(lista).toHaveLength(1)
    expect(lista[0]!.contas).toHaveLength(1)
    expect(lista[0]!.contas[0]).toMatchObject({ plataforma: "tiktok", seguidores: 852, totalPublicacoes: 2 })
    // taxas: (120+8)/852 e (40+8)/852; a mediana é a média das duas
    expect(lista[0]!.contas[0]!.taxaEngajamento).toBeCloseTo((128 / 852 + 48 / 852) / 2, 6)
    expect(lista[0]!.fotoUrl).toBe(`/api/acompanhados/${lista[0]!.id}/foto`)

    const foto = await pedir(`/acompanhados/${lista[0]!.id}/foto`)
    expect(foto.status).toBe(200)
    expect(foto.headers.get("content-type")).toBe("image/jpeg")

    const conta = await json<{ publicacoes: { seguidoresNaColeta: number; taxaEngajamento: number; statusLeitura: string }[] }>(await pedir(`/perfis/${r.corpo.perfilId}`))
    expect(conta.publicacoes.map((p) => p.seguidoresNaColeta)).toEqual([852, 852])
    expect(conta.publicacoes.map((p) => Math.round(p.taxaEngajamento * 10000))).toEqual([Math.round((48 / 852) * 10000), Math.round((128 / 852) * 10000)])

    const custos = await db.select().from(schema.custos)
    expect(custos).toHaveLength(1)
    expect(custos[0]).toMatchObject({ provedor: "apify", modelo: "tiktok-profile-scraper" })
  })

  it("Instagram: uma coleta à parte traz seguidores e foto, e os dois gastos ficam registrados", async () => {
    const r = await analisar({ usuario: "https://instagram.com/pedrosobral/", limite: 3 })
    expect(r.status).toBe(202)
    apify.conjuntos["ds-1"] = [instagram("AAA111", 90, "2026-09-20T10:00:00Z"), instagram("BBB222", 30, "2026-09-26T10:00:00Z")]
    apify.conjuntos["ds-2"] = [{ username: "pedrosobral", fullName: "Pedro Sobral", followersCount: 1000, profilePicUrlHD: "https://scontent.cdninstagram.com/foto.jpg" }]
    await rodarUltimaColeta()

    expect(apify.pedidos.map((p) => p.caminho.split("/runs")[0]!.split("/acts/")[1])).toEqual(["apify~instagram-post-scraper", "apify~instagram-profile-scraper"])
    const [conta] = await db.select().from(schema.perfis).where(eq(schema.perfis.usuario, "pedrosobral"))
    expect(conta).toMatchObject({ plataforma: "instagram", seguidores: 1000, nome: "Pedro Sobral" })
    expect(conta!.fotoCaminho).toBe("fotos/instagram/pedrosobral.jpg")
    // ao fim da coleta, o acompanhado e a conta dele ganharam a etiqueta, com o nome que a coleta trouxe (o acompanhado nasceu só com o @usuário)
    const [etiqueta] = await db.select().from(schema.etiquetas)
    expect(etiqueta).toMatchObject({ nome: "Pedro Sobral" })
    expect(conta!.etiquetaId).toBe(etiqueta!.id)
    const pubs = await db.select().from(schema.publicacoes)
    expect(pubs.map((p) => p.seguidoresNaColeta)).toEqual([1000, 1000])
    const custos = await db.select().from(schema.custos)
    expect(custos.map((c) => c.modelo).sort()).toEqual(["instagram-post-scraper", "instagram-profile-scraper"])

    const [ac] = await json<{ contas: { taxaEngajamento: number }[] }[]>(await pedir("/acompanhados"))
    expect(ac!.contas[0]!.taxaEngajamento).toBeCloseTo((100 / 1000 + 40 / 1000) / 2, 6)
  })

  it("coleta que falha no ator mostra o motivo que o ator deu (conta privada, canal que não existe)", async () => {
    await analisar({ plataforma: "tiktok", usuario: "privada", limite: 5 })
    apify.conjuntos["ds-1"] = [{ url: "https://www.tiktok.com/@privada", input: "privada", error: "Profile is private", errorCode: "PROFILE_PRIVATE" }]
    await expect(rodarUltimaColeta()).rejects.toThrow(/Profile is private/)
  })

  it("adiciona outra rede a um acompanhado, e recusa rede repetida, conta de outro perfil e nome inválido", async () => {
    const a = await analisar({ usuario: "pedrosobral", limite: 3 })
    const id = a.corpo.acompanhadoId!
    const adicionar = (corpo: Record<string, unknown>, quem = id) => pedir(`/acompanhados/${quem}/contas`, { method: "POST", body: JSON.stringify(corpo) })

    const ok = await adicionar({ plataforma: "youtube", usuario: "https://www.youtube.com/@Apify", limite: 10 })
    expect(ok.status).toBe(202)
    const [yt] = await db.select().from(schema.perfis).where(eq(schema.perfis.plataforma, "youtube"))
    expect(yt).toMatchObject({ usuario: "Apify", acompanhadoId: id })
    const [tarefa] = await db.select().from(schema.tarefas).where(eq(schema.tarefas.tipo, "coletar_perfil")).orderBy(desc(schema.tarefas.criadoEm)).limit(1)
    expect(tarefa!.carga).toMatchObject({ plataforma: "youtube", usuario: "Apify", limite: 10, desde: null })

    const repetida = await adicionar({ plataforma: "youtube", usuario: "@Outro", limite: 10 })
    expect(repetida.status).toBe(409)
    expect((await json<{ erro: string }>(repetida)).erro).toMatch(/já tem uma conta de YouTube/)

    expect((await adicionar({ plataforma: "tiktok", usuario: "!", limite: 10 })).status).toBe(400)
    expect((await adicionar({ plataforma: "orkut", usuario: "x", limite: 10 })).status).toBe(400)
    expect((await adicionar({ plataforma: "tiktok", usuario: "ana", limite: 10 }, "00000000-0000-4000-8000-000000000000")).status).toBe(404)

    const b = await analisar({ plataforma: "tiktok", usuario: "bia", limite: 5 })
    const deOutro = await adicionar({ plataforma: "tiktok", usuario: "bia", limite: 5 })
    expect(deOutro.status).toBe(409)
    expect((await json<{ erro: string }>(deOutro)).erro).toMatch(/já é acompanhada em outro perfil/)
    expect(b.corpo.acompanhadoId).not.toBe(id)
  })

  it("atualizar busca só o que é novo (a partir da publicação mais nova, menos 2 dias), não duplica coleta em andamento e atualiza os números", async () => {
    const a = await analisar({ usuario: "pedrosobral", limite: 3 })
    apify.conjuntos["ds-1"] = [instagram("AAA111", 90, "2026-09-20T10:00:00Z"), instagram("BBB222", 30, "2026-09-26T10:00:00Z")]
    apify.conjuntos["ds-2"] = [{ followersCount: 1000, fullName: "Pedro Sobral" }]
    await rodarUltimaColeta()
    apify.pedidos = []

    const r1 = await pedir(`/acompanhados/${a.corpo.acompanhadoId}/atualizar`, { method: "POST", body: JSON.stringify({ limite: 12 }) })
    expect(r1.status).toBe(202)
    expect(await json(r1)).toMatchObject({ iniciadas: 1, jaAndando: 0 })
    const [tarefa] = await db.select().from(schema.tarefas).where(eq(schema.tarefas.tipo, "coletar_perfil")).orderBy(desc(schema.tarefas.criadoEm)).limit(1)
    expect(tarefa!.carga).toMatchObject({ plataforma: "instagram", limite: 12, desde: "2026-09-24T10:00:00.000Z" })

    // com uma coleta já na fila, pedir de novo não gasta em dobro
    const r2 = await pedir(`/acompanhados/${a.corpo.acompanhadoId}/atualizar`, { method: "POST", body: JSON.stringify({ limite: 12 }) })
    expect(await json(r2)).toMatchObject({ iniciadas: 0, jaAndando: 1 })

    apify.conjuntos["ds-3"] = [instagram("BBB222", 55, "2026-09-26T10:00:00Z"), instagram("CCC333", 70, "2026-10-01T10:00:00Z")]
    apify.conjuntos["ds-4"] = [{ followersCount: 1100, fullName: "Pedro Sobral" }]
    await rodarUltimaColeta()
    // o ator recebeu o filtro de data (formato YYYY-MM-DD)
    expect(apify.pedidos[0]!.corpo).toMatchObject({ onlyPostsNewerThan: "2026-09-24", resultsLimit: 12 })

    const pubs = await db.select().from(schema.publicacoes)
    expect(pubs).toHaveLength(3)
    const bbb = pubs.find((p) => p.externoId === "BBB222")!
    expect(bbb).toMatchObject({ curtidas: 55, seguidoresNaColeta: 1100 })
    // a publicação antiga mantém os seguidores do dia em que foi coletada
    expect(pubs.find((p) => p.externoId === "AAA111")!.seguidoresNaColeta).toBe(1000)
    const [conta] = await db.select().from(schema.perfis).where(eq(schema.perfis.usuario, "pedrosobral"))
    expect(conta!.seguidores).toBe(1100)
  })

  it("atualização sem nada novo termina bem; coleta inicial sem nada continua sendo erro", async () => {
    const a = await analisar({ usuario: "pedrosobral", limite: 3 })
    apify.conjuntos["ds-1"] = [instagram("AAA111", 90, "2026-09-20T10:00:00Z")]
    await rodarUltimaColeta()
    await pedir(`/perfis/${a.corpo.perfilId}/atualizar`, { method: "POST", body: JSON.stringify({}) })
    apify.conjuntos["ds-3"] = []
    await expect(rodarUltimaColeta()).resolves.toBeTruthy()

    const b = await analisar({ usuario: "vazia", limite: 3 })
    expect(b.status).toBe(202)
    apify.conjuntos["ds-5"] = []
    await expect(rodarUltimaColeta()).rejects.toThrow(/não devolveu publicações/i)
  })

  it("a estimativa depende da rede e da atualização, e o limite do dia barra o gasto antes dele", async () => {
    const tt = await json<{ coletaUsd: number; leituraUsd: number; totalUsd: number; contas: number }>(await pedir("/atualizacoes/estimativa?limite=10&plataforma=tiktok"))
    expect(tt.contas).toBe(1)
    expect(tt.coletaUsd).toBeCloseTo(0.043, 4)
    expect(tt.totalUsd).toBeCloseTo(tt.coletaUsd + tt.leituraUsd, 4)
    const yt = await json<{ leituraUsd: number }>(await pedir("/atualizacoes/estimativa?limite=10&plataforma=youtube"))
    expect(yt.leituraUsd).toBe(0)

    const a = await analisar({ usuario: "pedrosobral", limite: 3 })
    apify.conjuntos["ds-1"] = [instagram("AAA111", 90, "2026-09-20T10:00:00Z")]
    await rodarUltimaColeta()
    const doAcompanhado = await json<{ coletaUsd: number }>(await pedir(`/atualizacoes/estimativa?limite=10&acompanhadoId=${a.corpo.acompanhadoId}`))
    expect(doAcompanhado.coletaUsd).toBeGreaterThan(0)

    await pedir("/ajustes", { method: "PUT", body: JSON.stringify({ orcamentoUsdDia: 0.1 }) })
    const barrada = await pedir(`/acompanhados/${a.corpo.acompanhadoId}/atualizar`, { method: "POST", body: JSON.stringify({ limite: 50 }) })
    expect(barrada.status).toBe(409)
    expect((await json<{ erro: string }>(barrada)).erro).toMatch(/limite de gasto do dia/)
  })

  it("agenda: nasce com a próxima rodada daqui a N dias, estima o mês, recusa valor inválido e roda uma vez só quando vence", async () => {
    const a = await analisar({ usuario: "pedrosobral", limite: 3 })
    const id = a.corpo.acompanhadoId!
    apify.conjuntos["ds-1"] = [instagram("AAA111", 90, "2026-09-20T10:00:00Z")]
    await rodarUltimaColeta()
    await pedir("/ajustes", { method: "PUT", body: JSON.stringify({ orcamentoUsdDia: 50 }) })
    const agenda = (corpo: Record<string, unknown>) => pedir(`/acompanhados/${id}/agenda`, { method: "PUT", body: JSON.stringify(corpo) })

    expect((await agenda({ intervaloDias: 5 })).status).toBe(400)
    expect((await agenda({ intervaloDias: 7, limitePorConta: 2 })).status).toBe(400)
    const ok = await json<{ ativa: boolean; intervaloDias: number; limitePorConta: number; proximaEm: string; estimativaMensalUsd: number }>(await agenda({ intervaloDias: 7, limitePorConta: 10 }))
    expect(ok).toMatchObject({ ativa: true, intervaloDias: 7, limitePorConta: 10 })
    expect(new Date(ok.proximaEm).getTime()).toBeGreaterThan(Date.now() + 6.9 * 86_400_000)
    expect(ok.estimativaMensalUsd).toBeGreaterThan(0)
    // quanto mais frequente, mais caro: diário custa mais que semanal
    const diaria = await json<{ estimativaMensalUsd: number }>(await agenda({ intervaloDias: 1, limitePorConta: 10 }))
    expect(diaria.estimativaMensalUsd).toBeGreaterThan(ok.estimativaMensalUsd * 5)
    await agenda({ intervaloDias: 7, limitePorConta: 10 })

    // ainda não venceu
    expect(await verificarAgendas(new Date())).toBe(0)
    // venceu há semanas: roda uma vez só e a próxima conta a partir de agora
    const daqui = new Date(Date.now() + 40 * 86_400_000)
    expect(await verificarAgendas(daqui)).toBe(1)
    expect(await verificarAgendas(daqui)).toBe(0)
    const pendentes = (await db.select().from(schema.tarefas).where(eq(schema.tarefas.tipo, "coletar_perfil"))).filter((t) => t.status === "pendente")
    expect(pendentes).toHaveLength(1)
    expect(pendentes[0]!.carga).toMatchObject({ limite: 10 })
    const [salva] = await db.select().from(schema.agendas)
    expect(salva!.proximaEm.getTime()).toBe(daqui.getTime() + 7 * 86_400_000)

    // agenda desligada não roda
    await agenda({ intervaloDias: 7, limitePorConta: 10, ativa: false })
    expect(await verificarAgendas(new Date(daqui.getTime() + 60 * 86_400_000))).toBe(0)
    expect((await pedir(`/acompanhados/${id}/agenda`, { method: "DELETE" })).status).toBe(200)
    expect(await db.select().from(schema.agendas)).toHaveLength(0)
  })

  it("apagar um acompanhado leva as contas e as publicações junto", async () => {
    const a = await analisar({ usuario: "pedrosobral", limite: 3 })
    apify.conjuntos["ds-1"] = [instagram("AAA111", 90, "2026-09-20T10:00:00Z")]
    await rodarUltimaColeta()
    expect((await pedir(`/acompanhados/${a.corpo.acompanhadoId}`, { method: "DELETE" })).status).toBe(200)
    expect(await db.select().from(schema.perfis)).toHaveLength(0)
    expect(await db.select().from(schema.publicacoes)).toHaveLength(0)
    expect((await pedir(`/acompanhados/${a.corpo.acompanhadoId}`)).status).toBe(404)
  })
})
