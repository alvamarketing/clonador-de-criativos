/**
 * API de projetos: listar, criar, renomear, arquivar e desarquivar. API e banco de verdade.
 * Como rodar: veja testes/ajuda-integracao.ts.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest"
import { bancoLigado, exigirBancoDeTeste, iniciarApp, limparTabelas } from "./testes/ajuda-integracao"

exigirBancoDeTeste()

interface ProjetoTela {
  id: string
  nome: string
  arquivado: boolean
  principal: boolean
  gastoUsd: number
}

describe.skipIf(!bancoLigado)("Projetos: a API de gerenciar projetos", () => {
  let pedir: Awaited<ReturnType<typeof iniciarApp>>["pedir"]
  let db: Awaited<ReturnType<typeof iniciarApp>>["db"]
  let sql: typeof import("drizzle-orm").sql
  let ESPACO_PADRAO: string

  const json = async <T = unknown>(r: Response) => (await r.json()) as T
  // Escritas vêm do navegador (com Origin) e as rotas de projetos não pedem o cabeçalho X-Projeto.
  const escrever = (metodo: string, caminho: string, corpo: unknown) =>
    pedir(caminho, { method: metodo, body: JSON.stringify(corpo), headers: { Origin: "http://localhost:5310" } })
  const lista = async () => json<ProjetoTela[]>(await pedir("/projetos"))

  const limpar = async () => {
    await limparTabelas(["tarefas", "custos"])
    await db.execute(sql`delete from espacos where id <> ${ESPACO_PADRAO}`)
    await db.execute(sql`update espacos set arquivado_em = null`)
  }

  beforeAll(async () => {
    ;({ pedir, db } = await iniciarApp(["pesquisa"]))
    ;({ sql } = await import("drizzle-orm"))
    ;({ ESPACO_PADRAO } = await import("./db"))
  })
  beforeEach(limpar)
  afterAll(limpar)

  it("lista o primeiro projeto como principal, e a configuração não pede projeto", async () => {
    const projetos = await lista()
    expect(projetos).toHaveLength(1)
    expect(projetos[0]).toMatchObject({ id: ESPACO_PADRAO, principal: true, arquivado: false, gastoUsd: 0 })
  })

  it("cria um projeto, recusa nome vazio e nome repetido (sem ligar para maiúsculas) entre os ativos", async () => {
    const criado = await escrever("POST", "/projetos", { nome: "  Harmonização facial  " })
    expect(criado.status).toBe(201)
    expect(await json<ProjetoTela>(criado)).toMatchObject({ nome: "Harmonização facial", principal: false, arquivado: false })
    expect((await escrever("POST", "/projetos", { nome: "   " })).status).toBe(400)
    expect((await escrever("POST", "/projetos", { nome: "x".repeat(61) })).status).toBe(400)
    expect((await escrever("POST", "/projetos", { nome: "HARMONIZAÇÃO FACIAL" })).status).toBe(409)
    expect((await lista()).map((p) => p.nome)).toEqual(["Meu primeiro projeto", "Harmonização facial"])
  })

  it("renomeia, e não deixa renomear para o nome de outro ativo", async () => {
    const b = await json<ProjetoTela>(await escrever("POST", "/projetos", { nome: "B" }))
    const renomeado = await escrever("PATCH", `/projetos/${b.id}`, { nome: "Projeto B" })
    expect(renomeado.status).toBe(200)
    expect((await json<ProjetoTela>(renomeado)).nome).toBe("Projeto B")
    expect((await escrever("PATCH", `/projetos/${b.id}`, { nome: "Meu primeiro projeto" })).status).toBe(409)
    expect((await escrever("PATCH", `/projetos/${b.id}`, {})).status).toBe(400)
    expect((await escrever("PATCH", "/projetos/33333333-3333-4333-8333-333333333333", { nome: "x" })).status).toBe(404)
  })

  it("arquiva e desarquiva; o último ativo não arquiva; projeto arquivado recusa pedidos", async () => {
    // sozinho, o primeiro projeto não arquiva
    expect((await escrever("PATCH", `/projetos/${ESPACO_PADRAO}`, { arquivado: true })).status).toBe(409)

    const b = await json<ProjetoTela>(await escrever("POST", "/projetos", { nome: "B" }))
    const arquivado = await escrever("PATCH", `/projetos/${ESPACO_PADRAO}`, { arquivado: true })
    expect(arquivado.status).toBe(200)
    expect((await json<ProjetoTela>(arquivado)).arquivado).toBe(true)
    // agora o B é o único ativo
    expect((await escrever("PATCH", `/projetos/${b.id}`, { arquivado: true })).status).toBe(409)
    // o projeto arquivado não aceita trabalho, mas continua na lista e pode voltar
    const recusado = await pedir("/pedidos", { headers: { "X-Projeto": ESPACO_PADRAO } })
    expect(recusado.status).toBe(409)
    expect((await json<{ codigo: string }>(recusado)).codigo).toBe("projeto_arquivado")
    expect((await lista()).map((p) => [p.nome, p.arquivado])).toEqual([["Meu primeiro projeto", true], ["B", false]])
    const volta = await escrever("PATCH", `/projetos/${ESPACO_PADRAO}`, { arquivado: false })
    expect((await json<ProjetoTela>(volta)).arquivado).toBe(false)
  })

  it("não desarquiva um projeto cujo nome outro projeto ativo já usa", async () => {
    const b = await json<ProjetoTela>(await escrever("POST", "/projetos", { nome: "B" }))
    await escrever("PATCH", `/projetos/${b.id}`, { arquivado: true })
    await escrever("POST", "/projetos", { nome: "B" })
    expect((await escrever("PATCH", `/projetos/${b.id}`, { arquivado: false })).status).toBe(409)
  })

  it("mostra quanto cada projeto já gastou", async () => {
    const b = await json<ProjetoTela>(await escrever("POST", "/projetos", { nome: "B" }))
    await db.execute(sql`insert into custos (espaco_id, provedor, operacao, usd) values (${b.id}, 'apify', 'x', 1.25), (${b.id}, 'jev', 'y', 0.25), (${ESPACO_PADRAO}, 'apify', 'z', 3)`)
    const projetos = await lista()
    expect(projetos.find((p) => p.id === b.id)?.gastoUsd).toBeCloseTo(1.5, 6)
    expect(projetos.find((p) => p.id === ESPACO_PADRAO)?.gastoUsd).toBeCloseTo(3, 6)
  })
})
