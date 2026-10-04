/**
 * Projetos: como a API descobre em que projeto está. API e banco de verdade, ligando só a Pesquisa.
 * Como rodar: veja testes/ajuda-integracao.ts.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest"
import { bancoLigado, exigirBancoDeTeste, iniciarApp, limparTabelas } from "./testes/ajuda-integracao"

exigirBancoDeTeste()

const B = "11111111-1111-4111-8111-111111111111"
const C = "22222222-2222-4222-8222-222222222222"

describe.skipIf(!bancoLigado)("Projetos: o escopo de cada requisição", () => {
  let pedir: Awaited<ReturnType<typeof iniciarApp>>["pedir"]
  let sql: typeof import("drizzle-orm").sql
  let db: Awaited<ReturnType<typeof iniciarApp>>["db"]
  let ESPACO_PADRAO: string

  const json = async <T = Record<string, unknown>>(r: Response) => (await r.json()) as T
  const projetoVisto = async (cabecalhos: Record<string, string> = {}, metodo = "GET") => {
    const r = await pedir("/__projeto", { method: metodo, headers: cabecalhos })
    return { status: r.status, corpo: await json<{ projeto?: string; erro?: string; codigo?: string }>(r) }
  }

  beforeAll(async () => {
    const app = await iniciarApp(["pesquisa"])
    ;({ pedir, db } = app)
    ;({ sql } = await import("drizzle-orm"))
    ;({ ESPACO_PADRAO } = await import("./db"))
    // Rota de sonda dentro da API (atrás do middleware): devolve o projeto em que a requisição caiu.
    const { api } = await import("./routes/api")
    const { projetoAtual } = await import("./projeto-atual")
    api.all("/__projeto", (c) => c.json({ projeto: projetoAtual() }))
    api.all("/config/__projeto", (c) => c.json({ global: true }))
    // O Hono copia as rotas na hora de montar: o app é montado de novo, já com a sonda.
    const { Hono } = await import("hono")
    const comSonda = new Hono().route("/api", api)
    pedir = (caminho, init = {}) =>
      comSonda.request(`/api${caminho}`, { ...init, headers: { Host: "localhost", "Content-Type": "application/json", ...init.headers } })
  })

  const removerProjetosDeTeste = async () => {
    // Quem referencia o projeto sai primeiro (as chaves estrangeiras não deixam apagar o projeto antes).
    await limparTabelas(["tarefas"])
    await db.execute(sql`delete from espacos where id in (${B}, ${C})`)
    await db.execute(sql`update espacos set arquivado_em = null`)
  }

  beforeEach(async () => {
    await removerProjetosDeTeste()
    await db.execute(sql`insert into espacos (id, nome) values (${B}, 'Projeto B'), (${C}, 'Projeto C (arquivado)')`)
    await db.execute(sql`update espacos set arquivado_em = now() where id = ${C}`)
  })

  // Os outros arquivos de teste esperam um projeto só (o primeiro).
  afterAll(removerProjetosDeTeste)

  it("o cabeçalho X-Projeto escolhe o projeto da requisição", async () => {
    expect((await projetoVisto({ "X-Projeto": B })).corpo.projeto).toBe(B)
    expect((await projetoVisto({ "X-Projeto": ESPACO_PADRAO })).corpo.projeto).toBe(ESPACO_PADRAO)
  })

  it("sem o cabeçalho, a leitura cai no projeto ativo mais antigo (o primeiro, que já existia)", async () => {
    const r = await projetoVisto()
    expect(r).toMatchObject({ status: 200, corpo: { projeto: ESPACO_PADRAO } })
  })

  it("se o mais antigo estiver arquivado, o padrão passa para o próximo ativo", async () => {
    await db.execute(sql`update espacos set arquivado_em = now() where id = ${ESPACO_PADRAO}`)
    expect((await projetoVisto()).corpo.projeto).toBe(B)
  })

  it("cabeçalho torto, projeto que não existe e projeto arquivado são recusados com um código que a tela entende", async () => {
    expect(await projetoVisto({ "X-Projeto": "isso-nao-e-um-id" })).toMatchObject({ status: 400, corpo: { codigo: "projeto_invalido" } })
    expect(await projetoVisto({ "X-Projeto": "33333333-3333-4333-8333-333333333333" })).toMatchObject({ status: 404, corpo: { codigo: "projeto_nao_encontrado" } })
    expect(await projetoVisto({ "X-Projeto": C })).toMatchObject({ status: 409, corpo: { codigo: "projeto_arquivado" } })
  })

  it("escrita que vem de um navegador (tem Origin) sem projeto é recusada; leitura, e escrita sem Origin (scripts), seguem", async () => {
    expect(await projetoVisto({ Origin: "http://localhost:5310" }, "POST")).toMatchObject({ status: 400, corpo: { codigo: "projeto_ausente" } })
    expect((await projetoVisto({ Origin: "http://localhost:5310", "X-Projeto": B }, "POST")).corpo.projeto).toBe(B)
    expect((await projetoVisto({ Origin: "http://localhost:5310" }, "GET")).status).toBe(200)
    expect((await projetoVisto({}, "POST")).corpo.projeto).toBe(ESPACO_PADRAO)
  })

  it("as rotas de configuração valem para o app inteiro: não pedem projeto e ignoram o cabeçalho", async () => {
    const r = await pedir("/config/__projeto", { method: "POST", headers: { Origin: "http://localhost:5310", "X-Projeto": C } })
    expect(r.status).toBe(200)
    expect(await json(r)).toEqual({ global: true })
  })

  it("tarefa enfileirada dentro de um projeto pertence a ele, e o job roda dentro dele", async () => {
    const { enfileirar } = await import("./queue")
    const { rodarNoProjeto, projetoAtual } = await import("./projeto-atual")
    const tarefa = await rodarNoProjeto(B, () => enfileirar("qualquer"))
    expect(tarefa.espacoId).toBe(B)
    // fora de qualquer projeto, ninguém enfileira sem dizer de quem é a tarefa
    await expect(enfileirar("sem-dono")).rejects.toThrow(/precisa de um projeto/)
    expect((await enfileirar("com-dono", {}, { espacoId: C })).espacoId).toBe(C)
    // o operário abre o projeto da tarefa
    const { reivindicar } = await import("./queue")
    expect(await rodarNoProjeto(B, () => projetoAtual())).toBe(B)
    expect((await reivindicar())?.espacoId).toBeTruthy()
  })
})
