/**
 * As duas tarefas pagas do Meu gosto, de ponta a ponta: banco de verdade, com o Apify e o Jev de mentira (nenhum teste gasta um centavo
 * nem chama a rede). Os dados que o "Apify" devolve seguem os campos publicados do ator de perfil; o formato real do resultado
 * ainda não foi conferido ao vivo. O que se prova aqui: o custo é gravado no padrão certo, a conta não é paga duas vezes, o Jev só
 * recebe a legenda e o formato, e a falha de uma tarefa nunca derruba as outras.
 * Como rodar: veja testes/ajuda-integracao.ts.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import { bancoLigado, exigirBancoDeTeste, iniciarApp, limparTabelas, rodarTarefa } from "../../testes/ajuda-integracao"
import { zipDaExportacao } from "./fixture"

exigirBancoDeTeste()

for (const nome of ["OPENROUTER_API_KEY", "TYPESAFE_API_KEY", "JEV_API_KEY", "APIFY_TOKEN", "IZI_API_KEY"]) delete process.env[nome]

const mocks = vi.hoisted(() => ({
  chamar: vi.fn(),
  esperarColeta: vi.fn(),
  baixarItens: vi.fn(),
  chamarJev: vi.fn(),
  /** Os perfis que o ator "conhece", por @. */
  perfis: {} as Record<string, Record<string, unknown>>,
  conjuntos: {} as Record<string, unknown[]>,
  usos: {} as Record<string, number | undefined>,
  status: {} as Record<string, string>,
  sequencia: 0,
  /** Quando preenchido, esperar a execução dá este erro (o Apify demorando): a tarefa já guardou o `runId`. */
  esperaErro: null as Error | null,
}))
vi.mock("../../providers/apify", () => ({ chamar: mocks.chamar, esperarColeta: mocks.esperarColeta, baixarItens: mocks.baixarItens }))
vi.mock("../../providers/jev", async (original) => ({ ...(await original<typeof import("../../providers/jev")>()), chamarJev: mocks.chamarJev }))

const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaa0902"
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbb0902"
const TABELAS = ["gosto_itens", "gosto_contas", "gosto_arquivos", "tarefas", "custos"]

const perfil = (usuario: string, parte: Record<string, unknown> = {}) => ({
  username: usuario,
  fullName: `Nome de ${usuario}`,
  followersCount: 1234,
  isBusinessAccount: false,
  verified: false,
  private: false,
  businessCategoryName: null,
  ...parte,
})

describe.skipIf(!bancoLigado)("Meu gosto: as tarefas pagas", () => {
  let app: Awaited<ReturnType<typeof iniciarApp>>
  let db: Awaited<ReturnType<typeof iniciarApp>>["db"]
  let schema: typeof import("./schema") & typeof import("../../db/schema")
  let drizzle: typeof import("drizzle-orm")
  let segredos: typeof import("../../segredos")
  let ajustes: typeof import("../../ajustes")
  let queue: typeof import("../../queue")
  let jev: typeof import("../../providers/jev")
  let tarefas: Record<string, (t: import("../../queue").Tarefa) => Promise<void>>
  let sequenciaDeItens = 0

  type Tarefa = import("../../queue").Tarefa
  const json = async <T = Record<string, unknown>>(r: Response) => (await r.json()) as T
  const como = (projeto: string) => (caminho: string, init: RequestInit = {}) =>
    app.app.request(`/api${caminho}`, { ...init, headers: { Host: "localhost", "Content-Type": "application/json", "X-Projeto": projeto, ...init.headers } })
  const comoA = como(A)

  const criarConta = async (usuario: string, parte: Partial<typeof import("./schema").gostoContas.$inferInsert> = {}, projeto = A) =>
    (await db.insert(schema.gostoContas).values({ espacoId: projeto, usuario, contagens: { curtida: 2 }, pontos: "4.00", ...parte }).returning())[0]!
  const criarItem = async (conta: { id: string; espacoId: string }, parte: Partial<typeof import("./schema").gostoItens.$inferInsert> = {}) =>
    (
      await db
        .insert(schema.gostoItens)
        .values({ espacoId: conta.espacoId, contaId: conta.id, tipo: "curtida", formato: "reel", url: `https://www.instagram.com/reel/T${++sequenciaDeItens}/`, interagiuEm: new Date("2026-09-10T12:00:00Z"), legenda: "Uma legenda longa o bastante para classificar", ...parte })
        .returning()
    )[0]!
  const lerConta = async (id: string) => (await db.select().from(schema.gostoContas).where(drizzle.eq(schema.gostoContas.id, id)))[0]!
  const lerItem = async (id: string) => (await db.select().from(schema.gostoItens).where(drizzle.eq(schema.gostoItens.id, id)))[0]!
  const enfileirar = async (tipo: string, carga: Record<string, unknown>, projeto = A) => (await db.insert(schema.tarefas).values({ espacoId: projeto, tipo, carga }).returning())[0]!
  const tarefaAtual = async (id: string) => (await db.select().from(schema.tarefas).where(drizzle.eq(schema.tarefas.id, id)))[0]!
  const custosDe = (provedor: string) => db.select().from(schema.custos).where(drizzle.eq(schema.custos.provedor, provedor))
  const rodar = (t: Tarefa) => rodarTarefa(t, tarefas[t.tipo]!)

  /** Roda as tarefas de verdade, com os operários do núcleo, até a fila esvaziar. */
  async function ateAFilaEsvaziar(operarios = 2) {
    const parar = queue.iniciarOperarios(tarefas, operarios)
    try {
      for (let i = 0; i < 300; i++) {
        const vivas = await db.select({ id: schema.tarefas.id }).from(schema.tarefas).where(drizzle.inArray(schema.tarefas.status, ["pendente", "rodando"]))
        if (vivas.length === 0) return
        await new Promise((r) => setTimeout(r, 100))
      }
      throw new Error("a fila não esvaziou a tempo")
    } finally {
      await parar()
    }
  }

  beforeAll(async () => {
    app = await iniciarApp(["pesquisa", "gosto"])
    db = app.db
    schema = { ...(await import("../../db/schema")), ...(await import("./schema")) }
    drizzle = await import("drizzle-orm")
    segredos = await import("../../segredos")
    ajustes = await import("../../ajustes")
    queue = await import("../../queue")
    jev = await import("../../providers/jev")
    tarefas = Object.assign({}, ...app.modulos.map((m) => m.tarefas ?? {}))
    // Nada aqui sai para a internet: se alguma coisa tentar, o teste quebra.
    vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new Error("nenhum teste chama a rede"))))
    await limparTabelas(TABELAS)
    await db.execute(drizzle.sql`delete from espacos where id in (${A}, ${B})`)
    await db.execute(drizzle.sql`insert into espacos (id, nome) values (${A}, 'Projeto A das tarefas'), (${B}, 'Projeto B das tarefas')`)
  })

  afterAll(async () => {
    vi.unstubAllGlobals()
    await limparTabelas(TABELAS)
    await db.execute(drizzle.sql`delete from espacos where id in (${A}, ${B})`)
  })

  beforeEach(async () => {
    await limparTabelas(TABELAS)
    await ajustes.definirOrcamentoUsdDia(1000)
    await segredos.guardarSegredo("apify", "token-de-teste-123")
    await segredos.guardarSegredo("jev", "chave-do-jev-123")
    mocks.perfis = {}
    mocks.conjuntos = {}
    mocks.usos = {}
    mocks.status = {}
    mocks.sequencia = 0
    mocks.esperaErro = null
    mocks.chamar.mockReset().mockImplementation(async (caminho: string, init: { body: string }) => {
      const usuarios = (JSON.parse(init.body) as { usernames: string[] }).usernames
      const id = `run-perfis-${++mocks.sequencia}`
      mocks.conjuntos[`ds-${id}`] = usuarios.map((u) => mocks.perfis[u]).filter(Boolean) as unknown[]
      // o teste pode ter combinado o gasto da execução antes (inclusive "sem valor ainda")
      if (!(id in mocks.usos)) mocks.usos[id] = Math.round(usuarios.length * 0.0026 * 1e6) / 1e6
      // um @ que começa com "falha" faz a execução inteira falhar
      if (usuarios.some((u) => u.startsWith("falha"))) mocks.status[id] = "FAILED"
      return { data: { id, status: "RUNNING", defaultDatasetId: `ds-${id}` } }
    })
    mocks.esperarColeta.mockReset().mockImplementation(async (id: string) => {
      if (mocks.esperaErro) throw mocks.esperaErro
      return { id, status: mocks.status[id] ?? "SUCCEEDED", defaultDatasetId: `ds-${id}`, usageTotalUsd: mocks.usos[id] }
    })
    mocks.baixarItens.mockReset().mockImplementation(async (dataset: string) => mocks.conjuntos[dataset] ?? [])
    // O Jev de mentira escolhe a primeira opção de cada pergunta, com confiança alta.
    mocks.chamarJev.mockReset().mockImplementation(async (_estado: unknown, perguntas: Record<string, { criteria?: Record<string, string> }>) => ({
      answers: Object.fromEntries(Object.entries(perguntas).map(([nome, p]) => [nome, { type: "choice", choice: Object.keys(p.criteria ?? {})[0], confidence: 0.9 }])),
      usage: { input_tokens: 1000 },
      model: "jev-teste",
    }))
  })

  // ---- ler seguidores -----------------------------------------------------------------------------------------------------------

  describe("gosto_ler_seguidores", () => {
    it("lê o lote numa execução só: guarda seguidores, nome, empresa, verificada, privada e categoria, e a conta que não volta fica nao_encontrada", async () => {
      const [a, b, c] = await Promise.all([criarConta("maria.exemplo"), criarConta("joao.silva"), criarConta("sumiu.da.silva")])
      mocks.perfis["maria.exemplo"] = perfil("maria.exemplo", { fullName: "Maria Exemplo", followersCount: 2300, isBusinessAccount: true, verified: true, private: false, businessCategoryName: "Marketing" })
      mocks.perfis["joao.silva"] = perfil("Joao.Silva", { fullName: "João Silva", followersCount: 12, private: true })
      const t = await enfileirar("gosto_ler_seguidores", { contaIds: [a!.id, b!.id, c!.id] })

      await rodar(t)

      expect(mocks.chamar).toHaveBeenCalledTimes(1)
      const [caminho, init] = mocks.chamar.mock.calls[0] as [string, { method: string; body: string }]
      expect(caminho).toBe("/v2/acts/apify~instagram-profile-scraper/runs?maxTotalChargeUsd=0.05")
      expect(init.method).toBe("POST")
      expect((JSON.parse(init.body) as { usernames: string[] }).usernames.sort()).toEqual(["joao.silva", "maria.exemplo", "sumiu.da.silva"])

      expect(await lerConta(a!.id)).toMatchObject({ nome: "Maria Exemplo", seguidores: 2300, seguidoresStatus: "ok", empresa: true, verificada: true, privada: false, categoria: "Marketing" })
      expect((await lerConta(a!.id)).seguidoresEm).toBeInstanceOf(Date)
      expect(await lerConta(b!.id)).toMatchObject({ nome: "João Silva", seguidores: 12, seguidoresStatus: "ok", empresa: false, verificada: false, privada: true, categoria: null })
      const naoAchada = await lerConta(c!.id)
      expect(naoAchada).toMatchObject({ seguidores: null, seguidoresStatus: "nao_encontrada" })
      expect(naoAchada.seguidoresEm).toBeInstanceOf(Date)
    })

    it("grava o custo como apify / coletar:<runId> (o padrão que a conferência do núcleo corrige depois), no projeto da tarefa, e guarda o runId na carga", async () => {
      const a = await criarConta("maria.exemplo")
      mocks.perfis["maria.exemplo"] = perfil("maria.exemplo")
      mocks.usos["run-perfis-1"] = 0.0031
      const t = await enfileirar("gosto_ler_seguidores", { contaIds: [a.id] })
      await rodar(t)
      const custos = await custosDe("apify")
      expect(custos).toHaveLength(1)
      expect(custos[0]).toMatchObject({ espacoId: A, modelo: "instagram-profile-scraper", operacao: "coletar:run-perfis-1", usd: "0.003100" })
      expect((await tarefaAtual(t.id)).carga).toEqual({ contaIds: [a.id], runId: "run-perfis-1", tetoUsd: 0.05 })
    })

    it("se o Apify ainda não fechou a conta, grava a estimativa (US$ 0,0026 por conta) em vez de zero", async () => {
      const contas = await Promise.all(["a.a", "b.b", "c.c", "d.d"].map((u) => criarConta(u)))
      mocks.perfis["a.a"] = perfil("a.a")
      mocks.usos["run-perfis-1"] = undefined
      await rodar(await enfileirar("gosto_ler_seguidores", { contaIds: contas.map((c) => c.id) }))
      expect(Number((await custosDe("apify"))[0]!.usd)).toBeCloseTo(4 * 0.0026, 6)
    })

    it("o teto de gasto da execução vai na chamada: uma vez e meia o preço dos perfis, no mínimo US$ 0,05", async () => {
      const contas = await Promise.all(Array.from({ length: 50 }, (_, i) => criarConta(`lote${String(i).padStart(2, "0")}`)))
      mocks.perfis["lote00"] = perfil("lote00")
      await rodar(await enfileirar("gosto_ler_seguidores", { contaIds: contas.map((c) => c.id) }))
      expect(mocks.chamar.mock.calls[0]![0]).toBe("/v2/acts/apify~instagram-profile-scraper/runs?maxTotalChargeUsd=0.195")
    })

    it("refaz a sugestão das contas lidas: poucos seguidores e um comentário viram relação, e a decisão da pessoa nunca muda", async () => {
      const [pequena, decidida, grande] = await Promise.all([
        criarConta("conta.pequena", { contagens: { comentario: 1 } }),
        criarConta("conta.decidida", { contagens: { comentario: 1 }, decisao: "ignorar", decididaEm: new Date() }),
        criarConta("conta.famosa", { contagens: { salvo: 2 } }),
      ])
      mocks.perfis["conta.pequena"] = perfil("conta.pequena", { followersCount: 300 })
      mocks.perfis["conta.decidida"] = perfil("conta.decidida", { followersCount: 300 })
      mocks.perfis["conta.famosa"] = perfil("conta.famosa", { followersCount: 2_000_000, verified: true })
      await rodar(await enfileirar("gosto_ler_seguidores", { contaIds: [pequena!.id, decidida!.id, grande!.id] }))
      // 300 seguidores (+3) e um comentário (+1)
      expect(await lerConta(pequena!.id)).toMatchObject({ sugestao: "relacao", sugestaoMotivos: ["poucos_seguidores", "voce_comentou"] })
      expect(await lerConta(decidida!.id)).toMatchObject({ sugestao: "relacao", decisao: "ignorar" })
      // 2 milhões (-3), verificada (-2) e dois salvos (-2)
      expect(await lerConta(grande!.id)).toMatchObject({ sugestao: "interesse", sugestaoMotivos: ["muitos_seguidores", "verificada", "salvou_conteudo"] })
    })

    it("a execução que ficou para trás é retomada pelo runId: não começa outra, e a linha de custo (provisória desde o início) não duplica", async () => {
      const a = await criarConta("maria.exemplo")
      mocks.perfis["maria.exemplo"] = perfil("maria.exemplo", { followersCount: 700 })
      mocks.usos["run-perfis-1"] = 0.0031
      const t = await enfileirar("gosto_ler_seguidores", { contaIds: [a.id] })

      // o Apify demora: a execução já começou (e foi paga), mas a espera falha antes de ler qualquer coisa
      mocks.esperaErro = new queue.ErroTemporario("o Apify está demorando", 30, false)
      await expect(rodar(t)).rejects.toBeInstanceOf(queue.ErroTemporario)
      expect((await lerConta(a.id)).seguidoresEm).toBeNull()
      const guardada = await tarefaAtual(t.id)
      expect(guardada.carga).toMatchObject({ runId: "run-perfis-1" })
      // o gasto já está registrado, com a estimativa do lote (uma conta, US$ 0,0026), e não some se a espera falhar
      const provisoria = await custosDe("apify")
      expect(provisoria).toHaveLength(1)
      expect(provisoria[0]).toMatchObject({ espacoId: A, modelo: "instagram-profile-scraper", operacao: "coletar:run-perfis-1", usd: "0.002600" })

      // a tarefa volta (com a carga guardada) e termina a mesma execução: a MESMA linha recebe o total que o Apify fechou
      mocks.esperaErro = null
      await rodar(guardada)
      expect(mocks.chamar).toHaveBeenCalledTimes(1)
      const depois = await custosDe("apify")
      expect(depois).toHaveLength(1)
      expect(depois[0]!.id).toBe(provisoria[0]!.id)
      expect(depois[0]!.usd).toBe("0.003100")
      expect(await lerConta(a.id)).toMatchObject({ seguidores: 700, seguidoresStatus: "ok" })

      // uma terceira rodada (por exemplo, o servidor caiu depois de gravar) não cobra de novo nem muda o custo
      await rodar(await tarefaAtual(t.id))
      expect(mocks.chamar).toHaveBeenCalledTimes(1)
      expect(await custosDe("apify")).toHaveLength(1)
      expect((await custosDe("apify"))[0]!.usd).toBe("0.003100")
    })

    it("a linha de custo provisória nasce junto com o runId, antes da espera: se a espera falha de vez, o gasto ficou registrado", async () => {
      const [a, b] = await Promise.all([criarConta("a.a"), criarConta("b.b")])
      mocks.esperaErro = new Error("a espera caiu")
      await expect(rodar(await enfileirar("gosto_ler_seguidores", { contaIds: [a!.id, b!.id] }))).rejects.toThrow("a espera caiu")
      const custos = await custosDe("apify")
      expect(custos).toHaveLength(1)
      expect(custos[0]).toMatchObject({ operacao: "coletar:run-perfis-1", usd: "0.005200" })
    })

    it("sem o total do Apify (a conta dele ainda não fechou), a linha fica com a estimativa do lote", async () => {
      const a = await criarConta("maria.exemplo")
      mocks.perfis["maria.exemplo"] = perfil("maria.exemplo")
      mocks.usos["run-perfis-1"] = undefined
      await rodar(await enfileirar("gosto_ler_seguidores", { contaIds: [a.id] }))
      const custos = await custosDe("apify")
      expect(custos).toHaveLength(1)
      expect(custos[0]!.usd).toBe("0.002600")
    })

    it("o limite do dia já estourado adia a tarefa por uma hora sem gastar tentativa e sem chamar o Apify", async () => {
      const a = await criarConta("maria.exemplo")
      await ajustes.definirOrcamentoUsdDia(0.5)
      await db.insert(schema.custos).values({ espacoId: A, provedor: "jev", operacao: "classificar_gosto", usd: "0.499900" })
      const t = await enfileirar("gosto_ler_seguidores", { contaIds: [a.id] })
      const erro = await rodar(t).catch((e: unknown) => e)
      expect(erro).toBeInstanceOf(queue.ErroTemporario)
      expect(erro).toMatchObject({ esperaSeg: 3600, contaTentativa: false })
      expect(mocks.chamar).not.toHaveBeenCalled()
      expect((await lerConta(a.id)).seguidoresEm).toBeNull()
    })

    it("execução que falhou: o custo fica gravado, nada é marcado como não encontrado, e a tarefa falha com mensagem em português", async () => {
      const a = await criarConta("falha.total")
      const t = await enfileirar("gosto_ler_seguidores", { contaIds: [a.id] })
      await expect(rodar(t)).rejects.toThrow("O Apify não conseguiu ler os perfis desta vez. Use Ler seguidores para tentar de novo.")
      expect(await lerConta(a.id)).toMatchObject({ seguidores: null, seguidoresEm: null, seguidoresStatus: null })
      expect(await custosDe("apify")).toHaveLength(1)
    })

    it("execução interrompida com resultado parcial (teto de gasto): grava as que vieram e deixa as outras sem leitura, para um novo pedido", async () => {
      const [achada, faltou] = await Promise.all([criarConta("veio.antes"), criarConta("ficou.para.depois")])
      mocks.perfis["veio.antes"] = perfil("veio.antes", { followersCount: 90 })
      mocks.status["run-perfis-1"] = "ABORTED"
      await rodar(await enfileirar("gosto_ler_seguidores", { contaIds: [achada!.id, faltou!.id] }))
      expect(await lerConta(achada!.id)).toMatchObject({ seguidores: 90, seguidoresStatus: "ok" })
      expect(await lerConta(faltou!.id)).toMatchObject({ seguidores: null, seguidoresEm: null, seguidoresStatus: null })
      expect(await custosDe("apify")).toHaveLength(1)
    })

    it("execução que terminou bem mas sem devolver nenhum perfil (falha passageira do ator): ninguém é marcado como não encontrado, e a tarefa falha com mensagem", async () => {
      const [a, b] = await Promise.all([criarConta("nao.veio.1"), criarConta("nao.veio.2")])
      const tarefa = await enfileirar("gosto_ler_seguidores", { contaIds: [a!.id, b!.id] })
      await expect(rodar(tarefa)).rejects.toThrow("O Apify terminou sem devolver nenhum perfil. As contas seguem sem leitura: use Ler seguidores para tentar de novo.")
      for (const c of [a!, b!]) expect(await lerConta(c.id)).toMatchObject({ seguidores: null, seguidoresEm: null, seguidoresStatus: null })
      expect(await custosDe("apify")).toHaveLength(1)
      // a tarefa falhou: as contas saem do lote ativo e um novo pedido ainda as alcança
      await db.update(schema.tarefas).set({ status: "falhou" }).where(drizzle.eq(schema.tarefas.id, tarefa.id))
      expect(await json(await comoA("/gosto/seguidores/estimativa?escopo=todas"))).toMatchObject({ quantidade: 2 })
    })

    it("resultado só com linhas de erro não marca ninguém", async () => {
      const [a, b] = await Promise.all([criarConta("erro.um"), criarConta("erro.dois")])
      mocks.perfis["erro.um"] = { username: "erro.um", error: "rate_limit" }
      mocks.perfis["erro.dois"] = { error: "blocked" }
      await expect(rodar(await enfileirar("gosto_ler_seguidores", { contaIds: [a!.id, b!.id] }))).rejects.toThrow(/terminou sem devolver nenhum perfil/)
      for (const c of [a!, b!]) expect(await lerConta(c.id)).toMatchObject({ seguidoresEm: null, seguidoresStatus: null })
    })

    it("conta que veio com `error` continua sem leitura; a que faltou sem erro, numa execução boa, é nao_encontrada", async () => {
      const [boa, comErro, sumiu] = await Promise.all([criarConta("veio.bem"), criarConta("veio.com.erro"), criarConta("sumiu.mesmo")])
      mocks.perfis["veio.bem"] = perfil("veio.bem", { followersCount: 55 })
      mocks.perfis["veio.com.erro"] = { username: "veio.com.erro", error: "temporary" }
      await rodar(await enfileirar("gosto_ler_seguidores", { contaIds: [boa!.id, comErro!.id, sumiu!.id] }))
      expect(await lerConta(boa!.id)).toMatchObject({ seguidores: 55, seguidoresStatus: "ok" })
      expect(await lerConta(comErro!.id)).toMatchObject({ seguidores: null, seguidoresEm: null, seguidoresStatus: null })
      expect(await lerConta(sumiu!.id)).toMatchObject({ seguidores: null, seguidoresStatus: "nao_encontrada" })
    })

    it("linha de erro que nem diz de qual @ é: nenhuma conta ausente é dada como não encontrada", async () => {
      const [boa, a, b] = await Promise.all([criarConta("veio.bem"), criarConta("faltou.1"), criarConta("faltou.2")])
      mocks.perfis["veio.bem"] = perfil("veio.bem")
      mocks.perfis["faltou.1"] = { error: "not_found" }
      await rodar(await enfileirar("gosto_ler_seguidores", { contaIds: [boa!.id, a!.id, b!.id] }))
      expect(await lerConta(boa!.id)).toMatchObject({ seguidoresStatus: "ok" })
      for (const c of [a!, b!]) expect(await lerConta(c.id)).toMatchObject({ seguidoresEm: null, seguidoresStatus: null })
    })

    it("execução que pode ter parado no teto (SUCCEEDED, poucos itens, gasto perto do teto) não marca as ausentes", async () => {
      const contas = await Promise.all(["veio.1", "falta.1", "falta.2"].map((u) => criarConta(u)))
      mocks.perfis["veio.1"] = perfil("veio.1", { followersCount: 10 })
      // o lote de 3 contas tem teto de US$ 0,05: gastar US$ 0,048 é parar no teto
      mocks.usos["run-perfis-1"] = 0.048
      await rodar(await enfileirar("gosto_ler_seguidores", { contaIds: contas.map((c) => c!.id) }))
      expect(await lerConta(contas[0]!.id)).toMatchObject({ seguidores: 10, seguidoresStatus: "ok" })
      for (const c of contas.slice(1)) expect(await lerConta(c!.id)).toMatchObject({ seguidoresEm: null, seguidoresStatus: null })
    })

    it("sem o gasto da execução (o Apify ainda não fechou a conta) também não dá para provar que a conta não existe", async () => {
      const contas = await Promise.all(["veio.1", "falta.1"].map((u) => criarConta(u)))
      mocks.perfis["veio.1"] = perfil("veio.1")
      mocks.usos["run-perfis-1"] = undefined
      await rodar(await enfileirar("gosto_ler_seguidores", { contaIds: contas.map((c) => c!.id) }))
      expect(await lerConta(contas[0]!.id)).toMatchObject({ seguidoresStatus: "ok" })
      expect(await lerConta(contas[1]!.id)).toMatchObject({ seguidoresEm: null, seguidoresStatus: null })
    })

    it("conta que já foi lida não é paga de novo: sem nada a ler a tarefa termina sem chamar o Apify", async () => {
      const a = await criarConta("ja.lida", { seguidores: 10, seguidoresEm: new Date(), seguidoresStatus: "ok" })
      await rodar(await enfileirar("gosto_ler_seguidores", { contaIds: [a.id] }))
      expect(mocks.chamar).not.toHaveBeenCalled()
      expect(await custosDe("apify")).toHaveLength(0)
    })

    it("conta de outro projeto na carga é ignorada: nunca vai para o Apify nem é alterada", async () => {
      const minha = await criarConta("minha.conta")
      const alheia = await criarConta("conta.do.b", {}, B)
      mocks.perfis["minha.conta"] = perfil("minha.conta")
      mocks.perfis["conta.do.b"] = perfil("conta.do.b", { followersCount: 999 })
      await rodar(await enfileirar("gosto_ler_seguidores", { contaIds: [minha.id, alheia.id] }))
      expect((JSON.parse((mocks.chamar.mock.calls[0]![1] as { body: string }).body) as { usernames: string[] }).usernames).toEqual(["minha.conta"])
      expect(await lerConta(alheia.id)).toMatchObject({ seguidores: null, seguidoresEm: null })
      expect((await custosDe("apify"))[0]!.espacoId).toBe(A)
    })

    it("uma conta apagada no meio do caminho (Apagar meus dados) não quebra a tarefa", async () => {
      const a = await criarConta("vai.sumir")
      const t = await enfileirar("gosto_ler_seguidores", { contaIds: [a.id] })
      await db.delete(schema.gostoContas).where(drizzle.eq(schema.gostoContas.id, a.id))
      await rodar(t)
      expect(mocks.chamar).not.toHaveBeenCalled()
    })

    it("tarefa sem as contas na carga falha com mensagem clara", async () => {
      await expect(rodar(await enfileirar("gosto_ler_seguidores", {}))).rejects.toThrow("A tarefa não diz quais contas ler.")
      await expect(rodar(await enfileirar("gosto_ler_seguidores", { contaIds: [] }))).rejects.toThrow("A tarefa não diz quais contas ler.")
    })

    it("com os operários de verdade: o lote que falha não derruba o outro", async () => {
      const [ruim, boa] = await Promise.all([criarConta("falha.do.lote"), criarConta("conta.boa")])
      mocks.perfis["conta.boa"] = perfil("conta.boa", { followersCount: 450 })
      const t1 = await enfileirar("gosto_ler_seguidores", { contaIds: [ruim!.id] })
      const t2 = await enfileirar("gosto_ler_seguidores", { contaIds: [boa!.id] })
      await ateAFilaEsvaziar()
      expect((await tarefaAtual(t1.id)).status).toBe("falhou")
      expect((await tarefaAtual(t1.id)).erro).toMatch(/O Apify não conseguiu ler os perfis/)
      expect((await tarefaAtual(t2.id)).status).toBe("concluida")
      expect(await lerConta(boa!.id)).toMatchObject({ seguidores: 450, seguidoresStatus: "ok" })
    })
  })

  // ---- classificar o conteúdo -------------------------------------------------------------------------------------------------------

  describe("gosto_classificar_item", () => {
    it("o Jev recebe SÓ a legenda (até 1.500 caracteres) e o formato, com a natureza e as oito dimensões da Pesquisa", async () => {
      const conta = await criarConta("maria.exemplo", { nome: "Maria Exemplo | Marketing", seguidores: 2300, seguidoresEm: new Date(), seguidoresStatus: "ok" })
      const legenda = `Primeira linha da legenda com @outra.conta\n${"x".repeat(2000)}`
      const item = await criarItem(conta, { formato: "post", legenda, hashtags: ["tagsecretadoteste"] })
      await rodar(await enfileirar("gosto_classificar_item", { itemId: item.id }))

      expect(mocks.chamarJev).toHaveBeenCalledTimes(1)
      const [estado, perguntas] = mocks.chamarJev.mock.calls[0] as [Record<string, string>, Record<string, unknown>]
      expect(Object.keys(estado).sort()).toEqual(["abertura", "observacao", "roteiro_completo", "tipo_de_publicacao"])
      expect(estado.tipo_de_publicacao).toBe("post")
      expect(estado.abertura).toBe("Primeira linha da legenda com @conta")
      expect(estado.roteiro_completo).toHaveLength(1500)
      expect(estado.roteiro_completo!.startsWith("Primeira linha da legenda com @conta\n")).toBe(true)
      // nada que identifique a conta, e nenhuma data
      const enviado = JSON.stringify([estado, perguntas])
      for (const segredo of ["maria.exemplo", "Maria Exemplo", "2300", "2026-09", "instagram.com", "tagsecretadoteste", "outra.conta"]) expect(enviado, segredo).not.toContain(segredo)
      expect(Object.keys(perguntas)).toEqual(["natureza", ...jev.DIMENSOES])
      expect(perguntas.tema).toBe(jev.PERGUNTAS_ORGANICO.tema)
    })

    it("guarda { natureza, labels por dimensão com valor e confiança, modelo } e limpa o carimbo da fila", async () => {
      const conta = await criarConta("maria.exemplo")
      const item = await criarItem(conta, { classificandoEm: new Date() })
      mocks.chamarJev.mockResolvedValueOnce({
        answers: {
          natureza: { type: "choice", choice: "ensina", confidence: 0.91234 },
          tema: { type: "choice", choice: "dica_pratica", confidence: 0.8 },
          abertura: { type: "choice", choice: "pergunta", confidence: 0.77 },
          mecanismo: { type: "choice", choice: "curiosidade", confidence: 0.7 },
          estrutura: { type: "choice", choice: "passos", confidence: 0.9 },
          evidencia: { type: "choice", choice: "nenhuma", confidence: 0.66 },
          emocao: { type: "choice", choice: "neutra", confidence: 0.95 },
          especificidade: { type: "choice", choice: "acao", confidence: 0.85 },
          cta: { type: "choice", choice: "salvar_inexistente", confidence: 0.99 },
        },
        usage: { input_tokens: 1234 },
        model: "jev-1.13.0",
      })
      await rodar(await enfileirar("gosto_classificar_item", { itemId: item.id }))
      const depois = await lerItem(item.id)
      expect(depois.classificacao).toEqual({
        natureza: "ensina",
        labels: {
          tema: { valor: "dica_pratica", confianca: 0.8 },
          abertura: { valor: "pergunta", confianca: 0.77 },
          mecanismo: { valor: "curiosidade", confianca: 0.7 },
          estrutura: { valor: "passos", confianca: 0.9 },
          evidencia: { valor: "nenhuma", confianca: 0.66 },
          emocao: { valor: "neutra", confianca: 0.95 },
          especificidade: { valor: "acao", confianca: 0.85 },
          // uma opção que o Jev inventou nunca vira dado
          cta: { valor: "incerto", confianca: 0.99 },
        },
        modelo: "jev-1.13.0",
      })
      expect(depois.classificadoEm).toBeInstanceOf(Date)
      expect(depois.classificandoEm).toBeNull()
    })

    it("confiança abaixo de 0,6 vira `incerto` (0,6 em diante vale), na natureza e nas dimensões", async () => {
      const conta = await criarConta("maria.exemplo")
      const item = await criarItem(conta)
      mocks.chamarJev.mockResolvedValueOnce({
        answers: {
          natureza: { type: "choice", choice: "relato_pessoal", confidence: 0.59 },
          tema: { type: "choice", choice: "dica_pratica", confidence: 0.6 },
          abertura: { type: "choice", choice: "pergunta", confidence: 0.599 },
        },
        usage: { input_tokens: 500 },
      })
      await rodar(await enfileirar("gosto_classificar_item", { itemId: item.id }))
      const c = (await lerItem(item.id)).classificacao!
      expect(c.natureza).toBe("incerto")
      expect(c.labels.tema).toEqual({ valor: "dica_pratica", confianca: 0.6 })
      expect(c.labels.abertura).toEqual({ valor: "incerto", confianca: 0.599 })
      // sem `model` na resposta, vale o modelo fixo da Pesquisa
      expect(c.modelo).toBe(jev.MODELO_JEV)
    })

    it("grava o custo como jev / classificar_gosto, pelos tokens de entrada, no projeto da tarefa", async () => {
      const conta = await criarConta("maria.exemplo")
      const item = await criarItem(conta)
      mocks.chamarJev.mockResolvedValueOnce({ answers: { natureza: { type: "choice", choice: "ensina", confidence: 0.9 } }, usage: { input_tokens: 2500 }, model: "jev-teste" })
      await rodar(await enfileirar("gosto_classificar_item", { itemId: item.id }))
      const custos = await custosDe("jev")
      expect(custos).toHaveLength(1)
      expect(custos[0]).toMatchObject({ espacoId: A, modelo: "jev-teste", operacao: "classificar_gosto", tokensEntrada: 2500, tokensSaida: 0 })
      expect(Number(custos[0]!.usd)).toBeCloseTo(2500 * jev.USD_POR_TOKEN_JEV, 6)
    })

    it("ao fim recalcula a sugestão da conta: dois itens de relato pessoal viram relação, e a decisão da pessoa nunca muda", async () => {
      const conta = await criarConta("amiga.da.maria")
      const decidida = await criarConta("outra.amiga", { decisao: "interesse", decididaEm: new Date() })
      const pessoal = () => ({ answers: { natureza: { type: "choice", choice: "relato_pessoal", confidence: 0.9 } }, usage: { input_tokens: 100 }, model: "jev-teste" })
      mocks.chamarJev.mockImplementation(async () => pessoal())
      const itens = await Promise.all([criarItem(conta), criarItem(conta), criarItem(decidida), criarItem(decidida)])

      await rodar(await enfileirar("gosto_classificar_item", { itemId: itens[0]!.id }))
      // um item classificado só: ainda não é sinal
      expect(await lerConta(conta.id)).toMatchObject({ sugestao: null, sugestaoMotivos: [] })
      await rodar(await enfileirar("gosto_classificar_item", { itemId: itens[1]!.id }))
      expect(await lerConta(conta.id)).toMatchObject({ sugestao: "relacao", sugestaoMotivos: ["conteudo_pessoal"], decisao: null })

      await rodar(await enfileirar("gosto_classificar_item", { itemId: itens[2]!.id }))
      await rodar(await enfileirar("gosto_classificar_item", { itemId: itens[3]!.id }))
      expect(await lerConta(decidida.id)).toMatchObject({ sugestao: "relacao", decisao: "interesse" })
    })

    it("conteúdo profissional (3 itens ou mais sem relato pessoal) empurra a sugestão para interesse", async () => {
      const conta = await criarConta("canal.de.dicas", { contagens: { salvo: 3 } })
      mocks.chamarJev.mockImplementation(async () => ({ answers: { natureza: { type: "choice", choice: "ensina", confidence: 0.9 } }, usage: { input_tokens: 100 }, model: "jev-teste" }))
      const itens = await Promise.all([criarItem(conta), criarItem(conta), criarItem(conta)])
      for (const i of itens) await rodar(await enfileirar("gosto_classificar_item", { itemId: i.id }))
      // três salvos e nenhum relato pessoal: -2 (salvou conteúdo) e -1 (conteúdo profissional)
      expect(await lerConta(conta.id)).toMatchObject({ sugestao: "interesse", sugestaoMotivos: ["conteudo_profissional", "salvou_conteudo"] })
    })

    it("item já classificado, apagado, de outro projeto ou sem legenda suficiente não gasta nada", async () => {
      const conta = await criarConta("maria.exemplo")
      const contaDoB = await criarConta("conta.do.b", {}, B)
      const feito = await criarItem(conta, { classificacao: { natureza: "ensina", labels: {}, modelo: "m" }, classificadoEm: new Date() })
      const apagado = await criarItem(conta)
      const doB = await criarItem(contaDoB)
      const curto = await criarItem(conta, { legenda: "curta", classificandoEm: new Date() })
      await db.delete(schema.gostoItens).where(drizzle.eq(schema.gostoItens.id, apagado.id))

      for (const id of [feito.id, apagado.id, doB.id, curto.id]) await rodar(await enfileirar("gosto_classificar_item", { itemId: id }))
      expect(mocks.chamarJev).not.toHaveBeenCalled()
      expect(await custosDe("jev")).toHaveLength(0)
      expect((await lerItem(feito.id)).classificacao).toEqual({ natureza: "ensina", labels: {}, modelo: "m" })
      expect((await lerItem(doB.id)).classificacao).toBeNull()
      // o item curto sai da fila (o carimbo some) e continua sem classificação
      expect(await lerItem(curto.id)).toMatchObject({ classificacao: null, classificandoEm: null })
    })

    it("o limite do dia já estourado adia a tarefa por uma hora sem gastar tentativa e sem chamar o Jev", async () => {
      const conta = await criarConta("maria.exemplo")
      const item = await criarItem(conta)
      await ajustes.definirOrcamentoUsdDia(0.5)
      await db.insert(schema.custos).values({ espacoId: A, provedor: "apify", operacao: "coletar:x", usd: "0.499900" })
      const erro = await rodar(await enfileirar("gosto_classificar_item", { itemId: item.id })).catch((e: unknown) => e)
      expect(erro).toBeInstanceOf(queue.ErroTemporario)
      expect(erro).toMatchObject({ esperaSeg: 3600, contaTentativa: false })
      expect(mocks.chamarJev).not.toHaveBeenCalled()
      expect((await lerItem(item.id)).classificacao).toBeNull()
    })

    it("Jev que não responde nada aproveitável: a tarefa falha, o custo fica gravado e o item continua sem classificação", async () => {
      const conta = await criarConta("maria.exemplo")
      const item = await criarItem(conta, { classificandoEm: new Date() })
      mocks.chamarJev.mockResolvedValueOnce({ answers: { natureza: { type: "noul", noul: true, confidence: 0.9 } }, usage: { input_tokens: 300 } })
      await expect(rodar(await enfileirar("gosto_classificar_item", { itemId: item.id }))).rejects.toThrow("O Jev não respondeu à classificação desta publicação.")
      expect((await lerItem(item.id)).classificacao).toBeNull()
      expect(await custosDe("jev")).toHaveLength(1)
    })

    it("falha do Jev (fora do ar) sobe como está, para a fila tentar de novo, sem gravar nada", async () => {
      const conta = await criarConta("maria.exemplo")
      const item = await criarItem(conta)
      mocks.chamarJev.mockRejectedValueOnce(new queue.ErroTemporario("Jev indisponível"))
      await expect(rodar(await enfileirar("gosto_classificar_item", { itemId: item.id }))).rejects.toBeInstanceOf(queue.ErroTemporario)
      expect((await lerItem(item.id)).classificacao).toBeNull()
      expect(await custosDe("jev")).toHaveLength(0)
    })

    it("tarefa sem o item na carga falha com mensagem clara", async () => {
      await expect(rodar(await enfileirar("gosto_classificar_item", {}))).rejects.toThrow("A tarefa não diz qual item classificar.")
    })

    it("duas ou mais tarefas do mesmo item, com dois operários de verdade: uma chamada ao Jev e uma linha de custo, sempre", async () => {
      const conta = await criarConta("maria.exemplo")
      const item = await criarItem(conta, { classificandoEm: new Date() })
      const base = mocks.chamarJev.getMockImplementation()!
      // a chamada demora, para as tarefas se sobreporem de verdade
      mocks.chamarJev.mockImplementation(async (estado: unknown, perguntas: unknown) => {
        await new Promise((r) => setTimeout(r, 300))
        return base(estado, perguntas)
      })
      const duplicadas = await Promise.all([1, 2, 3].map(() => enfileirar("gosto_classificar_item", { itemId: item.id })))
      await ateAFilaEsvaziar(2)
      expect(mocks.chamarJev).toHaveBeenCalledTimes(1)
      expect(await custosDe("jev")).toHaveLength(1)
      for (const t of duplicadas) expect((await tarefaAtual(t.id)).status).toBe("concluida")
      expect(await lerItem(item.id)).toMatchObject({ classificandoEm: null })
      expect((await lerItem(item.id)).classificacao).not.toBeNull()
    })

    it("o item reservado por outra tarefa (reserva no futuro) não é classificado de novo: nada de Jev, nada de custo", async () => {
      const conta = await criarConta("maria.exemplo")
      const reserva = new Date(Date.now() + 5 * 60_000)
      const item = await criarItem(conta, { classificandoEm: reserva })
      await rodar(await enfileirar("gosto_classificar_item", { itemId: item.id }))
      expect(mocks.chamarJev).not.toHaveBeenCalled()
      expect(await custosDe("jev")).toHaveLength(0)
      const depois = await lerItem(item.id)
      expect(depois.classificacao).toBeNull()
      expect(depois.classificandoEm).toEqual(reserva)
    })

    it("a tarefa reserva o item antes de chamar o Jev, e quem falha devolve a reserva: a próxima tarefa do item pode tentar", async () => {
      const conta = await criarConta("maria.exemplo")
      const item = await criarItem(conta, { classificandoEm: new Date(Date.now() - 60_000) })
      let reservaDuranteAChamada: Date | null = null
      mocks.chamarJev.mockImplementationOnce(async () => {
        reservaDuranteAChamada = (await lerItem(item.id)).classificandoEm
        throw new Error("o Jev caiu")
      })
      await expect(rodar(await enfileirar("gosto_classificar_item", { itemId: item.id }))).rejects.toThrow("o Jev caiu")
      // durante a chamada, o item estava reservado para os próximos minutos
      expect(reservaDuranteAChamada!.getTime()).toBeGreaterThan(Date.now() + 5 * 60_000)
      // depois da falha, a reserva voltou para "agora" (e não ficou 10 minutos travada)
      const liberado = await lerItem(item.id)
      expect(liberado.classificacao).toBeNull()
      expect(liberado.classificandoEm!.getTime()).toBeLessThanOrEqual(Date.now())
      await rodar(await enfileirar("gosto_classificar_item", { itemId: item.id }))
      expect((await lerItem(item.id)).classificacao).not.toBeNull()
      expect(mocks.chamarJev).toHaveBeenCalledTimes(2)
    })

    it("com os operários de verdade: o item que falha não derruba os outros", async () => {
      const conta = await criarConta("maria.exemplo")
      const bons = await Promise.all([criarItem(conta), criarItem(conta), criarItem(conta)])
      const ruim = await criarItem(conta, { legenda: "esta legenda faz o Jev falhar" })
      const base = mocks.chamarJev.getMockImplementation()!
      mocks.chamarJev.mockImplementation(async (estado: { roteiro_completo: string }, perguntas: unknown) => {
        if (estado.roteiro_completo.includes("faz o Jev falhar")) throw new Error("o Jev caiu neste item")
        return base(estado, perguntas)
      })
      const tarefasCriadas = await Promise.all([...bons, ruim].map((i) => enfileirar("gosto_classificar_item", { itemId: i.id })))
      await ateAFilaEsvaziar()
      for (const i of bons) expect((await lerItem(i.id)).classificacao, i.url).not.toBeNull()
      expect((await lerItem(ruim.id)).classificacao).toBeNull()
      const status = await Promise.all(tarefasCriadas.map(async (t) => (await tarefaAtual(t.id)).status))
      expect(status.sort()).toEqual(["concluida", "concluida", "concluida", "falhou"])
      expect((await custosDe("jev")).length).toBe(3)
    })
  })

  // ---- o caminho inteiro, só com cliques --------------------------------------------------------------------------------------------

  describe("do zip à análise", () => {
    it("carimbo vencido com as tarefas ainda na fila e um segundo pedido: dois operários chamam o Jev uma vez por item e gravam uma linha de custo por item", async () => {
      const form = new FormData()
      form.set("arquivo", new File([zipDaExportacao()], "instagram.zip"))
      await app.app.request("/api/gosto/importar", { method: "POST", body: form, headers: { Host: "localhost", "X-Projeto": A } })
      const base = mocks.chamarJev.getMockImplementation()!
      mocks.chamarJev.mockImplementation(async (estado: unknown, perguntas: unknown) => {
        await new Promise((r) => setTimeout(r, 30))
        return base(estado, perguntas)
      })

      expect(await json(await comoA("/gosto/classificacao", { method: "POST" }))).toEqual({ tarefas: 10 })
      await db.update(schema.gostoItens).set({ classificandoEm: drizzle.sql`now() - interval '21 minutes'` }).where(drizzle.isNotNull(schema.gostoItens.classificandoEm))
      expect(await json(await comoA("/gosto/classificacao", { method: "POST" }))).toEqual({ tarefas: 0 })
      expect(await db.select().from(schema.tarefas)).toHaveLength(10)

      await ateAFilaEsvaziar(2)
      expect(mocks.chamarJev).toHaveBeenCalledTimes(10)
      expect(await custosDe("jev")).toHaveLength(10)
      const porItem = await db.execute(drizzle.sql`select count(*)::int as n from gosto_itens where classificacao is not null`)
      expect((porItem as unknown as { n: number }[])[0]!.n).toBe(10)
    })

    it("importar, ler seguidores, classificar e analisar: cada passo pago roda uma vez, no clique", async () => {
      const form = new FormData()
      form.set("arquivo", new File([zipDaExportacao()], "instagram.zip"))
      const importado = await app.app.request("/api/gosto/importar", { method: "POST", body: form, headers: { Host: "localhost", "X-Projeto": A } })
      expect(importado.status).toBe(200)
      // importar e ordenar são grátis: nada enfileirado, nada gasto
      expect(await db.select().from(schema.tarefas)).toHaveLength(0)
      expect(await db.select().from(schema.custos)).toHaveLength(0)
      expect(mocks.chamar).not.toHaveBeenCalled()
      expect(mocks.chamarJev).not.toHaveBeenCalled()

      // ler seguidores das contas recorrentes (5 de 7)
      for (const [usuario, n] of [["maria.exemplo", 2300], ["joao.silva", 800], ["agencia.top", 150_000], ["ana.amiga", 310], ["criador.famoso", 3_400_000]] as const) mocks.perfis[usuario] = perfil(usuario, { followersCount: n, verified: usuario === "criador.famoso" })
      const estimativa = await json<{ quantidade: number; totalUsd: number }>(await comoA("/gosto/seguidores/estimativa?escopo=recorrentes"))
      expect(estimativa).toMatchObject({ quantidade: 5, totalUsd: 0.013 })
      expect(await json(await comoA("/gosto/seguidores", { method: "POST", body: JSON.stringify({ escopo: "recorrentes" }) }))).toEqual({ tarefas: 1 })
      await ateAFilaEsvaziar()
      expect(mocks.chamar).toHaveBeenCalledTimes(1)
      const custoApify = await custosDe("apify")
      expect(custoApify).toHaveLength(1)
      expect(Number(custoApify[0]!.usd)).toBeCloseTo(5 * 0.0026, 6)
      const estado = await json<{ resumo: Record<string, number>; trabalhando: Record<string, boolean> }>(await comoA("/gosto/estado"))
      expect(estado.resumo).toMatchObject({ comSeguidores: 5, semSeguidoresLidos: 2, recorrentesSemSeguidores: 0 })
      expect(estado.trabalhando).toEqual({ seguidores: false, classificacao: false })

      // classificar o conteúdo (10 legendas)
      expect(await json(await comoA("/gosto/classificacao", { method: "POST" }))).toEqual({ tarefas: 10 })
      await ateAFilaEsvaziar()
      expect(mocks.chamarJev).toHaveBeenCalledTimes(10)
      expect(await custosDe("jev")).toHaveLength(10)
      const depois = await json<{ classificacao: Record<string, number> }>(await comoA("/gosto/estado"))
      expect(depois.classificacao).toEqual({ elegiveis: 10, feitos: 10 })
      // um segundo clique logo depois não paga de novo
      expect(await json(await comoA("/gosto/classificacao", { method: "POST" }))).toEqual({ tarefas: 0 })
      expect(mocks.chamarJev).toHaveBeenCalledTimes(10)

      // as sugestões com os seguidores lidos: o criador famoso (verificada, 3,4 milhões) é interesse; ana.amiga (310) segue relação
      const { contas } = await json<{ contas: { usuario: string; sugestao: string | null; classe: string | null; motivos: string[]; classificados: number }[] }>(await comoA("/gosto/contas"))
      const por = (u: string) => contas.find((c) => c.usuario === u)!
      expect(por("criador.famoso")).toMatchObject({ sugestao: "interesse", motivos: ["muitos_seguidores", "verificada"] })
      expect(por("ana.amiga")).toMatchObject({ sugestao: "relacao" })
      expect(por("maria.exemplo").classificados).toBe(3)

      // a análise tem agora natureza e dimensões
      const analise = await json<{ classificados: number; natureza: { valor: string }[]; dimensoes: Record<string, unknown[]> }>(await comoA("/gosto/analise"))
      expect(analise.classificados).toBeGreaterThan(0)
      expect(analise.natureza.length).toBeGreaterThan(0)
      expect(analise.dimensoes.tema!.length).toBeGreaterThan(0)
    })
  })
})
