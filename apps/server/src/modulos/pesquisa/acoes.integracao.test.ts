/**
 * As ações que as rotas da Pesquisa e o módulo Funil compartilham (criar busca, varrer, ler, pedir anúncios), com o Apify, o Jev e o
 * OpenRouter de mentira: o resultado tipado de cada uma, a reivindicação atômica, o pedido `semLeitura` e a leitura `semSintese`.
 * Como rodar: veja testes/ajuda-integracao.ts.
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import { bancoLigado, exigirBancoDeTeste, iniciarApp, limparTabelas, noProjeto, rodarTarefa } from "../../testes/ajuda-integracao"

exigirBancoDeTeste()

// Nenhum teste fala com um serviço de verdade: as chaves que o ambiente desta máquina tiver (e que o app aceita como alternativa às
// guardadas) não valem aqui. As que o teste precisa são guardadas no banco de teste.
for (const nome of ["OPENROUTER_API_KEY", "TYPESAFE_API_KEY", "JEV_API_KEY", "APIFY_TOKEN", "IZI_API_KEY"]) delete process.env[nome]

const mocks = vi.hoisted(() => ({
  esperarColeta: vi.fn(),
  baixarItens: vi.fn(),
  iniciarColetaAnuncios: vi.fn(),
  iniciarLeituraDePaginas: vi.fn(),
  gerarJson: vi.fn(),
  chamarJev: vi.fn(),
  conjuntos: {} as Record<string, unknown[]>,
}))
vi.mock("../../providers/apify", () => ({ esperarColeta: mocks.esperarColeta, baixarItens: mocks.baixarItens, chamar: vi.fn() }))
vi.mock("./providers/apify-anuncios", () => ({ iniciarColetaAnuncios: mocks.iniciarColetaAnuncios }))
vi.mock("./providers/apify-google", async (original) => ({ ...(await original<typeof import("./providers/apify-google")>()), iniciarLeituraDePaginas: mocks.iniciarLeituraDePaginas }))
vi.mock("../../providers/jev", async (original) => ({ ...(await original<typeof import("../../providers/jev")>()), chamarJev: mocks.chamarJev }))
vi.mock("../../providers/openrouter", async (original) => ({ ...(await original<typeof import("../../providers/openrouter")>()), gerarJson: mocks.gerarJson }))

const segundos = (iso: string) => Math.floor(new Date(iso).getTime() / 1000)
const anuncio = (id: string, pagina: string, destino: string, formato: "IMAGE" | "VIDEO" | "CAROUSEL" = "IMAGE") => ({
  adArchiveID: id,
  pageID: pagina,
  pageName: `Anunciante ${pagina}`,
  isActive: true,
  startDate: segundos("2026-09-01T10:00:00Z"),
  collationCount: 1,
  snapshot: {
    caption: new URL(destino).hostname,
    displayFormat: formato,
    title: "Curso de HOF",
    body: { text: "Inscrições abertas." },
    linkUrl: destino,
    images: formato === "IMAGE" ? [{ originalImageUrl: `https://scontent.xx.fbcdn.net/${id}.jpg` }] : [],
    videos: formato === "VIDEO" ? [{ videoHdUrl: `https://video.xx.fbcdn.net/${id}.mp4`, videoPreviewImageUrl: `https://scontent.xx.fbcdn.net/${id}.jpg` }] : [],
    cards: formato === "CAROUSEL" ? [{ originalImageUrl: `https://scontent.xx.fbcdn.net/${id}-1.jpg` }, { originalImageUrl: `https://scontent.xx.fbcdn.net/${id}-2.jpg` }] : [],
  },
})

const DESCRICAO = {
  idioma: "pt",
  resumo: "Curso",
  promessaPrincipal: "Aprenda HOF",
  publico: "Dentistas",
  oferta: { descricao: "Curso", preco: "R$ 97", condicoes: [], garantia: "" },
  provasSociais: [],
  objecoesTratadas: [],
  estrutura: ["promessa"],
  chamadas: [{ texto: "Quero", destino: "compra" }],
  urgencia: "",
  tomDeVoz: "direto",
  incerto: [],
}

const TEXTO_DA_PAGINA = `Texto da página de venda. ${"Conteúdo do curso. ".repeat(30)}`

describe.skipIf(!bancoLigado)("Pesquisa: ações compartilhadas com as rotas e com o Funil", () => {
  let pedir: Awaited<ReturnType<typeof iniciarApp>>["pedir"]
  let db: Awaited<ReturnType<typeof iniciarApp>>["db"]
  let schema: typeof import("../../db/schema") & typeof import("./schema")
  let acoesGoogle: typeof import("./acoes-google")
  let acoesPedidos: typeof import("./acoes-pedidos")
  let jobsLeitura: typeof import("./jobs/paginas-google")
  let coletarAnuncios: typeof import("./jobs/coletar-anuncios").coletarAnuncios
  let segredos: typeof import("../../segredos")
  let eq: typeof import("drizzle-orm").eq

  const json = async <T = Record<string, unknown>>(r: Response) => (await r.json()) as T
  const tarefasDe = (tipo: string) => db.select().from(schema.tarefas).where(eq(schema.tarefas.tipo, tipo))

  /** Uma busca já terminada, com páginas de venda (e uma rede social), direto no banco. */
  async function buscaPronta(extra: Record<string, unknown> = {}) {
    const [busca] = await db.insert(schema.buscasGoogle).values({ espacoId: (await import("../../db")).ESPACO_PADRAO, termo: "curso de hof", pais: "br", idioma: "pt", resultados: 30, status: "buscado", ...extra }).returning()
    const paginas = await db
      .insert(schema.paginasGoogle)
      .values([
        { buscaId: busca!.id, posicao: 1, url: "https://cursohof.com.br/", dominio: "cursohof.com.br", tipo: "venda_direta" as const },
        { buscaId: busca!.id, posicao: 2, url: "https://hofpro.com.br/", dominio: "hofpro.com.br", tipo: "captura" as const },
        { buscaId: busca!.id, posicao: 3, url: "https://www.instagram.com/hof/", dominio: "instagram.com", tipo: "rede_social" as const },
      ])
      .returning()
    return { busca: busca!, paginas: paginas! }
  }

  beforeAll(async () => {
    ;({ pedir, db } = await iniciarApp(["pesquisa"]))
    schema = { ...(await import("../../db/schema")), ...(await import("./schema")) }
    ;({ eq } = await import("drizzle-orm"))
    acoesGoogle = await import("./acoes-google")
    acoesPedidos = await import("./acoes-pedidos")
    jobsLeitura = await import("./jobs/paginas-google")
    ;({ coletarAnuncios } = await import("./jobs/coletar-anuncios"))
    segredos = await import("../../segredos")
    const { definirOrcamentoUsdDia } = await import("../../ajustes")
    await definirOrcamentoUsdDia(1000)
    // O banco é dividido com outros arquivos de teste, e a chave cifrada de um deles não abre aqui: sem Jev, a leitura segue sem classificar.
    await segredos.removerSegredo("jev")
  })

  beforeEach(async () => {
    await limparTabelas(["etiquetas", "paginas_google", "buscas_google", "pedido_anuncios", "pedidos", "publicacoes", "perfis", "tarefas", "custos"])
    await segredos.guardarSegredo("apify", "token-de-teste-123")
    await segredos.guardarSegredo("openrouter", "chave-de-teste-123")
    mocks.conjuntos = {}
    mocks.iniciarColetaAnuncios.mockReset().mockResolvedValue({ id: "run-ads", status: "RUNNING", defaultDatasetId: "ds-ads" })
    mocks.iniciarLeituraDePaginas.mockReset().mockResolvedValue({ id: "run-paginas", status: "RUNNING", defaultDatasetId: "ds-ads" })
    mocks.esperarColeta.mockReset().mockImplementation(async (id: string) => ({ id, status: "SUCCEEDED", defaultDatasetId: "ds-ads", usageTotalUsd: 0.058 }))
    mocks.baixarItens.mockReset().mockImplementation(async (dataset: string) => mocks.conjuntos[dataset] ?? [])
    // Sem a chave do Jev (nenhuma foi guardada), a leitura segue sem classificar: se o Jev for chamado, o teste grita.
    mocks.chamarJev.mockReset().mockRejectedValue(new Error("o Jev não deve ser chamado neste teste"))
    mocks.gerarJson.mockReset().mockResolvedValue({ texto: JSON.stringify(DESCRICAO), modelo: "google/gemini-3.5-flash-lite", tokensEntrada: 5000, tokensSaida: 600, usd: 0.0031 })
  })

  describe("pedido de anúncios sem a leitura de cada anúncio", () => {
    const ANUNCIOS = [
      anuncio("7100000000001", "111", "https://cursohof.com.br/oferta", "IMAGE"),
      anuncio("7100000000002", "222", "https://cursohof.com.br/oferta", "VIDEO"),
      anuncio("7100000000003", "333", "https://www.cursohof.com.br/outra", "CAROUSEL"),
    ]
    const criar = async (corpo: Record<string, unknown>) => {
      const r = await pedir("/pedidos", { method: "POST", body: JSON.stringify({ tipo: "site", termo: "cursohof.com.br", limite: 15, ...corpo }) })
      return { status: r.status, corpo: await json<{ id?: string; erro?: string }>(r) }
    }
    const rodarColeta = async () => {
      const [tarefa] = await tarefasDe("coletar_anuncios")
      await rodarTarefa(tarefa!, coletarAnuncios)
    }

    it("a coleta guarda o que a Meta devolve e não enfileira a baixa da mídia nem a leitura por IA de nenhum anúncio", async () => {
      mocks.conjuntos["ds-ads"] = ANUNCIOS
      const r = await criar({ semLeitura: true })
      expect(r.status).toBe(202)
      await rodarColeta()

      const pubs = await db.select().from(schema.publicacoes)
      expect(pubs).toHaveLength(3)
      // os dados do anúncio estão lá, e a tela não os conta como "em leitura"
      expect(pubs.map((p) => p.formato).sort()).toEqual(["carrossel", "imagem", "video"])
      expect(pubs.every((p) => p.anuncio?.dominio === "cursohof.com.br" && p.statusLeitura === "sem_leitor")).toBe(true)
      expect(pubs.every((p) => !p.capaCaminho && !p.midiaCaminho)).toBe(true)
      expect(await tarefasDe("baixar_midia")).toHaveLength(0)
      expect(await tarefasDe("ler_publicacao")).toHaveLength(0)

      const detalhe = await json<{ pedido: { status: string; semLeitura: boolean }; progresso: { emAndamento: number; lidas: number }; resumo: { total: number } }>(await pedir(`/pedidos/${r.corpo.id}`))
      expect(detalhe.pedido).toMatchObject({ status: "coletado", semLeitura: true })
      expect(detalhe.progresso).toMatchObject({ emAndamento: 0, lidas: 0 })
      expect(detalhe.resumo.total).toBe(3)
    })

    it("o mesmo pedido sem a opção continua baixando a mídia e lendo (a refatoração não mudou o comportamento de sempre)", async () => {
      mocks.conjuntos["ds-ads"] = ANUNCIOS
      const r = await criar({})
      expect(r.status).toBe(202)
      await rodarColeta()
      expect(await tarefasDe("baixar_midia")).toHaveLength(3)
      const pubs = await db.select().from(schema.publicacoes)
      expect(pubs.every((p) => p.statusLeitura === "pendente")).toBe(true)
      const [pedido] = await db.select().from(schema.pedidos)
      expect(pedido).toMatchObject({ semLeitura: false })
    })

    it("a estimativa guardada só tem a coleta (sem a leitura), e o pedido sem leitura não exige a chave do OpenRouter", async () => {
      await segredos.removerSegredo("openrouter")
      const comLeitura = await criar({})
      expect(comLeitura.status).toBe(409)
      expect(comLeitura.corpo.erro).toMatch(/OpenRouter/)

      const semLeitura = await criar({ semLeitura: true })
      expect(semLeitura.status).toBe(202)
      const [pedido] = await db.select().from(schema.pedidos)
      // 15 anúncios, o dobro buscado por site, a US$ 0,0058 cada: só a coleta
      expect(Number(pedido!.estimativaUsd)).toBeCloseTo(15 * 2 * 0.0058, 4)
      const [tarefa] = await tarefasDe("coletar_anuncios")
      expect((tarefa!.carga as { tetoUsd: number }).tetoUsd).toBeCloseTo(15 * 2 * 0.0058 * 1.5, 3)
    })

    it("semLeitura precisa ser verdadeiro ou falso", async () => {
      expect((await criar({ semLeitura: "sim" })).status).toBe(400)
    })
  })

  describe("criarPedidoDeAnuncios e criarBuscaGoogle devolvem resultado tipado, com o status e a mensagem da rota", () => {
    it("recusas do pedido: site inválido, país inválido, falta de chave e limite do dia", async () => {
      const dados = { tipo: "site" as const, termo: "cursohof.com.br", limite: 15, incluirVideos: true, apenasAtivos: true }
      const sem = await noProjeto(() => acoesPedidos.criarPedidoDeAnuncios({ ...dados, termo: "isso não é um site" }))
      expect(sem).toMatchObject({ ok: false, status: 400, codigo: "site_invalido" })
      const pais = await noProjeto(() => acoesPedidos.criarPedidoDeAnuncios({ ...dados, pais: "xx" }))
      expect(pais).toMatchObject({ ok: false, status: 400, codigo: "pais_invalido" })

      await segredos.removerSegredo("apify")
      const semApify = await noProjeto(() => acoesPedidos.criarPedidoDeAnuncios({ ...dados, semLeitura: true }))
      expect(semApify).toMatchObject({ ok: false, status: 409, codigo: "falta_apify", erro: "Falta a chave do Apify. Cole em Configurações." })
      await segredos.guardarSegredo("apify", "token-de-teste-123")

      const { definirOrcamentoUsdDia } = await import("../../ajustes")
      await definirOrcamentoUsdDia(0.1)
      const limite = await noProjeto(() => acoesPedidos.criarPedidoDeAnuncios(dados))
      expect(limite).toMatchObject({ ok: false, status: 409, codigo: "limite_do_dia" })
      await definirOrcamentoUsdDia(1000)
      expect(await db.select().from(schema.pedidos)).toHaveLength(0)
      expect(await tarefasDe("coletar_anuncios")).toHaveLength(0)
    })

    it("com o mesmo id, a segunda chamada não cria outro pedido nem enfileira outra coleta (ao mesmo tempo também)", async () => {
      const id = "11111111-1111-4111-8111-111111111111"
      const dados = { id, tipo: "site" as const, termo: "cursohof.com.br", limite: 15, incluirVideos: true, apenasAtivos: true, semLeitura: true }
      const resultados = await Promise.all([1, 2, 3].map(() => noProjeto(() => acoesPedidos.criarPedidoDeAnuncios(dados))))
      expect(resultados.every((r) => r.ok && r.id === id)).toBe(true)
      expect(await db.select().from(schema.pedidos)).toHaveLength(1)
      expect(await tarefasDe("coletar_anuncios")).toHaveLength(1)
    })

    it("a busca: com o mesmo id também não repete; o OpenRouter só é exigido quando a rota o exige", async () => {
      const id = "22222222-2222-4222-8222-222222222222"
      const dados = { id, termo: "curso de hof", pais: "br", resultados: 30, comAnuncios: true }
      await segredos.removerSegredo("openrouter")
      expect(await noProjeto(() => acoesGoogle.criarBuscaGoogle(dados))).toMatchObject({ ok: false, status: 409, codigo: "falta_openrouter" })
      const resultados = await Promise.all([1, 2].map(() => noProjeto(() => acoesGoogle.criarBuscaGoogle(dados, { exigirOpenrouter: false }))))
      expect(resultados.every((r) => r.ok && r.id === id)).toBe(true)
      expect(await db.select().from(schema.buscasGoogle)).toHaveLength(1)
      const fila = await tarefasDe("buscar_google")
      expect(fila).toHaveLength(1)
      expect(fila[0]!.carga).toMatchObject({ buscaId: id })
    })

    it("a reserva e a tarefa nascem juntas: se a transação de quem chama é desfeita, nenhuma das duas fica", async () => {
      const id = "33333333-3333-4333-8333-333333333333"
      await expect(
        noProjeto(() =>
          db.transaction(async (tx) => {
            const r = await acoesGoogle.criarBuscaGoogle({ id, termo: "curso de hof", pais: "br", resultados: 30, comAnuncios: true }, { tx })
            expect(r.ok).toBe(true)
            throw new Error("desfaz")
          }),
        ),
      ).rejects.toThrow("desfaz")
      expect(await db.select().from(schema.buscasGoogle)).toHaveLength(0)
      expect(await tarefasDe("buscar_google")).toHaveLength(0)
    })
  })

  describe("varredura e leitura", () => {
    it("varredura: busca que não existe é 404, busca em andamento é 409 e sem página fechada é 400, com os códigos", async () => {
      expect(await noProjeto(() => acoesGoogle.iniciarVarredura("99999999-9999-4999-8999-999999999999"))).toMatchObject({ ok: false, status: 404, codigo: "nao_encontrada" })
      const { busca } = await buscaPronta({ status: "buscando" })
      expect(await noProjeto(() => acoesGoogle.iniciarVarredura(busca.id))).toMatchObject({ ok: false, status: 409, codigo: "busca_nao_pronta" })
      const pronta = await buscaPronta()
      expect(await noProjeto(() => acoesGoogle.iniciarVarredura(pronta.busca.id, ["99999999-9999-4999-8999-999999999999"]))).toMatchObject({ ok: false, status: 400, codigo: "nada_para_varrer" })
    })

    it("varredura: só as páginas pedidas (e que se varrem) são reivindicadas, e duas chamadas ao mesmo tempo enfileiram uma tarefa só", async () => {
      const { busca, paginas } = await buscaPronta()
      const [venda, captura, social] = paginas
      const pedidas = [venda!.id, social!.id]
      const resultados = await Promise.all([1, 2, 3].map(() => noProjeto(() => acoesGoogle.iniciarVarredura(busca.id, pedidas))))
      const ganhou = resultados.filter((r) => r.ok)
      expect(ganhou).toHaveLength(1)
      // a rede social nunca se varre; a página que não foi pedida fica como está
      expect(ganhou[0]).toMatchObject({ ok: true, paginas: 1 })
      const fila = await tarefasDe("varrer_paginas_google")
      expect(fila).toHaveLength(1)
      expect(fila[0]!.carga).toMatchObject({ buscaId: busca.id, paginaIds: [venda!.id] })
      const depois = await db.select({ id: schema.paginasGoogle.id, status: schema.paginasGoogle.statusLeitura }).from(schema.paginasGoogle)
      expect(Object.fromEntries(depois.map((p) => [p.id, p.status]))).toEqual({ [venda!.id]: "varrendo", [captura!.id]: "nao_lida", [social!.id]: "nao_lida" })
      // as que perderam a corrida receberam "nada para varrer", e nada foi cobrado a mais
      expect(resultados.filter((r) => !r.ok).every((r) => !r.ok && r.codigo === "nada_para_varrer")).toBe(true)
    })

    it("a rota de varrer continua respondendo na ordem de sempre: busca inexistente (404) antes de corpo inválido (400)", async () => {
      const inexistente = await pedir("/buscas-google/99999999-9999-4999-8999-999999999999/varrer", { method: "POST", body: JSON.stringify({ paginaIds: "x" }) })
      expect(inexistente.status).toBe(404)
      const { busca } = await buscaPronta()
      const torto = await pedir(`/buscas-google/${busca.id}/varrer`, { method: "POST", body: JSON.stringify({ paginaIds: "x" }) })
      expect(torto.status).toBe(400)
      const boa = await pedir(`/buscas-google/${busca.id}/varrer`, { method: "POST", body: JSON.stringify({}) })
      expect(boa.status).toBe(202)
      expect(await json(boa)).toMatchObject({ paginas: 2 })
    })

    it("leitura sem a síntese: as páginas varridas são lidas e a síntese da busca (US$ 0,045) não é enfileirada; a leitura de sempre a enfileira", async () => {
      const lerTudo = async (semSintese: boolean) => {
        await limparTabelas(["paginas_google", "buscas_google", "tarefas", "custos"])
        const { busca, paginas } = await buscaPronta()
        const [venda, captura] = paginas
        // páginas já varridas (texto guardado): a leitura só descreve, sem pagar a coleta
        await db.update(schema.paginasGoogle).set({ statusLeitura: "varrida", texto: TEXTO_DA_PAGINA }).where(eq(schema.paginasGoogle.buscaId, busca.id))
        await db.update(schema.paginasGoogle).set({ statusLeitura: "nao_lida", texto: null }).where(eq(schema.paginasGoogle.tipo, "rede_social"))
        const r = await noProjeto(() => acoesGoogle.iniciarLeitura(busca.id, [venda!.id, captura!.id], { semSintese }))
        expect(r).toMatchObject({ ok: true, paginas: 2 })
        const [lerTarefa] = await tarefasDe("ler_paginas_google")
        expect(lerTarefa!.carga).toMatchObject({ buscaId: busca.id, ...(semSintese ? { semSintese: true } : {}) })
        expect("semSintese" in (lerTarefa!.carga as object)).toBe(semSintese)
        await rodarTarefa(lerTarefa!, jobsLeitura.lerPaginasGoogle)
        for (const t of await tarefasDe("descrever_pagina_google")) await rodarTarefa(t, jobsLeitura.descreverPaginaGoogle)
        const status = (await db.select({ s: schema.paginasGoogle.statusLeitura }).from(schema.paginasGoogle).where(eq(schema.paginasGoogle.buscaId, busca.id))).map((p) => p.s).sort()
        expect(status).toEqual(["lida", "lida", "nao_lida"])
        return { sinteses: await tarefasDe("sintetizar_google"), buscaId: busca.id }
      }
      const sem = await lerTudo(true)
      expect(sem.sinteses).toHaveLength(0)
      const [busca] = await db.select().from(schema.buscasGoogle).where(eq(schema.buscasGoogle.id, sem.buscaId))
      expect(busca!.sinteseStatus).toBe("nenhuma")
      // nenhuma chamada à Apify (as duas páginas já tinham texto) e uma descrição por página
      expect(mocks.gerarJson).toHaveBeenCalledTimes(2)
      expect(mocks.chamarJev).not.toHaveBeenCalled()

      const com = await lerTudo(false)
      expect(com.sinteses).toHaveLength(1)
    })

    it("leitura: sem páginas lidas vira 400 com o código, e a que já está reservada não é reservada de novo", async () => {
      const { busca, paginas } = await buscaPronta()
      expect(await noProjeto(() => acoesGoogle.iniciarLeitura(busca.id))).toMatchObject({ ok: false, status: 400, codigo: "nenhuma_escolhida" })
      await db.update(schema.paginasGoogle).set({ statusLeitura: "varrida", texto: TEXTO_DA_PAGINA }).where(eq(schema.paginasGoogle.id, paginas[0]!.id))
      const resultados = await Promise.all([1, 2].map(() => noProjeto(() => acoesGoogle.iniciarLeitura(busca.id, [paginas[0]!.id], { semSintese: true }))))
      expect(resultados.filter((r) => r.ok)).toHaveLength(1)
      expect(await tarefasDe("ler_paginas_google")).toHaveLength(1)
    })
  })
  describe("criarBuscaDePaginas: uma busca que nasce pronta, com as páginas que quem chama já tem", () => {
    const PAGINAS = [
      { url: "https://cursohof.com.br/oferta", titulo: "Curso HOF" },
      { url: "https://hofpro.com.br/", titulo: "HOF Pro" },
      { url: "https://www.escolahof.com.br/matricula?id=7" },
    ]
    const criar = (extra: Record<string, unknown> = {}) => noProjeto(() => acoesGoogle.criarBuscaDePaginas({ termo: "curso de hof, hof", pais: "br", paginas: PAGINAS, ...extra }))

    it("cria uma busca `buscado`, sem custo e sem nada na fila, e as páginas na ordem dada, com o domínio e o tipo em branco", async () => {
      const r = await criar()
      expect(r.ok).toBe(true)
      if (!r.ok) return
      const [busca] = await db.select().from(schema.buscasGoogle)
      expect(busca).toMatchObject({ id: r.id, termo: "curso de hof, hof", pais: "br", idioma: "pt", resultados: 3, comAnuncios: false, tiraRuido: false, status: "buscado", erro: null, sinteseStatus: "nenhuma" })
      expect(Number(busca!.estimativaUsd)).toBe(0)
      expect(busca!.anunciosPagos).toEqual([])
      const paginas = await db.select().from(schema.paginasGoogle).orderBy(schema.paginasGoogle.posicao)
      expect(paginas.map((p) => [p.posicao, p.url, p.dominio, p.titulo, p.tipo, p.statusLeitura, p.escolhida])).toEqual([
        [1, "https://cursohof.com.br/oferta", "cursohof.com.br", "Curso HOF", null, "nao_lida", false],
        [2, "https://hofpro.com.br/", "hofpro.com.br", "HOF Pro", null, "nao_lida", false],
        [3, "https://www.escolahof.com.br/matricula?id=7", "escolahof.com.br", "", null, "nao_lida", false],
      ])
      // não consulta o Google, não classifica e não gasta nada
      expect(await db.select().from(schema.tarefas)).toHaveLength(0)
      expect(await db.select().from(schema.custos)).toHaveLength(0)
    })

    it("não exige as chaves: nada é pago para criá-la", async () => {
      await segredos.removerSegredo("apify")
      await segredos.removerSegredo("openrouter")
      expect((await criar()).ok).toBe(true)
    })

    it("uma página por endereço: repetido conta uma vez, e o que não é http ou https é ignorado", async () => {
      const r = await criar({ paginas: [{ url: "https://loja.com.br/a" }, { url: " https://loja.com.br/a " }, { url: "https://loja.com.br/a?x=1" }, { url: "ftp://loja.com.br/" }, { url: "isto não é um endereço" }, { url: "" }] })
      expect(r).toMatchObject({ ok: true })
      const paginas = await db.select().from(schema.paginasGoogle).orderBy(schema.paginasGoogle.posicao)
      expect(paginas.map((p) => [p.posicao, p.url])).toEqual([[1, "https://loja.com.br/a"], [2, "https://loja.com.br/a?x=1"]])
      expect((await db.select().from(schema.buscasGoogle))[0]!.resultados).toBe(2)
    })

    it("recusas: sem página que preste, palavra inválida e país inválido, e nada é criado", async () => {
      expect(await criar({ paginas: [] })).toMatchObject({ ok: false, status: 400, codigo: "sem_paginas" })
      expect(await criar({ paginas: [{ url: "ftp://loja.com.br/" }] })).toMatchObject({ ok: false, status: 400, codigo: "sem_paginas" })
      expect(await criar({ termo: " " })).toMatchObject({ ok: false, status: 400, codigo: "termo_invalido" })
      expect(await criar({ pais: "xx" })).toMatchObject({ ok: false, status: 400, codigo: "pais_invalido" })
      expect(await db.select().from(schema.buscasGoogle)).toHaveLength(0)
      expect(await db.select().from(schema.paginasGoogle)).toHaveLength(0)
    })

    it("com o mesmo id, a segunda chamada não cria outra busca nem outras páginas (ao mesmo tempo também)", async () => {
      const id = "44444444-4444-4444-8444-444444444444"
      const resultados = await Promise.all([1, 2, 3].map(() => criar({ id })))
      expect(resultados.every((r) => r.ok && r.id === id)).toBe(true)
      expect(await db.select().from(schema.buscasGoogle)).toHaveLength(1)
      expect(await db.select().from(schema.paginasGoogle)).toHaveLength(3)
      // uma retomada com outras páginas também não mexe no que já existe
      expect(await criar({ id, paginas: [{ url: "https://outra.com.br/" }] })).toMatchObject({ ok: true, id })
      expect(await db.select().from(schema.paginasGoogle)).toHaveLength(3)
    })

    it("a busca e as páginas nascem juntas: se a transação de quem chama é desfeita, nenhuma das duas fica", async () => {
      await expect(
        noProjeto(() =>
          db.transaction(async (tx) => {
            const r = await acoesGoogle.criarBuscaDePaginas({ id: "55555555-5555-4555-8555-555555555555", termo: "curso de hof", pais: "br", paginas: PAGINAS }, { tx })
            expect(r.ok).toBe(true)
            throw new Error("desfaz")
          }),
        ),
      ).rejects.toThrow("desfaz")
      expect(await db.select().from(schema.buscasGoogle)).toHaveLength(0)
      expect(await db.select().from(schema.paginasGoogle)).toHaveLength(0)
    })

    it("é do projeto de quem a criou, e a rota da Pesquisa a mostra como uma busca pronta, sem anúncios pagos", async () => {
      const { ESPACO_PADRAO } = await import("../../db")
      const r = await criar()
      expect(r.ok).toBe(true)
      if (!r.ok) return
      expect((await db.select().from(schema.buscasGoogle))[0]!.espacoId).toBe(ESPACO_PADRAO)
      const detalhe = await pedir(`/buscas-google/${r.id}`)
      expect(detalhe.status).toBe(200)
      expect(await json(detalhe)).toMatchObject({ busca: { id: r.id, status: "buscado", comAnuncios: false, resultados: 3 } })
    })

    it("a varredura e a leitura funcionam sobre ela, sem classificar nada, e a busca do Google continua como era", async () => {
      const r = await criar({ paginas: PAGINAS.slice(0, 2) })
      if (!r.ok) throw new Error("não criou")
      const ids = (await db.select({ id: schema.paginasGoogle.id }).from(schema.paginasGoogle).where(eq(schema.paginasGoogle.buscaId, r.id))).map((p) => p.id)

      // varredura: página sem tipo entra, e é aberta no Apify uma vez
      mocks.conjuntos["ds-ads"] = PAGINAS.slice(0, 2).map((p) => ({ url: p.url, markdown: `${TEXTO_DA_PAGINA} WhatsApp https://wa.me/5511999998888` }))
      expect(await noProjeto(() => acoesGoogle.iniciarVarredura(r.id, ids))).toMatchObject({ ok: true, paginas: 2 })
      for (const t of await tarefasDe("varrer_paginas_google")) await rodarTarefa(t, jobsLeitura.varrerPaginasGoogle)
      expect(mocks.iniciarLeituraDePaginas).toHaveBeenCalledTimes(1)
      expect(mocks.iniciarLeituraDePaginas.mock.calls[0]![0].urls).toEqual([PAGINAS[0]!.url, PAGINAS[1]!.url])
      const varridas = await db.select().from(schema.paginasGoogle).where(eq(schema.paginasGoogle.buscaId, r.id))
      expect(varridas.map((p) => p.statusLeitura)).toEqual(["varrida", "varrida"])
      expect(varridas.every((p) => p.texto && (p.links.whatsapp ?? []).length === 1)).toBe(true)

      // leitura sem a síntese da busca: descreve cada página, sem coleta nova
      expect(await noProjeto(() => acoesGoogle.iniciarLeitura(r.id, ids, { semSintese: true }))).toMatchObject({ ok: true, paginas: 2 })
      for (const t of await tarefasDe("ler_paginas_google")) await rodarTarefa(t, jobsLeitura.lerPaginasGoogle)
      for (const t of await tarefasDe("descrever_pagina_google")) await rodarTarefa(t, jobsLeitura.descreverPaginaGoogle)
      const lidas = await db.select().from(schema.paginasGoogle).where(eq(schema.paginasGoogle.buscaId, r.id))
      expect(lidas.map((p) => p.statusLeitura)).toEqual(["lida", "lida"])
      expect(lidas.every((p) => p.leitura?.promessaPrincipal === "Aprenda HOF")).toBe(true)
      expect(mocks.iniciarLeituraDePaginas).toHaveBeenCalledTimes(1)
      expect(await tarefasDe("sintetizar_google")).toHaveLength(0)
      expect(mocks.chamarJev).not.toHaveBeenCalled()

      // a busca do Google segue igual: nasce `buscando`, com a coleta na fila
      const google = await noProjeto(() => acoesGoogle.criarBuscaGoogle({ termo: "curso de hof", pais: "br", resultados: 30, comAnuncios: true }))
      expect(google.ok).toBe(true)
      if (!google.ok) return
      const [busca] = await db.select().from(schema.buscasGoogle).where(eq(schema.buscasGoogle.id, google.id))
      expect(busca).toMatchObject({ status: "buscando", comAnuncios: true, resultados: 30 })
      expect(await tarefasDe("buscar_google")).toHaveLength(1)
      expect(await noProjeto(() => acoesGoogle.iniciarVarredura(google.id))).toMatchObject({ ok: false, status: 409, codigo: "busca_nao_pronta" })
    })
  })

  describe("estudar anúncios que já foram coletados sem leitura (o que o Funil faz depois da pausa)", () => {
    const ANUNCIOS = [
      anuncio("7200000000001", "111", "https://cursohof.com.br/oferta", "IMAGE"),
      anuncio("7200000000002", "111", "https://cursohof.com.br/oferta", "VIDEO"),
      anuncio("7200000000003", "111", "https://cursohof.com.br/outra", "CAROUSEL"),
    ]
    const coletar = async () => {
      mocks.conjuntos["ds-ads"] = ANUNCIOS
      const r = await pedir("/pedidos", { method: "POST", body: JSON.stringify({ tipo: "site", termo: "cursohof.com.br", limite: 15, semLeitura: true }) })
      expect(r.status).toBe(202)
      const [tarefa] = await tarefasDe("coletar_anuncios")
      await rodarTarefa(tarefa!, coletarAnuncios)
      const [pedido] = await db.select().from(schema.pedidos)
      const pubs = await db.select().from(schema.publicacoes)
      return { pedidoId: pedido!.id, ids: pubs.map((p) => p.id) }
    }
    const estudar = async (pedidoId: string, ids: string[]) => {
      const { iniciarLeituraDeAnuncios } = await import("./acoes-anuncios")
      return noProjeto(() => iniciarLeituraDeAnuncios(pedidoId, ids))
    }

    it("manda baixar a mídia de cada anúncio com os endereços da coleta, reivindica cada um uma vez só e chamar de novo não repete nada", async () => {
      const { pedidoId, ids } = await coletar()
      expect(await tarefasDe("baixar_midia")).toHaveLength(0)

      const primeira = await estudar(pedidoId, ids)
      expect(primeira).toEqual({ ok: true, iniciados: 3 })
      const pubs = await db.select().from(schema.publicacoes)
      expect(pubs.every((p) => p.statusLeitura === "pendente")).toBe(true)
      const baixas = await tarefasDe("baixar_midia")
      expect(baixas).toHaveLength(3)
      const cargas = baixas.map((b) => b.carga as { capaUrl: string | null; videoUrl: string | null; laminasUrls: string[] })
      expect(cargas.every((c) => typeof c.capaUrl === "string" && c.capaUrl.includes("fbcdn.net"))).toBe(true)
      expect(cargas.filter((c) => c.videoUrl).length).toBe(1)
      expect(cargas.filter((c) => c.laminasUrls.length === 2).length).toBe(1)

      // De novo, e duas ao mesmo tempo: nenhum anúncio é reivindicado outra vez.
      expect(await estudar(pedidoId, ids)).toEqual({ ok: true, iniciados: 0 })
      const [a, b] = await Promise.all([estudar(pedidoId, ids), estudar(pedidoId, ids)])
      expect([a, b]).toEqual([{ ok: true, iniciados: 0 }, { ok: true, iniciados: 0 }])
      expect(await tarefasDe("baixar_midia")).toHaveLength(3)
    })

    it("pedido que ainda não terminou de coletar é 409 e nada é reivindicado", async () => {
      mocks.conjuntos["ds-ads"] = ANUNCIOS
      const r = await pedir("/pedidos", { method: "POST", body: JSON.stringify({ tipo: "site", termo: "cursohof.com.br", limite: 15, semLeitura: true }) })
      const { id } = await json<{ id: string }>(r)
      const resposta = await estudar(id, ["00000000-0000-4000-8000-000000000001"])
      expect(resposta).toMatchObject({ ok: false, status: 409, codigo: "pedido_nao_coletado" })
    })

    it("sem os endereços da mídia (a execução do Apify não guardou os dados) é 409, e os anúncios continuam sem leitura, prontos para outra tentativa", async () => {
      const { pedidoId, ids } = await coletar()
      mocks.conjuntos["ds-ads"] = []
      const resposta = await estudar(pedidoId, ids)
      expect(resposta).toMatchObject({ ok: false, status: 409, codigo: "sem_enderecos_de_midia" })
      const pubs = await db.select().from(schema.publicacoes)
      expect(pubs.every((p) => p.statusLeitura === "sem_leitor")).toBe(true)
      expect(await tarefasDe("baixar_midia")).toHaveLength(0)
    })

    it("o custo do estudo é a estimativa por formato: US$ 0,011 o vídeo e US$ 0,0055 a imagem ou o carrossel", async () => {
      const { estimarLeituraDeAnuncios } = await import("./anuncios")
      expect(estimarLeituraDeAnuncios(["video", "imagem", "carrossel"])).toBeCloseTo(0.011 + 0.0055 + 0.0055, 6)
      expect(estimarLeituraDeAnuncios([])).toBe(0)
    })
  })

})
