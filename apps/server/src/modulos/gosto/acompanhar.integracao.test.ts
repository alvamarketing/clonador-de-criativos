/**
 * "Acompanhar" do Meu gosto, de ponta a ponta: API e banco de verdade, com a exportação INVENTADA (fixture.ts). Acompanhar manda a conta para
 * Redes sociais e Pessoas e negócios (um acompanhado e um perfil do Instagram, como a Pesquisa faz), sem coleta e sem gasto. O que se prova:
 * o que nasce, a etiqueta (favorita, ligada, junta com a de mesmo nome), a idempotência, o perfil que já existia, o isolamento entre projetos
 * em toda junção e o limite de 500 por chamada. Nada aqui chama o Apify, o Jev nem o OpenRouter.
 * Como rodar: veja testes/ajuda-integracao.ts.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import { bancoLigado, exigirBancoDeTeste, iniciarApp, limparTabelas, noProjeto } from "../../testes/ajuda-integracao"
import { ESPERADO, zipDaExportacao, zipGrande } from "./fixture"

exigirBancoDeTeste()

for (const nome of ["OPENROUTER_API_KEY", "TYPESAFE_API_KEY", "JEV_API_KEY", "APIFY_TOKEN", "IZI_API_KEY"]) delete process.env[nome]

// Se acompanhar tentasse coletar, estas chamadas seriam vistas: o teste confere que ninguém as fez.
const mocks = vi.hoisted(() => ({
  chamar: vi.fn(),
  esperarColeta: vi.fn(),
  baixarItens: vi.fn(),
  chamarJev: vi.fn(),
  /** Roda uma vez, logo depois de "acompanhar" ler os perfis da Pesquisa: é o instante em que outra chamada pode chegar antes da gravação. */
  depoisDeLer: null as (() => Promise<void>) | null,
}))
vi.mock("../../providers/apify", () => ({ chamar: mocks.chamar, esperarColeta: mocks.esperarColeta, baixarItens: mocks.baixarItens }))
vi.mock("../../providers/jev", async (original) => ({ ...(await original<typeof import("../../providers/jev")>()), chamarJev: mocks.chamarJev }))
vi.mock("./dados", async (original) => {
  const dados = await original<typeof import("./dados")>()
  return {
    ...dados,
    perfisDoInstagram: async (...args: Parameters<typeof dados.perfisDoInstagram>) => {
      const lidos = await dados.perfisDoInstagram(...args)
      const aoLer = mocks.depoisDeLer
      mocks.depoisDeLer = null
      if (aoLer) await aoLer()
      return lidos
    },
  }
})

const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaa0903"
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbb0903"
const TABELAS = ["gosto_itens", "gosto_contas", "gosto_arquivos", "etiquetas", "perfis", "acompanhados", "tarefas", "custos"]
const SEM_ID = "cccccccc-cccc-4ccc-8ccc-cccccccc0903"

interface ContaDaLista {
  id: string
  usuario: string
  nome: string | null
  acompanhadoId: string | null
  etiquetaId: string | null
}

describe.skipIf(!bancoLigado)("Meu gosto: acompanhar", () => {
  let app: Awaited<ReturnType<typeof iniciarApp>>["app"]
  let db: Awaited<ReturnType<typeof iniciarApp>>["db"]
  let gosto: typeof import("./schema")
  let pesquisa: typeof import("../pesquisa/schema")
  let nucleo: typeof import("../../db/schema")
  let drizzle: typeof import("drizzle-orm")

  const json = async <T = Record<string, unknown>>(r: Response) => (await r.json()) as T
  const como = (projeto: string) => (caminho: string, init: RequestInit = {}) =>
    app.request(`/api${caminho}`, { ...init, headers: { Host: "localhost", "Content-Type": "application/json", "X-Projeto": projeto, ...init.headers } })
  const comoA = como(A)
  const comoB = como(B)
  const acompanhar = (usado: typeof comoA, corpo: unknown) => usado("/gosto/contas/acompanhar", { method: "POST", body: JSON.stringify(corpo) })
  const resultado = async (r: Response) => {
    expect(r.status, JSON.stringify(await r.clone().json())).toBe(200)
    return json<{ criados: number; jaAcompanhados: number; restantes: number }>(r)
  }

  const importar = async (projeto = A, zip: Buffer = zipDaExportacao()) => {
    const form = new FormData()
    form.set("arquivo", new File([zip], "instagram-teste.zip", { type: "application/zip" }))
    const r = await app.request("/api/gosto/importar", { method: "POST", body: form, headers: { Host: "localhost", "X-Projeto": projeto } })
    expect(r.status, JSON.stringify(await r.clone().json())).toBe(200)
  }
  const contaDe = async (projeto: string, usuario: string) => {
    const [linha] = await db.select().from(gosto.gostoContas).where(drizzle.and(drizzle.eq(gosto.gostoContas.espacoId, projeto), drizzle.eq(gosto.gostoContas.usuario, usuario)))
    return linha!
  }
  const lista = async (usado: typeof comoA = comoA) => (await json<{ contas: ContaDaLista[] }>(await usado("/gosto/contas?limite=1000"))).contas
  const daLista = async (usuario: string, usado: typeof comoA = comoA) => (await lista(usado)).find((c) => c.usuario === usuario)!
  const estado = async (usado: typeof comoA = comoA) => (await json<{ resumo: { acompanhadas: number; interesseSemAcompanhar: number } }>(await usado("/gosto/estado"))).resumo
  const decidir = (usuario: string, decisao: "interesse" | "relacao" | "ignorar" | null, projeto = A) =>
    db.update(gosto.gostoContas).set({ decisao }).where(drizzle.and(drizzle.eq(gosto.gostoContas.usuario, usuario), drizzle.eq(gosto.gostoContas.espacoId, projeto)))
  // Ordenadas aqui, em JavaScript: a ordem do banco depende da língua dele e o teste não deve depender disso.
  const porTexto = <T>(linhas: T[], texto: (linha: T) => string) => [...linhas].sort((a, b) => (texto(a) < texto(b) ? -1 : texto(a) > texto(b) ? 1 : 0))
  const perfisDo = async (projeto: string) => porTexto(await db.select().from(pesquisa.perfis).where(drizzle.eq(pesquisa.perfis.espacoId, projeto)), (p) => p.usuario)
  const acompanhadosDo = async (projeto: string) => porTexto(await db.select().from(pesquisa.acompanhados).where(drizzle.eq(pesquisa.acompanhados.espacoId, projeto)), (a) => a.nome)
  const etiquetasDo = async (projeto: string) => porTexto(await db.select().from(pesquisa.etiquetas).where(drizzle.eq(pesquisa.etiquetas.espacoId, projeto)), (e) => e.nome)
  const idsDe = async (...usuarios: string[]) => Promise.all(usuarios.map(async (u) => (await contaDe(A, u)).id))

  beforeAll(async () => {
    ;({ app, db } = await iniciarApp(["pesquisa", "gosto"]))
    gosto = await import("./schema")
    pesquisa = await import("../pesquisa/schema")
    nucleo = await import("../../db/schema")
    drizzle = await import("drizzle-orm")
    await limparTabelas(TABELAS)
    await db.execute(drizzle.sql`delete from espacos where id in (${A}, ${B})`)
    await db.execute(drizzle.sql`insert into espacos (id, nome) values (${A}, 'Projeto A do acompanhar'), (${B}, 'Projeto B do acompanhar')`)
  })

  afterAll(async () => {
    await limparTabelas(TABELAS)
    await db.execute(drizzle.sql`delete from espacos where id in (${A}, ${B})`)
  })

  beforeEach(async () => {
    await limparTabelas(TABELAS)
    vi.clearAllMocks()
    mocks.depoisDeLer = null
  })

  describe("com a lista de ids", () => {
    it("cria o acompanhado e o perfil de cada conta, com o nome de exibição do Instagram (ou o @ quando ele não veio), sem coleta e sem gasto", async () => {
      await importar()
      const [maria, bia] = await idsDe("maria.exemplo", "bia.prima")
      expect((await contaDe(A, "bia.prima")).nome).toBeNull()

      expect(await resultado(await acompanhar(comoA, { ids: [maria, bia] }))).toEqual({ criados: 2, jaAcompanhados: 0, restantes: 0 })

      const perfis = await perfisDo(A)
      expect(perfis.map((p) => [p.plataforma, p.usuario, p.nome])).toEqual([
        ["instagram", "bia.prima", "bia.prima"],
        ["instagram", "maria.exemplo", "Maria Exemplo | Marketing"],
      ])
      const acompanhados = await acompanhadosDo(A)
      expect(acompanhados.map((a) => a.nome)).toEqual(["Maria Exemplo | Marketing", "bia.prima"])
      // cada perfil está ligado ao acompanhado do mesmo nome, no mesmo projeto
      for (const p of perfis) expect(acompanhados.find((a) => a.id === p.acompanhadoId)?.nome).toBe(p.nome)
      expect(acompanhados.every((a) => a.espacoId === A) && perfis.every((p) => p.espacoId === A)).toBe(true)
      // nada foi coletado, nada foi gasto, e o Apify nem foi tocado
      expect(await db.select().from(pesquisa.perfis).where(drizzle.isNotNull(pesquisa.perfis.coletadoEm))).toEqual([])
      expect(await db.select().from(nucleo.custos)).toEqual([])
      // a única tarefa que nasce é a de dizer se cada etiqueta é pessoa ou negócio (a Pesquisa a cria sempre que nasce uma etiqueta; só lê o nome)
      const tipos = new Set((await db.select().from(nucleo.tarefas)).map((t) => t.tipo))
      expect([...tipos]).toEqual(["classificar_etiquetas"])
      expect(mocks.chamar).not.toHaveBeenCalled()
      expect(mocks.esperarColeta).not.toHaveBeenCalled()
      expect(mocks.baixarItens).not.toHaveBeenCalled()
    })

    it("a etiqueta nasce favorita e visível, ligada ao acompanhado, e a conta passa a mostrar acompanhadoId e etiquetaId na lista", async () => {
      await importar()
      const [maria] = await idsDe("maria.exemplo")
      expect(await daLista("maria.exemplo")).toMatchObject({ acompanhadoId: null, etiquetaId: null })

      await acompanhar(comoA, { ids: [maria] })

      const [acompanhado] = await acompanhadosDo(A)
      const [etiqueta] = await etiquetasDo(A)
      expect(acompanhado!.etiquetaId).toBe(etiqueta!.id)
      expect(etiqueta).toMatchObject({ nome: "Maria Exemplo | Marketing", favorita: true, oculta: false, favoritaManual: false })
      const [perfil] = await perfisDo(A)
      expect(perfil!.etiquetaId).toBe(etiqueta!.id)
      expect(await daLista("maria.exemplo")).toMatchObject({ acompanhadoId: acompanhado!.id, etiquetaId: etiqueta!.id })
      // as outras seis contas continuam sem ligação
      expect((await lista()).filter((c) => c.acompanhadoId !== null).map((c) => c.usuario)).toEqual(["maria.exemplo"])
      // e a etiqueta aparece em Pessoas e negócios
      const etiquetas = await json<{ id: string; nome: string; favorita: boolean }[]>(await comoA("/etiquetas"))
      expect(etiquetas).toEqual([expect.objectContaining({ id: etiqueta!.id, nome: "Maria Exemplo | Marketing", favorita: true })])
    })

    it("o PATCH da decisão devolve a conta já com acompanhadoId e etiquetaId", async () => {
      await importar()
      const [maria, joao] = await idsDe("maria.exemplo", "joao.silva")
      await acompanhar(comoA, { ids: [maria] })
      const acompanhada = await json<ContaDaLista>(await comoA(`/gosto/contas/${maria}`, { method: "PATCH", body: JSON.stringify({ decisao: "interesse" }) }))
      expect(acompanhada.acompanhadoId).toEqual(expect.any(String))
      expect(acompanhada.etiquetaId).toEqual(expect.any(String))
      const solta = await json<ContaDaLista>(await comoA(`/gosto/contas/${joao}`, { method: "PATCH", body: JSON.stringify({ decisao: "interesse" }) }))
      expect(solta).toMatchObject({ acompanhadoId: null, etiquetaId: null })
    })

    it("o nome igual ao de uma etiqueta que já existe (um anunciante, por exemplo) junta as duas, e a etiqueta passa a favorita", async () => {
      await importar()
      await db.update(gosto.gostoContas).set({ nome: "Pedro Sobral" }).where(drizzle.eq(gosto.gostoContas.usuario, "loja.do.bairro"))
      const [existente] = await db.insert(pesquisa.etiquetas).values({ espacoId: A, nome: "Pedro Sobral", nomePrioridade: 2 }).returning()
      await db.insert(pesquisa.etiquetaChaves).values({ espacoId: A, chave: "pedrosobral", etiquetaId: existente!.id })
      expect(existente!.favorita).toBe(false)
      const [loja] = await idsDe("loja.do.bairro")

      expect(await resultado(await acompanhar(comoA, { ids: [loja] }))).toEqual({ criados: 1, jaAcompanhados: 0, restantes: 0 })

      const etiquetas = await etiquetasDo(A)
      expect(etiquetas.map((e) => e.nome)).toEqual(["Pedro Sobral"])
      expect(etiquetas[0]).toMatchObject({ id: existente!.id, favorita: true })
      expect((await acompanhadosDo(A))[0]!.etiquetaId).toBe(existente!.id)
      expect(await daLista("loja.do.bairro")).toMatchObject({ etiquetaId: existente!.id })
    })

    it("é idempotente: chamar de novo não duplica nada e as contas contam como já acompanhadas", async () => {
      await importar()
      const ids = await idsDe("maria.exemplo", "joao.silva", "ana.amiga")
      expect(await resultado(await acompanhar(comoA, { ids }))).toEqual({ criados: 3, jaAcompanhados: 0, restantes: 0 })
      const antes = { perfis: await perfisDo(A), acompanhados: await acompanhadosDo(A), etiquetas: await etiquetasDo(A) }

      expect(await resultado(await acompanhar(comoA, { ids }))).toEqual({ criados: 0, jaAcompanhados: 3, restantes: 0 })
      // uma conta nova junto com duas que já estavam: só a nova nasce
      const [bia] = await idsDe("bia.prima")
      expect(await resultado(await acompanhar(comoA, { ids: [...ids.slice(0, 2), bia!] }))).toEqual({ criados: 1, jaAcompanhados: 2, restantes: 0 })

      // quem já estava continua com o mesmo perfil, o mesmo acompanhado e a mesma etiqueta
      expect((await perfisDo(A)).map((p) => p.id)).toEqual(expect.arrayContaining(antes.perfis.map((p) => p.id)))
      expect((await acompanhadosDo(A)).map((a) => a.id)).toEqual(expect.arrayContaining(antes.acompanhados.map((a) => a.id)))
      expect((await etiquetasDo(A)).map((e) => e.id)).toEqual(expect.arrayContaining(antes.etiquetas.map((e) => e.id)))
      expect(await perfisDo(A)).toHaveLength(4)
      expect(await acompanhadosDo(A)).toHaveLength(4)
      expect(await etiquetasDo(A)).toHaveLength(4)
    })

    it("o mesmo id repetido na lista conta uma vez só", async () => {
      await importar()
      const [maria] = await idsDe("maria.exemplo")
      expect(await resultado(await acompanhar(comoA, { ids: [maria, maria, maria] }))).toEqual({ criados: 1, jaAcompanhados: 0, restantes: 0 })
      expect(await perfisDo(A)).toHaveLength(1)
    })

    it("acompanha conta de qualquer classe, inclusive Relação e Ignorada, quando a pessoa pede pela linha", async () => {
      await importar()
      await decidir("ana.amiga", "relacao")
      await decidir("joao.silva", "ignorar")
      const ids = await idsDe("ana.amiga", "joao.silva")
      expect(await resultado(await acompanhar(comoA, { ids }))).toEqual({ criados: 2, jaAcompanhados: 0, restantes: 0 })
    })

    it("o perfil que já existe em Redes sociais sem acompanhado ganha um acompanhado novo, sem perfil novo", async () => {
      await importar()
      const [solto] = await db.insert(pesquisa.perfis).values({ espacoId: A, plataforma: "instagram", usuario: "maria.exemplo", nome: "maria.exemplo" }).returning()
      expect(solto!.acompanhadoId).toBeNull()
      const [maria] = await idsDe("maria.exemplo")

      expect(await resultado(await acompanhar(comoA, { ids: [maria] }))).toEqual({ criados: 1, jaAcompanhados: 0, restantes: 0 })

      const perfis = await perfisDo(A)
      expect(perfis).toHaveLength(1)
      expect(perfis[0]!.id).toBe(solto!.id)
      const [acompanhado] = await acompanhadosDo(A)
      expect(acompanhado).toMatchObject({ nome: "Maria Exemplo | Marketing", espacoId: A })
      expect(perfis[0]!.acompanhadoId).toBe(acompanhado!.id)
      expect(await daLista("maria.exemplo")).toMatchObject({ acompanhadoId: acompanhado!.id, etiquetaId: acompanhado!.etiquetaId })
      expect((await daLista("maria.exemplo")).etiquetaId).not.toBeNull()
    })

    it("a conta que já está em Redes sociais por outro caminho (com o @ digitado em maiúscula) já conta como acompanhada, e nada nasce", async () => {
      await importar()
      const [existente] = await db.insert(pesquisa.acompanhados).values({ espacoId: A, nome: "Maria Exemplo" }).returning()
      await db.insert(pesquisa.perfis).values({ espacoId: A, acompanhadoId: existente!.id, plataforma: "instagram", usuario: "Maria.Exemplo", nome: "Maria Exemplo" })
      // o outro caminho também deixa a etiqueta nascer
      await comoA("/etiquetas")
      const [maria] = await idsDe("maria.exemplo")

      // o Meu gosto já mostra a ligação, sem ninguém ter pedido nada
      expect(await daLista("maria.exemplo")).toMatchObject({ acompanhadoId: existente!.id })
      expect((await daLista("maria.exemplo")).etiquetaId).not.toBeNull()
      expect(await estado()).toMatchObject({ acompanhadas: 1 })

      expect(await resultado(await acompanhar(comoA, { ids: [maria] }))).toEqual({ criados: 0, jaAcompanhados: 1, restantes: 0 })
      expect(await perfisDo(A)).toHaveLength(1)
      expect(await acompanhadosDo(A)).toHaveLength(1)
      expect(await etiquetasDo(A)).toHaveLength(1)
    })

    it("a conta de outro projeto não é lida nem tocada: o mesmo @ acompanhado no B não conta como acompanhado no A", async () => {
      await importar(A)
      // o B já acompanha maria.exemplo, com perfil, acompanhado e etiqueta dele
      const [doB] = await db.insert(pesquisa.acompanhados).values({ espacoId: B, nome: "Maria do B" }).returning()
      await db.insert(pesquisa.perfis).values({ espacoId: B, acompanhadoId: doB!.id, plataforma: "instagram", usuario: "maria.exemplo", nome: "Maria do B" })
      await noProjeto(async () => {
        const { sincronizarEtiquetas } = await import("../pesquisa/etiquetas")
        await sincronizarEtiquetas()
      }, B)
      const etiquetaDoB = (await acompanhadosDo(B))[0]!.etiquetaId
      expect(etiquetaDoB).not.toBeNull()

      // no A, a conta continua sem ligação, na lista, no resumo e no estado
      expect(await daLista("maria.exemplo")).toMatchObject({ acompanhadoId: null, etiquetaId: null })
      expect(await estado()).toMatchObject({ acompanhadas: 0 })
      const [maria] = await idsDe("maria.exemplo")
      await decidir("maria.exemplo", "interesse")
      expect(await estado()).toMatchObject({ acompanhadas: 0, interesseSemAcompanhar: 1 })

      // acompanhar no A cria o acompanhado e o perfil do A, e não encosta nos do B
      expect(await resultado(await acompanhar(comoA, { ids: [maria] }))).toEqual({ criados: 1, jaAcompanhados: 0, restantes: 0 })
      const doA = await daLista("maria.exemplo")
      expect(doA.acompanhadoId).not.toBe(doB!.id)
      expect(doA.etiquetaId).not.toBe(etiquetaDoB)
      expect(await perfisDo(A)).toHaveLength(1)
      expect(await perfisDo(B)).toHaveLength(1)
      expect((await acompanhadosDo(B)).map((a) => [a.id, a.nome, a.etiquetaId])).toEqual([[doB!.id, "Maria do B", etiquetaDoB]])
      expect((await etiquetasDo(B)).map((e) => e.id)).toEqual([etiquetaDoB])
    })

    it("id de outro projeto, ou que não existe, é ignorado: sem erro e sem nada criado em nenhum dos dois projetos", async () => {
      await importar(A)
      const [maria] = await idsDe("maria.exemplo")

      // o B pedindo a conta do A
      expect(await resultado(await acompanhar(comoB, { ids: [maria] }))).toEqual({ criados: 0, jaAcompanhados: 0, restantes: 0 })
      expect(await perfisDo(A)).toEqual([])
      expect(await perfisDo(B)).toEqual([])
      expect(await acompanhadosDo(B)).toEqual([])
      expect(await etiquetasDo(B)).toEqual([])

      // no A, o id do A passa, e o que não existe fica de fora sem estragar o resto
      expect(await resultado(await acompanhar(comoA, { ids: [SEM_ID, maria] }))).toEqual({ criados: 1, jaAcompanhados: 0, restantes: 0 })
      expect(await perfisDo(B)).toEqual([])
      expect(await perfisDo(A)).toHaveLength(1)
    })

    it("apagar os dados do Meu gosto não apaga o que já foi para Redes sociais (o acompanhado é da Pesquisa)", async () => {
      await importar()
      await acompanhar(comoA, { ids: await idsDe("maria.exemplo") })
      await comoA("/gosto", { method: "DELETE" })
      expect(await perfisDo(A)).toHaveLength(1)
      expect(await acompanhadosDo(A)).toHaveLength(1)
      expect(await lista()).toEqual([])
    })
  })

  describe("com a classe Interesse", () => {
    it("acompanha todas as contas de Interesse que ainda não são acompanhadas (decisão ou sugestão), e só elas", async () => {
      await importar()
      await decidir("maria.exemplo", "interesse")
      await decidir("joao.silva", "interesse")
      await decidir("ana.amiga", "relacao")
      await decidir("agencia.top", "ignorar")
      // joão já é acompanhado: não conta como novo
      await acompanhar(comoA, { ids: await idsDe("joao.silva") })
      expect(await estado()).toMatchObject({ acompanhadas: 1, interesseSemAcompanhar: 1 })

      expect(await resultado(await acompanhar(comoA, { classe: "interesse" }))).toEqual({ criados: 1, jaAcompanhados: 0, restantes: 0 })

      expect((await perfisDo(A)).map((p) => p.usuario)).toEqual(["joao.silva", "maria.exemplo"])
      expect(await estado()).toMatchObject({ acompanhadas: 2, interesseSemAcompanhar: 0 })
      // nada mais a fazer: zero, sem erro
      expect(await resultado(await acompanhar(comoA, { classe: "interesse" }))).toEqual({ criados: 0, jaAcompanhados: 0, restantes: 0 })
    })

    it("sem nenhuma conta, ou sem nenhuma de Interesse, responde zero", async () => {
      expect(await resultado(await acompanhar(comoA, { classe: "interesse" }))).toEqual({ criados: 0, jaAcompanhados: 0, restantes: 0 })
      await importar()
      await decidir("maria.exemplo", "relacao")
      expect(await resultado(await acompanhar(comoA, { classe: "interesse" }))).toEqual({ criados: 0, jaAcompanhados: 0, restantes: 0 })
      expect(await perfisDo(A)).toEqual([])
    })

    it("só mexe nas contas do próprio projeto", async () => {
      await importar(A)
      await importar(B)
      await decidir("maria.exemplo", "interesse", A)
      await decidir("joao.silva", "interesse", B)
      expect(await resultado(await acompanhar(comoA, { classe: "interesse" }))).toEqual({ criados: 1, jaAcompanhados: 0, restantes: 0 })
      expect((await perfisDo(A)).map((p) => p.usuario)).toEqual(["maria.exemplo"])
      expect(await perfisDo(B)).toEqual([])
      expect(await estado(comoB)).toMatchObject({ acompanhadas: 0, interesseSemAcompanhar: 1 })
    })

    it("leva no máximo 500 por chamada, as de mais pontos primeiro, e diz quantas ficaram para a próxima rodada", async () => {
      await importar(A, zipGrande(520, { donos: 520 }))
      // conta.N tem N + 1 pontos: as 20 de menos pontos são conta.0 a conta.19
      await db.execute(drizzle.sql`update gosto_contas set decisao = 'interesse', pontos = (substring(usuario from 7)::int + 1) where espaco_id = ${A}`)
      expect(await estado()).toMatchObject({ contas: 520, acompanhadas: 0, interesseSemAcompanhar: 520 })

      expect(await resultado(await acompanhar(comoA, { classe: "interesse" }))).toEqual({ criados: 500, jaAcompanhados: 0, restantes: 20 })
      expect(await perfisDo(A)).toHaveLength(500)
      const faltam = (await lista()).filter((c) => c.acompanhadoId === null).map((c) => c.usuario).sort()
      expect(faltam).toEqual(Array.from({ length: 20 }, (_, i) => `conta.${i}`).sort())
      expect(await estado()).toMatchObject({ acompanhadas: 500, interesseSemAcompanhar: 20 })

      expect(await resultado(await acompanhar(comoA, { classe: "interesse" }))).toEqual({ criados: 20, jaAcompanhados: 0, restantes: 0 })
      expect(await perfisDo(A)).toHaveLength(520)
      expect(await acompanhadosDo(A)).toHaveLength(520)
      expect(await etiquetasDo(A)).toHaveLength(520)
      expect(await estado()).toMatchObject({ acompanhadas: 520, interesseSemAcompanhar: 0 })
    }, 120_000)
  })

  describe("quando a Pesquisa chega antes da gravação", () => {
    it("se o perfil já nasceu com acompanhado entre a leitura e a escrita, a conta conta como já acompanhada e o acompanhado que sobrou é apagado", async () => {
      await importar()
      const [maria] = await idsDe("maria.exemplo")
      let deles = ""
      mocks.depoisDeLer = async () => {
        const [a] = await db.insert(pesquisa.acompanhados).values({ espacoId: A, nome: "Maria Exemplo" }).returning()
        deles = a!.id
        await db.insert(pesquisa.perfis).values({ espacoId: A, acompanhadoId: a!.id, plataforma: "instagram", usuario: "maria.exemplo", nome: "Maria Exemplo" })
      }

      expect(await resultado(await acompanhar(comoA, { ids: [maria] }))).toEqual({ criados: 0, jaAcompanhados: 1, restantes: 0 })

      expect((await acompanhadosDo(A)).map((a) => a.id)).toEqual([deles])
      expect(await perfisDo(A)).toHaveLength(1)
      expect(await daLista("maria.exemplo")).toMatchObject({ acompanhadoId: deles })
    })

    it("se o perfil já nasceu solto, sem acompanhado, a conta se liga ao acompanhado novo, e nada fica duplicado", async () => {
      await importar()
      const [maria] = await idsDe("maria.exemplo")
      mocks.depoisDeLer = async () => {
        await db.insert(pesquisa.perfis).values({ espacoId: A, plataforma: "instagram", usuario: "maria.exemplo", nome: "maria.exemplo" })
      }

      expect(await resultado(await acompanhar(comoA, { ids: [maria] }))).toEqual({ criados: 1, jaAcompanhados: 0, restantes: 0 })

      const [perfil] = await perfisDo(A)
      const acompanhados = await acompanhadosDo(A)
      expect(await perfisDo(A)).toHaveLength(1)
      expect(acompanhados).toHaveLength(1)
      expect(perfil!.acompanhadoId).toBe(acompanhados[0]!.id)
      expect(await daLista("maria.exemplo")).toMatchObject({ acompanhadoId: acompanhados[0]!.id })
    })
  })

  describe("pedido inválido", () => {
    it("é 400 em português, e nada é criado", async () => {
      await importar()
      const [maria] = await idsDe("maria.exemplo")
      const invalidos: unknown[] = [
        {},
        { ids: [] },
        { ids: ["isto-nao-e-uuid"] },
        { ids: "x" },
        { ids: Array.from({ length: 501 }, () => SEM_ID) },
        { classe: "relacao" },
        { classe: "todas" },
        { ids: [maria], classe: "interesse" },
        { ids: [maria], extra: 1 },
        [],
        "texto",
        null,
      ]
      for (const corpo of invalidos) {
        const r = await acompanhar(comoA, corpo)
        expect(r.status, JSON.stringify(corpo)).toBe(400)
        expect((await json<{ erro: string }>(r)).erro).toMatch(/Diga quais contas acompanhar/)
      }
      expect(await perfisDo(A)).toEqual([])
      expect(await acompanhadosDo(A)).toEqual([])
    })

    it("500 ids é o máximo e passa", async () => {
      const r = await acompanhar(comoA, { ids: Array.from({ length: 500 }, () => SEM_ID) })
      expect(await resultado(r)).toEqual({ criados: 0, jaAcompanhados: 0, restantes: 0 })
    })
  })

  describe("o estado", () => {
    it("traz acompanhadas e interesseSemAcompanhar no resumo, e os dois acompanham o que a pessoa faz", async () => {
      expect(await estado()).toMatchObject({ contas: 0, acompanhadas: 0, interesseSemAcompanhar: 0 })
      await importar()
      // ana.amiga tem sugestão de relação, e as outras seis não têm nada
      expect(await estado()).toMatchObject({ contas: ESPERADO.contas, acompanhadas: 0, interesseSemAcompanhar: 0 })
      await decidir("maria.exemplo", "interesse")
      await decidir("joao.silva", "interesse")
      await decidir("agencia.top", "interesse")
      expect(await estado()).toMatchObject({ acompanhadas: 0, interesseSemAcompanhar: 3 })

      await acompanhar(comoA, { ids: await idsDe("maria.exemplo", "ana.amiga") })
      // maria saiu de "sem acompanhar"; ana (relação) entrou nas acompanhadas
      expect(await estado()).toMatchObject({ acompanhadas: 2, interesseSemAcompanhar: 2 })
      // decidir que a conta acompanhada deixa de ser Interesse não muda o que já foi acompanhado
      await decidir("maria.exemplo", "ignorar")
      expect(await estado()).toMatchObject({ acompanhadas: 2, interesseSemAcompanhar: 2 })
      expect(await estado(comoB)).toMatchObject({ acompanhadas: 0, interesseSemAcompanhar: 0 })
    })
  })

  describe("junto com as outras escritas em lote do módulo", () => {
    it("acompanhar ao mesmo tempo que importar, aceitar sugestões, classificar e apagar termina sem deadlock, e sem duplicar o que nasceu", async () => {
      await importar(A, zipGrande(300, { donos: 100 }))
      await db.execute(drizzle.sql`update gosto_contas set decisao = 'interesse' where espaco_id = ${A}`)
      const ids = (await lista()).map((c) => c.id)
      const dados = await import("./dados")
      const respostas = await Promise.all([
        acompanhar(comoA, { classe: "interesse" }),
        acompanhar(comoA, { ids }),
        acompanhar(comoA, { classe: "interesse" }),
        comoA("/gosto/contas/decisao", { method: "POST", body: JSON.stringify({ aceitarSugestoes: true }) }),
        noProjeto(() => dados.recalcularSugestoes(), A),
        comoA("/gosto/contas"),
      ])
      const statuses = respostas.filter((r) => r instanceof Response).map((r) => (r as Response).status)
      expect(statuses).toEqual([200, 200, 200, 200, 200])
      // as três chamadas pedem as mesmas 100 contas: quem chegou primeiro cria, as outras acham tudo pronto
      const corpos = await Promise.all(respostas.slice(0, 3).map((r) => json<{ criados: number; jaAcompanhados: number }>(r as Response)))
      expect(corpos.reduce((soma, c) => soma + c.criados, 0)).toBe(100)
      expect(await perfisDo(A)).toHaveLength(100)
      expect(await acompanhadosDo(A)).toHaveLength(100)
      expect(await etiquetasDo(A)).toHaveLength(100)
    }, 120_000)

    it("apagar tudo no meio de acompanhar não derruba nenhuma das duas respostas", async () => {
      await importar()
      await db.execute(drizzle.sql`update gosto_contas set decisao = 'interesse' where espaco_id = ${A}`)
      const respostas = await Promise.all([acompanhar(comoA, { classe: "interesse" }), comoA("/gosto", { method: "DELETE" }), acompanhar(comoA, { classe: "interesse" })])
      expect(respostas.map((r) => r.status)).toEqual([200, 200, 200])
    })
  })
})
