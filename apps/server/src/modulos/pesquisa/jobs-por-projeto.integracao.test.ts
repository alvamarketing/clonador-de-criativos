/**
 * Os jobs da Pesquisa gravam no projeto da tarefa, e o gancho da chave do Jev (que roda fora de qualquer projeto) enfileira cada
 * publicação no projeto dela. API e banco de verdade, com o Apify de mentira.
 * Como rodar: veja testes/ajuda-integracao.ts.
 */
import { mkdir, writeFile } from "node:fs/promises"
import { dirname } from "node:path"
import { beforeAll, beforeEach, afterAll, describe, expect, it, vi } from "vitest"
import { bancoLigado, exigirBancoDeTeste, iniciarApp, limparTabelas, noProjeto, rodarTarefa } from "../../testes/ajuda-integracao"

exigirBancoDeTeste()

const apify = vi.hoisted(() => ({
  chamar: vi.fn(),
  esperarColeta: vi.fn(),
  baixarItens: vi.fn(),
  conjuntos: {} as Record<string, unknown[]>,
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

const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa01"
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb01"

const tiktok = (id: string, curtidas: number, publicado: string) => ({
  id,
  text: `Vídeo ${id}`,
  createTimeISO: publicado,
  authorMeta: { name: "apifytech", nickName: "Apify", avatar: "https://p16-sign.tiktokcdn.com/a.jpeg", fans: 852 },
  diggCount: curtidas,
  commentCount: 8,
  playCount: 5400,
  videoMeta: { duration: 31, coverUrl: "https://p16-sign.tiktokcdn.com/c.jpeg" },
  webVideoUrl: `https://www.tiktok.com/@apifytech/video/${id}`,
  mediaUrls: [`https://api.apify.com/v2/key-value-stores/x/records/${id}.mp4`],
})

describe.skipIf(!bancoLigado)("Jobs da Pesquisa por projeto", () => {
  let db: Awaited<ReturnType<typeof iniciarApp>>["db"]
  let schema: typeof import("../../db/schema") & typeof import("./schema")
  let coletarPerfil: typeof import("./jobs/coletar-perfil").coletarPerfil
  let enfileirarClassificacoesPendentes: typeof import("./jobs/classificar-publicacao").enfileirarClassificacoesPendentes
  let coletaJaCobrada: typeof import("./jobs/custos-coleta").coletaJaCobrada
  let atualizacao: typeof import("./atualizacao")
  let projetoAtual: typeof import("../../projeto-atual").projetoAtual
  let enfileirar: typeof import("../../queue").enfileirar
  let eq: typeof import("drizzle-orm").eq
  let inArray: typeof import("drizzle-orm").inArray

  const TABELAS = ["etiquetas", "agendas", "pedido_anuncios", "pedidos", "paginas_google", "buscas_google", "publicacoes", "perfis", "acompanhados", "tarefas", "custos"]
  const limpar = async () => {
    await limparTabelas(TABELAS)
    await db.delete(schema.espacos).where(inArray(schema.espacos.id, [A, B]))
  }

  beforeAll(async () => {
    ;({ db } = await iniciarApp(["pesquisa"]))
    schema = { ...(await import("../../db/schema")), ...(await import("./schema")) }
    ;({ eq, inArray } = await import("drizzle-orm"))
    ;({ coletarPerfil } = await import("./jobs/coletar-perfil"))
    ;({ enfileirarClassificacoesPendentes } = await import("./jobs/classificar-publicacao"))
    ;({ coletaJaCobrada } = await import("./jobs/custos-coleta"))
    atualizacao = await import("./atualizacao")
    ;({ projetoAtual } = await import("../../projeto-atual"))
    ;({ enfileirar } = await import("../../queue"))
    const segredos = await import("../../segredos")
    await segredos.guardarSegredo("apify", "token-de-teste-123")
    await segredos.guardarSegredo("openrouter", "chave-de-teste-123")
  })

  beforeEach(async () => {
    await limpar()
    await db.insert(schema.espacos).values([
      { id: A, nome: "Projeto A" },
      { id: B, nome: "Projeto B" },
    ])
    apify.conjuntos = {}
    apify.contador = 0
    apify.chamar.mockReset().mockImplementation(async () => {
      const n = ++apify.contador
      return { data: { id: `run-${n}`, status: "RUNNING", defaultDatasetId: `ds-${n}` } }
    })
    apify.esperarColeta.mockReset().mockImplementation(async (id: string) => ({ id, status: "SUCCEEDED", defaultDatasetId: id.replace("run", "ds"), usageTotalUsd: 0.0123 }))
    apify.baixarItens.mockReset().mockImplementation(async (dataset: string) => apify.conjuntos[dataset] ?? [])
  })

  afterAll(limpar)

  /** Uma conta de TikTok no projeto dado, direto no banco. */
  const criarPerfil = async (projeto: string, usuario = "apifytech") => {
    const [perfil] = await db.insert(schema.perfis).values({ espacoId: projeto, plataforma: "tiktok", usuario, nome: usuario }).returning()
    return perfil!
  }

  it("coletar_perfil de uma tarefa do projeto B grava custo, perfil e publicações no B e enfileira o download da mídia no B", async () => {
    const perfil = await criarPerfil(B)
    apify.conjuntos["ds-1"] = [tiktok("7353646097262202145", 120, "2026-09-20T10:00:00Z"), tiktok("7353646097262202146", 40, "2026-09-25T10:00:00Z")]
    const tarefa = await noProjeto(
      () => enfileirar("coletar_perfil", { perfilId: perfil.id, usuario: "apifytech", plataforma: "tiktok", limite: 5, tetoUsd: 1, desde: null }),
      B,
    )
    expect(tarefa.espacoId).toBe(B)

    await rodarTarefa(tarefa, coletarPerfil)

    const custos = await db.select().from(schema.custos)
    expect(custos).toHaveLength(1)
    expect(custos[0]).toMatchObject({ espacoId: B, provedor: "apify", modelo: "tiktok-profile-scraper" })

    const perfis = await db.select().from(schema.perfis)
    expect(perfis).toHaveLength(1)
    expect(perfis[0]).toMatchObject({ id: perfil.id, espacoId: B, seguidores: 852 })

    const publicacoes = await db.select().from(schema.publicacoes)
    expect(publicacoes).toHaveLength(2)
    expect(publicacoes.map((p) => p.espacoId)).toEqual([B, B])
    expect(publicacoes.every((p) => p.perfilId === perfil.id)).toBe(true)

    const midia = await db.select().from(schema.tarefas).where(eq(schema.tarefas.tipo, "baixar_midia"))
    expect(midia).toHaveLength(2)
    expect(midia.map((m) => m.espacoId)).toEqual([B, B])
    // e nada foi parar em outro projeto
    expect(await db.select().from(schema.custos).where(eq(schema.custos.espacoId, A))).toHaveLength(0)
    expect(await db.select().from(schema.tarefas).where(eq(schema.tarefas.espacoId, A))).toHaveLength(0)
  })

  it("enfileirarClassificacoesPendentes, chamada fora de qualquer projeto, cria cada tarefa no projeto da publicação", async () => {
    const perfilA = await criarPerfil(A, "conta_a")
    const perfilB = await criarPerfil(B, "conta_b")
    const lida = { statusLeitura: "lida" as const, leitura: { fala: "oi" } }
    const [pubA, pubB] = await db
      .insert(schema.publicacoes)
      .values([
        { espacoId: A, perfilId: perfilA.id, externoId: "pub_a", formato: "video", ...lida },
        { espacoId: B, perfilId: perfilB.id, externoId: "pub_b", formato: "video", ...lida },
      ])
      .returning()
    // Estas não entram: já classificada, e ainda não lida.
    await db.insert(schema.publicacoes).values([
      { espacoId: A, perfilId: perfilA.id, externoId: "ja_classificada", formato: "video", ...lida, classificacao: { labels: {} } },
      { espacoId: B, perfilId: perfilB.id, externoId: "ainda_pendente", formato: "video", statusLeitura: "pendente" },
    ])

    // Sem projeto aberto, como na rota global que salva a chave: se chamasse projetoAtual(), daria erro.
    expect(() => projetoAtual()).toThrow()
    expect(await enfileirarClassificacoesPendentes()).toBe(2)

    const tarefas = await db.select().from(schema.tarefas).where(eq(schema.tarefas.tipo, "classificar_publicacao"))
    expect(tarefas).toHaveLength(2)
    const porPublicacao = Object.fromEntries(tarefas.map((t) => [(t.carga as { publicacaoId: string }).publicacaoId, t.espacoId]))
    expect(porPublicacao).toEqual({ [pubA!.id]: A, [pubB!.id]: B })
  })

  it("a coleta já cobrada e a data da atualização olham só o projeto em que o código está rodando", async () => {
    const perfilA = await criarPerfil(A, "mesma_conta")
    const perfilB = await criarPerfil(B, "mesma_conta")
    await db.insert(schema.custos).values({ espacoId: A, provedor: "apify", operacao: "coletar:run-x", usd: "0.010000" })
    await db.insert(schema.publicacoes).values({ espacoId: A, perfilId: perfilA.id, externoId: "p1", formato: "video", publicadoEm: new Date("2026-09-20T10:00:00Z") })
    await db.insert(schema.tarefas).values({ espacoId: A, tipo: "coletar_perfil", carga: { perfilId: perfilA.id } })

    expect(await noProjeto(() => coletaJaCobrada("run-x"), A)).toBe(true)
    expect(await noProjeto(() => coletaJaCobrada("run-x"), B)).toBe(false)

    expect(await noProjeto(() => atualizacao.dataDaAtualizacao(perfilA.id), A)).not.toBeNull()
    expect(await noProjeto(() => atualizacao.dataDaAtualizacao(perfilA.id), B)).toBeNull()
    expect(await noProjeto(() => atualizacao.dataDaAtualizacao(perfilB.id), B)).toBeNull()

    expect(await noProjeto(() => atualizacao.coletaEmAndamento(perfilA.id), A)).toBe(true)
    expect(await noProjeto(() => atualizacao.coletaEmAndamento(perfilA.id), B)).toBe(false)

    const [acompanhado] = await db.insert(schema.acompanhados).values({ espacoId: A, nome: "Marca do A" }).returning()
    await db.update(schema.perfis).set({ acompanhadoId: acompanhado!.id }).where(eq(schema.perfis.id, perfilA.id))
    expect(await noProjeto(() => atualizacao.contasDoAcompanhado(acompanhado!.id), A)).toHaveLength(1)
    expect(await noProjeto(() => atualizacao.contasDoAcompanhado(acompanhado!.id), B)).toHaveLength(0)
  })
})
