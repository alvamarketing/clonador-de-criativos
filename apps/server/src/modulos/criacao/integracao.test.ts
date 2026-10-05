/**
 * Teste de integração da Criação: API e banco de verdade, ligando a Pesquisa (de que ela depende) e a Criação.
 * Como rodar: veja testes/ajuda-integracao.ts.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import { bancoLigado, exigirBancoDeTeste, iniciarApp, limparTabelas, noProjeto, rodarTarefa } from "../../testes/ajuda-integracao"

exigirBancoDeTeste()

// O OpenRouter é de mentira: nenhum teste chama o serviço de verdade nem gasta crédito.
const openrouter = vi.hoisted(() => ({ gerarJson: vi.fn(), gerarImagem: vi.fn() }))
vi.mock("../../providers/openrouter", async (original) => ({
  ...(await original<typeof import("../../providers/openrouter")>()),
  gerarJson: openrouter.gerarJson,
  gerarImagem: openrouter.gerarImagem,
}))

describe.skipIf(!bancoLigado)("Criação: marcas e criativos, de ponta a ponta", () => {
  let pedir: Awaited<ReturnType<typeof iniciarApp>>["pedir"]
  let db: Awaited<ReturnType<typeof iniciarApp>>["db"]
  let schema: typeof import("../../db/schema") & typeof import("../pesquisa/schema") & typeof import("./schema")
  let eq: typeof import("drizzle-orm").eq

  beforeAll(async () => {
    ;({ pedir, db } = await iniciarApp(["pesquisa", "criacao"]))
    schema = { ...(await import("../../db/schema")), ...(await import("../pesquisa/schema")), ...(await import("./schema")) }
    ;({ eq } = await import("drizzle-orm"))
  })

  beforeEach(async () => {
    await limparTabelas(["publicacoes", "perfis", "tarefas", "marcas", "materiais", "clones", "clone_imagens"])
  })

  it("a lista de criativos responde mesmo vazia", async () => {
    expect(await (await pedir("/clones")).json()).toEqual([])
  })

  it("a lista de marcas traz até 3 imagens para a vitrine, logo primeiro e sem o tipo 'outro'", async () => {
    const [marca] = await db.insert(schema.marcas).values({ espacoId: "00000000-0000-0000-0000-000000000001", nome: "Marca de teste" }).returning()
    const material = (tipo: "logo" | "foto" | "produto" | "outro", nome: string) => ({
      espacoId: "00000000-0000-0000-0000-000000000001", marcaId: marca!.id, nome, tipo, caminho: `marcas/${nome}`, mime: "image/png", bytes: 10,
    })
    await db.insert(schema.materiais).values([material("foto", "f1.png"), material("outro", "o1.png"), material("foto", "f2.png"), material("produto", "p1.png"), material("logo", "l1.png")])
    const lista = (await (await pedir("/marcas")).json()) as { galeria: { tipo: string }[]; materiais: number }[]
    expect(lista[0]!.materiais).toBe(5)
    expect(lista[0]!.galeria.map((g) => g.tipo)).toEqual(["logo", "foto", "foto"])
  })

  it("apagar criativo remove o pedido, as imagens do banco e do disco, mas recusa enquanto gera", async () => {
    const ESPACO = "00000000-0000-0000-0000-000000000001"
    const { mkdir, writeFile, access } = await import("node:fs/promises")
    const [marca] = await db.insert(schema.marcas).values({ espacoId: ESPACO, nome: "Marca" }).returning()
    const [perfil] = await db.insert(schema.perfis).values({ espacoId: ESPACO, plataforma: "instagram", usuario: "u", nome: "U" }).returning()
    const [pub] = await db.insert(schema.publicacoes).values({ espacoId: ESPACO, perfilId: perfil!.id, externoId: "X1", formato: "imagem" }).returning()
    const novo = async (status: "rascunho" | "gerando") =>
      (await db.insert(schema.clones).values({ espacoId: ESPACO, publicacaoId: pub!.id, marcaId: marca!.id, status }).returning())[0]!

    const rascunho = await novo("rascunho")
    await db.insert(schema.cloneImagens).values({ espacoId: ESPACO, cloneId: rascunho.id, lamina: 1, status: "pronta", caminho: `clones/${rascunho.id}/01.png` })
    await mkdir(`${process.env.STORAGE_DIR}/clones/${rascunho.id}`, { recursive: true })
    await writeFile(`${process.env.STORAGE_DIR}/clones/${rascunho.id}/01.png`, "x")
    await db.insert(schema.tarefas).values({ espacoId: ESPACO, tipo: "gerar_imagem", carga: { cloneId: rascunho.id, lamina: 1 } })

    const gerando = await novo("gerando")
    expect((await pedir(`/clones/${gerando.id}`, { method: "DELETE" })).status).toBe(409)
    expect(await db.select().from(schema.clones).where(eq(schema.clones.id, gerando.id))).toHaveLength(1)

    expect((await pedir(`/clones/${rascunho.id}`, { method: "DELETE" })).status).toBe(200)
    expect(await db.select().from(schema.clones).where(eq(schema.clones.id, rascunho.id))).toHaveLength(0)
    expect(await db.select().from(schema.cloneImagens).where(eq(schema.cloneImagens.cloneId, rascunho.id))).toHaveLength(0)
    expect(await db.select().from(schema.tarefas).where(eq(schema.tarefas.tipo, "gerar_imagem"))).toHaveLength(0)
    await expect(access(`${process.env.STORAGE_DIR}/clones/${rascunho.id}/01.png`)).rejects.toThrow()
    expect((await pedir(`/clones/${rascunho.id}`, { method: "DELETE" })).status).toBe(404)
  })
})

const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa02"
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb02"
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4])

describe.skipIf(!bancoLigado)("Criação: cada projeto tem as suas marcas e os seus criativos", () => {
  let como: (projeto: string) => (caminho: string, init?: RequestInit) => Response | Promise<Response>
  let db: Awaited<ReturnType<typeof iniciarApp>>["db"]
  let schema: typeof import("../../db/schema") & typeof import("../pesquisa/schema") & typeof import("./schema")
  let eq: typeof import("drizzle-orm").eq
  let inArray: typeof import("drizzle-orm").inArray
  let servico: typeof import("../../servicos").servico
  let gerarImagemDoClone: typeof import("./jobs/gerar-imagem").gerarImagemDoClone
  let doA: ReturnType<typeof como>
  let doB: ReturnType<typeof como>

  const json = async <T = Record<string, unknown>>(r: Response) => (await r.json()) as T
  const corpo = (dados: unknown) => ({ body: JSON.stringify(dados) })
  const TABELAS = ["etiquetas", "clone_imagens", "clones", "materiais", "marcas", "publicacoes", "perfis", "tarefas", "custos"]
  const limpar = async () => {
    await limparTabelas(TABELAS)
    await db.delete(schema.espacos).where(inArray(schema.espacos.id, [A, B]))
  }

  /** Uma publicação já lida (imagem única) no projeto dado, pronta para virar clone. */
  const publicacao = async (espacoId: string) => {
    const [perfil] = await db.insert(schema.perfis).values({ espacoId, plataforma: "instagram", usuario: `u_${espacoId.slice(0, 2)}`, nome: "U" }).returning()
    const [pub] = await db
      .insert(schema.publicacoes)
      .values({
        espacoId,
        perfilId: perfil!.id,
        externoId: "P1",
        formato: "imagem",
        capaCaminho: "capas/p1.png",
        statusLeitura: "lida",
        leitura: { idioma: "pt", resumo: "resumo", anatomia: [] },
      })
      .returning()
    return pub!
  }

  beforeAll(async () => {
    const app = await iniciarApp(["pesquisa", "criacao"])
    db = app.db
    schema = { ...(await import("../../db/schema")), ...(await import("../pesquisa/schema")), ...(await import("./schema")) }
    ;({ eq, inArray } = await import("drizzle-orm"))
    ;({ servico } = await import("../../servicos"))
    ;({ gerarImagemDoClone } = await import("./jobs/gerar-imagem"))
    await (await import("../../segredos")).guardarSegredo("openrouter", "chave-de-teste-123")
    como = (projeto) => (caminho, init = {}) =>
      app.app.request(`/api${caminho}`, {
        ...init,
        headers: { Host: "localhost", "X-Projeto": projeto, ...(typeof init.body === "string" ? { "Content-Type": "application/json" } : {}), ...init.headers },
      })
    doA = como(A)
    doB = como(B)
  })

  beforeEach(async () => {
    await limpar()
    await db.insert(schema.espacos).values([{ id: A, nome: "Projeto A" }, { id: B, nome: "Projeto B" }])
    openrouter.gerarJson.mockReset().mockRejectedValue(new Error("sem plano de mentira"))
    openrouter.gerarImagem.mockReset().mockResolvedValue({ bytes: PNG, mime: "image/png", tokensEntrada: 10, usd: 0.04 })
  })

  // Os outros arquivos de teste esperam um projeto só (o primeiro).
  afterAll(limpar)

  it("marca e material: o outro projeto não lê, não edita, não apaga e não anexa, e o arquivo continua no disco", async () => {
    const { access } = await import("node:fs/promises")
    const marca = await json<{ id: string }>(await doA("/marcas", { method: "POST", ...corpo({ nome: "Torra Norte" }) }))
    const anexo = new FormData()
    anexo.set("arquivo", new File([PNG], "logo.png", { type: "image/png" }))
    anexo.set("tipo", "logo")
    const material = await json<{ id: string; caminho: string }>(await doA(`/marcas/${marca.id}/materiais`, { method: "POST", body: anexo }))
    expect(material.id).toBeTruthy()
    const [linha] = await db.select().from(schema.materiais).where(eq(schema.materiais.id, material.id))
    expect(linha!.espacoId).toBe(A)

    const naoEncontrada = { erro: "marca não encontrada" }
    const recusas = [
      await doB(`/marcas/${marca.id}`),
      await doB(`/marcas/${marca.id}`, { method: "PUT", ...corpo({ nome: "Invadida" }) }),
      await doB(`/marcas/${marca.id}`, { method: "DELETE" }),
      await doB(`/marcas/${marca.id}/materiais`, { method: "POST", body: anexo }),
    ]
    for (const r of recusas) {
      expect(r.status).toBe(404)
      expect(await json(r)).toEqual(naoEncontrada)
    }
    const apagarDeFora = await doB(`/materiais/${material.id}`, { method: "DELETE" })
    expect(apagarDeFora.status).toBe(404)
    expect(await json(apagarDeFora)).toEqual({ erro: "material não encontrado" })
    await expect(access(`${process.env.STORAGE_DIR}/${material.caminho}`)).resolves.toBeUndefined()

    // O A continua com tudo; o B não vê nada e pode usar o mesmo nome.
    expect((await json<{ materiais: unknown[] }>(await doA(`/marcas/${marca.id}`))).materiais).toHaveLength(1)
    expect(await json<unknown[]>(await doB("/marcas"))).toEqual([])
    expect((await doB("/marcas", { method: "POST", ...corpo({ nome: "Torra Norte" }) })).status).toBe(201)
    // A rota de arquivo é a exceção declarada: o <img> não manda o cabeçalho do projeto.
    expect((await doB(`/materiais/${material.id}/arquivo`)).status).toBe(200)

    expect((await doA(`/materiais/${material.id}`, { method: "DELETE" })).status).toBe(200)
    await expect(access(`${process.env.STORAGE_DIR}/${material.caminho}`)).rejects.toThrow()
    expect((await doA(`/materiais/${material.id}`, { method: "DELETE" })).status).toBe(404)
  })

  it("os serviços que a Pesquisa usa só enxergam as marcas do projeto de quem chama", async () => {
    const [marcaA] = await db.insert(schema.marcas).values({ espacoId: A, nome: "Marca do A" }).returning()
    const [marcaB] = await db.insert(schema.marcas).values({ espacoId: B, nome: "Marca do B" }).returning()
    const existe = servico("marcas.existe")!
    const nomes = servico("marcas.nomes")!
    expect(await noProjeto(() => existe(marcaA!.id), A)).toBe(true)
    expect(await noProjeto(() => existe(marcaA!.id), B)).toBe(false)
    expect(await noProjeto(() => existe(marcaB!.id), B)).toBe(true)
    expect(await noProjeto(() => nomes([marcaA!.id, marcaB!.id]), B)).toEqual({ [marcaB!.id]: "Marca do B" })
    expect(await noProjeto(() => nomes([marcaA!.id, marcaB!.id]), A)).toEqual({ [marcaA!.id]: "Marca do A" })
  })

  it("o clone só nasce da junção de uma publicação e uma marca do mesmo projeto, e nasce nele", async () => {
    const [marcaA] = await db.insert(schema.marcas).values({ espacoId: A, nome: "Marca do A" }).returning()
    const [marcaB] = await db.insert(schema.marcas).values({ espacoId: B, nome: "Marca do B" }).returning()
    const pubB = await publicacao(B)
    const naoEncontrado = { erro: "Referência ou marca não encontrada." }

    for (const dados of [{ publicacaoId: pubB.id, marcaId: marcaA!.id }, { publicacaoId: pubB.id, marcaId: marcaB!.id }]) {
      const r = await doA("/clones", { method: "POST", ...corpo(dados) })
      expect(r.status).toBe(404)
      expect(await json(r)).toEqual(naoEncontrado)
    }
    expect((await doB("/clones", { method: "POST", ...corpo({ publicacaoId: pubB.id, marcaId: marcaA!.id }) })).status).toBe(404)
    expect(await db.select().from(schema.clones)).toHaveLength(0)

    const criado = await doB("/clones", { method: "POST", ...corpo({ publicacaoId: pubB.id, marcaId: marcaB!.id }) })
    expect(criado.status).toBe(201)
    const clone = await json<{ id: string; marca: { nome: string } }>(criado)
    expect(clone.marca.nome).toBe("Marca do B")
    expect((await db.select().from(schema.clones).where(eq(schema.clones.id, clone.id)))[0]!.espacoId).toBe(B)
    // O plano de textos falhou (de mentira) e o clone nasceu com os textos originais; nada aparece no A.
    expect(await json<unknown[]>(await doA("/clones"))).toEqual([])
    expect(await json<unknown[]>(await doB("/clones"))).toHaveLength(1)
  })

  it("toda rota do criativo, chamada pelo outro projeto, responde 'não encontrado' e não muda nada", async () => {
    const [marca] = await db.insert(schema.marcas).values({ espacoId: B, nome: "Marca do B" }).returning()
    const pub = await publicacao(B)
    const [clone] = await db.insert(schema.clones).values({ espacoId: B, publicacaoId: pub.id, marcaId: marca!.id }).returning()
    await db.insert(schema.cloneImagens).values({ espacoId: B, cloneId: clone!.id, lamina: 1, status: "pronta", caminho: "clones/x/01.png" })
    const antes = JSON.stringify(await db.select().from(schema.clones))
    const imagensAntes = JSON.stringify(await db.select().from(schema.cloneImagens))

    const chamadas: [string, string, unknown?][] = [
      ["GET", `/clones/${clone!.id}`],
      ["PUT", `/clones/${clone!.id}`, { qualidade: "pro" }],
      ["POST", `/clones/${clone!.id}/sugerir`],
      ["GET", `/clones/${clone!.id}/estimativa`],
      ["POST", `/clones/${clone!.id}/gerar`, { autorizoAte: 100 }],
      ["POST", `/clones/${clone!.id}/imagens/1/aprovar`],
      ["POST", `/clones/${clone!.id}/imagens/1/regerar`],
      ["DELETE", `/clones/${clone!.id}`],
    ]
    for (const [metodo, caminho, dados] of chamadas) {
      const r = await doA(caminho, { method: metodo, ...(dados ? corpo(dados) : {}) })
      expect(r.status, `${metodo} ${caminho}`).toBe(404)
      const { erro } = await json<{ erro: string }>(r)
      expect(["clone não encontrado", "imagem não encontrada", "criativo não encontrado"], `${metodo} ${caminho}: ${erro}`).toContain(erro)
    }
    expect(JSON.stringify(await db.select().from(schema.clones))).toBe(antes)
    expect(JSON.stringify(await db.select().from(schema.cloneImagens))).toBe(imagensAntes)
    expect(await db.select().from(schema.tarefas)).toHaveLength(0)
    expect(await db.select().from(schema.custos)).toHaveLength(0)
  })

  it("gerar: imagens e tarefa nascem no projeto do clone, e o job grava o custo nele (e só roda no projeto da tarefa)", async () => {
    const [marca] = await db.insert(schema.marcas).values({ espacoId: B, nome: "Marca do B" }).returning()
    const pub = await publicacao(B)
    const clone = await json<{ id: string }>(await doB("/clones", { method: "POST", ...corpo({ publicacaoId: pub.id, marcaId: marca!.id }) }))

    const gerar = await doB(`/clones/${clone.id}/gerar`, { method: "POST", ...corpo({ autorizoAte: 100 }) })
    expect(gerar.status).toBe(202)
    const imagens = await db.select().from(schema.cloneImagens).where(eq(schema.cloneImagens.cloneId, clone.id))
    expect(imagens.map((i) => i.espacoId)).toEqual([B])
    const [tarefa] = await db.select().from(schema.tarefas).where(eq(schema.tarefas.tipo, "gerar_imagem"))
    expect(tarefa!.espacoId).toBe(B)

    // Rodando no projeto errado, o job não acha o clone e não gasta nada.
    await expect(rodarTarefa({ ...tarefa!, espacoId: A }, gerarImagemDoClone)).rejects.toThrow("clone ou imagem não encontrados")
    expect(openrouter.gerarImagem).not.toHaveBeenCalled()

    await rodarTarefa(tarefa!, gerarImagemDoClone)
    expect(openrouter.gerarImagem).toHaveBeenCalledTimes(1)
    const custos = await db.select().from(schema.custos).where(eq(schema.custos.operacao, "gerar_imagem"))
    expect(custos.map((c) => c.espacoId)).toEqual([B])
    expect((await db.select().from(schema.clones).where(eq(schema.clones.id, clone.id)))[0]!.status).toBe("pronto")

    // Regerar enfileira a nova tarefa no mesmo projeto (a primeira ainda consta, pois o teste rodou o job sem passar pela fila).
    expect((await doB(`/clones/${clone.id}/imagens/1/regerar`, { method: "POST" })).status).toBe(202)
    const tarefas = await db.select().from(schema.tarefas).where(eq(schema.tarefas.tipo, "gerar_imagem"))
    expect(tarefas).toHaveLength(2)
    expect(tarefas.every((t) => t.espacoId === B)).toBe(true)
  })

  describe("etiquetas nos criativos", () => {
    interface ItemDaLista {
      id: string
      etiquetas: { id: string; nome: string; tipo: string | null; favorita: boolean }[]
      etiquetasMais: number
    }
    let seq = 0
    /** Um criativo cuja referência é uma publicação de uma conta com a etiqueta dada (ou sem etiqueta). */
    const criativo = async (espacoId: string, marcaId: string, etiquetaId: string | null) => {
      const [perfil] = await db.insert(schema.perfis).values({ espacoId, plataforma: "meta_ads", usuario: `conta${++seq}`, nome: `Conta ${seq}`, etiquetaId }).returning()
      const [pub] = await db.insert(schema.publicacoes).values({ espacoId, perfilId: perfil!.id, externoId: `p${seq}`, formato: "imagem" }).returning()
      const [clone] = await db.insert(schema.clones).values({ espacoId, publicacaoId: pub!.id, marcaId }).returning()
      return { clone: clone!, pub: pub!, perfil: perfil! }
    }
    const etiqueta = async (espacoId: string, nome: string, extras: Partial<typeof schema.etiquetas.$inferInsert> = {}) =>
      (await db.insert(schema.etiquetas).values({ espacoId, nome, ...extras }).returning())[0]!

    it("a lista de criativos filtra pela etiqueta da conta da referência e traz os selos, sem vazar o campo auxiliar", async () => {
      const [marca] = await db.insert(schema.marcas).values({ espacoId: A, nome: "Marca do A" }).returning()
      const pedro = await etiqueta(A, "Pedro Sobral", { tipo: "pessoa" })
      const alfa = await etiqueta(A, "Escola Alfa")
      const oculta = await etiqueta(A, "Escondida", { oculta: true })
      const c1 = await criativo(A, marca!.id, pedro.id)
      const c2 = await criativo(A, marca!.id, alfa.id)
      const c3 = await criativo(A, marca!.id, null)
      const c4 = await criativo(A, marca!.id, oculta.id)

      const todos = await json<(ItemDaLista & Record<string, unknown>)[]>(await doA("/clones"))
      expect(todos.map((c) => c.id).sort()).toEqual([c1.clone.id, c2.clone.id, c3.clone.id, c4.clone.id].sort())
      const por = (id: string) => todos.find((c) => c.id === id)!
      expect(por(c1.clone.id)).toMatchObject({ etiquetas: [{ id: pedro.id, nome: "Pedro Sobral", tipo: "pessoa" }], etiquetasMais: 0 })
      expect(por(c2.clone.id).etiquetas.map((e) => e.nome)).toEqual(["Escola Alfa"])
      // sem etiqueta, ou só com etiqueta oculta: sem selos, mas os campos existem
      expect(por(c3.clone.id)).toMatchObject({ etiquetas: [], etiquetasMais: 0 })
      expect(por(c4.clone.id)).toMatchObject({ etiquetas: [], etiquetasMais: 0 })
      // o id da etiqueta serve só para achar os selos e não faz parte da resposta
      expect(todos.every((c) => !("etiquetaId" in c))).toBe(true)

      const dePedro = await json<ItemDaLista[]>(await doA(`/clones?etiqueta=${pedro.id}`))
      expect(dePedro.map((c) => c.id)).toEqual([c1.clone.id])
      // filtrar por etiqueta oculta funciona (os vínculos ficam), e se combina com o filtro por publicação
      expect((await json<ItemDaLista[]>(await doA(`/clones?etiqueta=${oculta.id}`))).map((c) => c.id)).toEqual([c4.clone.id])
      expect((await json<ItemDaLista[]>(await doA(`/clones?etiqueta=${pedro.id}&publicacaoId=${c2.pub.id}`)))).toEqual([])
      expect((await json<ItemDaLista[]>(await doA(`/clones?etiqueta=${pedro.id}&publicacaoId=${c1.pub.id}`))).map((c) => c.id)).toEqual([c1.clone.id])
      expect(await json<ItemDaLista[]>(await doA(`/clones?etiqueta=${B}`))).toEqual([])
      expect((await doA("/clones?etiqueta=abc")).status).toBe(400)
    })

    it("o selo de cada criativo traz `favorita`, e a estrela marcada na Pesquisa aparece na lista de criativos", async () => {
      const [marca] = await db.insert(schema.marcas).values({ espacoId: A, nome: "Marca do A" }).returning()
      const pedro = await etiqueta(A, "Pedro Sobral", { favorita: true })
      const alfa = await etiqueta(A, "Escola Alfa")
      const c1 = await criativo(A, marca!.id, pedro.id)
      const c2 = await criativo(A, marca!.id, alfa.id)

      const por = async () => {
        const todos = await json<ItemDaLista[]>(await doA("/clones"))
        return (id: string) => todos.find((c) => c.id === id)!.etiquetas
      }
      let selos = await por()
      expect(selos(c1.clone.id)).toEqual([{ id: pedro.id, nome: "Pedro Sobral", tipo: null, favorita: true }])
      expect(selos(c2.clone.id)).toEqual([{ id: alfa.id, nome: "Escola Alfa", tipo: null, favorita: false }])

      expect((await doA(`/etiquetas/${alfa.id}`, { method: "PATCH", ...corpo({ favorita: true }) })).status).toBe(200)
      selos = await por()
      expect(selos(c2.clone.id).map((e) => e.favorita)).toEqual([true])
      // o filtro por etiqueta continua o mesmo
      expect((await json<ItemDaLista[]>(await doA(`/clones?etiqueta=${alfa.id}`))).map((c) => c.id)).toEqual([c2.clone.id])
    })

    it("o projeto B não vê os criativos nem as etiquetas do A, nem filtrando pelo id da etiqueta do A", async () => {
      const [marca] = await db.insert(schema.marcas).values({ espacoId: A, nome: "Marca do A" }).returning()
      const pedro = await etiqueta(A, "Pedro Sobral")
      await criativo(A, marca!.id, pedro.id)
      expect(await json<ItemDaLista[]>(await doB("/clones"))).toEqual([])
      expect(await json<ItemDaLista[]>(await doB(`/clones?etiqueta=${pedro.id}`))).toEqual([])
      expect((await doB(`/etiquetas/${pedro.id}`)).status).toBe(404)
    })

    it("o serviço conta os criativos de cada etiqueta no projeto de quem chama, e as etiquetas mostram esse número", async () => {
      const [marcaA] = await db.insert(schema.marcas).values({ espacoId: A, nome: "Marca do A" }).returning()
      const [marcaB] = await db.insert(schema.marcas).values({ espacoId: B, nome: "Marca do B" }).returning()
      const pedro = await etiqueta(A, "Pedro Sobral")
      const alfa = await etiqueta(A, "Escola Alfa")
      const doPedroNoB = await etiqueta(B, "Pedro Sobral")
      await criativo(A, marcaA!.id, pedro.id)
      await criativo(A, marcaA!.id, pedro.id)
      await criativo(A, marcaA!.id, alfa.id)
      await criativo(A, marcaA!.id, null)
      await criativo(B, marcaB!.id, doPedroNoB.id)

      const criativosPorEtiqueta = servico("etiquetas.criativosPorEtiqueta")!
      expect(await noProjeto(() => criativosPorEtiqueta(), A)).toEqual({ [pedro.id]: 2, [alfa.id]: 1 })
      expect(await noProjeto(() => criativosPorEtiqueta(), B)).toEqual({ [doPedroNoB.id]: 1 })

      const lista = await json<{ id: string; contagens: { criativos: number } }[]>(await doA("/etiquetas"))
      expect(lista.find((e) => e.id === pedro.id)!.contagens.criativos).toBe(2)
      expect(lista.find((e) => e.id === alfa.id)!.contagens.criativos).toBe(1)
      // a etiqueta mais cheia vem primeiro
      expect(lista[0]!.id).toBe(pedro.id)
      expect((await json<{ contagens: { criativos: number } }>(await doA(`/etiquetas/${pedro.id}`))).contagens.criativos).toBe(2)
      expect((await json<{ contagens: { criativos: number } }>(await doB(`/etiquetas/${doPedroNoB.id}`))).contagens.criativos).toBe(1)
    })
  })
})
