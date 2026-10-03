/**
 * Teste de integração da Criação: API e banco de verdade, ligando a Pesquisa (de que ela depende) e a Criação.
 * Como rodar: veja testes/ajuda-integracao.ts.
 */
import { beforeAll, beforeEach, describe, expect, it } from "vitest"
import { bancoLigado, exigirBancoDeTeste, iniciarApp, limparTabelas } from "../../testes/ajuda-integracao"

exigirBancoDeTeste()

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
