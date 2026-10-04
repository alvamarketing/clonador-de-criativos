/**
 * TESTE CANÁRIO DE ISOLAMENTO ENTRE PROJETOS.
 *
 * Semeia dados no projeto A e, vestindo o projeto B, percorre TODAS as rotas que a API registrou (descobertas pelo próprio Hono,
 * então rota nova, de módulo novo, entra sozinha):
 *   - nenhuma listagem do B mostra nada do A;
 *   - toda rota com :id, chamada com um id do A, responde 404 (leitura) ou nunca 2xx (escrita), e o A continua intacto;
 *   - uma referência de um projeto a algo do outro (marca, publicação) é recusada.
 *
 * Exceções declaradas (rotas de arquivo, que o navegador pede por <img> sem cabeçalho e que buscam só pelo id uuid): ARQUIVOS.
 * Quem criar uma rota por id que devolve arquivo acrescenta o padrão dela ali; qualquer outra rota nova precisa filtrar por projeto.
 *
 * Como rodar: veja testes/ajuda-integracao.ts.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { bancoLigado, exigirBancoDeTeste, iniciarApp, limparTabelas } from "./testes/ajuda-integracao"

exigirBancoDeTeste()

const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"
const id = (n: number) => `a0000000-0000-4000-8000-${String(n).padStart(12, "0")}`
/** Ids do projeto A, um por entidade. */
const DO_A = {
  perfil: id(1),
  publicacao: id(2),
  acompanhado: id(3),
  pedido: id(4),
  busca: id(5),
  pagina: id(6),
  marca: id(7),
  material: id(8),
  clone: id(9),
  imagem: id(10),
  tarefa: id(11),
  custo: id(12),
}
const TODOS_OS_IDS_DO_A = Object.values(DO_A)

/** Rotas de arquivo: não filtram por projeto de propósito (o <img> não manda cabeçalho; o id é um uuid e o servidor só atende 127.0.0.1). */
const ARQUIVOS = [/\/foto$/, /\/capa$/, /\/lamina\/:n$/, /\/arquivo$/, /\/imagens\/:lamina$/, /\/baixar$/]
/** Rotas que valem para o app inteiro, ou que não leem dado de projeto. */
const GLOBAIS = [/^\/(config|ajustes|aparencia|modulos|saude|projetos)(\/|$)/, /estimativa/, /^\/geradores$/]

const ENTIDADE_DA_ROTA: Record<string, keyof typeof DO_A> = {
  pedidos: "pedido",
  perfis: "perfil",
  publicacoes: "publicacao",
  acompanhados: "acompanhado",
  "buscas-google": "busca",
  marcas: "marca",
  materiais: "material",
  clones: "clone",
}

describe.skipIf(!bancoLigado)("Isolamento entre projetos (teste canário)", () => {
  let api: typeof import("./routes/api").api
  let db: Awaited<ReturnType<typeof iniciarApp>>["db"]
  let schema: typeof import("./db/schema") & typeof import("./modulos/pesquisa/schema") & typeof import("./modulos/criacao/schema")
  let eq: typeof import("drizzle-orm").eq
  let sql: typeof import("drizzle-orm").sql
  let comoB: (caminho: string, init?: RequestInit) => Promise<Response>
  let comoA: (caminho: string, init?: RequestInit) => Promise<Response>

  const json = async <T = unknown>(r: Response) => (await r.json()) as T

  /** Quantas linhas o projeto A tem em cada tabela de dados (as filhas sem espaco_id contam todas, só o A tem). */
  const contagens = async () => {
    const linhas = await db.execute(sql`
      select 'perfis' t, count(*)::int n from perfis where espaco_id = ${A}
      union all select 'publicacoes', count(*)::int from publicacoes where espaco_id = ${A}
      union all select 'acompanhados', count(*)::int from acompanhados where espaco_id = ${A}
      union all select 'pedidos', count(*)::int from pedidos where espaco_id = ${A}
      union all select 'pedido_anuncios', count(*)::int from pedido_anuncios
      union all select 'buscas_google', count(*)::int from buscas_google where espaco_id = ${A}
      union all select 'paginas_google', count(*)::int from paginas_google
      union all select 'agendas', count(*)::int from agendas
      union all select 'marcas', count(*)::int from marcas where espaco_id = ${A}
      union all select 'materiais', count(*)::int from materiais where espaco_id = ${A}
      union all select 'clones', count(*)::int from clones where espaco_id = ${A}
      union all select 'clone_imagens', count(*)::int from clone_imagens where espaco_id = ${A}
      union all select 'tarefas', count(*)::int from tarefas where espaco_id = ${A}
      union all select 'custos', count(*)::int from custos where espaco_id = ${A}
      order by 1`)
    return Object.fromEntries((linhas as unknown as { t: string; n: number }[]).map((l) => [l.t, l.n]))
  }

  const limpar = async () => {
    await limparTabelas(["clone_imagens", "clones", "materiais", "marcas", "paginas_google", "buscas_google", "pedido_anuncios", "pedidos", "agendas", "publicacoes", "perfis", "acompanhados", "tarefas", "custos"])
    await db.execute(sql`delete from espacos where id in (${A}, ${B})`)
  }

  beforeAll(async () => {
    const app = await iniciarApp(["pesquisa", "criacao"])
    db = app.db
    schema = { ...(await import("./db/schema")), ...(await import("./modulos/pesquisa/schema")), ...(await import("./modulos/criacao/schema")) }
    ;({ eq, sql } = await import("drizzle-orm"))
    ;({ api } = await import("./routes/api"))
    const segredos = await import("./segredos")
    // O limite diário é do app inteiro e soma os dois projetos: com o gasto semeado no A, o padrão (US$ 1) barraria os pedidos do B.
    const { definirOrcamentoUsdDia } = await import("./ajustes")
    await definirOrcamentoUsdDia(1000)
    await segredos.guardarSegredo("apify", "token-de-teste-123")
    await segredos.guardarSegredo("openrouter", "chave-de-teste-123")
    const como = (projeto: string) => async (caminho: string, init: RequestInit = {}) =>
      app.app.request(`/api${caminho}`, {
        ...init,
        headers: { Host: "localhost", "Content-Type": "application/json", "X-Projeto": projeto, ...init.headers },
      })
    comoA = como(A)
    comoB = como(B)

    await limpar()
    await db.insert(schema.espacos).values([
      { id: A, nome: "Projeto A" },
      { id: B, nome: "Projeto B" },
    ])
    // Dados do projeto A, em todas as tabelas de dados.
    await db.insert(schema.acompanhados).values({ id: DO_A.acompanhado, espacoId: A, nome: "Conta Secreta do A" })
    await db.insert(schema.perfis).values({ id: DO_A.perfil, espacoId: A, acompanhadoId: DO_A.acompanhado, plataforma: "instagram", usuario: "conta_a", nome: "Conta Secreta do A" })
    await db.insert(schema.publicacoes).values({ id: DO_A.publicacao, espacoId: A, perfilId: DO_A.perfil, externoId: "post_a", formato: "imagem", legenda: "legenda secreta do A" })
    await db.insert(schema.agendas).values({ acompanhadoId: DO_A.acompanhado, intervaloDias: 7, proximaEm: new Date("2030-01-01") })
    await db.insert(schema.pedidos).values({ id: DO_A.pedido, espacoId: A, tipo: "palavra", termo: "termo secreto do A", limite: 10 })
    await db.insert(schema.pedidoAnuncios).values({ pedidoId: DO_A.pedido, publicacaoId: DO_A.publicacao })
    await db.insert(schema.buscasGoogle).values({ id: DO_A.busca, espacoId: A, termo: "busca secreta do A", pais: "br", idioma: "pt", resultados: 10, status: "buscado" })
    await db.insert(schema.paginasGoogle).values({ id: DO_A.pagina, buscaId: DO_A.busca, posicao: 1, url: "https://secreto-do-a.com/", dominio: "secreto-do-a.com" })
    await db.insert(schema.marcas).values({ id: DO_A.marca, espacoId: A, nome: "Marca Secreta do A" })
    await db.insert(schema.materiais).values({ id: DO_A.material, espacoId: A, marcaId: DO_A.marca, nome: "material do A", caminho: "marcas/x/y.png", mime: "image/png", bytes: 10 })
    await db.insert(schema.clones).values({ id: DO_A.clone, espacoId: A, publicacaoId: DO_A.publicacao, marcaId: DO_A.marca })
    await db.insert(schema.cloneImagens).values({ id: DO_A.imagem, espacoId: A, cloneId: DO_A.clone, lamina: 1 })
    await db.insert(schema.tarefas).values({ id: DO_A.tarefa, espacoId: A, tipo: "tarefa_do_a", carga: {}, status: "falhou", erro: "erro secreto do A" })
    await db.insert(schema.custos).values({ id: DO_A.custo, espacoId: A, provedor: "apify", operacao: "operacao_secreta_do_a", usd: "7.770000" })
  })

  afterAll(limpar)

  const rotas = () => api.routes.filter((r) => r.method !== "ALL" && r.path !== "*")

  it("a semente do projeto A existe, e o A enxerga o que é dele", async () => {
    expect(await contagens()).toMatchObject({ perfis: 1, pedidos: 1, buscas_google: 1, marcas: 1, clones: 1, custos: 1, tarefas: 1 })
    const marcas = await json<{ id: string }[]>(await comoA("/marcas"))
    expect(marcas.map((m) => m.id)).toContain(DO_A.marca)
  })

  describe("núcleo", () => {
    it("/fila e /custos do projeto B não trazem nada do A (o gasto de hoje e o limite são do app inteiro, de propósito)", async () => {
      const fila = JSON.stringify(await json(await comoB("/fila")))
      expect(fila).not.toContain("erro secreto do A")
      const custos = await json<{ hojeUsd: number; hojeDoProjetoUsd: number; porProvedor: unknown[]; porOperacao: unknown[]; porDia: unknown[]; recentes: unknown[]; mesUsd: number }>(await comoB("/custos"))
      expect(JSON.stringify([custos.porProvedor, custos.porOperacao, custos.porDia, custos.recentes])).not.toContain("operacao_secreta_do_a")
      expect(custos.porProvedor).toHaveLength(0)
      expect(custos.mesUsd).toBe(0)
      expect(custos.hojeDoProjetoUsd).toBe(0)
      // o limite diário soma todos os projetos: o gasto do A conta no dia do B
      expect(custos.hojeUsd).toBeCloseTo(7.77, 6)
    })

    it("/custos aceita ?escopo=todos: aí o B vê o gasto do A (o limite diário e a visão geral somam tudo)", async () => {
      const todos = await json<{ porProvedor: { usd: number }[]; recentes: { operacao: string }[] }>(await comoB("/custos?escopo=todos"))
      expect(todos.recentes.map((r) => r.operacao)).toContain("operacao_secreta_do_a")
      const doProjeto = await json<{ recentes: unknown[] }>(await comoB("/custos"))
      expect(doProjeto.recentes).toHaveLength(0)
    })
  })

  describe.each([
    { area: "Pesquisa", prefixos: ["/pedidos", "/perfis", "/publicacoes", "/acompanhados", "/buscas-google", "/analises"] },
    { area: "Criação", prefixos: ["/marcas", "/materiais", "/clones"] },
  ])("$area", ({ prefixos }) => {
    const dela = (caminho: string) => prefixos.some((p) => caminho === p || caminho.startsWith(`${p}/`))

    it("nenhuma listagem do projeto B mostra algo do projeto A", async () => {
      const listagens = rotas().filter((r) => r.method === "GET" && !r.path.includes(":") && dela(r.path) && !GLOBAIS.some((g) => g.test(r.path)))
      expect(listagens.length).toBeGreaterThan(0)
      for (const r of listagens) {
        const resposta = await comoB(r.path)
        expect(resposta.status, `GET ${r.path}`).toBe(200)
        const texto = JSON.stringify(await json(resposta))
        for (const dado of [...TODOS_OS_IDS_DO_A, "secreto do A", "secreta do A", "conta_a"]) {
          expect(texto, `GET ${r.path} vazou "${dado}"`).not.toContain(dado)
        }
      }
    })

    it("toda rota com :id, chamada no B com um id do A, é recusada e o A continua intacto", async () => {
      const antes = await contagens()
      const porId = rotas().filter((r) => r.path.includes(":id") && dela(r.path) && !ARQUIVOS.some((a) => a.test(r.path)) && !GLOBAIS.some((g) => g.test(r.path)))
      expect(porId.length).toBeGreaterThan(0)
      for (const r of porId) {
        const entidade = ENTIDADE_DA_ROTA[r.path.split("/")[1] ?? ""]
        expect(entidade, `a rota ${r.path} precisa estar em ENTIDADE_DA_ROTA`).toBeDefined()
        const caminho = r.path.replace(":id", DO_A[entidade!]).replace(":lamina", "1").replace(":n", "1")
        const corpo = r.method === "GET" || r.method === "DELETE" ? undefined : JSON.stringify({})
        const resposta = await comoB(caminho, { method: r.method, body: corpo })
        if (r.method === "GET") expect(resposta.status, `GET ${r.path}`).toBe(404)
        else expect(resposta.status, `${r.method} ${r.path}`).toBeGreaterThanOrEqual(400)
        expect(resposta.status, `${r.method} ${r.path}`).toBeLessThan(500)
      }
      expect(await contagens()).toEqual(antes)
    })
  })

  describe("referências entre projetos", () => {
    it("um pedido ou uma busca do B não aceita marca do A", async () => {
      const pedido = await comoB("/pedidos", { method: "POST", body: JSON.stringify({ tipo: "palavra", termo: "botox", limite: 10, marcaId: DO_A.marca }) })
      expect(pedido.status).toBe(404)
      const busca = await comoB("/buscas-google", { method: "POST", body: JSON.stringify({ termo: "botox", pais: "br", resultados: 10, marcaId: DO_A.marca }) })
      expect(busca.status).toBe(404)
    })

    it("um clone do B não junta a publicação do A com uma marca do B (nem o contrário)", async () => {
      const marcaB = await json<{ id: string }>(await comoB("/marcas", { method: "POST", body: JSON.stringify({ nome: "Marca do B" }) }))
      expect(marcaB.id).toBeTruthy()
      const publicacaoDoA = await comoB("/clones", { method: "POST", body: JSON.stringify({ publicacaoId: DO_A.publicacao, marcaId: marcaB.id }) })
      expect(publicacaoDoA.status).toBe(404)
      const marcaDoA = await comoB("/clones", { method: "POST", body: JSON.stringify({ publicacaoId: DO_A.publicacao, marcaId: DO_A.marca }) })
      expect(marcaDoA.status).toBe(404)
    })

    it("a mesma conta acompanhada no B é uma linha nova: o perfil do A não é movido nem reaproveitado", async () => {
      const resposta = await comoB("/analises", { method: "POST", body: JSON.stringify({ usuario: "conta_a", limite: 5, plataforma: "instagram" }) })
      expect(resposta.status).toBe(202)
      const linhas = await db.select().from(schema.perfis).where(eq(schema.perfis.usuario, "conta_a"))
      expect(linhas.map((l) => l.espacoId).sort()).toEqual([A, B].sort())
      const doA = linhas.find((l) => l.espacoId === A)!
      expect(doA.acompanhadoId).toBe(DO_A.acompanhado)
      expect(linhas.find((l) => l.espacoId === B)!.acompanhadoId).not.toBe(DO_A.acompanhado)
    })

    it("a mesma marca pode existir nos dois projetos (o nome é único só dentro do projeto)", async () => {
      const criada = await comoB("/marcas", { method: "POST", body: JSON.stringify({ nome: "Marca Secreta do A" }) })
      expect(criada.status).toBeLessThan(300)
      const marcasDoB = await json<{ nome: string }[]>(await comoB("/marcas"))
      expect(marcasDoB.map((m) => m.nome)).toContain("Marca Secreta do A")
      const marcasDoA = await json<{ id: string }[]>(await comoA("/marcas"))
      expect(marcasDoA.map((m) => m.id)).toEqual([DO_A.marca])
    })
  })
})
