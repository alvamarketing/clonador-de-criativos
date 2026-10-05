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
  let queue: typeof import("../../queue")
  let retroativos: typeof import("./precos-retroativos")
  let eq: typeof import("drizzle-orm").eq
  let asc: typeof import("drizzle-orm").asc
  let and: typeof import("drizzle-orm").and
  let inArray: typeof import("drizzle-orm").inArray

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
      busca: { termo: string; tiraRuido: boolean; status: string; erro: string | null; sinteseStatus: string; sintese: { paginas: { indice: number; posicao: number; dominio: string }[]; padroesVencedores: { titulo: string; paginas: number[]; confianca: string }[]; gaps: unknown[]; mensagensDosAnunciosPagos: unknown[] } | null; anunciosPagos: { dominio: string }[] }
      paginas: { id: string; posicao: number; dominio: string; tipo: string | null; escolhida: boolean; statusLeitura: string; erro: string | null; links: { redes?: unknown[]; whatsapp?: string[]; checkout?: { plataforma: string }[] }; precos: { texto: string; valorCentavos: number | null; tipo: string }[]; sinalDeCompra: boolean; varridaEm: string | null; temTexto: boolean; leitura: { resumo: string } | null; rotulos: string[]; anunciosNoApp: { total: number; ativos: number } }[]
      padroes: Record<string, { valor: string; paginas: number }[]>
      progresso: { buscando: boolean; classificando: boolean; lendo: number; lidas: number; falhas: number; gerandoSintese: boolean }
    }>(await pedir(`/buscas-google/${id}`))

  beforeAll(async () => {
    ;({ pedir, db } = await iniciarApp(["pesquisa"]))
    schema = { ...(await import("../../db/schema")), ...(await import("./schema")) }
    ;({ eq, asc, and, inArray } = await import("drizzle-orm"))
    queue = await import("../../queue")
    retroativos = await import("./precos-retroativos")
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
    // no Brasil a consulta já vai sem governo, faculdade e tribunal (a opção vem ligada); o termo guardado é o digitado
    expect(mocks.iniciarBuscaGoogle.mock.calls[0]![0]).toMatchObject({ termo: "curso de inglês online -site:gov.br -site:edu.br -site:jus.br", pais: "br", paginas: 3, comAnuncios: true })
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
    expect(estimativa).toMatchObject({ paginas: 3, coletaUsd: 0.024, sinteseUsd: 0.045 })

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

  // ---- Fase 2: varredura barata e menos ruído na busca ------------------------------------------------------------------

  const PAGINA_DE_VENDA = {
    url: "https://escolaa.com.br/ingles",
    crawl: { loadedUrl: "https://escolaa.com.br/ingles/" },
    markdown: `# Fale inglês em 6 meses\n${"Texto da página. ".repeat(30)}\n## Investimento\n~~De R$ 997,00~~ por apenas **R$ 97,00** à vista\nou em 12x de R$ 9,70 no cartão\n[QUERO ME INSCREVER AGORA](https://pay.hotmart.com/ABC123?off=1)\nFale no WhatsApp https://wa.me/5511999998888 e siga https://www.instagram.com/escolaa/`,
  }
  const PAGINA_DE_BLOG = { url: "https://blog.com/melhores-cursos", markdown: `# Os melhores cursos\n${"Conteúdo do blog. ".repeat(30)}\nAntes de comprar um curso, compare os métodos.` }
  const PAGINA_BLOQUEADA = { url: "https://escolab.com.br/", markdown: "Acesso negado" }

  const tarefasDe = (tipo: string) => db.select().from(schema.tarefas).where(eq(schema.tarefas.tipo, tipo))
  const estadoDasPaginas = async (id: string) => Object.fromEntries((await detalhe(id)).paginas.map((p) => [p.dominio, p.statusLeitura]))
  const varrer = (id: string, corpo: Record<string, unknown> = {}) => pedir(`/buscas-google/${id}/varrer`, { method: "POST", body: JSON.stringify(corpo) })
  const idDe = async (id: string, dominio: string) => (await detalhe(id)).paginas.find((p) => p.dominio === dominio)!.id

  /** Busca feita e classificada: escolaa (vende), blog (conteúdo) e escolab (captura) são as três que a varredura abre. */
  const buscaClassificada = async (corpo: Record<string, unknown> = {}) => {
    const id = (await criar(corpo)).corpo.id!
    await rodar("buscar_google", jobs.buscarGoogle as never)
    await rodar("classificar_resultados_google", jobs.classificarResultadosGoogle as never)
    mocks.chamarJev.mockClear()
    return id
  }
  /** Pede a varredura, entrega ao Apify de mentira o que ele "abriu" e roda a tarefa. */
  const varrerTudo = async (id: string, abertas: unknown[], corpo: Record<string, unknown> = {}) => {
    mocks.conjuntos["ds-paginas"] = abertas
    expect((await varrer(id, corpo)).status).toBe(202)
    await rodar("varrer_paginas_google", jobs.varrerPaginasGoogle as never)
  }

  it("varredura: grava texto, links, preços e sinal de compra, sem modelo, sem Jev e sem síntese; a página que não abre falha sozinha", async () => {
    const id = await buscaClassificada()

    // a estimativa só conta o que a varredura abriria: rede social e fora do assunto ficam de fora
    const estimativa = await json<Record<string, unknown>>(await pedir(`/buscas-google/${id}/estimativa-varredura`))
    expect(estimativa).toMatchObject({ paginas: 3, coletaUsd: 0.024, totalUsd: 0.024 })
    expect(Object.keys(estimativa).sort()).toEqual(["chaves", "coletaUsd", "hojeUsd", "orcamentoUsdDia", "paginas", "totalUsd"])

    const pedido = await varrer(id)
    expect(pedido.status).toBe(202)
    expect(await json(pedido)).toEqual({ paginas: 3, tetoUsd: 0.1 })
    expect(await estadoDasPaginas(id)).toMatchObject({ "escolaa.com.br": "varrendo", "blog.com": "varrendo", "escolab.com.br": "varrendo", "instagram.com": "nao_lida", "delegaciaonline.gov.br": "nao_lida" })

    mocks.conjuntos["ds-paginas"] = [PAGINA_DE_VENDA, PAGINA_DE_BLOG, PAGINA_BLOQUEADA]
    const custosAntes = (await db.select().from(schema.custos)).length
    await rodar("varrer_paginas_google", jobs.varrerPaginasGoogle as never)

    // uma execução só do Apify, com as três páginas, na ordem do Google
    expect(mocks.iniciarLeituraDePaginas).toHaveBeenCalledTimes(1)
    expect(mocks.iniciarLeituraDePaginas.mock.calls[0]![0].urls).toEqual(["https://escolaa.com.br/ingles", "https://blog.com/melhores-cursos", "https://escolab.com.br/"])

    const d = await detalhe(id)
    const por = Object.fromEntries(d.paginas.map((p) => [p.dominio, p]))
    expect(por["escolaa.com.br"]).toMatchObject({
      statusLeitura: "varrida",
      sinalDeCompra: true,
      links: { whatsapp: ["https://wa.me/5511999998888"], checkout: [{ plataforma: "Hotmart" }] },
      precos: [
        { texto: "R$ 997,00", valorCentavos: 99700, tipo: "preco" },
        { texto: "R$ 97,00 à vista", valorCentavos: 9700, tipo: "avista" },
        { texto: "12x de R$ 9,70", valorCentavos: 970, tipo: "parcela" },
      ],
    })
    expect(por["escolaa.com.br"]!.varridaEm).not.toBeNull()
    // "comprar" no meio de uma frase não é botão, e a página não tem preço
    expect(por["blog.com"]).toMatchObject({ statusLeitura: "varrida", sinalDeCompra: false, precos: [] })
    // a página que não abriu falha com motivo e não derruba as outras
    expect(por["escolab.com.br"]).toMatchObject({ statusLeitura: "falhou", varridaEm: null, precos: [], sinalDeCompra: false })
    expect(por["escolab.com.br"]!.erro).toMatch(/não abriu/)
    // o que a varredura não abre fica como estava, com os campos novos vazios
    expect(por["instagram.com"]).toMatchObject({ statusLeitura: "nao_lida", precos: [], sinalDeCompra: false, varridaEm: null })
    // a lista diz se o texto está guardado, sem mandar o texto
    expect(d.paginas.map((p) => [p.dominio, p.temTexto])).toEqual([["escolaa.com.br", true], ["instagram.com", false], ["blog.com", true], ["escolab.com.br", false], ["delegaciaonline.gov.br", false]])
    expect(JSON.stringify(d)).not.toContain("Texto da página.")

    const guardadas = await db.select({ dominio: schema.paginasGoogle.dominio, texto: schema.paginasGoogle.texto }).from(schema.paginasGoogle).where(eq(schema.paginasGoogle.buscaId, id))
    expect(guardadas.find((p) => p.dominio === "escolaa.com.br")!.texto).toContain("Fale inglês em 6 meses")
    expect(guardadas.find((p) => p.dominio === "escolab.com.br")!.texto).toBeNull()

    // sem modelo, sem Jev e sem síntese: nenhuma chamada, nenhuma tarefa de descrição e só o custo da coleta
    expect(mocks.gerarJson).not.toHaveBeenCalled()
    expect(mocks.chamarJev).not.toHaveBeenCalled()
    expect(mocks.gerarSintese).not.toHaveBeenCalled()
    expect(await tarefasDe("descrever_pagina_google")).toHaveLength(0)
    expect(await tarefasDe("sintetizar_google")).toHaveLength(0)
    expect(d.busca.sinteseStatus).toBe("nenhuma")
    const novos = (await db.select().from(schema.custos)).slice(custosAntes)
    expect(novos.map((c) => [c.provedor, c.operacao, c.usd])).toEqual([["apify", "coletar:run-paginas", "0.052000"]])

    // varridas não voltam à estimativa nem à varredura; a que falhou volta, com o custo à vista, para tentar de novo
    expect(await json(await pedir(`/buscas-google/${id}/estimativa-varredura`))).toMatchObject({ paginas: 1, coletaUsd: 0.008, totalUsd: 0.008 })
    mocks.iniciarLeituraDePaginas.mockClear()
    const outra = await varrer(id)
    expect(outra.status).toBe(202)
    expect(await json(outra)).toMatchObject({ paginas: 1 })
    // tudo varrido ou em andamento: nada mais a varrer
    const semNada = await varrer(id)
    expect(semNada.status).toBe(400)
    expect((await json<{ erro: string }>(semNada)).erro).toMatch(/não há páginas para varrer/i)
  })

  it("a varredura nunca dispara a síntese, mesmo com duas páginas já lidas", async () => {
    const id = await buscaClassificada()
    await db.update(schema.paginasGoogle).set({ statusLeitura: "lida", leitura: DESCRICAO }).where(and(eq(schema.paginasGoogle.buscaId, id), inArray(schema.paginasGoogle.dominio, ["escolaa.com.br", "blog.com"])))

    // só a captura (escolab) ainda está fechada
    expect(await json(await pedir(`/buscas-google/${id}/estimativa-varredura`))).toMatchObject({ paginas: 1 })
    await varrerTudo(id, [{ url: "https://escolab.com.br/", markdown: `# Aula grátis\n${"Texto da página. ".repeat(30)}\n[Quero a aula grátis](https://escolab.com.br/aula)` }])

    expect(await estadoDasPaginas(id)).toMatchObject({ "escolab.com.br": "varrida", "escolaa.com.br": "lida", "blog.com": "lida" })
    expect(await tarefasDe("sintetizar_google")).toHaveLength(0)
    expect(mocks.gerarSintese).not.toHaveBeenCalled()
    expect((await detalhe(id)).busca.sinteseStatus).toBe("nenhuma")
  })

  it("só varre as páginas pedidas que valem, e ignora o resto em silêncio", async () => {
    const id = await buscaClassificada()
    const [escolaa, instagram] = [await idDe(id, "escolaa.com.br"), await idDe(id, "instagram.com")]
    const pedido = await varrer(id, { paginaIds: [escolaa, instagram, "a0000000-0000-4000-8000-00000000ffff"] })
    expect(pedido.status).toBe(202)
    expect(await json(pedido)).toMatchObject({ paginas: 1 })
    expect(await estadoDasPaginas(id)).toMatchObject({ "escolaa.com.br": "varrendo", "instagram.com": "nao_lida", "blog.com": "nao_lida", "escolab.com.br": "nao_lida" })
    await rodar("varrer_paginas_google", jobs.varrerPaginasGoogle as never)
    expect(mocks.iniciarLeituraDePaginas.mock.calls[0]![0].urls).toEqual(["https://escolaa.com.br/ingles"])

    // pediu só página que não vale: nada a fazer
    const nada = await varrer(id, { paginaIds: [instagram] })
    expect(nada.status).toBe(400)
  })

  it("leitura funda: a página varrida não é aberta de novo e a coleta dela custa zero, da estimativa à execução", async () => {
    const id = await buscaClassificada()
    await varrerTudo(id, [PAGINA_DE_VENDA, PAGINA_DE_BLOG, PAGINA_BLOQUEADA])
    const [escolaa, blog] = [await idDe(id, "escolaa.com.br"), await idDe(id, "blog.com")]

    // a página varrida entra na escolha, que é como a tela "marca as com checkout"
    expect((await pedir(`/buscas-google/${id}/escolha`, { method: "PUT", body: JSON.stringify({ paginaIds: [escolaa, blog] }) })).status).toBe(200)
    expect((await detalhe(id)).paginas.filter((p) => p.escolhida).map((p) => p.dominio)).toEqual(["escolaa.com.br", "blog.com"])

    // só a descrição e a síntese entram na conta
    const estimativa = await json<{ paginas: number; coletaUsd: number; leituraUsd: number; sinteseUsd: number; totalUsd: number }>(await pedir(`/buscas-google/${id}/estimativa-leitura`))
    expect(estimativa).toMatchObject({ paginas: 2, coletaUsd: 0, leituraUsd: 0.0103, sinteseUsd: 0.045, totalUsd: 0.0553 })

    const ler = await pedir(`/buscas-google/${id}/ler`, { method: "POST" })
    expect(ler.status).toBe(202)
    expect(await json(ler)).toMatchObject({ ok: true, paginas: 2 })
    mocks.iniciarLeituraDePaginas.mockClear()
    mocks.esperarColeta.mockClear()
    await rodar("ler_paginas_google", jobs.lerPaginasGoogle as never)

    // nenhum pedido ao Apify: as duas vão direto para a descrição
    expect(mocks.iniciarLeituraDePaginas).not.toHaveBeenCalled()
    expect(mocks.esperarColeta).not.toHaveBeenCalled()
    expect(await estadoDasPaginas(id)).toMatchObject({ "escolaa.com.br": "lendo", "blog.com": "lendo" })
    expect(await tarefasDe("descrever_pagina_google")).toHaveLength(2)

    await rodar("descrever_pagina_google", jobs.descreverPaginaGoogle as never)
    const d = await detalhe(id)
    expect(d.paginas.find((p) => p.dominio === "escolaa.com.br")).toMatchObject({ statusLeitura: "lida", rotulos: expect.arrayContaining(["prova: depoimentos"]) })
    // o que a varredura achou continua lá, na frente e na mesma ordem; a leitura acrescentou o "R$ 97/mês" da oferta, que a varredura
    // tinha visto como preço à vista (outro tipo, então entra como preço novo)
    const precos = d.paginas.find((p) => p.dominio === "escolaa.com.br")!.precos
    expect(precos.map((p) => `${p.tipo}:${p.valorCentavos}`)).toEqual(["preco:99700", "avista:9700", "parcela:970", "preco:9700"])
    expect(d.progresso).toMatchObject({ lidas: 2, lendo: 0, gerandoSintese: true })
    // só a busca e a varredura pagaram coleta
    const coletas = (await db.select().from(schema.custos).where(eq(schema.custos.provedor, "apify"))).map((c) => c.operacao)
    expect(coletas.sort()).toEqual(["coletar:run-busca", "coletar:run-paginas"])
  })

  it("leitura funda mista: abre só a página que a varredura não abriu, cobra só a coleta dela e guarda o que achou no texto", async () => {
    const id = await buscaClassificada()
    await varrerTudo(id, [PAGINA_DE_VENDA], { paginaIds: [await idDe(id, "escolaa.com.br")] })
    const blog = await idDe(id, "blog.com")
    await pedir(`/buscas-google/${id}/escolha`, { method: "PUT", body: JSON.stringify({ paginaIds: [await idDe(id, "escolaa.com.br"), blog] }) })

    expect(await json(await pedir(`/buscas-google/${id}/estimativa-leitura`))).toMatchObject({ paginas: 2, coletaUsd: 0.008 })
    expect((await pedir(`/buscas-google/${id}/ler`, { method: "POST" })).status).toBe(202)

    mocks.iniciarLeituraDePaginas.mockClear().mockResolvedValueOnce({ id: "run-leitura", status: "RUNNING", defaultDatasetId: "ds-paginas" })
    mocks.conjuntos["ds-paginas"] = [{ ...PAGINA_DE_BLOG, markdown: `${PAGINA_DE_BLOG.markdown}\nAssine por R$ 49,90 ao mês\n[Garanta sua vaga](https://blog.com/assinar)` }]
    await rodar("ler_paginas_google", jobs.lerPaginasGoogle as never)

    expect(mocks.iniciarLeituraDePaginas).toHaveBeenCalledTimes(1)
    expect(mocks.iniciarLeituraDePaginas.mock.calls[0]![0].urls).toEqual(["https://blog.com/melhores-cursos"])
    expect(await tarefasDe("descrever_pagina_google")).toHaveLength(2)
    const coletas = (await db.select().from(schema.custos).where(eq(schema.custos.provedor, "apify"))).map((c) => c.operacao)
    expect(coletas.sort()).toEqual(["coletar:run-busca", "coletar:run-leitura", "coletar:run-paginas"])

    // a leitura funda também lê preço e sinal do texto que abriu, mas só a varredura marca `varridaEm`
    const doBlog = (await detalhe(id)).paginas.find((p) => p.id === blog)!
    expect(doBlog).toMatchObject({ statusLeitura: "lendo", sinalDeCompra: true, varridaEm: null, precos: [{ texto: "R$ 49,90", valorCentavos: 4990, tipo: "preco" }] })
  })

  it("falha geral da varredura marca as páginas como falhou, com o motivo; Apify que falha faz o mesmo", async () => {
    const id = await buscaClassificada()
    expect((await varrer(id)).status).toBe(202)
    mocks.esperarColeta.mockRejectedValueOnce(new Error("Sem crédito no Apify, de teste"))
    await expect(rodar("varrer_paginas_google", jobs.varrerPaginasGoogle as never)).rejects.toThrow(/Sem crédito/)
    let d = await detalhe(id)
    expect(d.paginas.filter((p) => p.statusLeitura === "falhou").map((p) => [p.dominio, p.erro])).toEqual([
      ["escolaa.com.br", "Sem crédito no Apify, de teste"],
      ["blog.com", "Sem crédito no Apify, de teste"],
      ["escolab.com.br", "Sem crédito no Apify, de teste"],
    ])
    expect(d.paginas.some((p) => p.statusLeitura === "varrendo")).toBe(false)
    // varredura que falhou não deixa a busca em estado estranho: a síntese e o resto seguem como estavam
    expect(d.busca).toMatchObject({ status: "buscado", sinteseStatus: "nenhuma" })

    // a execução do Apify que termina em FAILED também falha cada página, com o motivo do Apify
    const outro = await buscaClassificada()
    expect((await varrer(outro)).status).toBe(202)
    mocks.esperarColeta.mockResolvedValueOnce({ id: "run-paginas", status: "FAILED", defaultDatasetId: "ds-paginas", usageTotalUsd: 0 })
    await rodar("varrer_paginas_google", jobs.varrerPaginasGoogle as never)
    d = await detalhe(outro)
    expect(d.paginas.filter((p) => p.statusLeitura === "falhou")).toHaveLength(3)
    expect(d.paginas.find((p) => p.dominio === "blog.com")!.erro).toMatch(/falhou no Apify/)
  })

  it("a varredura retoma pelo runId guardado na carga em vez de pagar outra execução", async () => {
    const id = await buscaClassificada()
    expect((await varrer(id)).status).toBe(202)
    mocks.conjuntos["ds-paginas"] = [PAGINA_DE_VENDA, PAGINA_DE_BLOG, PAGINA_BLOQUEADA]
    mocks.esperarColeta.mockRejectedValueOnce(new queue.ErroTemporario("Apify demorando, de teste", 30, false))
    await expect(rodar("varrer_paginas_google", jobs.varrerPaginasGoogle as never)).rejects.toThrow(/demorando/)
    // falha passageira: as páginas continuam varrendo e a execução do Apify está guardada na tarefa
    expect(await estadoDasPaginas(id)).toMatchObject({ "escolaa.com.br": "varrendo", "blog.com": "varrendo" })
    expect(((await tarefasDe("varrer_paginas_google"))[0]!.carga as { runId?: string }).runId).toBe("run-paginas")

    await rodar("varrer_paginas_google", jobs.varrerPaginasGoogle as never)
    expect(mocks.iniciarLeituraDePaginas).toHaveBeenCalledTimes(1)
    expect(await estadoDasPaginas(id)).toMatchObject({ "escolaa.com.br": "varrida", "blog.com": "varrida", "escolab.com.br": "falhou" })
    expect((await db.select().from(schema.custos).where(eq(schema.custos.operacao, "coletar:run-paginas")))).toHaveLength(1)
  })

  it("falha passageira na última tentativa da varredura marca as páginas como falhou, em vez de deixá-las varrendo para sempre", async () => {
    const id = await buscaClassificada()
    expect((await varrer(id)).status).toBe(202)
    await db.update(schema.tarefas).set({ tentativas: 5, maxTentativas: 5 }).where(eq(schema.tarefas.tipo, "varrer_paginas_google"))
    mocks.esperarColeta.mockRejectedValueOnce(new queue.ErroTemporario("Apify fora do ar, de teste"))
    await expect(rodar("varrer_paginas_google", jobs.varrerPaginasGoogle as never)).rejects.toThrow(/fora do ar/)
    expect(await estadoDasPaginas(id)).toMatchObject({ "escolaa.com.br": "falhou", "blog.com": "falhou", "escolab.com.br": "falhou" })
  })

  it("varrer recusa o que não dá: busca desconhecida ou ainda buscando, corpo torto, sem chave do Apify, nada a varrer e limite do dia", async () => {
    expect((await varrer("a0000000-0000-4000-8000-00000000ffff")).status).toBe(404)
    expect((await pedir("/buscas-google/a0000000-0000-4000-8000-00000000ffff/estimativa-varredura")).status).toBe(404)
    const ainda = (await criar()).corpo.id!
    expect((await varrer(ainda)).status).toBe(409)

    mocks.chamarJev.mockClear()
    await rodar("buscar_google", jobs.buscarGoogle as never)
    await rodar("classificar_resultados_google", jobs.classificarResultadosGoogle as never)
    expect((await varrer(ainda, { paginaIds: ["não é um uuid"] })).status).toBe(400)

    await segredos.removerSegredo("apify")
    const semChave = await varrer(ainda)
    await segredos.guardarSegredo("apify", "token-de-teste-123")
    expect(semChave.status).toBe(409)
    expect((await json<{ erro: string }>(semChave)).erro).toMatch(/Apify/)

    // o limite do dia vale para a varredura como para a leitura; nada muda de estado quando ele barra
    const [espaco] = await db.select().from(schema.espacos)
    await db.insert(schema.ajustes).values({ espacoId: espaco!.id, chave: "orcamento_usd_dia", valor: "0.001" })
    const barrada = await varrer(ainda)
    expect(barrada.status).toBe(409)
    expect((await json<{ erro: string }>(barrada)).erro).toMatch(/limite de gasto/)
    expect(Object.values(await estadoDasPaginas(ainda)).every((s) => s === "nao_lida")).toBe(true)
    expect(await tarefasDe("varrer_paginas_google")).toHaveLength(0)
    await db.delete(schema.ajustes)

    // dois cliques seguidos: o segundo não acha mais nada a varrer e nada é enfileirado duas vezes
    expect((await varrer(ainda)).status).toBe(202)
    expect((await varrer(ainda)).status).toBe(400)
    expect(await tarefasDe("varrer_paginas_google")).toHaveLength(1)
  })

  it("menos ruído: no Brasil a consulta ao Google ganha os -site:, o termo guardado e o que o Jev vê continuam o digitado", async () => {
    const padrao = (await criar()).corpo.id!
    const desligada = (await criar({ tiraRuido: false })).corpo.id!
    const portugal = (await criar({ pais: "pt" })).corpo.id!
    const eua = (await criar({ pais: "us", tiraRuido: true })).corpo.id!

    // a opção vale só no Brasil: nos outros países o que se guarda é "desligada", mesmo se pedirem ligada
    const lista = await json<{ id: string; termo: string; tiraRuido: boolean }[]>(await pedir("/buscas-google"))
    expect(Object.fromEntries(lista.map((b) => [b.id, b.tiraRuido]))).toEqual({ [padrao]: true, [desligada]: false, [portugal]: false, [eua]: false })
    expect(lista.every((b) => b.termo === "curso de inglês online")).toBe(true)

    await rodar("buscar_google", jobs.buscarGoogle as never)
    expect(mocks.iniciarBuscaGoogle.mock.calls.map((c) => c[0].termo)).toEqual(["curso de inglês online -site:gov.br -site:edu.br -site:jus.br", "curso de inglês online", "curso de inglês online", "curso de inglês online"])

    const d = await detalhe(padrao)
    expect(d.busca).toMatchObject({ termo: "curso de inglês online", tiraRuido: true })
    expect((await detalhe(desligada)).busca).toMatchObject({ termo: "curso de inglês online", tiraRuido: false })

    // o Jev recebe o que foi buscado, nunca a consulta com os -site:
    await rodar("classificar_resultados_google", jobs.classificarResultadosGoogle as never)
    const buscados = mocks.chamarJev.mock.calls.filter((c) => "tipo" in (c[1] as object)).map((c) => (c[0] as { busca: string }).busca)
    expect(buscados.length).toBeGreaterThan(0)
    expect(buscados.every((b) => b === "curso de inglês online")).toBe(true)
  })

  it("repetir uma busca falhada repete com o mesmo tira_ruido, ligado ou desligado", async () => {
    /** A busca falha no Apify, a pessoa manda repetir e a tarefa nova roda. A antiga sai da fila, como o operário a tiraria. */
    const falharERepetir = async (id: string) => {
      mocks.esperarColeta.mockResolvedValueOnce({ id: "run-busca", status: "FAILED", defaultDatasetId: "ds-busca", usageTotalUsd: 0 })
      await expect(rodar("buscar_google", jobs.buscarGoogle as never)).rejects.toThrow(/falhou no Apify/)
      const antigas = (await tarefasDe("buscar_google")).filter((x) => x.status === "pendente").map((x) => x.id)
      expect((await pedir(`/buscas-google/${id}/repetir`, { method: "POST" })).status).toBe(202)
      await db.update(schema.tarefas).set({ status: "falhou" }).where(inArray(schema.tarefas.id, antigas))
      await rodar("buscar_google", jobs.buscarGoogle as never)
    }
    const termosEnviados = () => mocks.iniciarBuscaGoogle.mock.calls.map((c) => c[0].termo)

    const ligada = (await criar()).corpo.id!
    await falharERepetir(ligada)
    expect((await detalhe(ligada)).busca).toMatchObject({ status: "buscado", termo: "curso de inglês online", tiraRuido: true })
    expect(termosEnviados()).toEqual(Array(2).fill("curso de inglês online -site:gov.br -site:edu.br -site:jus.br"))

    mocks.iniciarBuscaGoogle.mockClear()
    const desligada = (await criar({ tiraRuido: false })).corpo.id!
    await falharERepetir(desligada)
    expect((await detalhe(desligada)).busca).toMatchObject({ status: "buscado", tiraRuido: false })
    expect(termosEnviados()).toEqual(Array(2).fill("curso de inglês online"))
  })

  // ---- revisão da Fase 2: dinheiro, retroativo, corridas e detalhes --------------------------------------------------------

  it("página que falhou na descrição e já tem o texto guardado não volta à varredura nem é aberta de novo na leitura funda", async () => {
    const id = await buscaClassificada()
    await varrerTudo(id, [PAGINA_DE_VENDA, PAGINA_DE_BLOG, PAGINA_BLOQUEADA])
    // a descrição falhou (OpenRouter sem crédito, por exemplo): o texto da escolaa continua no banco
    await db.update(schema.paginasGoogle).set({ statusLeitura: "falhou", erro: "OpenRouter sem crédito, de teste" }).where(and(eq(schema.paginasGoogle.buscaId, id), eq(schema.paginasGoogle.dominio, "escolaa.com.br")))
    const doDetalhe = async (dominio: string) => (await detalhe(id)).paginas.find((p) => p.dominio === dominio)!
    expect(await doDetalhe("escolaa.com.br")).toMatchObject({ statusLeitura: "falhou", temTexto: true })
    expect(await doDetalhe("escolab.com.br")).toMatchObject({ statusLeitura: "falhou", temTexto: false })

    // só a escolab (falhou sem texto) pode ser varrida de novo, e a estimativa diz isso
    expect(await json(await pedir(`/buscas-google/${id}/estimativa-varredura`))).toMatchObject({ paginas: 1, coletaUsd: 0.008 })
    mocks.iniciarLeituraDePaginas.mockClear()
    expect(await json(await varrer(id, { paginaIds: [await idDe(id, "escolaa.com.br")] }))).toMatchObject({ erro: expect.stringMatching(/não há páginas para varrer/i) })
    mocks.conjuntos["ds-paginas"] = [{ url: "https://escolab.com.br/", markdown: `# Aula grátis\n${"Texto da página. ".repeat(30)}` }]
    mocks.iniciarLeituraDePaginas.mockResolvedValueOnce({ id: "run-de-novo", status: "RUNNING", defaultDatasetId: "ds-paginas" })
    expect((await varrer(id)).status).toBe(202)
    await rodar("varrer_paginas_google", jobs.varrerPaginasGoogle as never)
    expect(mocks.iniciarLeituraDePaginas.mock.calls[0]![0].urls).toEqual(["https://escolab.com.br/"])

    // a leitura funda também parte do texto guardado: coleta zero e nenhum pedido ao Apify
    await pedir(`/buscas-google/${id}/escolha`, { method: "PUT", body: JSON.stringify({ paginaIds: [await idDe(id, "escolaa.com.br")] }) })
    expect(await json(await pedir(`/buscas-google/${id}/estimativa-leitura`))).toMatchObject({ paginas: 1, coletaUsd: 0 })
    expect((await pedir(`/buscas-google/${id}/ler`, { method: "POST" })).status).toBe(202)
    mocks.iniciarLeituraDePaginas.mockClear()
    await rodar("ler_paginas_google", jobs.lerPaginasGoogle as never)
    expect(mocks.iniciarLeituraDePaginas).not.toHaveBeenCalled()
    expect(await estadoDasPaginas(id)).toMatchObject({ "escolaa.com.br": "lendo" })
  })

  it("a leitura funda não reabre página que ela mesma abriu e que falhou na descrição (o texto vale, não a marca da varredura)", async () => {
    const id = await buscaClassificada()
    const blog = await idDe(id, "blog.com")
    await pedir(`/buscas-google/${id}/escolha`, { method: "PUT", body: JSON.stringify({ paginaIds: [blog] }) })
    mocks.conjuntos["ds-paginas"] = [PAGINA_DE_BLOG]
    expect((await pedir(`/buscas-google/${id}/ler`, { method: "POST" })).status).toBe(202)
    await rodar("ler_paginas_google", jobs.lerPaginasGoogle as never)
    expect(mocks.iniciarLeituraDePaginas).toHaveBeenCalledTimes(1)
    // a descrição falha na última tentativa: a página fica `falhou`, com texto e sem `varridaEm`
    await db.update(schema.paginasGoogle).set({ statusLeitura: "falhou", erro: "falhou, de teste" }).where(eq(schema.paginasGoogle.id, blog))
    expect(await detalhe(id).then((d) => d.paginas.find((p) => p.id === blog))).toMatchObject({ statusLeitura: "falhou", temTexto: true, varridaEm: null })

    await pedir(`/buscas-google/${id}/escolha`, { method: "PUT", body: JSON.stringify({ paginaIds: [blog] }) })
    expect(await json(await pedir(`/buscas-google/${id}/estimativa-leitura`))).toMatchObject({ paginas: 1, coletaUsd: 0 })
    expect((await pedir(`/buscas-google/${id}/ler`, { method: "POST" })).status).toBe(202)
    await rodar("ler_paginas_google", jobs.lerPaginasGoogle as never)
    expect(mocks.iniciarLeituraDePaginas).toHaveBeenCalledTimes(1)
    expect((await estadoDasPaginas(id))["blog.com"]).toBe("lendo")
  })

  it("páginas lidas antes da varredura ganham preço e sinal de compra do texto guardado, em todos os projetos, e só nessas duas colunas", async () => {
    const outroProjeto = (await db.insert(schema.espacos).values({ nome: "Outro projeto" }).returning())[0]!
    const [padrao] = await db.select().from(schema.espacos).orderBy(asc(schema.espacos.criadoEm))
    const texto = `# Curso\n${"Texto da página. ".repeat(20)}\nApenas R$ 97 ou 12x de R$ 9,70\n[Quero me inscrever](https://pay.hotmart.com/A1)`
    const semPreco = `# Blog\n${"Conteúdo do blog. ".repeat(20)}`
    const busca = async (espacoId: string) => (await db.insert(schema.buscasGoogle).values({ espacoId, termo: "x y", pais: "br", idioma: "pt", resultados: 10, status: "buscado" }).returning())[0]!
    const pagina = (buscaId: string, n: number, extra: Partial<typeof schema.paginasGoogle.$inferInsert> = {}) => ({ buscaId, posicao: n, url: `https://site${n}.com.br/`, dominio: `site${n}.com.br`, ...extra })
    try {
      const a = await busca(padrao!.id)
      const b = await busca(outroProjeto.id)
      const jaTinha = [{ texto: "R$ 1", valorCentavos: 100, tipo: "preco" as const }]
      await db.insert(schema.paginasGoogle).values([
        // 30 páginas do primeiro projeto e 1 do outro: mais de um lote
        ...Array.from({ length: 30 }, (_, i) => pagina(a.id, i + 1, { texto, statusLeitura: "lida" })),
        pagina(b.id, 1, { texto, statusLeitura: "falhou", erro: "x" }),
        // a varredura já preencheu esta: não é lida de novo
        pagina(a.id, 31, { texto, statusLeitura: "varrida", varridaEm: new Date() }),
        // sem texto, com preço já guardado e sem nada a achar: ficam como estão
        pagina(a.id, 32, { statusLeitura: "falhou" }),
        pagina(a.id, 33, { texto, precos: jaTinha, statusLeitura: "lida" }),
        pagina(a.id, 34, { texto: semPreco, statusLeitura: "lida" }),
      ])
      const antes = await db.select().from(schema.paginasGoogle)

      expect(await retroativos.preencherPrecosDasPaginas()).toBe(31)
      const depois = await db.select().from(schema.paginasGoogle)
      const por = (lista: typeof depois, dominio: string, busca: string) => lista.find((p) => p.dominio === dominio && p.buscaId === busca)!

      for (const d of depois.filter((p) => (p.buscaId === a.id && p.posicao <= 30) || p.buscaId === b.id)) {
        expect(d.precos.map((x) => x.valorCentavos), d.dominio).toEqual([9700, 970])
        expect(d.sinalDeCompra).toBe(true)
        // só as duas colunas mudam: o resto da linha é o mesmo de antes
        const { precos: _p, sinalDeCompra: _s, ...resto } = d
        const { precos: _p0, sinalDeCompra: _s0, ...restoAntes } = antes.find((x) => x.id === d.id)!
        expect(resto).toEqual(restoAntes)
      }
      expect(por(depois, "site31.com.br", a.id)).toEqual(por(antes, "site31.com.br", a.id))
      expect(por(depois, "site32.com.br", a.id)).toEqual(por(antes, "site32.com.br", a.id))
      expect(por(depois, "site33.com.br", a.id).precos).toEqual(jaTinha)
      expect(por(depois, "site34.com.br", a.id)).toMatchObject({ precos: [], sinalDeCompra: false })
      expect(por(depois, "site31.com.br", a.id).varridaEm).not.toBeNull()
      expect(por(depois, "site1.com.br", a.id).varridaEm).toBeNull()

      // idempotente: uma segunda passada não acha mais nada para preencher
      expect(await retroativos.preencherPrecosDasPaginas()).toBe(0)
      expect(await db.select().from(schema.paginasGoogle)).toEqual(depois)
    } finally {
      await db.delete(schema.buscasGoogle).where(eq(schema.buscasGoogle.espacoId, outroProjeto.id))
      await db.delete(schema.espacos).where(eq(schema.espacos.id, outroProjeto.id))
    }
  })

  it("dois cliques seguidos em ler ou em varrer reservam as páginas uma vez só: um 202, um 400 e uma tarefa", async () => {
    const id = await buscaClassificada()
    const [v1, v2] = await Promise.all([varrer(id), varrer(id)])
    expect([v1.status, v2.status].sort()).toEqual([202, 400])
    expect(await tarefasDe("varrer_paginas_google")).toHaveLength(1)

    const outra = await buscaClassificada()
    const ler = () => pedir(`/buscas-google/${outra}/ler`, { method: "POST" })
    const [l1, l2] = await Promise.all([ler(), ler()])
    expect([l1.status, l2.status].sort()).toEqual([202, 400])
    const naFila = await tarefasDe("ler_paginas_google")
    expect(naFila).toHaveLength(1)
    expect((naFila[0]!.carga as { paginaIds: string[] }).paginaIds).toHaveLength(2)
  })

  it("a varredura não sobrescreve a página que mudou de estado enquanto o Apify abria", async () => {
    const id = await buscaClassificada()
    expect((await varrer(id)).status).toBe(202)
    mocks.conjuntos["ds-paginas"] = [PAGINA_DE_VENDA, PAGINA_DE_BLOG, PAGINA_BLOQUEADA]
    const blog = await idDe(id, "blog.com")
    // enquanto o Apify abre, outro caminho já deixou o blog como lido
    mocks.esperarColeta.mockImplementationOnce(async (run: string) => {
      await db.update(schema.paginasGoogle).set({ statusLeitura: "lida" }).where(eq(schema.paginasGoogle.id, blog))
      return { id: run, status: "SUCCEEDED", defaultDatasetId: "ds-paginas", usageTotalUsd: 0.01 }
    })
    await rodar("varrer_paginas_google", jobs.varrerPaginasGoogle as never)
    expect(await estadoDasPaginas(id)).toMatchObject({ "escolaa.com.br": "varrida", "blog.com": "lida" })
    expect((await detalhe(id)).paginas.find((p) => p.id === blog)!.varridaEm).toBeNull()
  })

  it("a marca de leitura também muda nas páginas que estão sendo varridas, para não voltar para dentro do Ler N", async () => {
    const id = await buscaClassificada()
    expect((await detalhe(id)).paginas.filter((p) => p.escolhida).map((p) => p.dominio)).toEqual(["escolaa.com.br", "escolab.com.br"])
    expect((await varrer(id)).status).toBe(202)

    // durante a varredura a pessoa tira a marca
    expect((await pedir(`/buscas-google/${id}/escolha`, { method: "PUT", body: JSON.stringify({ paginaIds: [] }) })).status).toBe(200)
    expect((await detalhe(id)).paginas.some((p) => p.escolhida)).toBe(false)
    mocks.conjuntos["ds-paginas"] = [PAGINA_DE_VENDA, PAGINA_DE_BLOG, PAGINA_BLOQUEADA]
    await rodar("varrer_paginas_google", jobs.varrerPaginasGoogle as never)
    expect(await json(await pedir(`/buscas-google/${id}/estimativa-leitura`))).toMatchObject({ paginas: 0 })
    // e dá para marcar uma página que está sendo varrida
    const outra = await buscaClassificada()
    expect((await varrer(outra)).status).toBe(202)
    await pedir(`/buscas-google/${outra}/escolha`, { method: "PUT", body: JSON.stringify({ paginaIds: [await idDe(outra, "blog.com")] }) })
    expect((await detalhe(outra)).paginas.filter((p) => p.escolhida).map((p) => p.dominio)).toEqual(["blog.com"])
  })

  it("tira_ruido guarda o valor efetivo: termo de 30 a 32 palavras não ganha os -site:, então grava falso; 29 palavras ganham", async () => {
    const palavras = (n: number) => Array.from({ length: n }, (_, i) => `p${i + 1}`).join(" ")
    const curto = (await criar({ termo: palavras(29) })).corpo.id!
    const longo = (await criar({ termo: palavras(30) })).corpo.id!
    const maximo = (await criar({ termo: palavras(32) })).corpo.id!
    expect((await detalhe(curto)).busca.tiraRuido).toBe(true)
    expect((await detalhe(longo)).busca.tiraRuido).toBe(false)
    expect((await detalhe(maximo)).busca.tiraRuido).toBe(false)
    const lista = await json<{ id: string; tiraRuido: boolean }[]>(await pedir("/buscas-google"))
    expect(Object.fromEntries(lista.map((b) => [b.id, b.tiraRuido]))).toEqual({ [curto]: true, [longo]: false, [maximo]: false })

    await rodar("buscar_google", jobs.buscarGoogle as never)
    // a de 29 palavras vai com os 3 operadores (32 palavras); as de 30 e 32 vão como foram digitadas
    expect(mocks.iniciarBuscaGoogle.mock.calls.map((c) => c[0].termo)).toEqual([`${palavras(29)} -site:gov.br -site:edu.br -site:jus.br`, palavras(30), palavras(32)])
  })

  it("repetir regrava o tira_ruido efetivo: uma busca antiga com o valor errado volta a dizer a verdade", async () => {
    const palavras = Array.from({ length: 31 }, (_, i) => `p${i + 1}`).join(" ")
    const id = (await criar({ termo: palavras })).corpo.id!
    mocks.esperarColeta.mockResolvedValueOnce({ id: "run-busca", status: "FAILED", defaultDatasetId: "ds-busca", usageTotalUsd: 0 })
    await expect(rodar("buscar_google", jobs.buscarGoogle as never)).rejects.toThrow(/falhou no Apify/)
    // como as buscas de antes da correção, que guardavam o que a pessoa pediu
    await db.update(schema.buscasGoogle).set({ tiraRuido: true }).where(eq(schema.buscasGoogle.id, id))
    expect((await detalhe(id)).busca.tiraRuido).toBe(true)
    expect((await pedir(`/buscas-google/${id}/repetir`, { method: "POST" })).status).toBe(202)
    expect((await detalhe(id)).busca.tiraRuido).toBe(false)
  })
})
