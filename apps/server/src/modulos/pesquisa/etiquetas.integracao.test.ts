/**
 * Etiquetas, de ponta a ponta: a sincronização que cria e liga, a junção, as rotas, os filtros e os selos das listas e a tarefa que
 * descobre se a etiqueta é de uma pessoa ou de um negócio (com o modelo de mentira). API e banco de verdade.
 * Os filtros e os selos da lista de criativos (módulo Criação) ficam em modulos/criacao/integracao.test.ts.
 * Como rodar: veja testes/ajuda-integracao.ts.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import { bancoLigado, exigirBancoDeTeste, iniciarApp, limparTabelas, noProjeto, rodarTarefa } from "../../testes/ajuda-integracao"

exigirBancoDeTeste()

// O OpenRouter é de mentira: nenhum teste chama o serviço de verdade nem gasta crédito.
const openrouter = vi.hoisted(() => ({ gerarJson: vi.fn() }))
vi.mock("../../providers/openrouter", async (original) => ({ ...(await original<typeof import("../../providers/openrouter")>()), gerarJson: openrouter.gerarJson }))
// O Jev também: se uma chave dele estiver no ambiente de quem roda os testes, nenhuma chamada sai daqui.
vi.mock("../../providers/jev", async (original) => ({ ...(await original<typeof import("../../providers/jev")>()), chamarJev: vi.fn() }))

const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa03"
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb03"

interface EtiquetaApi {
  id: string
  nome: string
  tipo: string | null
  oculta: boolean
  favorita: boolean
  fotoUrl: string | null
  contagens: { organico: number; anuncios: number; concorrentes: number; buscas: number; paginas: number; criativos: number }
}
interface Selo {
  id: string
  nome: string
  tipo: string | null
  favorita: boolean
}
interface ComSelos {
  id: string
  etiquetas: Selo[]
  etiquetasMais: number
}

describe.skipIf(!bancoLigado)("Etiquetas: pessoas e negócios por projeto", () => {
  let app: Awaited<ReturnType<typeof iniciarApp>>["app"]
  let db: Awaited<ReturnType<typeof iniciarApp>>["db"]
  let schema: typeof import("../../db/schema") & typeof import("./schema")
  let etq: typeof import("./etiquetas")
  let classificarEtiquetas: typeof import("./jobs/classificar-etiquetas").classificarEtiquetas
  let classificarResultadosGoogle: typeof import("./jobs/buscar-google").classificarResultadosGoogle
  let segredos: typeof import("../../segredos")
  let enfileirar: typeof import("../../queue").enfileirar
  let drizzle: typeof import("drizzle-orm")

  const TABELAS = ["etiquetas", "pedido_anuncios", "pedidos", "paginas_google", "buscas_google", "publicacoes", "perfis", "acompanhados", "tarefas", "custos"]
  const limpar = async () => {
    await limparTabelas(TABELAS)
    await db.delete(schema.espacos).where(drizzle.inArray(schema.espacos.id, [A, B]))
  }

  const como =
    (projeto: string) =>
    (caminho: string, init: RequestInit = {}) =>
      app.request(`/api${caminho}`, {
        ...init,
        headers: { Host: "localhost", "X-Projeto": projeto, ...(typeof init.body === "string" ? { "Content-Type": "application/json" } : {}), ...init.headers },
      })
  const doA = como(A)
  const doB = como(B)
  const json = async <T = unknown>(r: Response) => (await r.json()) as T
  const corpo = (dados: unknown) => ({ body: JSON.stringify(dados) })

  // ---- Dados de teste, direto no banco ----

  let n = 0
  /** Cada conta é [rede, usuário, nome que a coleta trouxe]. Sem o terceiro, o nome da conta é o @usuário, como o app grava antes da coleta. */
  const acompanhado = async (espacoId: string, nome: string, contas: ([string, string] | [string, string, string])[] = []) => {
    const [a] = await db.insert(schema.acompanhados).values({ espacoId, nome }).returning()
    for (const [plataforma, usuario, coletado] of contas) await db.insert(schema.perfis).values({ espacoId, acompanhadoId: a!.id, plataforma, usuario, nome: coletado ?? usuario })
    return a!
  }
  const anunciante = async (espacoId: string, nome: string | null, pageId = `pg${++n}`) =>
    (await db.insert(schema.perfis).values({ espacoId, plataforma: "meta_ads", usuario: pageId, nome }).returning())[0]!
  const busca = async (espacoId: string, termo = "curso") =>
    (await db.insert(schema.buscasGoogle).values({ espacoId, termo, pais: "br", idioma: "pt", resultados: 30, status: "buscado" }).returning())[0]!
  const pagina = async (buscaId: string, url: string, tipo: string | null) =>
    (
      await db
        .insert(schema.paginasGoogle)
        .values({ buscaId, posicao: ++n, url, dominio: new URL(url).hostname.replace(/^www\./, ""), tipo: tipo as never })
        .returning()
    )[0]!
  const pedido = async (espacoId: string, tipo: "palavra" | "site", termo: string) =>
    (await db.insert(schema.pedidos).values({ espacoId, tipo, termo, limite: 10, status: "coletado" }).returning())[0]!
  /** Um anúncio do anunciante dentro do pedido. */
  const anuncio = async (pedidoId: string, perfil: { id: string; espacoId: string }) => {
    const [pub] = await db.insert(schema.publicacoes).values({ espacoId: perfil.espacoId, perfilId: perfil.id, externoId: `ad${++n}`, formato: "imagem" }).returning()
    await db.insert(schema.pedidoAnuncios).values({ pedidoId, publicacaoId: pub!.id })
    return pub!
  }

  const sincronizar = (projeto = A) => noProjeto(() => etq.sincronizarEtiquetas(), projeto)
  const nomes = async (projeto = A) =>
    (await db.select({ nome: schema.etiquetas.nome }).from(schema.etiquetas).where(drizzle.eq(schema.etiquetas.espacoId, projeto))).map((e) => e.nome).sort()
  const etiquetaDe = async (nome: string, projeto = A) => {
    const [e] = await db.select().from(schema.etiquetas).where(drizzle.and(drizzle.eq(schema.etiquetas.nome, nome), drizzle.eq(schema.etiquetas.espacoId, projeto)))
    return e!
  }
  const chavesDe = async (etiquetaId: string) =>
    (await db.select({ chave: schema.etiquetaChaves.chave }).from(schema.etiquetaChaves).where(drizzle.eq(schema.etiquetaChaves.etiquetaId, etiquetaId))).map((c) => c.chave).sort()
  /** As tarefas de tipo (uma por lote de até 40 etiquetas), da mais antiga para a mais nova. */
  const tarefasDeClassificacao = async () => db.select().from(schema.tarefas).where(drizzle.eq(schema.tarefas.tipo, "classificar_etiquetas")).orderBy(schema.tarefas.criadoEm)
  const idsDe = (tarefa: { carga: unknown }) => (tarefa.carga as { etiquetaIds: string[] }).etiquetaIds
  /** Os ids de todas as etiquetas que estão em alguma tarefa de tipo. */
  const idsNaFila = async () => (await tarefasDeClassificacao()).flatMap(idsDe)
  /** Tudo o que a sincronização grava, para provar que rodar de novo não muda nada. */
  const foto = async () => ({
    etiquetas: await db.select().from(schema.etiquetas).orderBy(schema.etiquetas.id),
    chaves: await db.select().from(schema.etiquetaChaves).orderBy(schema.etiquetaChaves.chave, schema.etiquetaChaves.espacoId),
    acompanhados: await db.select({ id: schema.acompanhados.id, e: schema.acompanhados.etiquetaId }).from(schema.acompanhados).orderBy(schema.acompanhados.id),
    perfis: await db.select({ id: schema.perfis.id, e: schema.perfis.etiquetaId }).from(schema.perfis).orderBy(schema.perfis.id),
    paginas: await db.select({ id: schema.paginasGoogle.id, e: schema.paginasGoogle.etiquetaId }).from(schema.paginasGoogle).orderBy(schema.paginasGoogle.id),
    pedidos: await db.select({ id: schema.pedidos.id, e: schema.pedidos.etiquetaId }).from(schema.pedidos).orderBy(schema.pedidos.id),
    tarefas: (await tarefasDeClassificacao()).length,
  })

  beforeAll(async () => {
    const iniciado = await iniciarApp(["pesquisa"])
    app = iniciado.app
    db = iniciado.db
    schema = { ...(await import("../../db/schema")), ...(await import("./schema")) }
    drizzle = await import("drizzle-orm")
    etq = await import("./etiquetas")
    ;({ classificarEtiquetas } = await import("./jobs/classificar-etiquetas"))
    ;({ classificarResultadosGoogle } = await import("./jobs/buscar-google"))
    segredos = await import("../../segredos")
    ;({ enfileirar } = await import("../../queue"))
    await segredos.guardarSegredo("openrouter", "chave-de-teste-123")
    // Chave de outra rodada de testes, cifrada com outra chave de criptografia, não se decifra: sem Jev, a classificação das páginas pula.
    await segredos.removerSegredo("jev")
  })

  beforeEach(async () => {
    await limpar()
    await db.insert(schema.espacos).values([
      { id: A, nome: "Projeto A" },
      { id: B, nome: "Projeto B" },
    ])
    openrouter.gerarJson.mockReset()
  })

  afterAll(limpar)

  describe("sincronização", () => {
    it("cria etiqueta de acompanhado, de anunciante da Meta e de domínio de página, e liga cada item", async () => {
      const pedro = await acompanhado(A, "Pedro Sobral", [["instagram", "pedrosobral"]])
      const escola = await anunciante(A, "Escola Alfa")
      const b = await busca(A)
      const paginaVenda = await pagina(b.id, "https://vivadehof.com.br/", "venda_direta")
      const paginaCaptura = await pagina(b.id, "https://www.estetus.com.br/aula", "captura")
      const siteDoPedido = await pedido(A, "site", "clinicasol.com.br")
      const porPalavra = await pedido(A, "palavra", "botox")

      await sincronizar()

      expect(await nomes()).toEqual(["Escola Alfa", "Pedro Sobral", "clinicasol.com.br", "estetus.com.br", "vivadehof.com.br"])
      const [acomp] = await db.select().from(schema.acompanhados).where(drizzle.eq(schema.acompanhados.id, pedro.id))
      expect(acomp!.etiquetaId).toBe((await etiquetaDe("Pedro Sobral")).id)
      // as contas do acompanhado herdam a etiqueta dele
      const [conta] = await db.select().from(schema.perfis).where(drizzle.eq(schema.perfis.acompanhadoId, pedro.id))
      expect(conta!.etiquetaId).toBe((await etiquetaDe("Pedro Sobral")).id)
      const [adv] = await db.select().from(schema.perfis).where(drizzle.eq(schema.perfis.id, escola.id))
      expect(adv!.etiquetaId).toBe((await etiquetaDe("Escola Alfa")).id)
      const paginas = await db.select().from(schema.paginasGoogle)
      expect(paginas.find((p) => p.id === paginaVenda.id)!.etiquetaId).toBe((await etiquetaDe("vivadehof.com.br")).id)
      expect(paginas.find((p) => p.id === paginaCaptura.id)!.etiquetaId).toBe((await etiquetaDe("estetus.com.br")).id)
      const pedidos = await db.select().from(schema.pedidos)
      expect(pedidos.find((p) => p.id === siteDoPedido.id)!.etiquetaId).toBe((await etiquetaDe("clinicasol.com.br")).id)
      // pedido por palavra não tem etiqueta própria: os anúncios dele é que levam a ela
      expect(pedidos.find((p) => p.id === porPalavra.id)!.etiquetaId).toBeNull()
    })

    it("guarda as chaves de cada etiqueta (nome, usuário das contas, domínio) e a prioridade de onde veio o nome", async () => {
      await acompanhado(A, "Pedro Sobral", [
        ["instagram", "pedro_sobral"],
        ["youtube", "@PedroSobral"],
      ])
      await anunciante(A, "Escola Alfa")
      const b = await busca(A)
      await pagina(b.id, "https://vivadehof.com.br/", "venda_direta")
      await sincronizar()

      expect(await chavesDe((await etiquetaDe("Pedro Sobral")).id)).toEqual(["pedrosobral"])
      expect(await chavesDe((await etiquetaDe("Escola Alfa")).id)).toEqual(["escolaalfa"])
      expect(await chavesDe((await etiquetaDe("vivadehof.com.br")).id)).toEqual(["vivadehof"])
      expect((await etiquetaDe("Pedro Sobral")).nomePrioridade).toBe(3)
      expect((await etiquetaDe("Escola Alfa")).nomePrioridade).toBe(2)
      expect((await etiquetaDe("vivadehof.com.br")).nomePrioridade).toBe(1)
    })

    it("enfileira UMA tarefa de tipo para todas as etiquetas visíveis que nasceram na rodada, com 2 tentativas, e não repete na rodada seguinte", async () => {
      await acompanhado(A, "Pedro Sobral")
      await anunciante(A, "Escola Alfa")
      await pedido(A, "site", "clinicasol.com.br")
      await sincronizar()

      const tarefas = await tarefasDeClassificacao()
      expect(tarefas).toHaveLength(1)
      expect(tarefas[0]).toMatchObject({ espacoId: A, maxTentativas: 2, status: "pendente" })
      const ids = await Promise.all(["Pedro Sobral", "Escola Alfa", "clinicasol.com.br"].map(async (nome) => (await etiquetaDe(nome)).id))
      expect(idsDe(tarefas[0]!).sort()).toEqual(ids.sort())
      // a carga é só a lista de ids: a origem de cada nome vem da prioridade dele
      expect(Object.keys(tarefas[0]!.carga as object)).toEqual(["etiquetaIds"])

      await sincronizar()
      expect(await tarefasDeClassificacao()).toHaveLength(1)
    })

    it("uma busca de anúncios com 100 anunciantes novos vira 3 tarefas de tipo (lotes de 40), não 100", async () => {
      for (let i = 1; i <= 100; i++) await anunciante(A, `Anunciante Numero ${String(i).padStart(3, "0")}`)
      await sincronizar()
      const tarefas = await tarefasDeClassificacao()
      expect(tarefas.map((t) => idsDe(t).length)).toEqual([40, 40, 20])
      expect(new Set(await idsNaFila()).size).toBe(100)
    })

    it("junta o nome, o usuário e o domínio da mesma pessoa numa etiqueta só (Pedro Sobral)", async () => {
      await acompanhado(A, "Pedro Sobral", [["instagram", "pedrosobral"]])
      const b = await busca(A)
      await pagina(b.id, "https://pedrosobral.com.br/", "venda_direta")
      await pagina(b.id, "https://blog.pedrosobral.com.br/post", "conteudo")
      const site = await pedido(A, "site", "pedrosobral.com.br")
      await sincronizar()

      expect(await nomes()).toEqual(["Pedro Sobral"])
      const etiqueta = await etiquetaDe("Pedro Sobral")
      const paginas = await db.select().from(schema.paginasGoogle)
      expect(paginas.map((p) => p.etiquetaId)).toEqual([etiqueta.id, etiqueta.id])
      const [pedidoDoSite] = await db.select().from(schema.pedidos).where(drizzle.eq(schema.pedidos.id, site.id))
      expect(pedidoDoSite!.etiquetaId).toBe(etiqueta.id)
      expect(await tarefasDeClassificacao()).toHaveLength(1)
    })

    it("junta pela chave derivada do nome: o trecho antes do ' - ' de 'Gran Cursos Online - Concursos Públicos' é o domínio grancursosonline", async () => {
      await anunciante(A, "Gran Cursos Online - Concursos Públicos")
      const b = await busca(A)
      const p = await pagina(b.id, "https://grancursosonline.com.br/", "venda_direta")
      await sincronizar()

      expect(await nomes()).toEqual(["Gran Cursos Online - Concursos Públicos"])
      const [pg] = await db.select().from(schema.paginasGoogle).where(drizzle.eq(schema.paginasGoogle.id, p.id))
      expect(pg!.etiquetaId).toBe((await etiquetaDe("Gran Cursos Online - Concursos Públicos")).id)
      // a etiqueta nasceu com as duas chaves do nome (a inteira e a do título), e o domínio caiu na segunda
      expect(await chavesDe(pg!.etiquetaId!)).toEqual(["grancursosonline", "grancursosonlineconcursospublicos"])
    })

    it("não cria etiqueta para plataforma, governo, rede social nem página sem tipo (ou de tipo que não é negócio)", async () => {
      const b = await busca(A)
      await pagina(b.id, "https://hotmart.com/produto", "venda_direta")
      await pagina(b.id, "https://pay.kiwify.com.br/x", "venda_direta")
      await pagina(b.id, "https://delegacia.sp.gov.br/", "conteudo")
      await pagina(b.id, "https://www.instagram.com/alguem/", "rede_social")
      await pagina(b.id, "https://semtipo.com.br/", null)
      await pagina(b.id, "https://lojaxyz.com.br/", "marketplace")
      await pagina(b.id, "https://foradoassunto.com.br/", "fora_do_assunto")
      await pedido(A, "site", "wa.me")
      await pedido(A, "site", "instagram.com")
      await pedido(A, "site", "tribunal.jus.br")
      await sincronizar()

      expect(await nomes()).toEqual([])
      expect(await tarefasDeClassificacao()).toHaveLength(0)
      const paginas = await db.select().from(schema.paginasGoogle)
      expect(paginas.every((p) => p.etiquetaId === null)).toBe(true)
    })

    it("não cria etiqueta de anunciante sem nome nem de nome sem letras suficientes", async () => {
      await anunciante(A, null)
      await anunciante(A, "   ")
      await anunciante(A, "AB")
      await acompanhado(A, "Li")
      await sincronizar()
      expect(await nomes()).toEqual([])
    })

    it("endereço de rede social só liga a uma etiqueta que já existe, e nunca cria", async () => {
      await acompanhado(A, "Pedro Sobral", [["instagram", "pedrosobral"]])
      const b = await busca(A)
      const deles = await pagina(b.id, "https://www.instagram.com/pedrosobral/", "rede_social")
      const deOutro = await pagina(b.id, "https://www.instagram.com/desconhecido/", "rede_social")
      const post = await pagina(b.id, "https://www.instagram.com/p/Cabc123/", "rede_social")
      await sincronizar()

      expect(await nomes()).toEqual(["Pedro Sobral"])
      const paginas = await db.select().from(schema.paginasGoogle)
      expect(paginas.find((p) => p.id === deles.id)!.etiquetaId).toBe((await etiquetaDe("Pedro Sobral")).id)
      expect(paginas.find((p) => p.id === deOutro.id)!.etiquetaId).toBeNull()
      expect(paginas.find((p) => p.id === post.id)!.etiquetaId).toBeNull()
    })

    it("é idempotente: rodar de novo (e de novo) não muda nada, nem enfileira outra tarefa", async () => {
      await acompanhado(A, "Pedro Sobral", [["instagram", "pedrosobral"]])
      await anunciante(A, "Escola Alfa")
      const b = await busca(A)
      await pagina(b.id, "https://pedrosobral.com.br/", "venda_direta")
      await pagina(b.id, "https://www.instagram.com/pedrosobral/", "rede_social")
      await pedido(A, "site", "escolaalfa.com.br")
      await sincronizar()
      const primeira = await foto()
      expect(primeira.etiquetas).toHaveLength(2)

      await sincronizar()
      await sincronizar()
      expect(await foto()).toEqual(primeira)
    })

    it("duas sincronizações ao mesmo tempo não duplicam etiqueta (uma rodada de cada vez por projeto)", async () => {
      await acompanhado(A, "Pedro Sobral", [["instagram", "pedrosobral"]])
      await anunciante(A, "Pedro Sobral")
      const b = await busca(A)
      await pagina(b.id, "https://pedrosobral.com.br/", "venda_direta")
      await Promise.all([sincronizar(), sincronizar(), sincronizar(), sincronizar()])
      expect(await nomes()).toEqual(["Pedro Sobral"])
      expect(await tarefasDeClassificacao()).toHaveLength(1)
    })

    it("depois de uma rodada, o item novo que chega entra na etiqueta existente e as contas novas do acompanhado a herdam", async () => {
      const pedro = await acompanhado(A, "Pedro Sobral", [["instagram", "pedrosobral"]])
      await sincronizar()
      const etiqueta = await etiquetaDe("Pedro Sobral")

      await db.insert(schema.perfis).values({ espacoId: A, acompanhadoId: pedro.id, plataforma: "tiktok", usuario: "pedro.sobral.tt", nome: "pedro.sobral.tt" })
      await anunciante(A, "PEDRO SOBRAL")
      await sincronizar()

      const perfis = await db.select().from(schema.perfis)
      expect(perfis.map((p) => p.etiquetaId)).toEqual([etiqueta.id, etiqueta.id, etiqueta.id])
      expect(await nomes()).toEqual(["Pedro Sobral"])
    })

    it("nome melhor vence quando ninguém escreveu o nome à mão: o do acompanhado troca o do domínio", async () => {
      const b = await busca(A)
      await pagina(b.id, "https://pedrosobral.com.br/", "venda_direta")
      await sincronizar()
      expect(await nomes()).toEqual(["pedrosobral.com.br"])
      const antes = await etiquetaDe("pedrosobral.com.br")

      await acompanhado(A, "Pedro Sobral", [["instagram", "pedrosobral"]])
      await sincronizar()
      expect(await nomes()).toEqual(["Pedro Sobral"])
      const depois = await etiquetaDe("Pedro Sobral")
      expect(depois.id).toBe(antes.id)
      expect(depois.nomePrioridade).toBe(3)
      // um nome de prioridade menor que chega depois (a chave derivada "pedrosobral" liga) não troca o melhor
      await anunciante(A, "Pedro Sobral Oficial")
      await sincronizar()
      expect(await nomes()).toEqual(["Pedro Sobral"])
      expect((await etiquetaDe("Pedro Sobral")).id).toBe(antes.id)
    })

    it("nome melhor NÃO vence quando a pessoa escreveu o nome à mão", async () => {
      const b = await busca(A)
      await pagina(b.id, "https://pedrosobral.com.br/", "venda_direta")
      await sincronizar()
      const { id } = await etiquetaDe("pedrosobral.com.br")
      const editada = await doA(`/etiquetas/${id}`, { method: "PATCH", ...corpo({ nome: "Pedro, o mentor" }) })
      expect(editada.status).toBe(200)

      await acompanhado(A, "Pedro Sobral", [["instagram", "pedrosobral"]])
      await sincronizar()
      expect(await nomes()).toEqual(["Pedro, o mentor"])
      const [e] = await db.select().from(schema.etiquetas).where(drizzle.eq(schema.etiquetas.id, id))
      expect(e).toMatchObject({ nome: "Pedro, o mentor", nomeManual: true, nomePrioridade: 1 })
      // o acompanhado entrou na mesma etiqueta mesmo assim
      const [acomp] = await db.select().from(schema.acompanhados)
      expect(acomp!.etiquetaId).toBe(id)
    })

    it("o mesmo nome em dois projetos vira duas etiquetas, e cada sincronização só mexe no projeto dela", async () => {
      for (const projeto of [A, B]) {
        await acompanhado(projeto, "Pedro Sobral", [["instagram", "pedrosobral"]])
        await anunciante(projeto, "Escola Alfa")
      }
      await sincronizar(A)
      expect(await nomes(A)).toEqual(["Escola Alfa", "Pedro Sobral"])
      // o B ainda não foi tocado
      expect(await nomes(B)).toEqual([])
      expect((await db.select().from(schema.acompanhados).where(drizzle.eq(schema.acompanhados.espacoId, B)))[0]!.etiquetaId).toBeNull()

      await sincronizar(B)
      expect(await nomes(B)).toEqual(["Escola Alfa", "Pedro Sobral"])
      const doPedroA = await etiquetaDe("Pedro Sobral", A)
      const doPedroB = await etiquetaDe("Pedro Sobral", B)
      expect(doPedroA.id).not.toBe(doPedroB.id)
      // a mesma chave existe nos dois projetos, cada uma na sua etiqueta
      const chaves = await db.select().from(schema.etiquetaChaves).where(drizzle.eq(schema.etiquetaChaves.chave, "pedrosobral"))
      expect(chaves.map((c) => [c.espacoId, c.etiquetaId]).sort()).toEqual([[A, doPedroA.id], [B, doPedroB.id]].sort())
      // cada projeto vê só as dele
      expect((await json<EtiquetaApi[]>(await doA("/etiquetas"))).map((e) => e.id)).not.toContain(doPedroB.id)
      expect((await json<EtiquetaApi[]>(await doB("/etiquetas"))).map((e) => e.id)).not.toContain(doPedroA.id)
      // uma tarefa por projeto, cada uma com as duas etiquetas do projeto
      const tarefas = await tarefasDeClassificacao()
      expect(tarefas.map((t) => [t.espacoId, idsDe(t).length]).sort()).toEqual([[A, 2], [B, 2]].sort())
    })

    it("ao ligar o servidor, sincroniza cada projeto ativo e deixa o arquivado em paz", async () => {
      await db.update(schema.espacos).set({ arquivadoEm: new Date() }).where(drizzle.eq(schema.espacos.id, B))
      await acompanhado(A, "Pedro Sobral")
      await acompanhado(B, "Maria Souza")
      await etq.sincronizarProjetosAtivos()
      expect(await nomes(A)).toEqual(["Pedro Sobral"])
      expect(await nomes(B)).toEqual([])
    })

    it("falha de etiqueta nunca derruba quem chama (fora de qualquer projeto, a sincronização erra e o gatilho engole)", async () => {
      const erro = vi.spyOn(console, "error").mockImplementation(() => undefined)
      await expect(etq.sincronizarSemFalhar()).resolves.toBeUndefined()
      expect(erro).toHaveBeenCalled()
      erro.mockRestore()
    })

    it("o fim da classificação das páginas do Google dispara a sincronização", async () => {
      const b = await busca(A)
      const p = await pagina(b.id, "https://escolaalfa.com.br/", "venda_direta")
      const tarefa = await noProjeto(() => enfileirar("classificar_resultados_google", { buscaId: b.id }), A)
      await rodarTarefa(tarefa, classificarResultadosGoogle)
      const [pg] = await db.select().from(schema.paginasGoogle).where(drizzle.eq(schema.paginasGoogle.id, p.id))
      expect(pg!.etiquetaId).not.toBeNull()
      expect(await nomes()).toEqual(["escolaalfa.com.br"])
    })
  })

  describe("etiquetas ocultas", () => {
    const estado = async (nome: string) => {
      const e = await etiquetaDe(nome)
      return { oculta: e.oculta, ocultaManual: e.ocultaManual }
    }
    const VISIVEL = { oculta: false, ocultaManual: false }
    const OCULTA_PELO_APP = { oculta: true, ocultaManual: false }

    it("só nasce oculta a etiqueta que veio apenas de página do Google; acompanhado, anunciante e pedido por site nascem visíveis", async () => {
      await acompanhado(A, "Pedro Sobral")
      await anunciante(A, "Escola Alfa")
      await pedido(A, "site", "clinicasol.com.br")
      const b = await busca(A)
      await pagina(b.id, "https://vivadehof.com.br/", "venda_direta")
      await pagina(b.id, "https://www.vivadehof.com.br/outra", "conteudo")
      await pagina(b.id, "https://estetus.com.br/", "captura")
      // o domínio que aparece na busca e também foi pesquisado como site é um concorrente: não fica escondido
      await pagina(b.id, "https://unigranrio.edu.br/", "venda_direta")
      await pedido(A, "site", "unigranrio.edu.br")
      await sincronizar()

      for (const nome of ["Pedro Sobral", "Escola Alfa", "clinicasol.com.br", "unigranrio.edu.br"]) expect(await estado(nome), nome).toEqual(VISIVEL)
      for (const nome of ["vivadehof.com.br", "estetus.com.br"]) expect(await estado(nome), nome).toEqual(OCULTA_PELO_APP)

      // as ocultas somem da lista, que as mostra com ?ocultas=1; a contagem delas continua
      expect((await json<EtiquetaApi[]>(await doA("/etiquetas"))).map((e) => e.nome).sort()).toEqual(["Escola Alfa", "Pedro Sobral", "clinicasol.com.br", "unigranrio.edu.br"])
      const todas = await json<EtiquetaApi[]>(await doA("/etiquetas?ocultas=1"))
      expect(todas.find((e) => e.nome === "vivadehof.com.br")).toMatchObject({ oculta: true, contagens: { paginas: 2, buscas: 1 } })
      // etiqueta oculta não é classificada: só as 4 visíveis entram na fila do tipo
      const tarefas = await tarefasDeClassificacao()
      expect(tarefas).toHaveLength(1)
      expect(idsDe(tarefas[0]!)).toHaveLength(4)
      const ocultas = await Promise.all(["vivadehof.com.br", "estetus.com.br"].map(async (nome) => (await etiquetaDe(nome)).id))
      expect((await idsNaFila()).some((id) => ocultas.includes(id))).toBe(false)
    })

    it("rodar de novo não muda nada, nem a ocultação", async () => {
      const b = await busca(A)
      await pagina(b.id, "https://vivadehof.com.br/", "venda_direta")
      await sincronizar()
      const primeira = await foto()
      await sincronizar()
      await sincronizar()
      expect(await foto()).toEqual(primeira)
      expect(primeira.etiquetas[0]).toMatchObject({ oculta: true, ocultaManual: false })
    })

    it("a etiqueta oculta pelo app aparece quando alguém que se acompanha, um anunciante ou um site pesquisado se liga a ela", async () => {
      const b = await busca(A)
      for (const url of ["https://pedrosobral.com.br/", "https://escolaalfa.com.br/", "https://clinicasol.com.br/"]) await pagina(b.id, url, "venda_direta")
      await sincronizar()
      expect(await estado("pedrosobral.com.br")).toEqual(OCULTA_PELO_APP)
      expect(await estado("escolaalfa.com.br")).toEqual(OCULTA_PELO_APP)
      expect(await estado("clinicasol.com.br")).toEqual(OCULTA_PELO_APP)

      await acompanhado(A, "Pedro Sobral", [["instagram", "pedrosobral"]])
      await anunciante(A, "Escola Alfa")
      await pedido(A, "site", "clinicasol.com.br")
      await sincronizar()

      expect(await nomes()).toEqual(["Escola Alfa", "Pedro Sobral", "clinicasol.com.br"])
      for (const nome of ["Pedro Sobral", "Escola Alfa", "clinicasol.com.br"]) expect(await estado(nome), nome).toEqual(VISIVEL)
    })

    it("ligar página do Google, ou endereço de rede social, nunca muda a ocultação", async () => {
      const b = await busca(A)
      await pagina(b.id, "https://vivadehof.com.br/", "venda_direta")
      await sincronizar()
      expect(await estado("vivadehof.com.br")).toEqual(OCULTA_PELO_APP)

      const outra = await busca(A, "outra busca")
      const nova = await pagina(outra.id, "https://www.vivadehof.com.br/promo", "captura")
      const rede = await pagina(outra.id, "https://www.instagram.com/vivadehof/", "rede_social")
      await sincronizar()
      const { id } = await etiquetaDe("vivadehof.com.br")
      expect((await db.select().from(schema.paginasGoogle).where(drizzle.inArray(schema.paginasGoogle.id, [nova.id, rede.id]))).map((p) => p.etiquetaId)).toEqual([id, id])
      expect(await estado("vivadehof.com.br")).toEqual(OCULTA_PELO_APP)

      // e a visível continua visível quando uma página se liga a ela
      await acompanhado(A, "Pedro Sobral")
      await sincronizar()
      const terceira = await busca(A, "terceira")
      await pagina(terceira.id, "https://pedrosobral.com.br/", "venda_direta")
      await sincronizar()
      expect(await estado("Pedro Sobral")).toEqual(VISIVEL)
    })

    it("o que a pessoa escolheu à mão vale sempre: oculta ou desoculta, e o app não desfaz", async () => {
      const b = await busca(A)
      await pagina(b.id, "https://vivadehof.com.br/", "venda_direta")
      await acompanhado(A, "Pedro Sobral", [["instagram", "pedrosobral"]])
      await sincronizar()
      const hof = await etiquetaDe("vivadehof.com.br")
      const pedro = await etiquetaDe("Pedro Sobral")

      // mudar só o nome não conta como escolher a ocultação
      await doA(`/etiquetas/${hof.id}`, { method: "PATCH", ...corpo({ nome: "Viva de HOF" }) })
      expect(await estado("Viva de HOF")).toEqual(OCULTA_PELO_APP)

      // desocultar à mão: fica visível e o app não esconde de novo, mesmo chegando mais páginas
      const desocultada = await doA(`/etiquetas/${hof.id}`, { method: "PATCH", ...corpo({ oculta: false }) })
      expect(await json<EtiquetaApi>(desocultada)).toMatchObject({ oculta: false })
      expect(await estado("Viva de HOF")).toEqual({ oculta: false, ocultaManual: true })
      const outra = await busca(A, "outra")
      await pagina(outra.id, "https://vivadehof.com.br/promo", "captura")
      await sincronizar()
      expect(await estado("Viva de HOF")).toEqual({ oculta: false, ocultaManual: true })

      // ocultar à mão: o acompanhado que chega depois não faz a etiqueta reaparecer
      await doA(`/etiquetas/${pedro.id}`, { method: "PATCH", ...corpo({ oculta: true }) })
      expect(await estado("Pedro Sobral")).toEqual({ oculta: true, ocultaManual: true })
      await acompanhado(A, "PEDRO SOBRAL")
      await anunciante(A, "Pedro Sobral")
      await pedido(A, "site", "pedrosobral.com.br")
      await sincronizar()
      // (o nome do acompanhado novo vale tanto quanto o da etiqueta e troca o dele, mas a ocultação escolhida fica)
      const [depois] = await db.select().from(schema.etiquetas).where(drizzle.eq(schema.etiquetas.id, pedro.id))
      expect(depois).toMatchObject({ oculta: true, ocultaManual: true })
      expect((await db.select().from(schema.acompanhados).where(drizzle.eq(schema.acompanhados.nome, "PEDRO SOBRAL")))[0]!.etiquetaId).toBe(pedro.id)
    })

    it("juntar: o destino mantém a ocultação própria, e só aparece se estava oculto pelo app e a origem era visível", async () => {
      // [oculta, ocultaManual] do destino e da origem, e se o destino fica oculto depois da junção
      const casos: { destino: [boolean, boolean]; origem: [boolean, boolean]; ficaOculto: boolean }[] = [
        { destino: [true, false], origem: [false, false], ficaOculto: false },
        { destino: [true, false], origem: [false, true], ficaOculto: false },
        { destino: [true, true], origem: [false, false], ficaOculto: true },
        { destino: [true, false], origem: [true, false], ficaOculto: true },
        { destino: [true, false], origem: [true, true], ficaOculto: true },
        { destino: [false, false], origem: [true, false], ficaOculto: false },
        { destino: [false, true], origem: [true, true], ficaOculto: false },
      ]
      for (const [i, c] of casos.entries()) {
        await limpar()
        await db.insert(schema.espacos).values([{ id: A, nome: "Projeto A" }, { id: B, nome: "Projeto B" }])
        const destino = (await db.insert(schema.etiquetas).values({ espacoId: A, nome: "Destino", oculta: c.destino[0], ocultaManual: c.destino[1] }).returning())[0]!
        const origem = (await db.insert(schema.etiquetas).values({ espacoId: A, nome: "Origem", oculta: c.origem[0], ocultaManual: c.origem[1] }).returning())[0]!
        const r = await doA(`/etiquetas/${origem.id}/juntar`, { method: "POST", ...corpo({ comId: destino.id }) })
        expect(r.status, `caso ${i}`).toBe(200)
        expect((await json<EtiquetaApi>(r)).oculta, `caso ${i}: ${JSON.stringify(c)}`).toBe(c.ficaOculto)
        // a escolha da pessoa continua registrada como estava
        expect((await db.select().from(schema.etiquetas).where(drizzle.eq(schema.etiquetas.id, destino.id)))[0]!.ocultaManual, `caso ${i}`).toBe(c.destino[1])
      }
    })

    it("os selos nunca contam as etiquetas ocultas em etiquetasMais", async () => {
      // Uma busca com páginas de 8 domínios: 6 só aparecem na busca (ocultas) e 2 também foram pesquisados como site (visíveis).
      const b = await busca(A, "mercado")
      for (const k of [1, 2, 3, 4, 5, 6, 7, 8]) await pagina(b.id, `https://marca${String.fromCharCode(96 + k).repeat(4)}.com.br/`, "venda_direta")
      await pedido(A, "site", "marcagggg.com.br")
      await pedido(A, "site", "marcahhhh.com.br")
      await sincronizar()

      const lista = await json<ComSelos[]>(await doA("/buscas-google"))
      expect(lista).toHaveLength(1)
      expect(lista[0]!.etiquetas.map((e) => e.nome).sort()).toEqual(["marcagggg.com.br", "marcahhhh.com.br"])
      expect(lista[0]!.etiquetasMais).toBe(0)

      // com todas visíveis, o corte de 6 volta a valer
      for (const e of await db.select().from(schema.etiquetas)) await db.update(schema.etiquetas).set({ oculta: false }).where(drizzle.eq(schema.etiquetas.id, e.id))
      const cheia = (await json<ComSelos[]>(await doA("/buscas-google")))[0]!
      expect(cheia.etiquetas).toHaveLength(6)
      expect(cheia.etiquetasMais).toBe(2)
    })
  })

  describe("tipo em lote: o gancho da chave do OpenRouter e as etiquetas que passam a aparecer", () => {
    let executarGanchos: typeof import("../../servicos").executarGanchos

    const novaEtiqueta = async (espacoId: string, nome: string, extras: Partial<typeof schema.etiquetas.$inferInsert> = {}) =>
      (await db.insert(schema.etiquetas).values({ espacoId, nome, ...extras }).returning())[0]!
    const naFila = async () =>
      db
        .select()
        .from(schema.tarefas)
        .where(drizzle.and(drizzle.eq(schema.tarefas.tipo, "classificar_etiquetas"), drizzle.inArray(schema.tarefas.status, ["pendente", "rodando"])))
        .orderBy(schema.tarefas.criadoEm)
    const unha = (espacoId: string, etiquetaIds: string[], status: "pendente" | "rodando" | "concluida" | "falhou") => ({ espacoId, tipo: "classificar_etiquetas", carga: { etiquetaIds }, status })

    beforeAll(async () => {
      ;({ executarGanchos } = await import("../../servicos"))
    })

    it("enfileira em lotes de 40 as etiquetas visíveis sem tipo e sem escolha da pessoa, em cada projeto ativo", async () => {
      const semTipo = await db
        .insert(schema.etiquetas)
        .values(Array.from({ length: 41 }, (_, i) => ({ espacoId: A, nome: `Sem tipo ${String(i).padStart(2, "0")}` })))
        .returning()
      await novaEtiqueta(A, "Com tipo", { tipo: "negocio" })
      await novaEtiqueta(A, "Escolhida", { tipo: null, tipoManual: true })
      await novaEtiqueta(A, "Escondida", { oculta: true })
      const doOutroProjeto = await novaEtiqueta(B, "Maria Souza")

      expect(await executarGanchos("chave.salva", "openrouter")).toEqual([{ etiquetasNaFila: 42 }])

      const fila = await naFila()
      expect(fila.map((t) => [t.espacoId, idsDe(t).length])).toEqual([[A, 40], [A, 1], [B, 1]])
      expect(fila.every((t) => t.maxTentativas === 2)).toBe(true)
      expect([...idsDe(fila[0]!), ...idsDe(fila[1]!)].sort()).toEqual(semTipo.map((e) => e.id).sort())
      expect(idsDe(fila[2]!)).toEqual([doOutroProjeto.id])
    })

    it("não duplica: pula a etiqueta que já está numa tarefa pendente ou rodando, e uma segunda chamada não enfileira nada", async () => {
      const pendente = await novaEtiqueta(A, "Pendente")
      const rodando = await novaEtiqueta(A, "Rodando")
      const concluida = await novaEtiqueta(A, "Ja rodou sem chave")
      const falhou = await novaEtiqueta(A, "Falhou antes")
      await db.insert(schema.tarefas).values([
        unha(A, [pendente.id, "00000000-0000-4000-8000-000000000001"], "pendente"),
        unha(A, [rodando.id], "rodando"),
        unha(A, [concluida.id], "concluida"),
        unha(A, [falhou.id], "falhou"),
      ])

      expect(await executarGanchos("chave.salva", "openrouter")).toEqual([{ etiquetasNaFila: 2 }])
      const novas = (await naFila()).slice(2)
      expect(novas.flatMap(idsDe).sort()).toEqual([concluida.id, falhou.id].sort())
      expect(await executarGanchos("chave.salva", "openrouter")).toEqual([{ etiquetasNaFila: 0 }])
      expect(await naFila()).toHaveLength(3)
    })

    it("projeto arquivado fica de fora, e chave de outro provedor não faz nada", async () => {
      await novaEtiqueta(A, "Pedro Sobral")
      await novaEtiqueta(B, "Maria Souza")
      await db.update(schema.espacos).set({ arquivadoEm: new Date() }).where(drizzle.eq(schema.espacos.id, B))
      expect(await executarGanchos("chave.salva", "apify")).toEqual([undefined])
      expect(await naFila()).toHaveLength(0)

      expect(await executarGanchos("chave.salva", "openrouter")).toEqual([{ etiquetasNaFila: 1 }])
      expect((await naFila()).map((t) => t.espacoId)).toEqual([A])
    })

    it("a tarefa enfileirada pelo gancho classifica de verdade, com a origem pela prioridade do nome", async () => {
      const pessoa = await novaEtiqueta(A, "Pedro Sobral", { nomePrioridade: 3 })
      const escola = await novaEtiqueta(A, "Escola Alfa", { nomePrioridade: 2 })
      await executarGanchos("chave.salva", "openrouter")
      const [tarefa] = await naFila()
      openrouter.gerarJson.mockResolvedValue({ texto: '{"1":"pessoa","2":"negocio"}', modelo: "m", tokensEntrada: 1, tokensSaida: 1, usd: 0.0001 })
      await rodarTarefa(tarefa!, classificarEtiquetas)
      const tipos = await db.select().from(schema.etiquetas)
      expect(tipos.find((e) => e.id === pessoa.id)!.tipo).toBe("pessoa")
      expect(tipos.find((e) => e.id === escola.id)!.tipo).toBe("negocio")
      const prompt = openrouter.gerarJson.mock.calls[0]![0] as string
      expect(prompt).toContain('1. "Pedro Sobral" (conta que a pessoa acompanha')
      expect(prompt).toContain('2. "Escola Alfa" (página que anuncia na Meta')
    })

    it("etiqueta que passa a aparecer entra na fila: pela regra automática, por desocultar à mão e por juntar", async () => {
      // oculta pelo app (só de página do Google) e depois alcançada por um anunciante: aparece e ganha o lote dela
      const b = await busca(A)
      await pagina(b.id, "https://escolaalfa.com.br/", "venda_direta")
      await pagina(b.id, "https://vivadehof.com.br/", "venda_direta")
      await pagina(b.id, "https://estetus.com.br/", "venda_direta")
      await sincronizar()
      expect(await naFila()).toHaveLength(0)
      await anunciante(A, "Escola Alfa")
      await sincronizar()
      const escola = await etiquetaDe("Escola Alfa")
      expect((await naFila()).map(idsDe)).toEqual([[escola.id]])

      // desocultar à mão põe na fila; desocultar de novo (já na fila) não duplica
      const hof = await etiquetaDe("vivadehof.com.br")
      await doA(`/etiquetas/${hof.id}`, { method: "PATCH", ...corpo({ oculta: false }) })
      expect((await naFila()).map(idsDe)).toEqual([[escola.id], [hof.id]])
      await doA(`/etiquetas/${hof.id}`, { method: "PATCH", ...corpo({ oculta: false }) })
      expect(await naFila()).toHaveLength(2)
      // ocultar não enfileira nada
      await doA(`/etiquetas/${hof.id}`, { method: "PATCH", ...corpo({ oculta: true }) })
      expect(await naFila()).toHaveLength(2)

      // juntar uma etiqueta visível na que está oculta pelo app faz o destino aparecer, e ele entra na fila
      const estetus = await etiquetaDe("estetus.com.br")
      const visivel = await novaEtiqueta(A, "Visivel de outro jeito")
      await doA(`/etiquetas/${visivel.id}/juntar`, { method: "POST", ...corpo({ comId: estetus.id }) })
      expect((await etiquetaDe("estetus.com.br")).oculta).toBe(false)
      expect((await naFila()).map(idsDe)).toEqual([[escola.id], [hof.id], [estetus.id]])
    })

    it("juntar uma origem visível e com tipo no destino oculto: ele aparece já com o tipo da origem e não entra na fila", async () => {
      const oculta = await novaEtiqueta(A, "Oculta pelo app", { oculta: true })
      const visivel = await novaEtiqueta(A, "Visivel com tipo", { tipo: "negocio" })
      await doA(`/etiquetas/${visivel.id}/juntar`, { method: "POST", ...corpo({ comId: oculta.id }) })
      expect(await etiquetaDe("Oculta pelo app")).toMatchObject({ oculta: false, tipo: "negocio" })
      expect(await naFila()).toHaveLength(0)
    })

    it("desocultar não enfileira a etiqueta que já tem tipo, nem a que a pessoa já classificou", async () => {
      const comTipo = await novaEtiqueta(A, "Com tipo", { oculta: true, tipo: "pessoa" })
      const escolhida = await novaEtiqueta(A, "Escolhida", { oculta: true, tipo: null, tipoManual: true })
      for (const e of [comTipo, escolhida]) await doA(`/etiquetas/${e.id}`, { method: "PATCH", ...corpo({ oculta: false }) })
      expect(await naFila()).toHaveLength(0)
    })
  })

  describe("rotas", () => {
    /**
     * Escola Alfa (anunciante da Meta com o domínio escolaalfa.com.br), com 2 anúncios; 3 pedidos por palavra (2 com anúncio dela);
     * 3 pedidos por site (2 do domínio dela, um deles sem nenhum anúncio); 2 buscas do Google com 3 páginas dela.
     * Beta Studio: um acompanhado. outraescola.com.br: o domínio de um pedido por site.
     */
    const cenario = async () => {
      const alfa = await anunciante(A, "Escola Alfa", "111")
      const ad1 = await pedido(A, "palavra", "curso")
      const ad2 = await pedido(A, "palavra", "ingles")
      const ad3 = await pedido(A, "palavra", "outra")
      const site1 = await pedido(A, "site", "escolaalfa.com.br")
      const site2 = await pedido(A, "site", "escolaalfa.com.br")
      const site3 = await pedido(A, "site", "outraescola.com.br")
      const pub1 = await anuncio(ad1.id, alfa)
      await db.insert(schema.pedidoAnuncios).values([{ pedidoId: ad2.id, publicacaoId: pub1.id }])
      await anuncio(ad1.id, alfa)
      await anuncio(site1.id, alfa)
      const b1 = await busca(A, "curso de inglês")
      const b2 = await busca(A, "escola de inglês")
      await pagina(b1.id, "https://escolaalfa.com.br/", "venda_direta")
      await pagina(b1.id, "https://escolaalfa.com.br/blog", "conteudo")
      await pagina(b2.id, "https://www.escolaalfa.com.br/x", "captura")
      const beta = await acompanhado(A, "Beta Studio", [["instagram", "betastudio"]])
      await sincronizar()
      return { alfa, ad1, ad2, ad3, site1, site2, site3, b1, b2, beta }
    }

    it("GET /etiquetas sincroniza antes, devolve o formato combinado e põe as mais cheias primeiro", async () => {
      await acompanhado(A, "Pedro Sobral")
      const resposta = await doA("/etiquetas")
      expect(resposta.status).toBe(200)
      const lista = await json<EtiquetaApi[]>(resposta)
      expect(lista).toEqual([{ id: expect.any(String), nome: "Pedro Sobral", tipo: null, oculta: false, favorita: true, fotoUrl: null, contagens: { organico: 1, anuncios: 0, concorrentes: 0, buscas: 0, paginas: 0, criativos: 0 } }])

      await cenario()
      const cheia = await json<EtiquetaApi[]>(await doA("/etiquetas"))
      // quem se acompanha é favorito e vem primeiro (Beta Studio e Pedro Sobral, pelo nome); depois as mais cheias
      expect(cheia.map((e) => e.nome)).toEqual(["Beta Studio", "Pedro Sobral", "Escola Alfa", "outraescola.com.br"])
    })

    it("a etiqueta traz a foto do acompanhado dela, quando ele tem uma guardada, e a mesma rota de foto de Redes sociais", async () => {
      const comFoto = await acompanhado(A, "Pedro Sobral")
      await acompanhado(A, "Sem Foto Nenhuma")
      await db.update(schema.acompanhados).set({ fotoCaminho: "fotos/instagram/pedrosobral.jpg" }).where(drizzle.eq(schema.acompanhados.id, comFoto.id))
      const lista = await json<EtiquetaApi[]>(await doA("/etiquetas"))
      expect(lista.find((e) => e.nome === "Pedro Sobral")!.fotoUrl).toBe(`/api/acompanhados/${comFoto.id}/foto`)
      expect(lista.find((e) => e.nome === "Sem Foto Nenhuma")!.fotoUrl).toBeNull()
      // o caminho do arquivo nunca sai pela API
      expect(JSON.stringify(lista)).not.toContain("fotos/instagram")
    })

    it("as contagens seguem as regras do desenho", async () => {
      await cenario()
      const lista = await json<EtiquetaApi[]>(await doA("/etiquetas"))
      const por = (nome: string) => lista.find((e) => e.nome === nome)!
      // anuncios: pedidos por palavra com anúncio dela (2). concorrentes: pedidos por site com anúncio dela ou do domínio dela (site1 e
      // site2, cada um uma vez). buscas: com página dela (2). paginas: 3. criativos: 0 (sem o módulo Criação).
      expect(por("Escola Alfa").contagens).toEqual({ organico: 0, anuncios: 2, concorrentes: 2, buscas: 2, paginas: 3, criativos: 0 })
      expect(por("Beta Studio").contagens).toEqual({ organico: 1, anuncios: 0, concorrentes: 0, buscas: 0, paginas: 0, criativos: 0 })
      expect(por("outraescola.com.br").contagens).toEqual({ organico: 0, anuncios: 0, concorrentes: 1, buscas: 0, paginas: 0, criativos: 0 })
    })

    it("GET /etiquetas/:id devolve a etiqueta (oculta ou não) e 404 para id desconhecido", async () => {
      await cenario()
      const { id } = await etiquetaDe("Escola Alfa")
      const e = await json<EtiquetaApi>(await doA(`/etiquetas/${id}`))
      expect(e).toMatchObject({ id, nome: "Escola Alfa", oculta: false, contagens: { anuncios: 2, paginas: 3 } })
      expect((await doA(`/etiquetas/${B}`)).status).toBe(404)
      expect((await doA("/etiquetas/nao-e-uuid")).status).toBe(400)
      await doA(`/etiquetas/${id}`, { method: "PATCH", ...corpo({ oculta: true }) })
      expect((await json<EtiquetaApi>(await doA(`/etiquetas/${id}`))).oculta).toBe(true)
    })

    it("ocultar esconde da lista (que mostra com ?ocultas=1), mas os vínculos e a contagem ficam; não existe apagar", async () => {
      await cenario()
      const { id } = await etiquetaDe("Escola Alfa")
      const r = await doA(`/etiquetas/${id}`, { method: "PATCH", ...corpo({ oculta: true }) })
      expect(r.status).toBe(200)
      expect(await json<EtiquetaApi>(r)).toMatchObject({ oculta: true, contagens: { anuncios: 2, paginas: 3 } })

      expect((await json<EtiquetaApi[]>(await doA("/etiquetas"))).map((e) => e.nome)).not.toContain("Escola Alfa")
      const todas = await json<EtiquetaApi[]>(await doA("/etiquetas?ocultas=1"))
      expect(todas.find((e) => e.id === id)).toMatchObject({ oculta: true })
      expect((await json<EtiquetaApi[]>(await doA("/etiquetas?ocultas=true"))).map((e) => e.id)).toContain(id)
      expect((await json<EtiquetaApi[]>(await doA("/etiquetas?ocultas=0"))).map((e) => e.id)).not.toContain(id)
      expect((await doA("/etiquetas?ocultas=talvez")).status).toBe(400)
      // os vínculos continuam, e a sincronização não recria nem mexe
      expect((await db.select().from(schema.paginasGoogle)).every((p) => p.etiquetaId === id)).toBe(true)
      expect((await doA(`/etiquetas/${id}`, { method: "DELETE" })).status).toBeGreaterThanOrEqual(404)

      await doA(`/etiquetas/${id}`, { method: "PATCH", ...corpo({ oculta: false }) })
      expect((await json<EtiquetaApi[]>(await doA("/etiquetas"))).map((e) => e.id)).toContain(id)
    })

    it("PATCH troca nome e tipo (que viram manuais) e confere os limites", async () => {
      await acompanhado(A, "Pedro Sobral")
      const id = (await json<EtiquetaApi[]>(await doA("/etiquetas")))[0]!.id
      const r = await doA(`/etiquetas/${id}`, { method: "PATCH", ...corpo({ nome: "  Pedro S.  ", tipo: "pessoa" }) })
      expect(r.status).toBe(200)
      expect(await json<EtiquetaApi>(r)).toMatchObject({ id, nome: "Pedro S.", tipo: "pessoa" })
      expect((await db.select().from(schema.etiquetas).where(drizzle.eq(schema.etiquetas.id, id)))[0]).toMatchObject({ nomeManual: true, tipoManual: true })

      // apagar o tipo também é uma escolha manual
      const semTipo = await doA(`/etiquetas/${id}`, { method: "PATCH", ...corpo({ tipo: null }) })
      expect(await json<EtiquetaApi>(semTipo)).toMatchObject({ tipo: null, nome: "Pedro S." })
      expect((await db.select().from(schema.etiquetas).where(drizzle.eq(schema.etiquetas.id, id)))[0]!.tipoManual).toBe(true)

      for (const ruim of [{ nome: "" }, { nome: "   " }, { nome: "x".repeat(81) }, { tipo: "empresa" }, { oculta: "sim" }, { nome: 3 }]) {
        const resposta = await doA(`/etiquetas/${id}`, { method: "PATCH", ...corpo(ruim) })
        expect(resposta.status, JSON.stringify(ruim)).toBe(400)
      }
      expect((await doA(`/etiquetas/${id}`, { method: "PATCH", ...corpo({ nome: "x".repeat(80) }) })).status).toBe(200)
      // corpo vazio não muda nada, mas a etiqueta tem de existir
      expect((await doA(`/etiquetas/${id}`, { method: "PATCH", ...corpo({}) })).status).toBe(200)
      expect((await doA(`/etiquetas/${A}`, { method: "PATCH", ...corpo({}) })).status).toBe(404)
    })

    it("juntar move as chaves e os vínculos das 4 tabelas, apaga a origem e mantém o nome e o tipo do destino", async () => {
      const pedro = await acompanhado(A, "Pedro Sobral", [["instagram", "pedrosobral"]])
      const outra = await anunciante(A, "Mentoria PS")
      const b = await busca(A)
      const pg = await pagina(b.id, "https://mentoriaps.com.br/", "venda_direta")
      const site = await pedido(A, "site", "mentoriaps.com.br")
      await sincronizar()
      const destino = await etiquetaDe("Pedro Sobral")
      const origem = await etiquetaDe("Mentoria PS")
      expect(origem.id).not.toBe(destino.id)
      await doA(`/etiquetas/${destino.id}`, { method: "PATCH", ...corpo({ tipo: "pessoa" }) })
      await doA(`/etiquetas/${origem.id}`, { method: "PATCH", ...corpo({ tipo: "negocio" }) })

      const r = await doA(`/etiquetas/${origem.id}/juntar`, { method: "POST", ...corpo({ comId: destino.id }) })
      expect(r.status).toBe(200)
      expect(await json<EtiquetaApi>(r)).toMatchObject({ id: destino.id, nome: "Pedro Sobral", tipo: "pessoa", contagens: { organico: 1, concorrentes: 1, paginas: 1, buscas: 1 } })

      expect((await db.select().from(schema.etiquetas).where(drizzle.eq(schema.etiquetas.id, origem.id)))).toHaveLength(0)
      expect(await chavesDe(destino.id)).toEqual(["mentoriaps", "pedrosobral"])
      expect((await db.select().from(schema.perfis).where(drizzle.eq(schema.perfis.id, outra.id)))[0]!.etiquetaId).toBe(destino.id)
      expect((await db.select().from(schema.paginasGoogle).where(drizzle.eq(schema.paginasGoogle.id, pg.id)))[0]!.etiquetaId).toBe(destino.id)
      expect((await db.select().from(schema.pedidos).where(drizzle.eq(schema.pedidos.id, site.id)))[0]!.etiquetaId).toBe(destino.id)
      expect((await db.select().from(schema.acompanhados).where(drizzle.eq(schema.acompanhados.id, pedro.id)))[0]!.etiquetaId).toBe(destino.id)
      expect((await doA(`/etiquetas/${origem.id}`)).status).toBe(404)

      // a sincronização seguinte não recria a etiqueta apagada, e o que chega com o nome antigo cai na etiqueta que ficou
      await anunciante(A, "Mentoria PS")
      await sincronizar()
      expect(await nomes()).toEqual(["Pedro Sobral"])
    })

    it("juntar recusa a mesma etiqueta (400) e etiqueta que não é do projeto (404)", async () => {
      await acompanhado(A, "Pedro Sobral")
      await acompanhado(A, "Maria Souza")
      await acompanhado(B, "Joana Lima")
      await sincronizar(A)
      await sincronizar(B)
      const pedro = await etiquetaDe("Pedro Sobral")
      const maria = await etiquetaDe("Maria Souza")
      const joana = await etiquetaDe("Joana Lima", B)

      expect((await doA(`/etiquetas/${pedro.id}/juntar`, { method: "POST", ...corpo({ comId: pedro.id }) })).status).toBe(400)
      expect((await doA(`/etiquetas/${pedro.id}/juntar`, { method: "POST", ...corpo({ comId: joana.id }) })).status).toBe(404)
      expect((await doA(`/etiquetas/${joana.id}/juntar`, { method: "POST", ...corpo({ comId: pedro.id }) })).status).toBe(404)
      expect((await doA(`/etiquetas/${pedro.id}/juntar`, { method: "POST", ...corpo({ comId: A }) })).status).toBe(404)
      expect((await doA(`/etiquetas/${pedro.id}/juntar`, { method: "POST", ...corpo({}) })).status).toBe(400)
      expect((await doA(`/etiquetas/${pedro.id}/juntar`, { method: "POST", ...corpo({ comId: "x" }) })).status).toBe(400)
      // a etiqueta de outro projeto, nas duas pontas, mesmo "juntando com ela mesma", continua parecendo inexistente
      expect((await doA(`/etiquetas/${joana.id}/juntar`, { method: "POST", ...corpo({ comId: joana.id }) })).status).toBe(404)
      // nada mudou
      expect(await nomes(A)).toEqual(["Maria Souza", "Pedro Sobral"])
      expect(await nomes(B)).toEqual(["Joana Lima"])
      // e uma junção que dá certo continua dando
      expect((await doA(`/etiquetas/${maria.id}/juntar`, { method: "POST", ...corpo({ comId: pedro.id }) })).status).toBe(200)
      expect(await nomes(A)).toEqual(["Pedro Sobral"])
    })

    it("juntar duas vezes ao mesmo tempo não quebra: uma junta, a outra não encontra a origem", async () => {
      await acompanhado(A, "Pedro Sobral")
      await acompanhado(A, "Maria Souza")
      await sincronizar()
      const pedro = await etiquetaDe("Pedro Sobral")
      const maria = await etiquetaDe("Maria Souza")
      const respostas = await Promise.all([1, 2].map(() => doA(`/etiquetas/${maria.id}/juntar`, { method: "POST", ...corpo({ comId: pedro.id }) })))
      expect(respostas.map((r) => r.status).sort()).toEqual([200, 404])
    })
  })

  describe("filtros e selos nas listas", () => {
    const cenario = async () => {
      const alfa = await anunciante(A, "Escola Alfa", "111")
      const palavra1 = await pedido(A, "palavra", "curso")
      const palavra2 = await pedido(A, "palavra", "ingles")
      const palavra3 = await pedido(A, "palavra", "outra")
      const site1 = await pedido(A, "site", "escolaalfa.com.br")
      const site2 = await pedido(A, "site", "escolaalfa.com.br")
      const site3 = await pedido(A, "site", "outraescola.com.br")
      await anuncio(palavra1.id, alfa)
      await anuncio(palavra2.id, alfa)
      await anuncio(site1.id, alfa)
      const b1 = await busca(A, "curso de inglês")
      const b2 = await busca(A, "escola de inglês")
      const b3 = await busca(A, "sem etiqueta")
      await pagina(b1.id, "https://escolaalfa.com.br/", "venda_direta")
      await pagina(b2.id, "https://outraescola.com.br/", "captura")
      await pagina(b3.id, "https://exemplo.com.br/", null)
      const beta = await acompanhado(A, "Beta Studio", [["instagram", "betastudio"]])
      const gama = await acompanhado(A, "Gama Filmes")
      await sincronizar()
      return { alfa, palavra1, palavra2, palavra3, site1, site2, site3, b1, b2, b3, beta, gama }
    }

    it("GET /pedidos?etiqueta= filtra pelos anúncios da etiqueta (ou pelo domínio dela) e cada pedido traz os selos", async () => {
      const c = await cenario()
      const alfa = (await etiquetaDe("Escola Alfa")).id
      const outra = (await etiquetaDe("outraescola.com.br")).id

      const todos = await json<ComSelos[]>(await doA("/pedidos"))
      expect(todos).toHaveLength(6)
      const doAlfa = await json<ComSelos[]>(await doA(`/pedidos?etiqueta=${alfa}`))
      expect(doAlfa.map((p) => p.id).sort()).toEqual([c.palavra1.id, c.palavra2.id, c.site1.id, c.site2.id].sort())
      expect((await json<ComSelos[]>(await doA(`/pedidos?etiqueta=${outra}`))).map((p) => p.id)).toEqual([c.site3.id])
      expect(await json<ComSelos[]>(await doA(`/pedidos?etiqueta=${outra}&tipo=palavra`))).toEqual([])
      expect(await json<ComSelos[]>(await doA(`/pedidos?etiqueta=${B}`))).toEqual([])
      expect((await doA("/pedidos?etiqueta=abc")).status).toBe(400)

      const por = (id: string) => todos.find((p) => p.id === id)!
      expect(por(c.palavra1.id)).toMatchObject({ etiquetas: [{ id: alfa, nome: "Escola Alfa", tipo: null }], etiquetasMais: 0 })
      expect(por(c.site1.id).etiquetas.map((e) => e.nome)).toEqual(["Escola Alfa"])
      // o pedido por site sem anúncio ainda mostra o domínio pesquisado
      expect(por(c.site2.id).etiquetas.map((e) => e.nome)).toEqual(["Escola Alfa"])
      expect(por(c.site3.id).etiquetas.map((e) => e.nome)).toEqual(["outraescola.com.br"])
      // sem anúncio nem domínio com etiqueta: lista vazia, e os campos existem
      expect(por(c.palavra3.id)).toMatchObject({ etiquetas: [], etiquetasMais: 0 })
    })

    it("GET /buscas-google?etiqueta= filtra pelas páginas da etiqueta e cada busca traz os selos", async () => {
      const c = await cenario()
      const alfa = (await etiquetaDe("Escola Alfa")).id
      const lista = await json<ComSelos[]>(await doA(`/buscas-google?etiqueta=${alfa}`))
      expect(lista.map((b) => b.id)).toEqual([c.b1.id])
      expect(lista[0]!.etiquetas).toEqual([{ id: alfa, nome: "Escola Alfa", tipo: null, favorita: false }])
      const todas = await json<ComSelos[]>(await doA("/buscas-google"))
      expect(todas).toHaveLength(3)
      expect(todas.find((b) => b.id === c.b2.id)!.etiquetas.map((e) => e.nome)).toEqual(["outraescola.com.br"])
      // busca só com página sem tipo: sem selos
      expect(todas.find((b) => b.id === c.b3.id)).toMatchObject({ etiquetas: [], etiquetasMais: 0 })
      expect(await json<ComSelos[]>(await doA(`/buscas-google?etiqueta=${B}`))).toEqual([])
      expect((await doA("/buscas-google?etiqueta=abc")).status).toBe(400)
    })

    it("GET /acompanhados?etiqueta= filtra pelo acompanhado da etiqueta e cada um traz o selo", async () => {
      const c = await cenario()
      const beta = (await etiquetaDe("Beta Studio")).id
      const lista = await json<ComSelos[]>(await doA(`/acompanhados?etiqueta=${beta}`))
      expect(lista.map((a) => a.id)).toEqual([c.beta.id])
      expect(lista[0]).toMatchObject({ etiquetas: [{ id: beta, nome: "Beta Studio", tipo: null }], etiquetasMais: 0 })
      const todos = await json<(ComSelos & { contas: unknown[] })[]>(await doA("/acompanhados"))
      expect(todos).toHaveLength(2)
      expect(todos.find((a) => a.id === c.gama.id)!.etiquetas.map((e) => e.nome)).toEqual(["Gama Filmes"])
      expect(todos.find((a) => a.id === c.beta.id)!.contas).toHaveLength(1)
      expect(await json<ComSelos[]>(await doA(`/acompanhados?etiqueta=${A}`))).toEqual([])
    })

    it("os selos mostram até 6 etiquetas, as mais frequentes primeiro, sem as ocultas, e dizem quantas ficaram de fora", async () => {
      const grande = await pedido(A, "palavra", "mercado")
      // Anúncios de cada marca no pedido: A 8, B 7, C 6, D 5, E 4, F 3, G 2 e H 2 (G e H empatam, e o nome desempata).
      const pesos = [8, 7, 6, 5, 4, 3, 2, 2]
      for (const [i, peso] of pesos.entries()) {
        const perfil = await anunciante(A, `Nome ${String.fromCharCode(65 + i).repeat(4)}`)
        for (let k = 0; k < peso; k++) await anuncio(grande.id, perfil)
      }
      await sincronizar()

      const selosDoPedido = async () => (await json<ComSelos[]>(await doA("/pedidos"))).find((p) => p.id === grande.id)!
      const cheio = await selosDoPedido()
      expect(cheio.etiquetasMais).toBe(2)
      expect(cheio.etiquetas.map((e) => e.nome)).toEqual(["Nome AAAA", "Nome BBBB", "Nome CCCC", "Nome DDDD", "Nome EEEE", "Nome FFFF"])

      // esconder a segunda sobe as outras: a G entra, e só a H fica de fora
      await doA(`/etiquetas/${(await etiquetaDe("Nome BBBB")).id}`, { method: "PATCH", ...corpo({ oculta: true }) })
      const semSegunda = await selosDoPedido()
      expect(semSegunda.etiquetasMais).toBe(1)
      expect(semSegunda.etiquetas.map((e) => e.nome)).toEqual(["Nome AAAA", "Nome CCCC", "Nome DDDD", "Nome EEEE", "Nome FFFF", "Nome GGGG"])

      // o tipo aparece no selo
      const primeira = await etiquetaDe("Nome AAAA")
      await doA(`/etiquetas/${primeira.id}`, { method: "PATCH", ...corpo({ tipo: "negocio" }) })
      expect((await selosDoPedido()).etiquetas[0]).toEqual({ id: primeira.id, nome: "Nome AAAA", tipo: "negocio", favorita: false })
    })
  })

  describe("tarefa classificar_etiquetas (em lote)", () => {
    const nova = async (nome: string, extras: Partial<typeof schema.etiquetas.$inferInsert> = {}, espacoId = A) =>
      (await db.insert(schema.etiquetas).values({ espacoId, nome, ...extras }).returning())[0]!
    const tarefaDoLote = async (ids: string[], projeto = A) => noProjeto(() => enfileirar("classificar_etiquetas", { etiquetaIds: ids }), projeto)
    const tipoDe = async (id: string) => (await db.select().from(schema.etiquetas).where(drizzle.eq(schema.etiquetas.id, id)))[0]!
    const custosDeEtiqueta = () => db.select().from(schema.custos).where(drizzle.eq(schema.custos.operacao, "classificar_etiquetas"))
    const resposta = (texto: string) => ({ texto, modelo: "google/gemini-3.5-flash-lite", tokensEntrada: 120, tokensSaida: 8, usd: 0.0001 })

    it("uma chamada para o lote inteiro: nomes numerados com a origem, tipos gravados e UM custo no projeto da tarefa", async () => {
      const pedro = await nova("Pedro Sobral", { nomePrioridade: 3 })
      const escola = await nova("Escola Alfa", { nomePrioridade: 2 })
      const site = await nova("vivadehof.com.br", { nomePrioridade: 1 })
      openrouter.gerarJson.mockResolvedValue(resposta('{"1":"pessoa","2":"negocio","3":"negocio"}'))
      await rodarTarefa(await tarefaDoLote([pedro.id, escola.id, site.id]), classificarEtiquetas)

      expect(openrouter.gerarJson).toHaveBeenCalledTimes(1)
      const prompt = openrouter.gerarJson.mock.calls[0]![0] as string
      expect(prompt).toContain('1. "Pedro Sobral" (conta que a pessoa acompanha')
      expect(prompt).toContain('2. "Escola Alfa" (página que anuncia na Meta')
      expect(prompt).toContain('3. "vivadehof.com.br" (endereço de um site')
      expect((await tipoDe(pedro.id)).tipo).toBe("pessoa")
      expect((await tipoDe(escola.id)).tipo).toBe("negocio")
      expect((await tipoDe(site.id)).tipo).toBe("negocio")
      expect(await tipoDe(pedro.id)).toMatchObject({ tipoManual: false })
      expect(await custosDeEtiqueta()).toEqual([
        expect.objectContaining({ espacoId: A, provedor: "openrouter", modelo: "google/gemini-3.5-flash-lite", operacao: "classificar_etiquetas", tokensEntrada: 120, tokensSaida: 8, usd: "0.000100" }),
      ])
    })

    it("lê a resposta com tolerância: cerca de código, acento e maiúsculas", async () => {
      const a = await nova("Escola Alfa")
      const b = await nova("Pedro Sobral")
      openrouter.gerarJson.mockResolvedValue(resposta('```json\n{"1": "Negócio", "2": " PESSOA "}\n```'))
      await rodarTarefa(await tarefaDoLote([a.id, b.id]), classificarEtiquetas)
      expect((await tipoDe(a.id)).tipo).toBe("negocio")
      expect((await tipoDe(b.id)).tipo).toBe("pessoa")
    })

    it("valor inválido ou faltando deixa só aquela etiqueta sem tipo, sem derrubar o lote", async () => {
      // criadas uma depois da outra: o lote é numerado pela ordem de criação
      const ids: string[] = []
      for (const n of ["Um", "Dois", "Tres", "Quatro"]) ids.push((await nova(`Nome ${n}`)).id)
      openrouter.gerarJson.mockResolvedValue(resposta('{"1":"pessoa","2":"empresa","4":"negocio"}'))
      await expect(rodarTarefa(await tarefaDoLote(ids), classificarEtiquetas)).resolves.toBeUndefined()
      expect((await Promise.all(ids.map(tipoDe))).map((e) => e.tipo)).toEqual(["pessoa", null, null, "negocio"])
      expect(await custosDeEtiqueta()).toHaveLength(1)
    })

    it("resposta que não é JSON deixa o lote em branco sem lançar erro, e o custo gasto fica registrado", async () => {
      const e = await nova("Pedro Sobral")
      for (const texto of ["não sei dizer", "", "{quebrado"]) {
        openrouter.gerarJson.mockResolvedValue(resposta(texto))
        await expect(rodarTarefa(await tarefaDoLote([e.id]), classificarEtiquetas), texto).resolves.toBeUndefined()
        expect((await tipoDe(e.id)).tipo, texto).toBeNull()
      }
      expect(await custosDeEtiqueta()).toHaveLength(3)
    })

    it("sem chave do OpenRouter não faz nada e não falha", async () => {
      const e = await nova("Pedro Sobral")
      const tarefa = await tarefaDoLote([e.id])
      await segredos.removerSegredo("openrouter")
      const doAmbiente = process.env.OPENROUTER_API_KEY
      delete process.env.OPENROUTER_API_KEY
      try {
        await expect(rodarTarefa(tarefa, classificarEtiquetas)).resolves.toBeUndefined()
      } finally {
        await segredos.guardarSegredo("openrouter", "chave-de-teste-123")
        if (doAmbiente !== undefined) process.env.OPENROUTER_API_KEY = doAmbiente
      }
      expect(openrouter.gerarJson).not.toHaveBeenCalled()
      expect((await tipoDe(e.id)).tipo).toBeNull()
      expect(await custosDeEtiqueta()).toHaveLength(0)
    })

    it("pula a etiqueta que já tem tipo, a que a pessoa classificou e a que sumiu; sem nenhuma a classificar, não chama o modelo", async () => {
      const pronta = await nova("Ja tem tipo", { tipo: "negocio" })
      const escolhida = await nova("Escolhida", { tipo: null, tipoManual: true })
      const sumida = await nova("Sumida")
      await db.delete(schema.etiquetas).where(drizzle.eq(schema.etiquetas.id, sumida.id))
      await expect(rodarTarefa(await tarefaDoLote([pronta.id, escolhida.id, sumida.id]), classificarEtiquetas)).resolves.toBeUndefined()
      expect(openrouter.gerarJson).not.toHaveBeenCalled()

      // no meio de um lote, quem já está resolvido fica fora do prompt (e a numeração segue só os que vão)
      const sozinha = await nova("Pedro Sobral")
      openrouter.gerarJson.mockResolvedValue(resposta('{"1":"pessoa"}'))
      await rodarTarefa(await tarefaDoLote([pronta.id, sozinha.id, escolhida.id]), classificarEtiquetas)
      const prompt = openrouter.gerarJson.mock.calls[0]![0] as string
      expect(prompt).toContain('1. "Pedro Sobral"')
      expect(prompt).not.toContain("Ja tem tipo")
      expect(prompt).not.toContain("Escolhida")
      expect((await tipoDe(sozinha.id)).tipo).toBe("pessoa")
      expect((await tipoDe(pronta.id)).tipo).toBe("negocio")
      expect((await tipoDe(escolhida.id)).tipo).toBeNull()
    })

    it("etiqueta de outro projeto vale como inexistente para a tarefa", async () => {
      const deB = await nova("Maria Souza", {}, B)
      await expect(rodarTarefa(await tarefaDoLote([deB.id], A), classificarEtiquetas)).resolves.toBeUndefined()
      expect(openrouter.gerarJson).not.toHaveBeenCalled()
      expect((await tipoDe(deB.id)).tipo).toBeNull()
    })

    it("se a pessoa escolhe o tipo enquanto o modelo responde, a escolha dela fica", async () => {
      const escolhida = await nova("Pedro Sobral")
      const outra = await nova("Escola Alfa")
      openrouter.gerarJson.mockImplementation(async () => {
        await doA(`/etiquetas/${escolhida.id}`, { method: "PATCH", ...corpo({ tipo: "negocio" }) })
        return resposta('{"1":"pessoa","2":"pessoa"}')
      })
      await rodarTarefa(await tarefaDoLote([escolhida.id, outra.id]), classificarEtiquetas)
      expect(await tipoDe(escolhida.id)).toMatchObject({ tipo: "negocio", tipoManual: true })
      expect((await tipoDe(outra.id)).tipo).toBe("pessoa")
    })

    it("tarefa sem etiquetaIds falha com mensagem clara, e só os 40 primeiros ids de um lote grande entram na chamada", async () => {
      await expect(rodarTarefa(await noProjeto(() => enfileirar("classificar_etiquetas", {}), A), classificarEtiquetas)).rejects.toThrow(/etiquetaIds/)
      await expect(rodarTarefa(await tarefaDoLote([]), classificarEtiquetas)).rejects.toThrow(/etiquetaIds/)

      const muitas = await db
        .insert(schema.etiquetas)
        .values(Array.from({ length: 45 }, (_, i) => ({ espacoId: A, nome: `Lote ${String(i).padStart(2, "0")}` })))
        .returning()
      openrouter.gerarJson.mockResolvedValue(resposta("{}"))
      await rodarTarefa(await tarefaDoLote(muitas.map((e) => e.id)), classificarEtiquetas)
      const prompt = openrouter.gerarJson.mock.calls[0]![0] as string
      expect(prompt.split("\n").filter((l) => /^\d+\. /.test(l))).toHaveLength(40)
    })
  })

  describe("juntar nomes: só chave igual liga (nome, trecho do título, usuário, domínio, rede)", () => {
    it("o nome com título junta com o nome limpo e com o @usuário: 'Thiago Nigro | O Primo Rico'", async () => {
      await acompanhado(A, "thiagonigro", [["instagram", "thiagonigro"]])
      await anunciante(A, "Thiago Nigro | O Primo Rico")
      await anunciante(A, "Thiago Nigro")
      await sincronizar()
      expect(await nomes()).toEqual(["thiagonigro"])
      const perfis = await db.select().from(schema.perfis)
      expect(perfis.every((p) => p.etiquetaId === perfis[0]!.etiquetaId && p.etiquetaId !== null)).toBe(true)

      // a mesma coisa começando pelo nome com título
      await limpar()
      await db.insert(schema.espacos).values([{ id: A, nome: "Projeto A" }, { id: B, nome: "Projeto B" }])
      await anunciante(A, "Thiago Nigro | O Primo Rico")
      await sincronizar()
      await anunciante(A, "Thiago Nigro")
      await acompanhado(A, "Thiago Nigro", [["instagram", "thiagonigro"]])
      await sincronizar()
      expect(await nomes()).toEqual(["Thiago Nigro"])
    })

    it("'Pedro Sobral | Tráfego Pago' e 'Pedro Sobral Oficial' juntam com 'Pedro Sobral'", async () => {
      await anunciante(A, "Pedro Sobral")
      await anunciante(A, "Pedro Sobral | Tráfego Pago")
      await anunciante(A, "Pedro Sobral Oficial")
      await sincronizar()
      // uma etiqueta só, com os três anunciantes (o nome mostrado entre os de mesma prioridade é o do último que chegou)
      expect(await nomes()).toHaveLength(1)
      const perfis = await db.select().from(schema.perfis)
      expect(perfis).toHaveLength(3)
      expect(new Set(perfis.map((p) => p.etiquetaId)).size).toBe(1)
      expect(perfis[0]!.etiquetaId).not.toBeNull()
    })

    it("'EnglishCentral Brasil' junta com o domínio englishcentral.com, nos dois sentidos de chegada", async () => {
      await anunciante(A, "EnglishCentral Brasil")
      const b = await busca(A)
      await pagina(b.id, "https://englishcentral.com/", "venda_direta")
      await sincronizar()
      expect(await nomes()).toEqual(["EnglishCentral Brasil"])

      await limpar()
      await db.insert(schema.espacos).values([{ id: A, nome: "Projeto A" }, { id: B, nome: "Projeto B" }])
      const b2 = await busca(A)
      await pagina(b2.id, "https://englishcentral.com/", "venda_direta")
      await sincronizar()
      expect(await nomes()).toEqual(["englishcentral.com"])
      await anunciante(A, "EnglishCentral Brasil")
      await sincronizar()
      expect(await nomes()).toEqual(["EnglishCentral Brasil"])
      expect(await chavesDe((await etiquetaDe("EnglishCentral Brasil")).id)).toEqual(["englishcentral", "englishcentralbrasil"])
    })

    it("os três João Pedro viram 3 etiquetas, mesmo com a página instagram.com/joaopedro e rodando várias vezes", async () => {
      await acompanhado(A, "João Pedro Alves")
      await anunciante(A, "João Pedro")
      await anunciante(A, "João Pedro Barbosa")
      const b = await busca(A)
      const rede = await pagina(b.id, "https://www.instagram.com/joaopedro/", "rede_social")
      await sincronizar()
      await sincronizar()
      await anunciante(A, "João Pedro Santos")
      await anunciante(A, "João Pedro Nutricionista")
      await sincronizar()
      await sincronizar()

      expect(await nomes()).toEqual(["João Pedro", "João Pedro Alves", "João Pedro Barbosa", "João Pedro Nutricionista", "João Pedro Santos"])
      // a página da rede liga só na etiqueta cuja chave é igual (a de "João Pedro"), e em nenhuma outra
      const [pg] = await db.select().from(schema.paginasGoogle).where(drizzle.eq(schema.paginasGoogle.id, rede.id))
      expect(pg!.etiquetaId).toBe((await etiquetaDe("João Pedro")).id)
      // cada etiqueta só tem a chave do próprio nome (mais a do usuário que a página trouxe, na que é dela)
      expect(await chavesDe((await etiquetaDe("João Pedro Alves")).id)).toEqual(["joaopedroalves"])
      expect(await chavesDe((await etiquetaDe("João Pedro Barbosa")).id)).toEqual(["joaopedrobarbosa"])
      expect(await chavesDe((await etiquetaDe("João Pedro")).id)).toEqual(["joaopedro"])
    })

    it("a página de rede só liga e nunca vira ímã: o anunciante 'João Pedro Alves' e depois 'João Pedro Barbosa' ficam separados", async () => {
      await anunciante(A, "João Pedro Alves")
      const b = await busca(A)
      const rede = await pagina(b.id, "https://www.instagram.com/joaopedro/", "rede_social")
      await sincronizar()
      await anunciante(A, "João Pedro Barbosa")
      await sincronizar()
      expect(await nomes()).toEqual(["João Pedro Alves", "João Pedro Barbosa"])
      expect((await db.select().from(schema.paginasGoogle).where(drizzle.eq(schema.paginasGoogle.id, rede.id)))[0]!.etiquetaId).toBeNull()
    })

    it("o acompanhado '@joaopedroalves' e o domínio joaopedro.com.br não se juntam, nem com os anunciantes parecidos", async () => {
      await acompanhado(A, "joaopedroalves", [["instagram", "joaopedroalves", "João Pedro Alves"]])
      const b = await busca(A)
      await pagina(b.id, "https://joaopedro.com.br/", "venda_direta")
      await sincronizar()
      await anunciante(A, "João Pedro Barbosa")
      await anunciante(A, "João Pedro Corretor de Imóveis")
      await sincronizar()
      expect(await nomes()).toEqual(["João Pedro Alves", "João Pedro Barbosa", "João Pedro Corretor de Imóveis", "joaopedro.com.br"])
    })

    it("'Dra. Fernanda Lima' (@drafernanda) não junta com 'Dra. Fernanda Costa' nem com os nomes que só começam igual", async () => {
      await acompanhado(A, "Dra. Fernanda Lima", [["instagram", "drafernanda"]])
      for (const nome of ["Dra. Fernanda Costa", "Dra Fernanda Harmonização Facial", "Dra. Fernanda Lima Odontologia"]) await anunciante(A, nome)
      await sincronizar()
      expect(await nomes()).toEqual(["Dra Fernanda Harmonização Facial", "Dra. Fernanda Costa", "Dra. Fernanda Lima", "Dra. Fernanda Lima Odontologia"])
      // já o nome que é igual ao @usuário junta
      await anunciante(A, "Dra Fernanda")
      await sincronizar()
      expect(await nomes()).toHaveLength(4)
    })

    it("'Clínica Sorriso Recife' não junta com 'Clínica Sorriso Campinas' nem com o domínio clinicasorriso.com.br", async () => {
      await anunciante(A, "Clínica Sorriso Recife")
      const b = await busca(A)
      await pagina(b.id, "https://clinicasorriso.com.br/", "venda_direta")
      await sincronizar()
      await anunciante(A, "Clínica Sorriso Campinas")
      await anunciante(A, "Clinica Sorriso Odontologia Porto Alegre")
      await sincronizar()
      expect(await nomes()).toEqual(["Clinica Sorriso Odontologia Porto Alegre", "Clínica Sorriso Campinas", "Clínica Sorriso Recife", "clinicasorriso.com.br"])
    })

    it("'Studio | Maria' não junta com 'Studio | João'", async () => {
      await anunciante(A, "Studio | Maria")
      await anunciante(A, "Studio | João")
      await sincronizar()
      expect(await nomes()).toEqual(["Studio | João", "Studio | Maria"])
    })

    it("nome com título e o nome do acompanhado coletado: 'Dra. Ana Paula | Harmonização Facial' junta com o acompanhado, e 'Dra. Ana Paula Ferreira' não", async () => {
      await acompanhado(A, "draanapaula", [["instagram", "draanapaula", "Dra. Ana Paula | Harmonização Facial"]])
      await anunciante(A, "Dra. Ana Paula Ferreira")
      await anunciante(A, "Dra Ana Paula Mendes Odontologia")
      await anunciante(A, "Dra. Ana Paula")
      await sincronizar()
      // o acompanhado e "Dra. Ana Paula" (a chave do título e a do usuário) são a mesma etiqueta; os outros dois nomes ficam à parte
      expect(await nomes()).toEqual(["Dra Ana Paula Mendes Odontologia", "Dra. Ana Paula Ferreira", "Dra. Ana Paula | Harmonização Facial"])
    })

    it("o HOF: o usuário é um e o nome coletado é outro, e o anunciante com descrição ainda junta pelo título", async () => {
      await acompanhado(A, "julianasilva.hof", [["instagram", "julianasilva.hof", "Dra. Juliana Silva"]])
      await anunciante(A, "Dra. Juliana Silva - Harmonização Orofacial")
      await sincronizar()
      expect(await nomes()).toEqual(["Dra. Juliana Silva"])
    })

    it("domínio de setor desconhecido (x.xyz.br) e de plataforma não criam etiqueta; dois escritórios .adv.br criam duas", async () => {
      const b = await busca(A)
      await pagina(b.id, "https://clinicaum.xyz.br/", "venda_direta")
      await pagina(b.id, "https://clinicadois.xyz.br/", "venda_direta")
      await pagina(b.id, "https://ingresso.sympla.com.br/x", "venda_direta")
      await pagina(b.id, "https://silvaadvogados.adv.br/", "captura")
      await pagina(b.id, "https://souzaadvocacia.adv.br/", "captura")
      await pagina(b.id, "https://lojadaana.lojavirtualnuvem.com.br/", "venda_direta")
      await pagina(b.id, "https://casadobolo.lojavirtualnuvem.com.br/", "venda_direta")
      await sincronizar()
      expect(await nomes()).toEqual(["casadobolo", "lojadaana", "silvaadvogados.adv.br", "souzaadvocacia.adv.br"])
    })

    it("o acompanhado '@opedrosobral' dá no mesmo resultado se a sincronização rodou antes ou depois da coleta, e rodar de novo não muda nada", async () => {
      // Projeto A: a etiqueta nasce ANTES da coleta, o nome coletado chega depois, e só então aparece o anunciante.
      const a = await acompanhado(A, "opedrosobral", [["instagram", "opedrosobral"]])
      await sincronizar()
      expect(await nomes()).toEqual(["opedrosobral"])
      await db.update(schema.perfis).set({ nome: "Pedro Sobral" }).where(drizzle.eq(schema.perfis.acompanhadoId, a.id))
      await sincronizar()
      expect(await nomes()).toEqual(["Pedro Sobral"])
      await anunciante(A, "Pedro Sobral")
      await sincronizar()
      expect(await nomes()).toEqual(["Pedro Sobral"])
      const chavesDoA = await chavesDe((await etiquetaDe("Pedro Sobral")).id)

      // Projeto B: os mesmos dados, mas a sincronização só roda DEPOIS da coleta e do anunciante.
      const b = await acompanhado(B, "opedrosobral", [["instagram", "opedrosobral", "Pedro Sobral"]])
      await anunciante(B, "Pedro Sobral")
      await sincronizar(B)
      expect(await nomes(B)).toEqual(["Pedro Sobral"])
      expect(await chavesDe((await etiquetaDe("Pedro Sobral", B)).id)).toEqual(chavesDoA)
      expect((await db.select().from(schema.acompanhados).where(drizzle.eq(schema.acompanhados.id, b.id)))[0]!.etiquetaId).toBe((await etiquetaDe("Pedro Sobral", B)).id)

      // duas rodadas seguidas sem dado novo não mudam nada
      const antes = await foto()
      await sincronizar()
      await sincronizar(B)
      expect(await foto()).toEqual(antes)
    })

    it("a conta adicionada depois também ensina o @usuário dela à etiqueta do acompanhado", async () => {
      const pedro = await acompanhado(A, "Pedro Sobral", [["instagram", "pedrosobral"]])
      await sincronizar()
      expect(await chavesDe((await etiquetaDe("Pedro Sobral")).id)).toEqual(["pedrosobral"])

      await db.insert(schema.perfis).values({ espacoId: A, acompanhadoId: pedro.id, plataforma: "youtube", usuario: "PedroSobralTV", nome: "PedroSobralTV" })
      await sincronizar()
      expect(await chavesDe((await etiquetaDe("Pedro Sobral")).id)).toEqual(["pedrosobral", "pedrosobraltv"])
      // e a página do canal, que antes não achava ninguém, agora liga
      const b = await busca(A)
      const canal = await pagina(b.id, "https://www.youtube.com/@pedrosobraltv", "rede_social")
      await sincronizar()
      expect((await db.select().from(schema.paginasGoogle).where(drizzle.eq(schema.paginasGoogle.id, canal.id)))[0]!.etiquetaId).toBe((await etiquetaDe("Pedro Sobral")).id)
    })

    it("chave que já é de outra etiqueta nunca é movida: o usuário de uma conta nova que é a chave de outra etiqueta fica onde estava", async () => {
      const ana = await acompanhado(A, "Ana Lima")
      await acompanhado(A, "Bia Souza")
      await sincronizar()
      expect(await nomes()).toEqual(["Ana Lima", "Bia Souza"])
      await db.insert(schema.perfis).values({ espacoId: A, acompanhadoId: ana.id, plataforma: "instagram", usuario: "biasouza", nome: "biasouza" })
      await sincronizar()
      expect(await chavesDe((await etiquetaDe("Ana Lima")).id)).toEqual(["analima"])
      expect(await chavesDe((await etiquetaDe("Bia Souza")).id)).toEqual(["biasouza"])
      expect(await nomes()).toEqual(["Ana Lima", "Bia Souza"])
    })

    it("o acompanhado com o nome do @usuário e o nome coletado vira 'Pedro Sobral' e junta com o anunciante 'Pedro Sobral'", async () => {
      const a = await acompanhado(A, "pedrosobral", [["instagram", "pedrosobral", "Pedro Sobral"]])
      await anunciante(A, "Pedro Sobral")
      await sincronizar()

      expect(await nomes()).toEqual(["Pedro Sobral"])
      const e = await etiquetaDe("Pedro Sobral")
      expect((await db.select().from(schema.acompanhados).where(drizzle.eq(schema.acompanhados.id, a.id)))[0]!.etiquetaId).toBe(e.id)
      expect(e.nomePrioridade).toBe(3)
      expect((await db.select().from(schema.perfis)).every((p) => p.etiquetaId === e.id)).toBe(true)
    })

    it("o nome do acompanhado vale quando não é só o @usuário, e o nome coletado também vira chave para juntar", async () => {
      await acompanhado(A, "Pedro Sobral Mentor", [["instagram", "psobral", "Pedro S. | Mentor"]])
      await sincronizar()
      expect(await nomes()).toEqual(["Pedro Sobral Mentor"])
      await anunciante(A, "Pedro S. | Mentor")
      await sincronizar()
      expect(await nomes()).toEqual(["Pedro Sobral Mentor"])
    })

    it("o nome só do @usuário sem nome coletado fica como está", async () => {
      await acompanhado(A, "pedrosobral", [["instagram", "pedrosobral"]])
      await sincronizar()
      expect(await nomes()).toEqual(["pedrosobral"])
    })

    it("quando o nome coletado chega DEPOIS de a etiqueta nascer com o @usuário, ela passa a ter o nome coletado (uma vez), e o nome escrito à mão nunca é trocado", async () => {
      const a = await acompanhado(A, "pedrosobral", [["instagram", "pedrosobral"]])
      await sincronizar()
      expect(await nomes()).toEqual(["pedrosobral"])

      await db.update(schema.perfis).set({ nome: "Pedro Sobral" }).where(drizzle.eq(schema.perfis.acompanhadoId, a.id))
      await sincronizar()
      expect(await nomes()).toEqual(["Pedro Sobral"])
      const primeira = await foto()
      await sincronizar()
      expect(await foto()).toEqual(primeira)

      const e = await etiquetaDe("Pedro Sobral")
      await doA(`/etiquetas/${e.id}`, { method: "PATCH", ...corpo({ nome: "Pedro, o mentor" }) })
      await db.update(schema.perfis).set({ nome: "Pedro Sobral Oficial" }).where(drizzle.eq(schema.perfis.acompanhadoId, a.id))
      await sincronizar()
      expect(await nomes()).toEqual(["Pedro, o mentor"])
    })

    it("nome de prioridade igual ou menor não troca o nome da etiqueta: vale o primeiro, e o nome não oscila entre rodadas", async () => {
      await acompanhado(A, "Pedro Sobral")
      await sincronizar()
      await acompanhado(A, "PEDRO SOBRAL")
      await sincronizar()
      expect(await nomes()).toEqual(["Pedro Sobral"])
      await anunciante(A, "pedro sobral")
      const b = await busca(A)
      await pagina(b.id, "https://pedrosobral.com.br/", "venda_direta")
      await sincronizar()
      expect(await nomes()).toEqual(["Pedro Sobral"])
      const antes = await foto()
      await sincronizar()
      expect(await foto()).toEqual(antes)
    })
  })

  describe("juntar herda o tipo e a prioridade do nome", () => {
    const nova = async (nome: string, extras: Partial<typeof schema.etiquetas.$inferInsert>) => (await db.insert(schema.etiquetas).values({ espacoId: A, nome, ...extras }).returning())[0]!
    const juntar = async (origem: { id: string }, destino: { id: string }) => {
      const r = await doA(`/etiquetas/${origem.id}/juntar`, { method: "POST", ...corpo({ comId: destino.id }) })
      expect(r.status).toBe(200)
      return (await db.select().from(schema.etiquetas).where(drizzle.eq(schema.etiquetas.id, destino.id)))[0]!
    }

    it("o destino sem tipo e sem escolha herda o tipo da origem, e a prioridade do nome vira a maior das duas", async () => {
      const destino = await nova("Destino", { nomePrioridade: 1 })
      const origem = await nova("Origem", { nomePrioridade: 3, tipo: "pessoa" })
      expect(await juntar(origem, destino)).toMatchObject({ tipo: "pessoa", tipoManual: false, nomePrioridade: 3, nome: "Destino" })
    })

    it("herda também a escolha da pessoa: tipo manual, ou tipo apagado à mão", async () => {
      const d1 = await nova("Destino um", {})
      const o1 = await nova("Origem um", { tipo: "negocio", tipoManual: true })
      expect(await juntar(o1, d1)).toMatchObject({ tipo: "negocio", tipoManual: true })
      const d2 = await nova("Destino dois", {})
      const o2 = await nova("Origem dois", { tipo: null, tipoManual: true })
      expect(await juntar(o2, d2)).toMatchObject({ tipo: null, tipoManual: true })
    })

    it("o destino com tipo, ou com escolha manual, mantém o que tem", async () => {
      const comTipo = await nova("Com tipo", { tipo: "negocio", nomePrioridade: 3 })
      const o1 = await nova("Origem um", { tipo: "pessoa", nomePrioridade: 1 })
      expect(await juntar(o1, comTipo)).toMatchObject({ tipo: "negocio", tipoManual: false, nomePrioridade: 3 })
      const escolhido = await nova("Escolhido", { tipo: null, tipoManual: true })
      const o2 = await nova("Origem dois", { tipo: "pessoa" })
      expect(await juntar(o2, escolhido)).toMatchObject({ tipo: null, tipoManual: true })
    })

    it("origem sem tipo não muda o destino sem tipo (a classificação em lote ainda vale para ele)", async () => {
      const destino = await nova("Destino", { nomePrioridade: 2 })
      const origem = await nova("Origem", { nomePrioridade: 1 })
      expect(await juntar(origem, destino)).toMatchObject({ tipo: null, tipoManual: false, nomePrioridade: 2 })
    })
  })
})
