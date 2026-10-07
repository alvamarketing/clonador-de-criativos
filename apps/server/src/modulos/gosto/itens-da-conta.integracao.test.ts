/**
 * "Ver os conteúdos" de uma conta do Meu gosto, de ponta a ponta: API e banco de verdade. A rota só lê o que já está em `gosto_itens`,
 * então o que se prova é a ordem, o limite de 200, o que fica só na contagem (story curtido e comentário), a natureza e o tema, o
 * isolamento entre projetos (inclusive um item de outro projeto preso ao id da conta) e que nada é enfileirado nem cobrado.
 * Nada aqui chama o Apify nem o Jev. Como rodar: veja testes/ajuda-integracao.ts.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import { bancoLigado, exigirBancoDeTeste, iniciarApp, limparTabelas } from "../../testes/ajuda-integracao"
import { zipDaExportacao } from "./fixture"
import { LIMITE_DE_ITENS_DA_CONTA, type ItensDaConta } from "./itens-da-conta"
import type { Classificacao, Formato, TipoInteracao } from "./tipos"

exigirBancoDeTeste()

for (const nome of ["OPENROUTER_API_KEY", "TYPESAFE_API_KEY", "JEV_API_KEY", "APIFY_TOKEN", "IZI_API_KEY"]) delete process.env[nome]

const mocks = vi.hoisted(() => ({ chamar: vi.fn(), esperarColeta: vi.fn(), baixarItens: vi.fn(), chamarJev: vi.fn() }))
vi.mock("../../providers/apify", () => ({ chamar: mocks.chamar, esperarColeta: mocks.esperarColeta, baixarItens: mocks.baixarItens }))
vi.mock("../../providers/jev", async (original) => ({ ...(await original<typeof import("../../providers/jev")>()), chamarJev: mocks.chamarJev }))

const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaa0907"
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbb0907"
const TABELAS = ["gosto_itens", "gosto_contas", "gosto_arquivos", "tarefas", "custos"]
const SEM_ID = "cccccccc-cccc-4ccc-8ccc-cccccccc0907"

interface ItemSemeado {
  tipo: TipoInteracao
  formato?: Formato
  url?: string
  /** Minutos depois de 1 de setembro de 2026. */
  minuto?: number
  legenda?: string
  hashtags?: string[]
  classificacao?: Classificacao | null
}

describe.skipIf(!bancoLigado)("Meu gosto: ver os conteúdos de uma conta", () => {
  let app: Awaited<ReturnType<typeof iniciarApp>>["app"]
  let db: Awaited<ReturnType<typeof iniciarApp>>["db"]
  let gosto: typeof import("./schema")
  let drizzle: typeof import("drizzle-orm")
  let sequencia = 0

  const json = async <T = Record<string, unknown>>(r: Response) => (await r.json()) as T
  const como = (projeto: string) => (caminho: string, init: RequestInit = {}) =>
    app.request(`/api${caminho}`, { ...init, headers: { Host: "localhost", "Content-Type": "application/json", "X-Projeto": projeto, ...init.headers } })
  const comoA = como(A)
  const comoB = como(B)
  const itensDe = async (usado: typeof comoA, id: string) => {
    const r = await usado(`/gosto/contas/${id}/itens`)
    expect(r.status, JSON.stringify(await r.clone().json())).toBe(200)
    return json<ItensDaConta>(r)
  }

  /** Cria uma conta e os itens dela direto no banco, com instantes e links previsíveis. */
  async function semear(projeto: string, usuario: string, itens: ItemSemeado[], nome: string | null = null): Promise<{ id: string; ids: string[] }> {
    const [conta] = await db.insert(gosto.gostoContas).values({ espacoId: projeto, usuario, nome, seguidores: 1200 }).returning({ id: gosto.gostoContas.id })
    const ids: string[] = []
    for (const parte of itens) {
      sequencia += 1
      const [item] = await db
        .insert(gosto.gostoItens)
        .values({
          espacoId: projeto,
          contaId: conta!.id,
          tipo: parte.tipo,
          formato: parte.formato ?? "reel",
          url: parte.url ?? (parte.tipo === "comentario" ? `comentario:${sequencia}:${usuario}:0` : `https://www.instagram.com/reel/${usuario}-${sequencia}/`),
          interagiuEm: new Date(Date.UTC(2026, 8, 1) + (parte.minuto ?? sequencia) * 60_000),
          legenda: parte.legenda ?? "",
          hashtags: parte.hashtags ?? [],
          classificacao: parte.classificacao ?? null,
        })
        .returning({ id: gosto.gostoItens.id })
      ids.push(item!.id)
    }
    return { id: conta!.id, ids }
  }
  const contagemDe = async (tabela: string) => ((await db.execute(drizzle.sql.raw(`select count(*)::int as n from ${tabela}`))) as unknown as { n: number }[])[0]!.n

  beforeAll(async () => {
    ;({ app, db } = await iniciarApp(["pesquisa", "gosto"]))
    gosto = await import("./schema")
    drizzle = await import("drizzle-orm")
    await limparTabelas(TABELAS)
    await db.execute(drizzle.sql`delete from espacos where id in (${A}, ${B})`)
    await db.execute(drizzle.sql`insert into espacos (id, nome) values (${A}, 'Projeto A dos conteúdos'), (${B}, 'Projeto B dos conteúdos')`)
  })

  afterAll(async () => {
    await limparTabelas(TABELAS)
    await db.execute(drizzle.sql`delete from espacos where id in (${A}, ${B})`)
  })

  beforeEach(async () => {
    await limparTabelas(TABELAS)
    for (const m of Object.values(mocks)) m.mockReset()
  })

  it("devolve os itens com conteúdo na ordem do desenho (salvo, curtida, vídeo, post, visto; o mais recente primeiro) e a conta no cabeçalho", async () => {
    const { id, ids } = await semear(
      A,
      "thaisa.valdez",
      [
        { tipo: "visto", minuto: 10 },
        { tipo: "curtida", minuto: 20, legenda: "Há 14 anos eu comecei do zero", hashtags: ["empreendedorismo", "conteúdo"], formato: "post", url: "https://www.instagram.com/p/CAAA111/" },
        { tipo: "salvo", minuto: 5 },
        { tipo: "curtida", minuto: 30 },
        { tipo: "salvo", minuto: 40 },
        { tipo: "video_assistido", minuto: 50 },
        { tipo: "post_visto", minuto: 60, formato: "post", url: "https://www.instagram.com/p/CBBB222/" },
        { tipo: "visto", minuto: 70 },
      ],
      "Thaisa Valdez",
    )
    const r = await itensDe(comoA, id)
    expect(r.conta).toEqual({ id, usuario: "thaisa.valdez", nome: "Thaisa Valdez", seguidores: 1200 })
    // salvos (40, 5), curtidas (30, 20), vídeo (50), post visto (60), vistos (70, 10)
    expect(r.itens.map((i) => i.id)).toEqual([ids[4], ids[2], ids[3], ids[1], ids[5], ids[6], ids[7], ids[0]])
    expect(r.itens.map((i) => i.tipo)).toEqual(["salvo", "salvo", "curtida", "curtida", "video_assistido", "post_visto", "visto", "visto"])
    expect(r.total).toBe(8)
    expect(r.semConteudo).toBe(0)
    expect(r.porTipo).toEqual({ salvo: 2, curtida: 2, video_assistido: 1, post_visto: 1, visto: 2 })
    const post = r.itens.find((i) => i.id === ids[1])!
    expect(post).toEqual({
      id: ids[1],
      tipo: "curtida",
      formato: "post",
      url: "https://www.instagram.com/p/CAAA111/",
      interagiuEm: new Date(Date.UTC(2026, 8, 1) + 20 * 60_000).toISOString(),
      legenda: "Há 14 anos eu comecei do zero",
      hashtags: ["empreendedorismo", "conteúdo"],
      natureza: null,
      tema: null,
    })
  })

  it("no empate de tipo e de instante, a ordem é pelo id", async () => {
    const { id } = await semear(A, "empate", [{ tipo: "salvo", minuto: 7 }, { tipo: "salvo", minuto: 7 }, { tipo: "salvo", minuto: 7 }, { tipo: "salvo", minuto: 7 }])
    const r = await itensDe(comoA, id)
    const ids = r.itens.map((i) => i.id)
    expect(ids).toEqual([...ids].sort())
  })

  it("passando de 200, traz 200 (os de cima da ordem) e o total diz quantos a conta tem", async () => {
    const { id } = await semear(A, "muitos", [])
    const total = LIMITE_DE_ITENS_DA_CONTA + 30
    // 5 salvos e 225 curtidas; as curtidas vão de 1 a 225 minutos
    await db.insert(gosto.gostoItens).values([
      ...Array.from({ length: 5 }, (_, i) => ({ espacoId: A, contaId: id, tipo: "salvo" as const, formato: "reel" as const, url: `https://www.instagram.com/reel/s${i}/`, interagiuEm: new Date(Date.UTC(2026, 8, 1) + i * 60_000) })),
      ...Array.from({ length: total - 5 }, (_, i) => ({ espacoId: A, contaId: id, tipo: "curtida" as const, formato: "reel" as const, url: `https://www.instagram.com/reel/c${i}/`, interagiuEm: new Date(Date.UTC(2026, 8, 2) + i * 60_000) })),
    ])
    const r = await itensDe(comoA, id)
    expect(r.itens).toHaveLength(200)
    expect(r.total).toBe(total)
    expect(r.porTipo).toEqual({ salvo: 5, curtida: total - 5 })
    expect(r.itens.slice(0, 5).map((i) => i.tipo)).toEqual(Array(5).fill("salvo"))
    const curtidas = r.itens.slice(5)
    expect(curtidas).toHaveLength(195)
    // as curtidas mais recentes ficam, as 30 mais antigas não
    expect(curtidas[0]!.url).toBe(`https://www.instagram.com/reel/c${total - 6}/`)
    expect(curtidas.at(-1)!.url).toBe(`https://www.instagram.com/reel/c${total - 6 - 194}/`)
    expect(curtidas.map((i) => i.url)).not.toContain("https://www.instagram.com/reel/c0/")
  })

  it("story curtido e comentário só são contados: não entram na lista, e o texto do comentário nunca aparece", async () => {
    const { id } = await semear(A, "so.contagem", [
      { tipo: "story_curtido", formato: "story", url: "https://www.instagram.com/stories/so.contagem/111/", legenda: "" },
      { tipo: "story_curtido", formato: "story", url: "https://www.instagram.com/stories/so.contagem/112/" },
      { tipo: "story_curtido", formato: "story", url: "https://www.instagram.com/stories/so.contagem/113/" },
      { tipo: "comentario", formato: "reel" },
      { tipo: "comentario", formato: "post" },
      { tipo: "curtida", legenda: "Uma legenda de verdade" },
    ])
    const r = await itensDe(comoA, id)
    expect(r.itens.map((i) => i.tipo)).toEqual(["curtida"])
    expect(r.total).toBe(1)
    expect(r.semConteudo).toBe(5)
    expect(r.porTipo).toEqual({ story_curtido: 3, comentario: 2, curtida: 1 })
    expect(JSON.stringify(r)).not.toContain("/stories/")
    expect(JSON.stringify(r)).not.toContain("comentario:")
  })

  it("uma conta só com stories curtidos devolve a lista vazia e tudo em semConteudo", async () => {
    const { id } = await semear(A, "so.stories", [{ tipo: "story_curtido", formato: "story" }, { tipo: "story_curtido", formato: "story" }])
    const r = await itensDe(comoA, id)
    expect(r).toMatchObject({ itens: [], total: 0, semConteudo: 2, porTipo: { story_curtido: 2 } })
  })

  it("um item visto que é de story fica na lista sem link (o link do story some em 24 horas)", async () => {
    const { id } = await semear(A, "viu.story", [{ tipo: "visto", formato: "story", url: "https://www.instagram.com/stories/viu.story/9/" }])
    const r = await itensDe(comoA, id)
    expect(r.itens).toHaveLength(1)
    expect(r.itens[0]).toMatchObject({ tipo: "visto", formato: "story", url: null })
  })

  it("natureza e tema aparecem nos itens classificados e somem quando o Jev ficou em dúvida ou não classificou", async () => {
    const classificado = (natureza: string, tema: string): Classificacao => ({ natureza, labels: { tema: { valor: tema, confianca: 0.9 } }, modelo: "jev-teste" })
    const { id, ids } = await semear(A, "classificada", [
      { tipo: "salvo", minuto: 1, classificacao: classificado("ensina", "marketing_digital") },
      { tipo: "salvo", minuto: 2, classificacao: classificado("incerto", "incerto") },
      { tipo: "salvo", minuto: 3, classificacao: classificado("relato_pessoal", "incerto") },
      { tipo: "salvo", minuto: 4, classificacao: null },
    ])
    const r = await itensDe(comoA, id)
    const por = (i: number) => r.itens.find((x) => x.id === ids[i])!
    expect(por(0)).toMatchObject({ natureza: "ensina", tema: "marketing_digital" })
    expect(por(1)).toMatchObject({ natureza: null, tema: null })
    expect(por(2)).toMatchObject({ natureza: "relato_pessoal", tema: null })
    expect(por(3)).toMatchObject({ natureza: null, tema: null })
  })

  it("a exportação inventada importada pela API: o que a conta tem, sem o texto de nenhum comentário", async () => {
    const form = new FormData()
    form.set("arquivo", new File([zipDaExportacao()], "instagram-teste.zip", { type: "application/zip" }))
    const importou = await app.request("/api/gosto/importar", { method: "POST", body: form, headers: { Host: "localhost", "X-Projeto": A } })
    expect(importou.status).toBe(200)
    const contas = await json<{ contas: { id: string; usuario: string }[] }>(await comoA("/gosto/contas"))
    const maria = contas.contas.find((c) => c.usuario === "maria.exemplo")!
    const r = await itensDe(comoA, maria.id)
    // maria.exemplo: 2 curtidas, 1 salvo e 1 comentário
    expect(r.porTipo).toEqual({ curtida: 2, salvo: 1, comentario: 1 })
    expect(r.itens.map((i) => i.tipo)).toEqual(["salvo", "curtida", "curtida"])
    expect(r.semConteudo).toBe(1)
    const ana = contas.contas.find((c) => c.usuario === "ana.amiga")!
    const dela = await itensDe(comoA, ana.id)
    expect(dela).toMatchObject({ itens: [], total: 0, semConteudo: 7, porTipo: { story_curtido: 6, comentario: 1 } })
    for (const texto of ["Adorei a dica", "Muito bom", "Que lindo", "ninguém sabe"]) expect(JSON.stringify([r, dela])).not.toContain(texto)
  })

  describe("isolamento entre projetos", () => {
    it("o projeto B pedindo uma conta do A recebe 404 em português, sem nada da conta", async () => {
      const { id } = await semear(A, "conta.secreta.do.a", [{ tipo: "salvo", legenda: "legenda secreta do A" }], "Nome Secreto do A")
      const r = await comoB(`/gosto/contas/${id}/itens`)
      expect(r.status).toBe(404)
      const corpo = await json<{ erro: string }>(r)
      expect(corpo).toEqual({ erro: "Conta não encontrada." })
      expect(JSON.stringify(corpo)).not.toMatch(/secret/i)
      // o A continua vendo a dele
      expect((await itensDe(comoA, id)).itens).toHaveLength(1)
    })

    it("um id que não existe responde o mesmo 404 (nunca se revela que a conta existe em outro projeto)", async () => {
      const { id } = await semear(A, "existe.no.a", [{ tipo: "salvo" }])
      const deOutro = await comoB(`/gosto/contas/${id}/itens`)
      const inexistente = await comoB(`/gosto/contas/${SEM_ID}/itens`)
      expect(deOutro.status).toBe(404)
      expect(inexistente.status).toBe(404)
      expect(await deOutro.text()).toBe(await inexistente.text())
    })

    it("o mesmo @ nos dois projetos: cada um vê só os itens da própria conta", async () => {
      const doA = await semear(A, "igual", [{ tipo: "salvo", legenda: "só do A" }])
      const doB = await semear(B, "igual", [{ tipo: "curtida", legenda: "só do B" }, { tipo: "curtida", legenda: "outra do B" }])
      const a = await itensDe(comoA, doA.id)
      const b = await itensDe(comoB, doB.id)
      expect(a.itens.map((i) => i.legenda)).toEqual(["só do A"])
      expect(b.itens.map((i) => i.legenda).sort()).toEqual(["outra do B", "só do B"])
      expect(a.porTipo).toEqual({ salvo: 1 })
      expect(b.porTipo).toEqual({ curtida: 2 })
    })

    it("um item de outro projeto, preso ao id da conta do A, nunca entra na lista nem nas contagens", async () => {
      const { id } = await semear(A, "com.visitante", [{ tipo: "salvo", legenda: "do A" }])
      await db.insert(gosto.gostoItens).values([
        { espacoId: B, contaId: id, tipo: "salvo", formato: "reel", url: "https://www.instagram.com/reel/intruso-salvo/", interagiuEm: new Date(), legenda: "intruso secreto do B" },
        { espacoId: B, contaId: id, tipo: "story_curtido", formato: "story", url: "https://www.instagram.com/stories/x/1/", interagiuEm: new Date() },
      ])
      const r = await itensDe(comoA, id)
      expect(r.itens.map((i) => i.legenda)).toEqual(["do A"])
      expect(r.total).toBe(1)
      expect(r.porTipo).toEqual({ salvo: 1 })
      expect(r.semConteudo).toBe(0)
      expect(JSON.stringify(r)).not.toContain("intruso")
    })
  })

  describe("pedido inválido", () => {
    it("um id que não é uuid é 400 em português", async () => {
      for (const id of ["nao-e-uuid", "123", "undefined"]) {
        const r = await comoA(`/gosto/contas/${id}/itens`)
        expect(r.status, id).toBe(400)
        expect(await json<{ erro: string }>(r)).toEqual({ erro: "Pedido inválido. Confira os dados enviados." })
      }
    })
  })

  it("é grátis: nenhuma tarefa na fila, nenhum custo e nenhuma chamada a serviço externo", async () => {
    const { id } = await semear(A, "gratis", [{ tipo: "salvo", legenda: "uma legenda longa o bastante para classificar" }, { tipo: "curtida" }])
    await itensDe(comoA, id)
    await itensDe(comoA, id)
    expect(await contagemDe("tarefas")).toBe(0)
    expect(await contagemDe("custos")).toBe(0)
    for (const [nome, mock] of Object.entries(mocks)) expect(mock, nome).not.toHaveBeenCalled()
  })

  it("a lista acompanha o banco: item novo aparece na chamada seguinte, e o que foi apagado some", async () => {
    const { id } = await semear(A, "muda", [{ tipo: "curtida", minuto: 1 }])
    expect((await itensDe(comoA, id)).total).toBe(1)
    await db.insert(gosto.gostoItens).values({ espacoId: A, contaId: id, tipo: "salvo", formato: "reel", url: "https://www.instagram.com/reel/novo/", interagiuEm: new Date() })
    const depois = await itensDe(comoA, id)
    expect(depois.itens.map((i) => i.tipo)).toEqual(["salvo", "curtida"])
    await comoA("/gosto", { method: "DELETE" })
    expect((await comoA(`/gosto/contas/${id}/itens`)).status).toBe(404)
  })
})
