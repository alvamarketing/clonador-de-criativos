/**
 * Os blocos da página de uma pessoa ou negócio: os anúncios dele e os sites e páginas dele. API e banco de verdade.
 * Como rodar: veja testes/ajuda-integracao.ts.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import { bancoLigado, exigirBancoDeTeste, iniciarApp, limparTabelas, noProjeto } from "../../testes/ajuda-integracao"

exigirBancoDeTeste()

// Nenhum teste chama serviço de verdade, mesmo que uma chave esteja no ambiente de quem roda.
vi.mock("../../providers/openrouter", async (original) => ({ ...(await original<typeof import("../../providers/openrouter")>()), gerarJson: vi.fn() }))
vi.mock("../../providers/jev", async (original) => ({ ...(await original<typeof import("../../providers/jev")>()), chamarJev: vi.fn() }))

const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa07"
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb07"
const SEM_ETIQUETA = "99999999-9999-4999-8999-999999999999"

describe.skipIf(!bancoLigado)("Pessoas e negócios: anúncios e páginas dele", () => {
  let app: Awaited<ReturnType<typeof iniciarApp>>["app"]
  let db: Awaited<ReturnType<typeof iniciarApp>>["db"]
  let schema: typeof import("../../db/schema") & typeof import("./schema")
  let etq: typeof import("./etiquetas")
  let drizzle: typeof import("drizzle-orm")
  let segredos: typeof import("../../segredos")

  const TABELAS = ["etiquetas", "pedido_anuncios", "pedidos", "paginas_google", "buscas_google", "publicacoes", "perfis", "acompanhados", "tarefas", "custos"]
  const limpar = async () => {
    await limparTabelas(TABELAS)
    await db.delete(schema.espacos).where(drizzle.inArray(schema.espacos.id, [A, B]))
  }
  const como =
    (projeto: string) =>
    (caminho: string) =>
      app.request(`/api${caminho}`, { headers: { Host: "localhost", "X-Projeto": projeto } })
  const doA = como(A)
  const doB = como(B)
  const json = async <T = unknown>(r: Response) => (await r.json()) as T

  let n = 0
  const DIA = 86_400_000
  const anunciante = async (espacoId: string, nome: string) =>
    (await db.insert(schema.perfis).values({ espacoId, plataforma: "meta_ads", usuario: `pg${++n}`, nome }).returning())[0]!
  /** `diasAtras`: quando o anúncio começou. `ativo` falso dá um fim 1 dia depois do início. */
  const anuncio = async (perfil: { id: string; espacoId: string }, diasAtras: number, ativo: boolean) => {
    const inicio = new Date(Date.now() - diasAtras * DIA).toISOString()
    const fim = ativo ? null : new Date(Date.now() - (diasAtras - 1) * DIA).toISOString()
    const dados = { inicio, fim, ativo, pageName: "x", pageId: "1" } as never
    return (await db.insert(schema.publicacoes).values({ espacoId: perfil.espacoId, perfilId: perfil.id, externoId: `ad${++n}`, formato: "imagem", anuncio: dados }).returning())[0]!
  }
  const busca = async (espacoId: string, termo: string) =>
    (await db.insert(schema.buscasGoogle).values({ espacoId, termo, pais: "br", idioma: "pt", resultados: 30, status: "buscado" }).returning())[0]!
  const pagina = async (buscaId: string, url: string, extra: Record<string, unknown> = {}) =>
    (await db.insert(schema.paginasGoogle).values({ buscaId, posicao: ++n, url, dominio: new URL(url).hostname.replace(/^www\./, ""), titulo: `Página ${n}`, ...extra } as never).returning())[0]!
  const etiquetaDe = async (nome: string, projeto = A) => {
    const [e] = await db.select().from(schema.etiquetas).where(drizzle.and(drizzle.eq(schema.etiquetas.nome, nome), drizzle.eq(schema.etiquetas.espacoId, projeto)))
    return e!
  }
  const sincronizar = (projeto = A) => noProjeto(() => etq.sincronizarEtiquetas(), projeto)

  beforeAll(async () => {
    const iniciado = await iniciarApp(["pesquisa"])
    app = iniciado.app
    db = iniciado.db
    schema = { ...(await import("../../db/schema")), ...(await import("./schema")) }
    drizzle = await import("drizzle-orm")
    etq = await import("./etiquetas")
    segredos = await import("../../segredos")
    await segredos.guardarSegredo("openrouter", "chave-de-teste-123")
    await segredos.removerSegredo("jev")
  })

  beforeEach(async () => {
    await limpar()
    await db.insert(schema.espacos).values([
      { id: A, nome: "Projeto A" },
      { id: B, nome: "Projeto B" },
    ])
  })

  afterAll(limpar)

  describe("GET /etiquetas/:id/anuncios", () => {
    it("traz os anúncios do anunciante, os que ficam mais tempo no ar primeiro (ativos antes dos encerrados), com os totais de todos", async () => {
      const escola = await anunciante(A, "Escola Alfa")
      const novo = await anuncio(escola, 5, true)
      const antigo = await anuncio(escola, 120, true)
      const encerrado = await anuncio(escola, 300, false)
      await sincronizar()
      const etiqueta = await etiquetaDe("Escola Alfa")

      const r = await doA(`/etiquetas/${etiqueta.id}/anuncios`)
      expect(r.status).toBe(200)
      const corpo = await json<{ total: number; ativos: number; diasDoMaisAntigo: number; anuncios: { id: string; anunciante: string; diasNoAr: number | null; notaAnuncio: number | null }[] }>(r)
      expect(corpo.total).toBe(3)
      expect(corpo.ativos).toBe(2)
      expect(corpo.diasDoMaisAntigo).toBe(300)
      expect(corpo.anuncios.map((a) => a.id)).toEqual([antigo.id, novo.id, encerrado.id])
      expect(corpo.anuncios[0]).toMatchObject({ anunciante: "Escola Alfa", diasNoAr: 120, notaAnuncio: null })
      expect(corpo.anuncios[2]!.diasNoAr).toBe(1)
    })

    it("mostra no máximo 12 e continua dizendo o total", async () => {
      const escola = await anunciante(A, "Escola Beta")
      for (let i = 1; i <= 15; i++) await anuncio(escola, i, true)
      await sincronizar()
      const etiqueta = await etiquetaDe("Escola Beta")
      const corpo = await json<{ total: number; anuncios: unknown[] }>(await doA(`/etiquetas/${etiqueta.id}/anuncios`))
      expect(corpo.total).toBe(15)
      expect(corpo.anuncios).toHaveLength(12)
    })

    it("só traz os anúncios desta etiqueta: o de outro anunciante e o de outro projeto não entram", async () => {
      const alfa = await anunciante(A, "Escola Alfa")
      const outra = await anunciante(A, "Outra Escola")
      const doOutroProjeto = await anunciante(B, "Escola Alfa")
      const meu = await anuncio(alfa, 10, true)
      await anuncio(outra, 10, true)
      await anuncio(doOutroProjeto, 10, true)
      await sincronizar(A)
      await sincronizar(B)
      const etiqueta = await etiquetaDe("Escola Alfa")
      const corpo = await json<{ total: number; anuncios: { id: string }[] }>(await doA(`/etiquetas/${etiqueta.id}/anuncios`))
      expect(corpo.total).toBe(1)
      expect(corpo.anuncios.map((a) => a.id)).toEqual([meu.id])
    })

    it("etiqueta de outro projeto, que não existe ou id que não é uuid: 404 e 400, sem vazar", async () => {
      const alfa = await anunciante(A, "Escola Alfa")
      await anuncio(alfa, 10, true)
      await sincronizar()
      const etiqueta = await etiquetaDe("Escola Alfa")
      const deOutroProjeto = await doB(`/etiquetas/${etiqueta.id}/anuncios`)
      expect(deOutroProjeto.status).toBe(404)
      expect(await json(deOutroProjeto)).not.toHaveProperty("anuncios")
      expect((await doA(`/etiquetas/${SEM_ETIQUETA}/anuncios`)).status).toBe(404)
      expect((await doA("/etiquetas/nao-e-uuid/anuncios")).status).toBe(400)
    })

    it("etiqueta sem anúncios devolve zeros e lista vazia", async () => {
      await db.insert(schema.acompanhados).values({ espacoId: A, nome: "Pedro Sobral" })
      await db.insert(schema.perfis).values({ espacoId: A, plataforma: "instagram", usuario: "pedrosobral", nome: "Pedro Sobral" })
      await sincronizar()
      const etiqueta = await etiquetaDe("Pedro Sobral")
      const corpo = await json<{ total: number; ativos: number; diasDoMaisAntigo: number | null; anuncios: unknown[] }>(await doA(`/etiquetas/${etiqueta.id}/anuncios`))
      expect(corpo).toEqual({ total: 0, ativos: 0, diasDoMaisAntigo: null, anuncios: [] })
    })
  })

  describe("GET /etiquetas/:id/paginas", () => {
    it("traz as páginas do domínio, a mesma página de várias buscas uma vez só (pela mais nova), com a busca de onde veio", async () => {
      const antiga = await busca(A, "curso de hof")
      await new Promise((r) => setTimeout(r, 15))
      const nova = await busca(A, "hof online")
      await pagina(antiga.id, "https://vivadehof.com.br/", { tipo: "venda_direta" })
      const naNova = await pagina(nova.id, "https://vivadehof.com.br/", { tipo: "venda_direta", capturaCaminho: "paginas/x.jpg" })
      const outraDoSite = await pagina(nova.id, "https://vivadehof.com.br/sobre", { tipo: "institucional" })
      await sincronizar()
      const etiqueta = await etiquetaDe("vivadehof.com.br")

      const r = await doA(`/etiquetas/${etiqueta.id}/paginas`)
      expect(r.status).toBe(200)
      const corpo = await json<{ total: number; paginas: { id: string; buscaId: string; buscaTermo: string; url: string; temCaptura: boolean; anunciosNoApp: { total: number } }[] }>(r)
      expect(corpo.total).toBe(2)
      expect(corpo.paginas.map((p) => p.id).sort()).toEqual([naNova.id, outraDoSite.id].sort())
      const vendas = corpo.paginas.find((p) => p.id === naNova.id)!
      expect(vendas).toMatchObject({ buscaId: nova.id, buscaTermo: "hof online", temCaptura: true, anunciosNoApp: { total: 0 } })
      // o caminho do print nunca sai pela API: só o indicador
      expect(JSON.stringify(corpo)).not.toContain("paginas/x.jpg")
    })

    it("as páginas lidas vêm antes das que ainda não foram lidas", async () => {
      const b = await busca(A, "curso")
      const naoLida = await pagina(b.id, "https://vivadehof.com.br/a", { tipo: "venda_direta", statusLeitura: "nao_lida" })
      const lida = await pagina(b.id, "https://vivadehof.com.br/b", { tipo: "venda_direta", statusLeitura: "lida" })
      await sincronizar()
      const etiqueta = await etiquetaDe("vivadehof.com.br")
      const corpo = await json<{ paginas: { id: string }[] }>(await doA(`/etiquetas/${etiqueta.id}/paginas`))
      expect(corpo.paginas.map((p) => p.id)).toEqual([lida.id, naoLida.id])
    })

    it("página de outro projeto não entra; etiqueta de outro projeto ou inexistente é 404", async () => {
      const bA = await busca(A, "curso")
      const bB = await busca(B, "curso")
      const minha = await pagina(bA.id, "https://vivadehof.com.br/", { tipo: "venda_direta" })
      await pagina(bB.id, "https://vivadehof.com.br/", { tipo: "venda_direta" })
      await sincronizar(A)
      await sincronizar(B)
      const etiqueta = await etiquetaDe("vivadehof.com.br")
      const corpo = await json<{ total: number; paginas: { id: string }[] }>(await doA(`/etiquetas/${etiqueta.id}/paginas`))
      expect(corpo.total).toBe(1)
      expect(corpo.paginas.map((p) => p.id)).toEqual([minha.id])
      expect((await doB(`/etiquetas/${etiqueta.id}/paginas`)).status).toBe(404)
      expect((await doA(`/etiquetas/${SEM_ETIQUETA}/paginas`)).status).toBe(404)
      expect((await doA("/etiquetas/nao-e-uuid/paginas")).status).toBe(400)
    })
  })
})
