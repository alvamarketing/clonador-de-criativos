/**
 * Busca por palavra no Google, de ponta a ponta: API e banco de verdade, com o Apify, o Jev e o OpenRouter de mentira.
 * As linhas que o Apify "devolve" seguem o formato publicado no README de cada ator (conferido em 4 de outubro de 2026).
 * Como rodar: veja testes/ajuda-integracao.ts.
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import { bancoLigado, exigirBancoDeTeste, iniciarApp, limparTabelas, rodarTarefa } from "../../testes/ajuda-integracao"

exigirBancoDeTeste()

const mocks = vi.hoisted(() => ({
  esperarColeta: vi.fn(),
  baixarItens: vi.fn(),
  iniciarBuscaGoogle: vi.fn(),
  iniciarLeituraDePaginas: vi.fn(),
  chamarJev: vi.fn(),
  gerarJson: vi.fn(),
  gerarSintese: vi.fn(),
  conjuntos: {} as Record<string, unknown[]>,
}))
vi.mock("../../providers/apify", () => ({ esperarColeta: mocks.esperarColeta, baixarItens: mocks.baixarItens, chamar: vi.fn() }))
vi.mock("./providers/apify-google", () => ({ iniciarBuscaGoogle: mocks.iniciarBuscaGoogle, iniciarLeituraDePaginas: mocks.iniciarLeituraDePaginas }))
vi.mock("../../providers/jev", async (original) => ({ ...(await original<typeof import("../../providers/jev")>()), chamarJev: mocks.chamarJev }))
vi.mock("../../providers/openrouter", async (original) => ({ ...(await original<typeof import("../../providers/openrouter")>()), gerarJson: mocks.gerarJson, gerarSintese: mocks.gerarSintese }))

const organico = (url: string, titulo: string) => ({ title: titulo, url, displayedUrl: url, description: `Trecho de ${titulo}`, type: "organic" })
const LINHAS_DA_BUSCA = [
  {
    searchQuery: { term: "curso de inglês online", page: 1 },
    paidResults: [{ title: "Inglês em 6 meses", description: "Inglês em 6 mesesAnúncio Escolahttps://anuncio.com.br        Aula grátis hoje", url: "https://www.google.com/aclk?sa=L&gclid=abc", displayedUrl: "https://anuncio.com.br" }],
    organicResults: [
      organico("https://escolaa.com.br/ingles", "Inglês Online | Escola A"),
      organico("https://www.instagram.com/escolaa/", "Escola A no Instagram"),
      organico("https://blog.com/melhores-cursos", "Os melhores cursos de inglês"),
    ],
  },
  {
    searchQuery: { term: "curso de inglês online", page: 2 },
    paidResults: [],
    organicResults: [organico("https://escolab.com.br/", "Escola B"), organico("https://escolaa.com.br/ingles/?utm_source=x", "Repetida"), organico("https://delegaciaonline.gov.br/", "Delegacia Online")],
  },
]

const TIPO_POR_DOMINIO: Record<string, string> = { "escolaa.com.br": "venda_direta", "blog.com": "conteudo", "escolab.com.br": "captura", "delegaciaonline.gov.br": "fora_do_assunto" }

const DESCRICAO = {
  idioma: "pt",
  resumo: "Escola de inglês online",
  promessaPrincipal: "Fale inglês em 6 meses",
  publico: "Adultos",
  oferta: { descricao: "Curso", preco: "R$ 97/mês", condicoes: ["7 dias grátis"], garantia: "7 dias" },
  provasSociais: [{ tipo: "depoimento", texto: "Aprendi rápido" }],
  objecoesTratadas: [{ objecao: "Não tenho tempo", como: "Aulas de 15 minutos" }],
  estrutura: ["promessa", "método", "preço"],
  chamadas: [{ texto: "Começar agora", destino: "compra" }],
  urgencia: "",
  tomDeVoz: "direto",
  incerto: [],
}

describe.skipIf(!bancoLigado)("Pesquisa: busca por palavra no Google, de ponta a ponta", () => {
  let pedir: Awaited<ReturnType<typeof iniciarApp>>["pedir"]
  let db: Awaited<ReturnType<typeof iniciarApp>>["db"]
  let schema: typeof import("../../db/schema") & typeof import("./schema")
  let jobs: typeof import("./jobs/buscar-google") & typeof import("./jobs/paginas-google") & typeof import("./jobs/sintetizar-google")
  let segredos: typeof import("../../segredos")
  let eq: typeof import("drizzle-orm").eq
  let asc: typeof import("drizzle-orm").asc

  const json = async <T = Record<string, unknown>>(r: Response) => (await r.json()) as T
  const criar = async (corpo: Record<string, unknown> = {}) => {
    const r = await pedir("/buscas-google", { method: "POST", body: JSON.stringify({ termo: "curso de inglês online", pais: "br", resultados: 30, ...corpo }) })
    return { status: r.status, corpo: await json<{ id?: string; erro?: string }>(r) }
  }
  /** Roda, em ordem, as tarefas pendentes de um tipo e as tira da fila, como o operário faria. */
  const rodar = async (tipo: string, executar: (t: never) => Promise<void>) => {
    const fila = await db.select().from(schema.tarefas).where(eq(schema.tarefas.tipo, tipo)).orderBy(asc(schema.tarefas.criadoEm))
    for (const tarefa of fila.filter((x) => x.status === "pendente")) {
      await rodarTarefa(tarefa, executar as (t: typeof tarefa) => Promise<void>)
      await db.update(schema.tarefas).set({ status: "concluida" }).where(eq(schema.tarefas.id, tarefa.id))
    }
    return fila.filter((x) => x.status === "pendente").length
  }
  const detalhe = async (id: string) =>
    json<{
      busca: { status: string; erro: string | null; sinteseStatus: string; sintese: { paginas: { indice: number; posicao: number; dominio: string }[]; padroesVencedores: { titulo: string; paginas: number[]; confianca: string }[]; gaps: unknown[]; mensagensDosAnunciosPagos: unknown[] } | null; anunciosPagos: { dominio: string }[] }
      paginas: { id: string; posicao: number; dominio: string; tipo: string | null; escolhida: boolean; statusLeitura: string; erro: string | null; links: { redes?: unknown[]; whatsapp?: string[]; checkout?: unknown[] }; leitura: { resumo: string } | null; rotulos: string[]; anunciosNoApp: { total: number; ativos: number } }[]
      padroes: Record<string, { valor: string; paginas: number }[]>
      progresso: { buscando: boolean; classificando: boolean; lendo: number; lidas: number; falhas: number; gerandoSintese: boolean }
    }>(await pedir(`/buscas-google/${id}`))

  beforeAll(async () => {
    ;({ pedir, db } = await iniciarApp(["pesquisa"]))
    schema = { ...(await import("../../db/schema")), ...(await import("./schema")) }
    ;({ eq, asc } = await import("drizzle-orm"))
    jobs = { ...(await import("./jobs/buscar-google")), ...(await import("./jobs/paginas-google")), ...(await import("./jobs/sintetizar-google")) }
    segredos = await import("../../segredos")
    await segredos.guardarSegredo("apify", "token-de-teste-123")
    await segredos.guardarSegredo("openrouter", "chave-de-teste-123")
    await segredos.guardarSegredo("jev", "chave-do-jev-123")
  })

  beforeEach(async () => {
    await limparTabelas(["etiquetas", "paginas_google", "buscas_google", "publicacoes", "perfis", "tarefas", "custos", "ajustes"])
    mocks.conjuntos = {}
    mocks.iniciarBuscaGoogle.mockReset().mockResolvedValue({ id: "run-busca", status: "RUNNING", defaultDatasetId: "ds-busca" })
    mocks.iniciarLeituraDePaginas.mockReset().mockResolvedValue({ id: "run-paginas", status: "RUNNING", defaultDatasetId: "ds-paginas" })
    mocks.esperarColeta.mockReset().mockImplementation(async (id: string) => ({ id, status: "SUCCEEDED", defaultDatasetId: id === "run-busca" ? "ds-busca" : "ds-paginas", usageTotalUsd: id === "run-busca" ? 0.0301 : 0.052 }))
    mocks.baixarItens.mockReset().mockImplementation(async (dataset: string) => mocks.conjuntos[dataset] ?? [])
    mocks.conjuntos["ds-busca"] = LINHAS_DA_BUSCA
    mocks.chamarJev.mockReset().mockImplementation(async (estado: Record<string, unknown>, perguntas: Record<string, { type: string }>) => {
      if ("tipo" in perguntas) return { answers: { tipo: { type: "choice", choice: TIPO_POR_DOMINIO[String(estado.dominio)] ?? "institucional", confidence: 0.9 } }, usage: { input_tokens: 120 }, model: "jev-teste" }
      const answers = Object.fromEntries(
        Object.entries(perguntas).map(([k, p]) => [k, p.type === "noul" ? { type: "noul", noul: true, confidence: 0.9 } : { type: "choice", choice: k === "prova" ? "depoimentos" : "pagina_longa", confidence: 0.9 }]),
      )
      return { answers, usage: { input_tokens: 4000 }, model: "jev-teste" }
    })
    mocks.gerarJson.mockReset().mockResolvedValue({ texto: JSON.stringify(DESCRICAO), modelo: "google/gemini-3.5-flash-lite", tokensEntrada: 5000, tokensSaida: 600, usd: 0.0031 })
    mocks.gerarSintese.mockReset().mockResolvedValue({
      texto: JSON.stringify({
        padroesVencedores: [{ titulo: "Promessa de prazo", descricao: "Falam em meses", paginas: [1, 2], confianca: "alta" }],
        gaps: [{ titulo: "Ninguém mostra o método", descricao: "Em 0 de 2", paginas: [], confianca: "alta" }],
        mensagensDosAnunciosPagos: [{ titulo: "Aula grátis", descricao: "O anúncio oferece aula grátis", paginas: [1], confianca: "baixa" }],
        ressalvas: ["Só 2 páginas"],
      }),
      modelo: "anthropic/claude-sonnet-5.5",
      tokensEntrada: 9000,
      tokensSaida: 1500,
      usd: 0.033,
    })
  })

  it("busca, tipos, escolha, leitura, síntese e custos: o caminho inteiro", async () => {
    const r = await criar({ marcaId: undefined })
    expect(r.status).toBe(202)
    const id = r.corpo.id!

    // 1. A busca: um pedido só ao Apify, com país, páginas de resultado, anúncios pagos e teto.
    await rodar("buscar_google", jobs.buscarGoogle as never)
    expect(mocks.iniciarBuscaGoogle).toHaveBeenCalledTimes(1)
    expect(mocks.iniciarBuscaGoogle.mock.calls[0]![0]).toMatchObject({ termo: "curso de inglês online", pais: "br", paginas: 3, comAnuncios: true })
    expect(mocks.iniciarBuscaGoogle.mock.calls[0]![0].tetoUsd).toBeGreaterThanOrEqual(0.05)

    let d = await detalhe(id)
    expect(d.busca.status).toBe("buscado")
    // a repetida (mesmo endereço com rastreio) some; o Instagram já nasce como rede social
    expect(d.paginas.map((p) => [p.posicao, p.dominio])).toEqual([[1, "escolaa.com.br"], [2, "instagram.com"], [3, "blog.com"], [4, "escolab.com.br"], [5, "delegaciaonline.gov.br"]])
    expect(d.paginas[1]!.tipo).toBe("rede_social")
    expect(d.busca.anunciosPagos.map((a) => a.dominio)).toEqual(["anuncio.com.br"])
    const [custoBusca] = await db.select().from(schema.custos).where(eq(schema.custos.provedor, "apify"))
    expect(custoBusca).toMatchObject({ modelo: "google-search-scraper", usd: "0.030100", operacao: "coletar:run-busca" })

    // 2. O tipo de cada página pelo Jev (sem a posição) e a escolha automática: só as que vendem ou captam.
    await rodar("classificar_resultados_google", jobs.classificarResultadosGoogle as never)
    const chamadasDeTipo = mocks.chamarJev.mock.calls.filter((c) => "tipo" in (c[1] as object))
    expect(chamadasDeTipo).toHaveLength(4)
    // o Jev recebe o que foi buscado, para poder dizer o que está fora do assunto
    expect(chamadasDeTipo.every((c) => (c[0] as { busca: string }).busca === "curso de inglês online")).toBe(true)
    expect(JSON.stringify(chamadasDeTipo.map((c) => c[0]))).not.toMatch(/posicao|posição/i)
    d = await detalhe(id)
    expect(d.paginas.map((p) => [p.dominio, p.tipo, p.escolhida])).toEqual([
      ["escolaa.com.br", "venda_direta", true],
      ["instagram.com", "rede_social", false],
      ["blog.com", "conteudo", false],
      ["escolab.com.br", "captura", true],
      ["delegaciaonline.gov.br", "fora_do_assunto", false],
    ])

    // 3. A pessoa marca também o blog; a estimativa vem antes do clique.
    const escolha = d.paginas.filter((p) => ["escolaa.com.br", "blog.com", "escolab.com.br"].includes(p.dominio)).map((p) => p.id)
    expect((await pedir(`/buscas-google/${id}/escolha`, { method: "PUT", body: JSON.stringify({ paginaIds: escolha }) })).status).toBe(200)
    const estimativa = await json<{ paginas: number; coletaUsd: number; sinteseUsd: number; totalUsd: number }>(await pedir(`/buscas-google/${id}/estimativa-leitura`))
    expect(estimativa).toMatchObject({ paginas: 3, coletaUsd: 0.009, sinteseUsd: 0.045 })

    // 4. A leitura: uma execução só do Apify; texto e links ficam guardados; uma página que não abriu falha com motivo.
    mocks.conjuntos["ds-paginas"] = [
      { url: "https://escolaa.com.br/ingles", crawl: { loadedUrl: "https://escolaa.com.br/ingles/" }, metadata: { title: "A" }, markdown: `# Fale inglês em 6 meses\n${"Texto da página. ".repeat(30)}\nWhatsApp https://wa.me/5511999998888 Instagram https://www.instagram.com/escolaa/ Comprar https://pay.hotmart.com/ABC123?off=1` },
      { url: "https://blog.com/melhores-cursos", markdown: `# Os melhores cursos\n${"Conteúdo do blog. ".repeat(30)}` },
      { url: "https://escolab.com.br/", markdown: "Acesso negado" },
    ]
    const ler = await pedir(`/buscas-google/${id}/ler`, { method: "POST" })
    expect(ler.status).toBe(202)
    expect(await json(ler)).toMatchObject({ ok: true, paginas: 3 })
    await rodar("ler_paginas_google", jobs.lerPaginasGoogle as never)
    expect(mocks.iniciarLeituraDePaginas).toHaveBeenCalledTimes(1)
    expect(mocks.iniciarLeituraDePaginas.mock.calls[0]![0].urls).toEqual(["https://escolaa.com.br/ingles", "https://blog.com/melhores-cursos", "https://escolab.com.br/"])

    d = await detalhe(id)
    const porDominio = Object.fromEntries(d.paginas.map((p) => [p.dominio, p]))
    expect(porDominio["escolab.com.br"]).toMatchObject({ statusLeitura: "falhou" })
    expect(porDominio["escolab.com.br"]!.erro).toMatch(/não abriu/)
    expect(porDominio["escolaa.com.br"]!.links).toMatchObject({ whatsapp: ["https://wa.me/5511999998888"], redes: [{ rede: "instagram", url: "https://www.instagram.com/escolaa" }], checkout: [{ plataforma: "Hotmart", url: "https://pay.hotmart.com/ABC123" }] })
    expect(d.progresso).toMatchObject({ lendo: 2, falhas: 1, lidas: 0 })

    // 5. A descrição pelo modelo e as perguntas do Jev; a síntese só dispara quando a última página termina.
    await rodar("descrever_pagina_google", jobs.descreverPaginaGoogle as never)
    d = await detalhe(id)
    expect(d.progresso).toMatchObject({ lidas: 2, lendo: 0, falhas: 1, gerandoSintese: true })
    expect(d.paginas.find((p) => p.dominio === "escolaa.com.br")!.leitura?.resumo).toBe("Escola de inglês online")
    expect(d.paginas.find((p) => p.dominio === "escolaa.com.br")!.rotulos).toContain("prova: depoimentos")
    expect(d.padroes.prova).toEqual([{ valor: "depoimentos", paginas: 2, nasCinco: 2 }])
    const estadoDaPagina = mocks.chamarJev.mock.calls.filter((c) => "formato" in (c[1] as object))[0]![0] as Record<string, unknown>
    expect(Object.keys(estadoDaPagina).sort()).toEqual(["descricao", "texto_da_pagina"])

    // 6. A síntese: uma tarefa só, com o modelo forte; a posição entra como indício e as citações são conferidas.
    expect(await rodar("sintetizar_google", jobs.sintetizarGoogle as never)).toBe(1)
    expect(mocks.gerarSintese).toHaveBeenCalledTimes(1)
    const prompt = mocks.gerarSintese.mock.calls[0]![0] as string
    expect(prompt).toContain("[1] escolaa.com.br (posição 1 no Google")
    expect(prompt).toContain("[A1] anuncio.com.br: Inglês em 6 meses")
    d = await detalhe(id)
    expect(d.busca.sinteseStatus).toBe("pronta")
    expect(d.busca.sintese!.padroesVencedores).toEqual([{ titulo: "Promessa de prazo", descricao: "Falam em meses", paginas: [1, 2], confianca: "media" }])
    expect(d.busca.sintese!.mensagensDosAnunciosPagos).toHaveLength(1)
    // quem é cada número citado fica guardado na própria síntese
    expect(d.busca.sintese!.paginas.map((p) => [p.indice, p.posicao, p.dominio])).toEqual([[1, 1, "escolaa.com.br"], [2, 3, "blog.com"]])

    // 7. Todo gasto entrou em Custos, cada um com o seu provedor.
    const custos = await db.select().from(schema.custos)
    const por = (p: string) => custos.filter((c) => c.provedor === p).map((c) => c.operacao)
    expect(por("apify").sort()).toEqual(["coletar:run-busca", "coletar:run-paginas"])
    expect(por("openrouter").sort()).toEqual(["ler_pagina_google", "ler_pagina_google", "sintese_google"])
    // 4 páginas tipadas (o Instagram dispensa o Jev) e 2 páginas classificadas depois de lidas
    expect(por("jev")).toHaveLength(6)
  })

  it("a busca recusa o que não dá: sem chave, país fora da lista, termo vazio e limite do dia", async () => {
    expect((await criar({ pais: "xx" })).status).toBe(400)
    expect((await criar({ termo: "a" })).status).toBe(400)
    expect((await criar({ resultados: 35 })).status).toBe(400)
    await db.insert(schema.ajustes).values({ espacoId: (await db.select().from(schema.espacos))[0]!.id, chave: "orcamento_usd_dia", valor: "0.01" })
    const r = await criar()
    expect(r.status).toBe(409)
    expect(r.corpo.erro).toMatch(/limite de gasto/)
  })

  it("busca que não achou nada falha com motivo, em vez de ficar buscando", async () => {
    mocks.conjuntos["ds-busca"] = [{ searchQuery: { page: 1 }, organicResults: [] }]
    const id = (await criar()).corpo.id!
    await expect(rodar("buscar_google", jobs.buscarGoogle as never)).rejects.toThrow(/nenhuma página/)
    const d = await detalhe(id)
    expect(d.busca.status).toBe("falhou")
    expect(d.busca.erro).toMatch(/nenhuma página/)
  })

  it("busca que falhou pode ser repetida: volta a buscar, sem páginas velhas, e só vale para busca falhada", async () => {
    const id = (await criar()).corpo.id!
    mocks.esperarColeta.mockResolvedValueOnce({ id: "run-busca", status: "FAILED", defaultDatasetId: "ds-busca", usageTotalUsd: 0 })
    await expect(rodar("buscar_google", jobs.buscarGoogle as never)).rejects.toThrow(/falhou no Apify/)
    expect((await detalhe(id)).busca.status).toBe("falhou")

    // busca em andamento ou pronta não se repete
    expect((await pedir(`/buscas-google/${id}/repetir`, { method: "POST" })).status).toBe(202)
    expect((await detalhe(id)).busca).toMatchObject({ status: "buscando", erro: null })
    expect((await pedir(`/buscas-google/${id}/repetir`, { method: "POST" })).status).toBe(409)

    // a tarefa antiga falhou e ficou na fila como "pendente"? Não: a nova entra e roda de verdade
    await db.update(schema.tarefas).set({ status: "falhou" }).where(eq(schema.tarefas.tipo, "buscar_google"))
    const nova = await db.select().from(schema.tarefas).where(eq(schema.tarefas.tipo, "buscar_google"))
    expect(nova.length).toBe(2)
    await db.update(schema.tarefas).set({ status: "pendente" }).where(eq(schema.tarefas.id, nova.find((x) => x.criadoEm > nova[0]!.criadoEm)?.id ?? nova[1]!.id))
    await rodar("buscar_google", jobs.buscarGoogle as never)
    expect((await detalhe(id)).busca.status).toBe("buscado")
    expect((await detalhe(id)).paginas).toHaveLength(5)
  })

  it("síntese manual recusa com menos de 2 páginas lidas, e ler sem marcar nada também", async () => {
    const id = (await criar()).corpo.id!
    await rodar("buscar_google", jobs.buscarGoogle as never)
    expect((await pedir(`/buscas-google/${id}/sintese`, { method: "POST" })).status).toBe(409)
    await db.update(schema.paginasGoogle).set({ escolhida: false }).where(eq(schema.paginasGoogle.buscaId, id))
    const ler = await pedir(`/buscas-google/${id}/ler`, { method: "POST" })
    expect(ler.status).toBe(400)
  })

  it("cruza com os anúncios que o app já guardou para o mesmo domínio", async () => {
    const id = (await criar()).corpo.id!
    await rodar("buscar_google", jobs.buscarGoogle as never)
    const [espaco] = await db.select().from(schema.espacos)
    const [perfil] = await db.insert(schema.perfis).values({ espacoId: espaco!.id, plataforma: "meta_ads", usuario: "999", nome: "Escola A" }).returning()
    const dados = (ativo: boolean) => ({ pageId: "999", pageName: "Escola A", pageUrl: null, inicio: null, fim: null, ativo, plataformas: [], destino: "https://escolaa.com.br/ingles", dominio: "escolaa.com.br", dominioExibido: null, titulo: "t", texto: "x", cta: "", formatoMeta: null, duplicados: 1, grupoId: null })
    await db.insert(schema.publicacoes).values([
      { espacoId: espaco!.id, perfilId: perfil!.id, externoId: "a1", formato: "imagem", anuncio: dados(true) },
      { espacoId: espaco!.id, perfilId: perfil!.id, externoId: "a2", formato: "imagem", anuncio: dados(false) },
    ])
    const d = await detalhe(id)
    expect(d.paginas.find((p) => p.dominio === "escolaa.com.br")!.anunciosNoApp).toEqual({ total: 2, ativos: 1 })
    expect(d.paginas.find((p) => p.dominio === "blog.com")!.anunciosNoApp).toEqual({ total: 0, ativos: 0 })
  })
})
