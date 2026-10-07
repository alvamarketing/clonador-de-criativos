/**
 * A máquina de estados do funil (`funil_avancar`) de ponta a ponta: API e banco de verdade, com o Apify, o Jev e o OpenRouter de
 * mentira (nenhum teste gasta um centavo). Cada tarefa da Pesquisa roda de verdade, com os dados que o Apify "devolve" no formato
 * publicado no README de cada ator. O que se prova aqui é o ponto crítico do módulo: cada passo pago é reivindicado de forma atômica,
 * então uma chamada repetida, duas ao mesmo tempo, uma queda ou um "Continuar" nunca pagam duas vezes a mesma busca, varredura,
 * leitura, pedido de anúncios ou síntese.
 * Como rodar: veja testes/ajuda-integracao.ts.
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import { bancoLigado, exigirBancoDeTeste, iniciarApp, limparTabelas, noProjeto } from "../../testes/ajuda-integracao"
import type { Tarefa } from "../../queue"
import { tetoDoFunil } from "./estimativa"

exigirBancoDeTeste()

// Nenhum teste fala com um serviço de verdade: as chaves que o ambiente desta máquina tiver (e que o app aceita como alternativa às
// guardadas) não valem aqui. As que o teste precisa são guardadas no banco de teste.
for (const nome of ["OPENROUTER_API_KEY", "TYPESAFE_API_KEY", "JEV_API_KEY", "APIFY_TOKEN", "IZI_API_KEY"]) delete process.env[nome]

const mocks = vi.hoisted(() => ({
  esperarColeta: vi.fn(),
  baixarItens: vi.fn(),
  iniciarBuscaGoogle: vi.fn(),
  iniciarLeituraDePaginas: vi.fn(),
  iniciarColetaAnuncios: vi.fn(),
  chamarJev: vi.fn(),
  gerarJson: vi.fn(),
  gerarSintese: vi.fn(),
  conjuntos: {} as Record<string, unknown[]>,
  usos: {} as Record<string, number>,
  falhas: new Set<string>(),
  /** Quando preenchido, esperar a execução do Apify dá este erro (a Apify fora do ar, ou "demorando"): a tarefa já guardou o `runId`. */
  esperaErro: null as Error | null,
  /** Quantas execuções do Apify já foram "iniciadas": dá um id novo a cada uma. */
  sequencia: 0,
}))
vi.mock("../../providers/apify", () => ({ esperarColeta: mocks.esperarColeta, baixarItens: mocks.baixarItens, chamar: vi.fn() }))
vi.mock("../pesquisa/providers/apify-google", () => ({ iniciarBuscaGoogle: mocks.iniciarBuscaGoogle, iniciarLeituraDePaginas: mocks.iniciarLeituraDePaginas }))
vi.mock("../pesquisa/providers/apify-anuncios", () => ({ iniciarColetaAnuncios: mocks.iniciarColetaAnuncios }))
vi.mock("../../providers/jev", async (original) => ({ ...(await original<typeof import("../../providers/jev")>()), chamarJev: mocks.chamarJev }))
vi.mock("../../providers/openrouter", async (original) => ({ ...(await original<typeof import("../../providers/openrouter")>()), gerarJson: mocks.gerarJson, gerarSintese: mocks.gerarSintese }))

// ---- o que o Apify, o Jev e o modelo "devolvem" -----------------------------------------------------------------------------

const organico = (url: string, titulo: string) => ({ title: titulo, url, displayedUrl: url, description: `Trecho de ${titulo}`, type: "organic" })
const LINHAS_DA_BUSCA = [
  {
    searchQuery: { term: "curso de hof online", page: 1 },
    paidResults: [{ title: "HOF em 6 meses", description: "HOF em 6 mesesAnúncio Cursohttps://anuncio.com.br        Matrículas abertas", url: "https://www.google.com/aclk?sa=L&gclid=abc", displayedUrl: "https://anuncio.com.br" }],
    organicResults: [
      organico("https://cursohof.com.br/", "Curso de HOF Online"),
      organico("https://www.instagram.com/cursohof/", "Curso de HOF no Instagram"),
      organico("https://hofpro.com.br/inscricao", "HOF Pro"),
      organico("https://blog.hofnews.com.br/guia", "Guia de HOF"),
      organico("https://hotmart.com/pt-br/marketplace", "Cursos de HOF na Hotmart"),
      organico("https://escolahof.com.br/", "Escola HOF"),
      organico("https://cursohof.com.br/depoimentos", "Depoimentos"),
      organico("https://prefeitura.sp.gov.br/x", "Prefeitura"),
    ],
  },
]
const TIPO_POR_DOMINIO: Record<string, string> = { "lp.cursohof.com.br": "venda_direta", "joao.lowify.com.br": "captura", "pay.hotmart.com": "venda_direta", "payfast.greenn.com.br": "venda_direta", "checkout.stripe.com": "captura", "cursohof.com.br": "venda_direta", "hofpro.com.br": "captura", "blog.hofnews.com.br": "conteudo", "hotmart.com": "marketplace", "escolahof.com.br": "venda_direta", "prefeitura.sp.gov.br": "fora_do_assunto" }

const FILLER = "Texto da página de venda do curso, com a promessa, o método, as provas e a oferta. ".repeat(6)
/** O texto de cada página que a varredura "abre", com os links que ela mostra. */
const PAGINAS: Record<string, Record<string, unknown>> = {
  "https://cursohof.com.br/": { url: "https://cursohof.com.br/", markdown: `# Curso de HOF Online\n${FILLER}\nWhatsApp https://wa.me/5511999998888 Instagram https://www.instagram.com/cursohof/ Comprar https://pay.hotmart.com/ABC123?off=1` },
  "https://hofpro.com.br/inscricao": { url: "https://hofpro.com.br/inscricao", markdown: `# HOF Pro\n${FILLER}\nFale conosco https://wa.me/5511988887777 Instagram https://www.instagram.com/hofpro/` },
  "https://escolahof.com.br/": { url: "https://escolahof.com.br/", markdown: `# Escola HOF\n${FILLER}\nMatricule-se https://pay.kiwify.com.br/xyz789` },
}

PAGINAS["https://lp.cursohof.com.br/"] = { url: "https://lp.cursohof.com.br/", markdown: `# Curso de HOF\n${FILLER}\nWhatsApp https://wa.me/5511999998888` }
PAGINAS["https://joao.lowify.com.br/"] = { url: "https://joao.lowify.com.br/", markdown: `# Joao HOF\n${FILLER}\nInstagram https://www.instagram.com/joaohof/` }

/** O negócio gerado para os testes de 20 concorrentes: `concorrente01.com.br` e seguintes. */
const ehGerado = (host: string) => host.startsWith("concorrente")
/** A página de um negócio gerado: texto e um WhatsApp próprio, para cada um ter o que mapear. */
const paginaGerada = (url: string): Record<string, unknown> | null => {
  const host = new URL(url).hostname
  return ehGerado(host) ? { url, markdown: `# ${host}\n${FILLER}\nWhatsApp https://wa.me/55119${host.replace(/\D/g, "").padStart(8, "0")}` } : null
}
/** Dois anúncios por negócio gerado, levando à página de oferta dele. */
const anunciosGerados = (site: string): unknown[] => (ehGerado(site) ? [anuncio(`73${site.replace(/\D/g, "").padStart(11, "0")}1`, "301", `https://${site}/oferta`, "IMAGE"), anuncio(`73${site.replace(/\D/g, "").padStart(11, "0")}2`, "301", `https://${site}/oferta`, "VIDEO")] : [])

const segundos = (iso: string) => Math.floor(new Date(iso).getTime() / 1000)
const anuncio = (id: string, pagina: string, destino: string, formato: "IMAGE" | "VIDEO" | "CAROUSEL" = "IMAGE", inicio = "2026-09-01T10:00:00Z") => ({
  adArchiveID: id,
  pageID: pagina,
  pageName: `Anunciante ${pagina}`,
  isActive: true,
  startDate: segundos(inicio),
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
/** Os anúncios que a Meta mostra para cada site. A HOF Pro não anuncia: o pedido dela volta sem anúncio. */
const ANUNCIOS: Record<string, unknown[]> = {
  "cursohof.com.br": [
    anuncio("7200000000001", "101", "https://cursohof.com.br/oferta", "IMAGE", "2026-06-01T10:00:00Z"),
    anuncio("7200000000002", "101", "https://cursohof.com.br/oferta", "VIDEO"),
    anuncio("7200000000003", "101", "https://cursohof.com.br/oferta", "IMAGE"),
    anuncio("7200000000004", "101", "https://cursohof.com.br/outra", "CAROUSEL"),
  ],
  "hofpro.com.br": [],
  "joao.lowify.com.br": [anuncio("7200000000021", "104", "https://joao.lowify.com.br/oferta", "IMAGE")],
  "escolahof.com.br": [anuncio("7200000000011", "103", "https://escolahof.com.br/matricula", "VIDEO"), anuncio("7200000000012", "103", "https://escolahof.com.br/matricula", "IMAGE")],
}

const DESCRICAO = {
  idioma: "pt",
  resumo: "Curso de HOF online",
  promessaPrincipal: "Aprenda HOF em 6 meses",
  publico: "Dentistas",
  oferta: { descricao: "Curso completo", preco: "12x de R$ 97", condicoes: ["7 dias de garantia"], garantia: "7 dias" },
  provasSociais: [{ tipo: "depoimento", texto: "Aprendi rápido" }],
  objecoesTratadas: [{ objecao: "Não tenho tempo", como: "Aulas curtas" }],
  estrutura: ["promessa", "método", "preço"],
  chamadas: [{ texto: "Quero me inscrever", destino: "compra" }],
  urgencia: "",
  tomDeVoz: "direto",
  incerto: [],
}

const SINTESE_BOA = {
  padroes: [
    { titulo: "A página leva a um checkout externo", descricao: "Dois funis terminam numa plataforma de pagamento.", paginas: [1, 3], confianca: "alta" },
    { titulo: "O anúncio leva à página de venda", descricao: "Os anúncios de dois concorrentes apontam para a página de venda.", paginas: [1, 3], confianca: "media" },
    { titulo: "Inventado", descricao: "Cita um concorrente que não existe.", paginas: [9], confianca: "alta" },
  ],
  diferenciais: [{ titulo: "Ninguém usa quiz", descricao: "Em 0 dos 3 funis há um quiz antes da oferta.", paginas: [], confianca: "alta" }],
  ressalvas: ["Só 3 concorrentes"],
}
const respostaDaSintese = (corpo: unknown, usd = 0.033) => ({ texto: typeof corpo === "string" ? corpo : JSON.stringify(corpo), modelo: "anthropic/claude-sonnet-5.5", tokensEntrada: 9000, tokensSaida: 1500, usd })

describe.skipIf(!bancoLigado)("Funil: a máquina de estados, de ponta a ponta", () => {
  let pedir: Awaited<ReturnType<typeof iniciarApp>>["pedir"]
  let db: Awaited<ReturnType<typeof iniciarApp>>["db"]
  let app: Awaited<ReturnType<typeof iniciarApp>>
  let schema: typeof import("../../db/schema") & typeof import("../pesquisa/schema") & typeof import("./schema")
  let avancar: typeof import("./jobs/avancar")
  let queue: typeof import("../../queue")
  let segredos: typeof import("../../segredos")
  let ajustes: typeof import("../../ajustes")
  let eq: typeof import("drizzle-orm").eq
  let asc: typeof import("drizzle-orm").asc
  let ErroTemporario: typeof import("../../queue").ErroTemporario
  let ESPACO_PADRAO: string

  const json = async <T = Record<string, unknown>>(r: Response) => (await r.json()) as T
  const CORPO = { termo: "curso de hof online", pais: "br", concorrentes: 3, anuncios: true, anunciosPorConcorrente: 15, lerPaginas: true, sintese: true }
  const criar = async (corpo: Record<string, unknown> = {}) => {
    const r = await pedir("/funis", { method: "POST", body: JSON.stringify({ ...CORPO, ...corpo }) })
    return { status: r.status, corpo: await json<{ id?: string; erro?: string }>(r) }
  }
  const novoFunil = async (corpo: Record<string, unknown> = {}) => {
    const r = await criar(corpo)
    expect(r.status, JSON.stringify(r.corpo)).toBe(202)
    return r.corpo.id!
  }
  const funilDe = async (id: string) => (await db.select().from(schema.funis).where(eq(schema.funis.id, id)))[0]!
  const tarefasDe = (tipo: string) => db.select().from(schema.tarefas).where(eq(schema.tarefas.tipo, tipo)).orderBy(asc(schema.tarefas.criadoEm))
  const concorrentesDe = (id: string) => db.select().from(schema.funilConcorrentes).where(eq(schema.funilConcorrentes.funilId, id)).orderBy(asc(schema.funilConcorrentes.ordem))
  const detalhe = async (id: string) =>
    json<{
      funil: { id: string; estado: string; etapa: string | null; erro: string | null; buscaId: string | null; estimativaUsd: number; gastoUsd: number; sinteseStatus: string; concluidoEm: string | null }
      etapas: { id: string; rotulo: string; estado: string; detalhe: string }[]
      concorrentes: {
        id: string
        indice: number
        dominio: string
        posicao: number
        pagina: { id: string; url: string; tipo: string | null; statusLeitura: string; aberta: boolean; leitura: { promessa: string; oferta: string; preco: string } | null; precos: { texto: string }[]; sinalDeCompra: boolean; temCaptura: boolean; capturaUrl: string | null } | null
        destinos: { checkout: { plataforma: string; url: string }[]; whatsapp: string[]; redes: { rede: string; url: string }[] }
        anuncios: { pedidoId: string; status: string; total: number; ativos: number; diasDoMaisAntigo: number | null; formatos: { video: number; imagem: number; carrossel: number }; destinoMaisComum: string | null } | null
        caminho: string[]
      }[]
      sintese: { padroes: { titulo: string; paginas: number[]; confianca: string }[]; diferenciais: { titulo: string; paginas: number[]; confianca: string }[]; concorrentes: { indice: number; dominio: string }[]; ressalvas: string[]; modelo: string } | null
    }>(await pedir(`/funis/${id}`))

  const handlers = () => Object.assign({}, ...app.modulos.map((m) => m.tarefas ?? {})) as Record<string, (t: Tarefa) => Promise<void>>

  /** Roda, como o operário, uma tarefa da fila: marca `rodando`, executa dentro do projeto dela e devolve a fila ao estado que a execução pede. */
  async function executar(tarefa: Tarefa): Promise<InstanceType<typeof ErroTemporario> | null> {
    await db.update(schema.tarefas).set({ status: "rodando", tentativas: tarefa.tentativas + 1 }).where(eq(schema.tarefas.id, tarefa.id))
    const { rodarNoProjeto } = await import("../../projeto-atual")
    try {
      await rodarNoProjeto(tarefa.espacoId, () => handlers()[tarefa.tipo]!({ ...tarefa, tentativas: tarefa.tentativas + 1 }))
      await db.update(schema.tarefas).set({ status: "concluida" }).where(eq(schema.tarefas.id, tarefa.id))
      return null
    } catch (e) {
      if (e instanceof ErroTemporario) {
        await db.update(schema.tarefas).set({ status: "pendente", tentativas: e.contaTentativa ? tarefa.tentativas + 1 : tarefa.tentativas, erro: e.message }).where(eq(schema.tarefas.id, tarefa.id))
        return e
      }
      await db.update(schema.tarefas).set({ status: "falhou", erro: e instanceof Error ? e.message : String(e) }).where(eq(schema.tarefas.id, tarefa.id))
      return null
    }
  }

  /** Uma passada do operário: cada tarefa pendente (que passa no filtro) roda uma vez, na ordem em que entrou na fila. A espera da fila (`rodar_apos`) é ignorada. */
  async function passada(filtro: (t: Tarefa) => boolean = () => true) {
    const pendentes = await db.select().from(schema.tarefas).where(eq(schema.tarefas.status, "pendente")).orderBy(asc(schema.tarefas.criadoEm))
    for (const tarefa of pendentes.filter(filtro)) await executar(tarefa)
    return pendentes.filter(filtro).length
  }
  const soDaPesquisa = (t: Tarefa) => t.tipo !== "funil_avancar"
  /** Roda tudo o que a Pesquisa tem na fila, e o que essas tarefas enfileiraram (leitura, etiquetas): duas passadas. */
  const pesquisa = async () => {
    await passada(soDaPesquisa)
    await passada(soDaPesquisa)
  }

  /** Roda o funil (as tarefas dele e as da Pesquisa) até ele chegar a um estado final. */
  async function ateOFim(id: string, passadas = 40) {
    for (let i = 0; i < passadas; i++) {
      const estado = (await funilDe(id)).estado
      if (["pronto", "falhou", "cancelado"].includes(estado)) return estado
      if ((await passada()) === 0) return estado
    }
    return (await funilDe(id)).estado
  }
  /** Roda só a tarefa do funil, uma vez, e devolve a espera que ela pediu (ou nulo, se terminou). */
  async function umPasso(id: string) {
    const [tarefa] = (await tarefasDe("funil_avancar")).filter((t) => t.status === "pendente" && (t.carga as { funilId: string }).funilId === id)
    expect(tarefa, "tarefa do funil na fila").toBeDefined()
    return executar(tarefa!)
  }

  /**
   * Leva o funil, passo a passo, até o ponto em que a Pesquisa terminou o trabalho de uma etapa e o funil ainda não olhou:
   * - "classificada": a busca e a classificação das páginas terminaram (o funil ainda está em `buscando`);
   * - "varrida": a varredura terminou (o funil ainda está em `varrendo`);
   * - "lida": a leitura terminou (o funil ainda está em `lendo`);
   * - "anuncios": os pedidos de anúncios terminaram (o funil ainda está em `anuncios`; o próximo passo é a síntese).
   */
  async function preparar(id: string, ate: "classificada" | "varrida" | "lida" | "anuncios") {
    const sequencia = ["classificada", "varrida", "lida", "anuncios"]
    for (const ponto of sequencia) {
      await umPasso(id)
      await pesquisa()
      if (ponto === ate) return
    }
  }

  const chamadas = () => ({
    busca: mocks.iniciarBuscaGoogle.mock.calls.length,
    paginas: mocks.iniciarLeituraDePaginas.mock.calls.length,
    anuncios: mocks.iniciarColetaAnuncios.mock.calls.length,
    // o modelo de leitura também classifica as etiquetas dos anunciantes: só conta a chamada que descreve uma página
    descricoes: mocks.gerarJson.mock.calls.filter((c) => String(c[0]).includes("TEXTO DA PÁGINA:")).length,
    sintese: mocks.gerarSintese.mock.calls.length,
  })
  const SEM_GASTO = { busca: 0, paginas: 0, anuncios: 0, descricoes: 0, sintese: 0 }

  beforeAll(async () => {
    app = await iniciarApp(["pesquisa", "funil"])
    ;({ pedir, db } = app)
    schema = { ...(await import("../../db/schema")), ...(await import("../pesquisa/schema")), ...(await import("./schema")) }
    ;({ eq, asc } = await import("drizzle-orm"))
    avancar = await import("./jobs/avancar")
    queue = await import("../../queue")
    ErroTemporario = queue.ErroTemporario
    segredos = await import("../../segredos")
    ajustes = await import("../../ajustes")
    ;({ ESPACO_PADRAO } = await import("../../db"))
    await ajustes.definirOrcamentoUsdDia(1000)
  })

  beforeEach(async () => {
    await limparTabelas(["funis", "etiquetas", "paginas_google", "buscas_google", "pedido_anuncios", "pedidos", "publicacoes", "perfis", "tarefas", "custos"])
    await ajustes.definirOrcamentoUsdDia(1000)
    await segredos.guardarSegredo("apify", "token-de-teste-123")
    await segredos.guardarSegredo("openrouter", "chave-de-teste-123")
    await segredos.guardarSegredo("jev", "chave-do-jev-123")
    mocks.conjuntos = {}
    mocks.usos = {}
    mocks.falhas = new Set()
    mocks.esperaErro = null
    mocks.sequencia = 0
    mocks.iniciarBuscaGoogle.mockReset().mockImplementation(async () => {
      const id = `run-busca-${++mocks.sequencia}`
      mocks.conjuntos[`ds-${id}`] = LINHAS_DA_BUSCA
      mocks.usos[id] = 0.0301
      return { id, status: "RUNNING", defaultDatasetId: `ds-${id}` }
    })
    mocks.iniciarLeituraDePaginas.mockReset().mockImplementation(async ({ urls }: { urls: string[] }) => {
      const id = `run-paginas-${++mocks.sequencia}`
      mocks.conjuntos[`ds-${id}`] = urls.map((u) => PAGINAS[u] ?? paginaGerada(u) ?? { url: u, markdown: "Acesso negado" })
      mocks.usos[id] = 0.0066 * urls.length
      return { id, status: "RUNNING", defaultDatasetId: `ds-${id}` }
    })
    mocks.iniciarColetaAnuncios.mockReset().mockImplementation(async ({ urls }: { urls: string[] }) => {
      const site = new URL(urls[0]!).searchParams.get("q")!
      const id = `run-anuncios-${site}-${++mocks.sequencia}`
      mocks.conjuntos[`ds-${id}`] = ANUNCIOS[site] ?? anunciosGerados(site)
      mocks.usos[id] = 0.0174
      return { id, status: "RUNNING", defaultDatasetId: `ds-${id}` }
    })
    mocks.esperarColeta.mockReset().mockImplementation(async (id: string) => {
      if (mocks.esperaErro) throw mocks.esperaErro
      return { id, status: mocks.falhas.has(id) ? "FAILED" : "SUCCEEDED", defaultDatasetId: `ds-${id}`, usageTotalUsd: mocks.usos[id] ?? 0.01 }
    })
    mocks.baixarItens.mockReset().mockImplementation(async (dataset: string) => mocks.conjuntos[dataset] ?? [])
    mocks.chamarJev.mockReset().mockImplementation(async (estado: Record<string, unknown>, perguntas: Record<string, { type: string }>) => {
      if ("tipo" in perguntas) return { answers: { tipo: { type: "choice", choice: TIPO_POR_DOMINIO[String(estado.dominio)] ?? (ehGerado(String(estado.dominio)) ? "venda_direta" : "institucional"), confidence: 0.9 } }, usage: { input_tokens: 120 }, model: "jev-teste" }
      const answers = Object.fromEntries(Object.entries(perguntas).map(([k, p]) => [k, p.type === "noul" ? { type: "noul", noul: false, confidence: 0.9 } : { type: "choice", choice: k === "chamada" ? "comprar" : "pagina_longa", confidence: 0.9 }]))
      return { answers, usage: { input_tokens: 4000 }, model: "jev-teste" }
    })
    mocks.gerarJson.mockReset().mockImplementation(async (prompt: string) => ({
      texto: prompt.includes("TEXTO DA PÁGINA:") ? JSON.stringify(DESCRICAO) : '{"1":"negocio","2":"negocio","3":"negocio"}',
      modelo: "google/gemini-3.5-flash-lite",
      tokensEntrada: 5000,
      tokensSaida: 600,
      usd: 0.0031,
    }))
    mocks.gerarSintese.mockReset().mockResolvedValue(respostaDaSintese(SINTESE_BOA))
  })

  // ---- o caminho inteiro ---------------------------------------------------------------------------------------------------

  it("do clique ao mapa: busca, escolha, varredura, leitura, anúncios e síntese, cada passo pago uma vez só", async () => {
    const id = await novoFunil()
    expect(await funilDe(id)).toMatchObject({ estado: "criado", etapa: null, buscaId: null })
    expect((await tarefasDe("funil_avancar"))).toHaveLength(1)
    expect(chamadas()).toEqual(SEM_GASTO)

    expect(await ateOFim(id)).toBe("pronto")
    const funil = await funilDe(id)
    expect(funil).toMatchObject({ estado: "pronto", sinteseStatus: "pronta", erro: null })
    expect(funil.concluidoEm).not.toBeNull()

    // um passo pago de cada, e nada além: a síntese da busca e a leitura de cada anúncio nunca entram
    expect(chamadas()).toEqual({ busca: 1, paginas: 1, anuncios: 3, descricoes: 3, sintese: 1 })
    for (const tipo of ["baixar_midia", "ler_publicacao", "sintetizar_google", "gerar_modelo_google"]) expect(await tarefasDe(tipo), tipo).toHaveLength(0)
    expect(await tarefasDe("buscar_google")).toHaveLength(1)
    expect(await tarefasDe("varrer_paginas_google")).toHaveLength(1)
    expect(await tarefasDe("ler_paginas_google")).toHaveLength(1)
    expect(await tarefasDe("coletar_anuncios")).toHaveLength(3)

    // a busca é a da Pesquisa, com anúncios pagos e sem governo; o funil nunca abre uma página que o Google não listou
    const [busca] = await db.select().from(schema.buscasGoogle)
    expect(busca).toMatchObject({ id: funil.buscaId, termo: "curso de hof online", pais: "br", resultados: 30, comAnuncios: true, tiraRuido: true, status: "buscado" })
    expect(mocks.iniciarBuscaGoogle.mock.calls[0]![0]).toMatchObject({ termo: "curso de hof online -site:gov.br -site:edu.br -site:jus.br", pais: "br", paginas: 3, comAnuncios: true })
    const urlsAbertas = mocks.iniciarLeituraDePaginas.mock.calls.flatMap((c) => c[0].urls as string[])
    expect(urlsAbertas).toEqual(["https://cursohof.com.br/", "https://hofpro.com.br/inscricao", "https://escolahof.com.br/"])

    // os concorrentes: quem vende ou capta vem antes, um por negócio, e só as páginas deles ficam marcadas
    const concorrentes = await concorrentesDe(id)
    expect(concorrentes.map((c) => [c.ordem, c.dominio, c.posicao])).toEqual([[0, "cursohof.com.br", 1], [1, "hofpro.com.br", 3], [2, "escolahof.com.br", 6]])
    const paginas = await db.select().from(schema.paginasGoogle)
    expect(paginas.filter((p) => p.escolhida).map((p) => p.dominio).sort()).toEqual(["cursohof.com.br", "escolahof.com.br", "hofpro.com.br"])
    expect(paginas.filter((p) => p.escolhida).every((p) => p.statusLeitura === "lida")).toBe(true)

    // os anúncios: um pedido por site, sem a leitura por IA de cada anúncio
    const pedidos = await db.select().from(schema.pedidos)
    expect(pedidos.map((p) => [p.tipo, p.termo, p.limite, p.pais, p.semLeitura, p.incluirVideos, p.apenasAtivos]).sort()).toEqual([
      ["site", "cursohof.com.br", 15, "br", true, true, true],
      ["site", "escolahof.com.br", 15, "br", true, true, true],
      ["site", "hofpro.com.br", 15, "br", true, true, true],
    ])
    expect(concorrentes.every((c) => c.pedidoId && pedidos.some((p) => p.id === c.pedidoId))).toBe(true)

    // os custos entram uma vez cada, e o gasto fica abaixo do teto de 1,5 vez a estimativa
    const custos = await db.select().from(schema.custos)
    expect(custos.filter((c) => c.operacao === "sintese_funil")).toHaveLength(1)
    expect(custos.filter((c) => c.operacao.startsWith("coletar:run-anuncios"))).toHaveLength(3)
    expect(custos.filter((c) => c.operacao === "ler_pagina_google")).toHaveLength(3)

    const d = await detalhe(id)
    expect(d.funil).toMatchObject({ estado: "pronto", etapa: "sintetizando", sinteseStatus: "pronta" })
    expect(d.funil.gastoUsd).toBeGreaterThan(0.1)
    expect(d.funil.gastoUsd).toBeLessThan(d.funil.estimativaUsd * 1.5)
    expect(d.etapas.map((e) => [e.id, e.estado])).toEqual([["buscando", "pronta"], ["varrendo", "pronta"], ["lendo", "pronta"], ["anuncios", "pronta"], ["sintetizando", "pronta"]])
    expect(d.etapas.find((e) => e.id === "anuncios")!.detalhe).toBe("2 de 3 concorrentes com anúncios na Meta.")

    // o mapa de cada concorrente, montado na leitura
    const [hof, pro, escola] = d.concorrentes
    expect(d.concorrentes.map((c) => [c.indice, c.dominio])).toEqual([[1, "cursohof.com.br"], [2, "hofpro.com.br"], [3, "escolahof.com.br"]])
    expect(hof!.pagina).toMatchObject({ url: "https://cursohof.com.br/", tipo: "venda_direta", statusLeitura: "lida", aberta: true, leitura: { promessa: "Aprenda HOF em 6 meses", oferta: "Curso completo", preco: "12x de R$ 97" }, temCaptura: false, capturaUrl: null })
    expect(hof!.destinos).toEqual({ checkout: [{ plataforma: "Hotmart", url: "https://pay.hotmart.com/ABC123" }], whatsapp: ["https://wa.me/5511999998888"], redes: [{ rede: "instagram", url: "https://www.instagram.com/cursohof" }] })
    expect(hof!.anuncios).toMatchObject({ status: "coletado", total: 4, ativos: 4, formatos: { video: 1, imagem: 2, carrossel: 1 }, destinoMaisComum: "cursohof.com.br/oferta" })
    expect(hof!.anuncios!.diasDoMaisAntigo).toBeGreaterThan(90)
    expect(hof!.caminho).toEqual(["anuncio", "pagina", "checkout", "whatsapp", "redes"])
    // a HOF Pro não anuncia: o pedido falhou na Pesquisa, e o funil segue sem anúncios dela; a página é de captura
    expect(pro!.anuncios).toMatchObject({ status: "falhou", total: 0 })
    expect(pro!.caminho).toEqual(["pagina", "whatsapp", "formulario", "redes"])
    expect(escola!.destinos.checkout).toEqual([{ plataforma: "Kiwify", url: "https://pay.kiwify.com.br/xyz789" }])
    expect(escola!.anuncios).toMatchObject({ total: 2, formatos: { video: 1, imagem: 1, carrossel: 0 } })
    expect(escola!.caminho).toEqual(["anuncio", "pagina", "checkout"])

    // a síntese: o achado inventado (cita um concorrente que não existe) caiu, e a confiança foi recalculada pelo código
    expect(d.sintese!.padroes.map((p) => [p.titulo, p.paginas, p.confianca])).toEqual([
      ["A página leva a um checkout externo", [1, 3], "media"],
      ["O anúncio leva à página de venda", [1, 3], "media"],
    ])
    expect(d.sintese!.diferenciais[0]).toMatchObject({ titulo: "Ninguém usa quiz", paginas: [], confianca: "media" })
    expect(d.sintese!.concorrentes).toEqual([{ indice: 1, dominio: "cursohof.com.br" }, { indice: 2, dominio: "hofpro.com.br" }, { indice: 3, dominio: "escolahof.com.br" }])
    // o print só vai pela rota da Pesquisa, e a resposta nunca traz caminho de arquivo nem texto da página
    expect(JSON.stringify(d)).not.toMatch(/capturaCaminho|storage|\.jpg|\.png|Texto da página de venda/)
  })

  // ---- cada transição ------------------------------------------------------------------------------------------------------

  it("passo a passo: cada chamada faz no máximo o próximo passo e devolve a tarefa à fila com uma espera de 15 a 20 segundos, sem gastar tentativa", async () => {
    const id = await novoFunil()

    // criado → buscando: a busca nasce com o id reservado no funil, e a coleta entra na fila
    let espera = await umPasso(id)
    expect(espera).toBeInstanceOf(ErroTemporario)
    expect(espera!.contaTentativa).toBe(false)
    expect(espera!.esperaSeg).toBeGreaterThanOrEqual(15)
    expect(espera!.esperaSeg).toBeLessThanOrEqual(20)
    let funil = await funilDe(id)
    expect(funil).toMatchObject({ estado: "buscando", etapa: "buscando" })
    expect(funil.buscaId).toBeTruthy()
    expect((await tarefasDe("buscar_google")).map((t) => (t.carga as { buscaId: string }).buscaId)).toEqual([funil.buscaId])
    expect(chamadas()).toEqual(SEM_GASTO)

    // enquanto a Pesquisa não termina, esperar não custa nada
    espera = await umPasso(id)
    expect(espera).toBeInstanceOf(ErroTemporario)
    expect(await funilDe(id)).toMatchObject({ estado: "buscando" })
    expect(chamadas()).toEqual(SEM_GASTO)

    // a busca termina, mas o tipo de cada página ainda vem de outra tarefa: o funil espera por ela
    await passada((t) => t.tipo === "buscar_google")
    expect((await db.select().from(schema.buscasGoogle))[0]!.status).toBe("buscado")
    espera = await umPasso(id)
    expect(espera).toBeInstanceOf(ErroTemporario)
    expect((await funilDe(id)).estado).toBe("buscando")
    expect(await concorrentesDe(id)).toHaveLength(0)

    // com a classificação pronta, escolhe os concorrentes, reivindica as páginas e começa a varredura, tudo na mesma chamada
    await passada((t) => t.tipo === "classificar_resultados_google")
    espera = await umPasso(id)
    expect(espera).toBeInstanceOf(ErroTemporario)
    funil = await funilDe(id)
    expect(funil).toMatchObject({ estado: "varrendo", etapa: "varrendo" })
    expect((await concorrentesDe(id)).map((c) => c.dominio)).toEqual(["cursohof.com.br", "hofpro.com.br", "escolahof.com.br"])
    expect((await db.select({ s: schema.paginasGoogle.statusLeitura }).from(schema.paginasGoogle).where(eq(schema.paginasGoogle.escolhida, true))).map((p) => p.s)).toEqual(["varrendo", "varrendo", "varrendo"])
    expect(await tarefasDe("varrer_paginas_google")).toHaveLength(1)

    // a varredura termina: com a leitura ligada, o funil passa para `lendo` e já pede a leitura das três páginas abertas
    await passada((t) => t.tipo === "varrer_paginas_google")
    espera = await umPasso(id)
    expect(espera).toBeInstanceOf(ErroTemporario)
    expect(await funilDe(id)).toMatchObject({ estado: "lendo", etapa: "lendo" })
    expect(await tarefasDe("ler_paginas_google")).toHaveLength(1)

    // a leitura termina: passa para `anuncios` e cria um pedido por concorrente
    await passada((t) => t.tipo === "ler_paginas_google")
    // enquanto as descrições não terminam, o funil continua esperando
    expect(await umPasso(id)).toBeInstanceOf(ErroTemporario)
    expect(await funilDe(id)).toMatchObject({ estado: "lendo" })
    await passada((t) => t.tipo === "descrever_pagina_google")
    espera = await umPasso(id)
    expect(espera).toBeInstanceOf(ErroTemporario)
    expect(await funilDe(id)).toMatchObject({ estado: "anuncios", etapa: "anuncios" })
    expect(await tarefasDe("coletar_anuncios")).toHaveLength(3)

    // os anúncios chegam: passa para `sintetizando`, paga a síntese uma vez e termina
    await passada((t) => t.tipo === "coletar_anuncios")
    espera = await umPasso(id)
    expect(espera).toBeNull()
    expect(await funilDe(id)).toMatchObject({ estado: "pronto", sinteseStatus: "pronta" })
    expect(chamadas()).toMatchObject({ sintese: 1 })
    // terminou: a tarefa não volta para a fila
    expect((await tarefasDe("funil_avancar")).map((t) => t.status)).toEqual(["concluida"])
  })

  it("com a fila de verdade: a espera volta para a fila sem gastar tentativa, daqui a 15 a 20 segundos", async () => {
    const id = await novoFunil()
    // Só a tarefa do funil roda; a da Pesquisa (a busca) fica quieta, para o funil esperar por ela.
    const parar = queue.iniciarOperarios({ funil_avancar: handlers().funil_avancar!, buscar_google: async () => undefined }, 1)
    const limite = Date.now() + 15_000
    let tarefa = (await tarefasDe("funil_avancar"))[0]!
    while (Date.now() < limite && !(tarefa.status === "pendente" && tarefa.erro)) {
      await new Promise((r) => setTimeout(r, 100))
      tarefa = (await tarefasDe("funil_avancar"))[0]!
    }
    await parar()
    expect(tarefa.status).toBe("pendente")
    expect(tarefa.tentativas).toBe(0)
    expect(tarefa.maxTentativas).toBe(avancar.MAX_TENTATIVAS_DA_TAREFA)
    const esperaSeg = (tarefa.rodarApos.getTime() - tarefa.atualizadoEm.getTime()) / 1000
    expect(esperaSeg).toBeGreaterThanOrEqual(14)
    expect(esperaSeg).toBeLessThanOrEqual(21)
    expect(tarefa.erro).toBe("Esperando a busca no Google.")
    expect(await funilDe(id)).toMatchObject({ estado: "buscando" })
  })

  it("busca que falha: o funil falha na etapa da busca, com o motivo que a Pesquisa deu", async () => {
    const id = await novoFunil()
    mocks.iniciarBuscaGoogle.mockImplementation(async () => {
      mocks.falhas.add("run-busca-falha")
      return { id: "run-busca-falha", status: "RUNNING", defaultDatasetId: "ds-falha" }
    })
    expect(await ateOFim(id)).toBe("falhou")
    expect(await funilDe(id)).toMatchObject({ estado: "falhou", etapa: "buscando", erro: "A busca no Google falhou no Apify." })
    const d = await detalhe(id)
    expect(d.etapas.map((e) => [e.id, e.estado])).toEqual([["buscando", "falhou"], ["varrendo", "pendente"], ["lendo", "pendente"], ["anuncios", "pendente"], ["sintetizando", "pendente"]])
    // a tarefa do funil terminou: não fica na fila esperando
    expect((await tarefasDe("funil_avancar")).map((t) => t.status)).toEqual(["concluida"])
  })

  it("sem nenhum concorrente para mapear (só rede social e marketplace), o funil falha na escolha e nada é varrido", async () => {
    mocks.iniciarBuscaGoogle.mockImplementation(async () => {
      const id = "run-busca-so-ruido"
      mocks.conjuntos[`ds-${id}`] = [{ searchQuery: { term: "x", page: 1 }, paidResults: [], organicResults: [organico("https://www.instagram.com/x/", "Instagram"), organico("https://hotmart.com/pt-br/marketplace", "Hotmart")] }]
      return { id, status: "RUNNING", defaultDatasetId: `ds-${id}` }
    })
    const id = await novoFunil()
    expect(await ateOFim(id)).toBe("falhou")
    expect(await funilDe(id)).toMatchObject({ etapa: "buscando" })
    expect((await funilDe(id)).erro).toMatch(/nenhum concorrente/)
    expect(chamadas()).toMatchObject({ paginas: 0, anuncios: 0, sintese: 0 })
  })

  it("nenhuma página abriu na varredura: o funil falha, e o Continuar reabre só o que falhou e refaz a varredura", async () => {
    mocks.iniciarLeituraDePaginas.mockImplementation(async ({ urls }: { urls: string[] }) => {
      const id = `run-paginas-${++mocks.sequencia}`
      mocks.conjuntos[`ds-${id}`] = urls.map((u) => ({ url: u, markdown: "Acesso negado" }))
      mocks.usos[id] = 0.0066 * urls.length
      return { id, status: "RUNNING", defaultDatasetId: `ds-${id}` }
    })
    const id = await novoFunil()
    expect(await ateOFim(id)).toBe("falhou")
    expect(await funilDe(id)).toMatchObject({ estado: "falhou", etapa: "varrendo", erro: "Nenhuma página dos concorrentes abriu. Use Continuar para tentar de novo." })
    expect(chamadas()).toMatchObject({ busca: 1, paginas: 1, anuncios: 0 })
    expect((await db.select({ s: schema.paginasGoogle.statusLeitura }).from(schema.paginasGoogle).where(eq(schema.paginasGoogle.escolhida, true))).map((p) => p.s)).toEqual(["falhou", "falhou", "falhou"])

    // agora as páginas abrem. Um clique em Continuar volta à varredura, sem buscar de novo
    mocks.iniciarLeituraDePaginas.mockImplementation(async ({ urls }: { urls: string[] }) => {
      const id = `run-paginas-${++mocks.sequencia}`
      mocks.conjuntos[`ds-${id}`] = urls.map((u) => PAGINAS[u] ?? { url: u, markdown: "Acesso negado" })
      mocks.usos[id] = 0.0066 * urls.length
      return { id, status: "RUNNING", defaultDatasetId: `ds-${id}` }
    })
    const r = await pedir(`/funis/${id}/continuar`, { method: "POST" })
    expect(r.status).toBe(202)
    expect(await funilDe(id)).toMatchObject({ estado: "varrendo", erro: null, concluidoEm: null })
    expect(await ateOFim(id)).toBe("pronto")
    // uma busca, duas varreduras (a que falhou e a nova), três pedidos de anúncios, uma síntese
    expect(chamadas()).toMatchObject({ busca: 1, paginas: 2, anuncios: 3, sintese: 1 })
  })

  it("um concorrente cuja página não abriu não para o funil: o mapa dele fica só com o que há (o anúncio), e a síntese usa os outros", async () => {
    delete PAGINAS["https://hofpro.com.br/inscricao"]
    try {
      const id = await novoFunil()
      expect(await ateOFim(id)).toBe("pronto")
      const d = await detalhe(id)
      const pro = d.concorrentes.find((c) => c.dominio === "hofpro.com.br")!
      expect(pro.pagina).toMatchObject({ aberta: false, statusLeitura: "falhou", leitura: null })
      expect(pro.destinos).toEqual({ checkout: [], whatsapp: [], redes: [] })
      expect(pro.caminho).toEqual([])
      expect(d.etapas.find((e) => e.id === "varrendo")!.detalhe).toBe("2 de 3 páginas abertas. (1 não abriram.)")
      // só as duas páginas abertas foram lidas (US$ 0,005 cada), e a síntese só enxerga quem tem dados
      expect(chamadas()).toMatchObject({ descricoes: 2, sintese: 1 })
      expect(mocks.gerarSintese.mock.calls[0]![0]).not.toContain("hofpro.com.br")
      expect(d.sintese!.concorrentes.map((c) => c.dominio)).toEqual(["cursohof.com.br", "escolahof.com.br"])
    } finally {
      PAGINAS["https://hofpro.com.br/inscricao"] = { url: "https://hofpro.com.br/inscricao", markdown: `# HOF Pro\n${FILLER}\nFale conosco https://wa.me/5511988887777 Instagram https://www.instagram.com/hofpro/` }
    }
  })

  // ---- opções desligadas ---------------------------------------------------------------------------------------------------

  it.each([
    { nome: "sem leitura", opcoes: { lerPaginas: false }, ausentes: ["ler_paginas_google", "descrever_pagina_google"], chamadas: { descricoes: 0, anuncios: 3, sintese: 1 }, puladas: ["lendo"] },
    { nome: "sem anúncios", opcoes: { anuncios: false }, ausentes: ["coletar_anuncios"], chamadas: { descricoes: 3, anuncios: 0, sintese: 1 }, puladas: ["anuncios"] },
    { nome: "sem síntese", opcoes: { sintese: false }, ausentes: [], chamadas: { descricoes: 3, anuncios: 3, sintese: 0 }, puladas: ["sintetizando"] },
    { nome: "só busca e varredura", opcoes: { lerPaginas: false, anuncios: false, sintese: false }, ausentes: ["ler_paginas_google", "descrever_pagina_google", "coletar_anuncios"], chamadas: { descricoes: 0, anuncios: 0, sintese: 0 }, puladas: ["lendo", "anuncios", "sintetizando"] },
  ])("opção desligada pula a etapa e não paga nada dela: $nome", async ({ opcoes, ausentes, chamadas: esperadas, puladas }) => {
    const id = await novoFunil(opcoes)
    expect(await ateOFim(id)).toBe("pronto")
    expect(chamadas()).toMatchObject({ busca: 1, paginas: 1, ...esperadas })
    for (const tipo of ausentes) expect(await tarefasDe(tipo), tipo).toHaveLength(0)
    const d = await detalhe(id)
    expect(d.etapas.filter((e) => e.estado === "pulada").map((e) => e.id)).toEqual(puladas)
    expect(d.etapas.filter((e) => e.estado !== "pulada").every((e) => e.estado === "pronta")).toBe(true)
    // sem síntese não há comparação, mas o mapa de cada concorrente está lá
    expect(d.concorrentes).toHaveLength(3)
    if (opcoes.sintese === false) expect(d.sintese).toBeNull()
  })

  it("sem leitura, o funil nem exige a chave do OpenRouter para rodar até o fim", async () => {
    await segredos.removerSegredo("openrouter")
    const id = await novoFunil({ lerPaginas: false, sintese: false })
    expect(await ateOFim(id)).toBe("pronto")
    expect(chamadas()).toMatchObject({ busca: 1, paginas: 1, anuncios: 3, descricoes: 0, sintese: 0 })
  })

  it("um concorrente só não tem com o que ser comparado: a síntese é pulada, sem gastar, e o funil termina", async () => {
    const id = await novoFunil({ concorrentes: 1 })
    expect(await ateOFim(id)).toBe("pronto")
    expect(await funilDe(id)).toMatchObject({ sinteseStatus: "pulada", estado: "pronto" })
    expect(chamadas()).toMatchObject({ descricoes: 1, sintese: 0 })
    const d = await detalhe(id)
    expect(d.etapas.find((e) => e.id === "sintetizando")).toMatchObject({ estado: "pulada", detalhe: "Poucos concorrentes com dados para comparar." })
    expect(d.sintese).toBeNull()
  })

  // ---- idempotência: o ponto crítico (dinheiro) ----------------------------------------------------------------------------

  it("rodar a tarefa duas vezes seguidas, em qualquer ponto, não repete passo pago", async () => {
    const id = await novoFunil()
    // Cada passo roda duas vezes seguidas (a tarefa de verdade, depois uma cópia dela, como numa repetição ou numa queda e retomada).
    for (let i = 0; i < 30; i++) {
      const estado = (await funilDe(id)).estado
      if (["pronto", "falhou", "cancelado"].includes(estado)) break
      await passada(soDaPesquisa)
      const [tarefa] = (await tarefasDe("funil_avancar")).filter((t) => t.status === "pendente")
      if (!tarefa) break
      await executar(tarefa)
      await executar({ ...tarefa, tentativas: 0 })
    }
    expect((await funilDe(id)).estado).toBe("pronto")
    expect(chamadas()).toEqual({ busca: 1, paginas: 1, anuncios: 3, descricoes: 3, sintese: 1 })
    expect(await tarefasDe("buscar_google")).toHaveLength(1)
    expect(await tarefasDe("varrer_paginas_google")).toHaveLength(1)
    expect(await tarefasDe("ler_paginas_google")).toHaveLength(1)
    expect(await tarefasDe("coletar_anuncios")).toHaveLength(3)
    expect(await db.select().from(schema.buscasGoogle)).toHaveLength(1)
    expect(await db.select().from(schema.pedidos)).toHaveLength(3)
    expect((await db.select().from(schema.custos).where(eq(schema.custos.operacao, "sintese_funil")))).toHaveLength(1)
  })

  describe("corrida: três tarefas ao mesmo tempo no mesmo funil, cada uma no instante em que o passo pago ainda não foi reivindicado", () => {
    /** Três cópias da tarefa do funil rodam juntas, como operários que pegaram a mesma tarefa. */
    const emTrio = async (id: string, copias = 3) => {
      const [tarefa] = (await tarefasDe("funil_avancar")).filter((t) => (t.carga as { funilId: string }).funilId === id)
      const { rodarNoProjeto } = await import("../../projeto-atual")
      const resultados = await Promise.allSettled(Array.from({ length: copias }, () => rodarNoProjeto(tarefa!.espacoId, () => handlers().funil_avancar!(tarefa!))))
      // ou espera (ErroTemporario), ou termina: nunca falha
      for (const r of resultados) if (r.status === "rejected") expect(r.reason).toBeInstanceOf(ErroTemporario)
    }
    /** O funil que a corrida acabou de deixar andando continua o mesmo: nem falhou, nem foi cancelado. */
    const segue = async (id: string) => expect(["falhou", "cancelado"]).not.toContain((await funilDe(id)).estado)

    it("a busca: três tarefas num funil recém-criado criam uma busca só e enfileiram uma coleta só", async () => {
      const id = await novoFunil()
      await emTrio(id)
      expect(await db.select().from(schema.buscasGoogle)).toHaveLength(1)
      expect(await tarefasDe("buscar_google")).toHaveLength(1)
      const funil = await funilDe(id)
      expect(funil.estado).toBe("buscando")
      expect((await db.select().from(schema.buscasGoogle))[0]!.id).toBe(funil.buscaId)
      await segue(id)
    })

    it("a varredura: nenhuma página é reivindicada duas vezes, e a escolha dos concorrentes não duplica ninguém", async () => {
      const id = await novoFunil()
      await preparar(id, "classificada")
      await emTrio(id)
      expect(await concorrentesDe(id)).toHaveLength(3)
      expect(await tarefasDe("varrer_paginas_google")).toHaveLength(1)
      expect((await tarefasDe("varrer_paginas_google"))[0]!.carga).toMatchObject({ paginaIds: expect.any(Array) })
      await pesquisa()
      expect(chamadas().paginas).toBe(1)
      await segue(id)
    })

    it("a leitura: as páginas abertas são lidas uma vez só", async () => {
      const id = await novoFunil()
      await preparar(id, "varrida")
      await emTrio(id)
      expect(await tarefasDe("ler_paginas_google")).toHaveLength(1)
      await pesquisa()
      expect(chamadas().descricoes).toBe(3)
      await segue(id)
    })

    it("os anúncios: cada concorrente tem um pedido só, e uma coleta só", async () => {
      const id = await novoFunil()
      await preparar(id, "lida")
      await emTrio(id)
      expect(await db.select().from(schema.pedidos)).toHaveLength(3)
      expect(await tarefasDe("coletar_anuncios")).toHaveLength(3)
      expect((await concorrentesDe(id)).map((c) => c.pedidoId).filter(Boolean)).toHaveLength(3)
      await pesquisa()
      expect(chamadas().anuncios).toBe(3)
      await segue(id)
    })

    it("a síntese: só quem ganha a reivindicação chama o modelo (e as outras esperam)", async () => {
      const id = await novoFunil()
      await preparar(id, "anuncios")
      const aLiberar: (() => void)[] = []
      mocks.gerarSintese.mockImplementation(() => new Promise((resolve) => aLiberar.push(() => resolve(respostaDaSintese(SINTESE_BOA)))))
      const rodando = emTrio(id)
      // dá tempo de as três cópias chegarem à reivindicação antes de o modelo responder
      await new Promise((r) => setTimeout(r, 500))
      for (const liberar of aLiberar) liberar()
      await rodando
      expect(chamadas().sintese).toBe(1)
      expect(await db.select().from(schema.custos).where(eq(schema.custos.operacao, "sintese_funil"))).toHaveLength(1)
      expect(await funilDe(id)).toMatchObject({ estado: "pronto", sinteseStatus: "pronta" })
    })
  })

  it("queda do servidor no meio da síntese: a tarefa que volta não paga de novo sozinha, e o Continuar paga uma vez", async () => {
    const id = await novoFunil()
    await preparar(id, "anuncios")
    // o servidor caiu enquanto o modelo escrevia: o funil ficou em `sintetizando`, com a síntese `gerando` desde a reivindicação, e a
    // tarefa voltou para a fila mais de 15 minutos depois
    await db.update(schema.funis).set({ estado: "sintetizando", etapa: "sintetizando", sinteseStatus: "gerando", atualizadoEm: new Date(Date.now() - 16 * 60_000) }).where(eq(schema.funis.id, id))
    const antes = chamadas()
    expect(await ateOFim(id)).toBe("falhou")
    expect(await funilDe(id)).toMatchObject({ estado: "falhou", etapa: "sintetizando", sinteseStatus: "falhou" })
    expect((await funilDe(id)).erro).toMatch(/interrompida/)
    expect(chamadas()).toEqual(antes)

    // um clique em Continuar autoriza uma nova tentativa, uma só
    const r = await pedir(`/funis/${id}/continuar`, { method: "POST" })
    expect(r.status).toBe(202)
    expect(await ateOFim(id)).toBe("pronto")
    expect(chamadas().sintese).toBe(antes.sintese + 1)
    expect(chamadas()).toMatchObject({ busca: 1, paginas: 1, anuncios: 3, descricoes: 3 })
  })

  it("síntese `gerando` há pouco tempo: a outra chamada espera, sem pagar", async () => {
    const id = await novoFunil()
    await preparar(id, "anuncios")
    await db.update(schema.funis).set({ estado: "sintetizando", etapa: "sintetizando", sinteseStatus: "gerando", atualizadoEm: new Date() }).where(eq(schema.funis.id, id))
    const espera = await umPasso(id)
    expect(espera).toBeInstanceOf(ErroTemporario)
    expect(chamadas().sintese).toBe(0)
    expect((await funilDe(id)).estado).toBe("sintetizando")
  })

  // ---- síntese: tentativas e custo -----------------------------------------------------------------------------------------

  it("resposta torta: tenta uma segunda vez (no máximo 2), registra o custo de cada tentativa paga e falha com o motivo", async () => {
    mocks.gerarSintese.mockResolvedValue(respostaDaSintese("isso não é JSON", 0.031))
    const id = await novoFunil()
    expect(await ateOFim(id)).toBe("falhou")
    expect(chamadas().sintese).toBe(2)
    const custos = await db.select().from(schema.custos).where(eq(schema.custos.operacao, "sintese_funil"))
    expect(custos).toHaveLength(2)
    expect(custos.map((c) => c.usd)).toEqual(["0.031000", "0.031000"])
    expect(await funilDe(id)).toMatchObject({ estado: "falhou", etapa: "sintetizando", sinteseStatus: "falhou", erro: "A resposta do modelo veio sem JSON." })
  })

  it("a segunda tentativa salva a resposta que veio torta na primeira, e a síntese não é paga uma terceira vez", async () => {
    mocks.gerarSintese.mockResolvedValueOnce(respostaDaSintese("{ não é json")).mockResolvedValue(respostaDaSintese(SINTESE_BOA))
    const id = await novoFunil()
    expect(await ateOFim(id)).toBe("pronto")
    expect(chamadas().sintese).toBe(2)
    expect(await db.select().from(schema.custos).where(eq(schema.custos.operacao, "sintese_funil"))).toHaveLength(2)
  })

  it("resposta com JSON mas sem achados que se sustentem é aceita (pagar de novo não a melhoraria), com uma ressalva", async () => {
    mocks.gerarSintese.mockResolvedValue(respostaDaSintese({ padroes: [{ titulo: "Sem citação", descricao: "x", paginas: [], confianca: "alta" }], diferenciais: [], ressalvas: [] }))
    const id = await novoFunil()
    expect(await ateOFim(id)).toBe("pronto")
    expect(chamadas().sintese).toBe(1)
    const d = await detalhe(id)
    expect(d.sintese!.padroes).toEqual([])
    expect(d.sintese!.ressalvas).toEqual(["O modelo não trouxe nenhum achado que se sustente nos dados."])
  })

  it("o Continuar de uma síntese que falhou paga só a síntese, uma vez por clique, e nada do que já deu certo", async () => {
    mocks.gerarSintese.mockResolvedValue(respostaDaSintese("não é json"))
    const id = await novoFunil()
    expect(await ateOFim(id)).toBe("falhou")
    expect(chamadas()).toEqual({ busca: 1, paginas: 1, anuncios: 3, descricoes: 3, sintese: 2 })

    // dois cliques ao mesmo tempo: um passo só
    mocks.gerarSintese.mockResolvedValue(respostaDaSintese(SINTESE_BOA))
    const cliques = await Promise.all([1, 2].map(() => pedir(`/funis/${id}/continuar`, { method: "POST" })))
    expect(cliques.map((c) => c.status).sort()).toEqual([202, 409])
    expect((await tarefasDe("funil_avancar")).filter((t) => t.status === "pendente")).toHaveLength(1)
    expect(await ateOFim(id)).toBe("pronto")
    expect(chamadas()).toEqual({ busca: 1, paginas: 1, anuncios: 3, descricoes: 3, sintese: 3 })
  })

  // ---- busca que falhou e Continuar ----------------------------------------------------------------------------------------

  it("o Continuar depois de a busca falhar cria uma busca nova, e as etapas seguintes seguem do zero", async () => {
    let falhar = true
    mocks.iniciarBuscaGoogle.mockImplementation(async () => {
      const run = `run-busca-${++mocks.sequencia}`
      if (falhar) mocks.falhas.add(run)
      mocks.conjuntos[`ds-${run}`] = LINHAS_DA_BUSCA
      mocks.usos[run] = 0.0301
      return { id: run, status: "RUNNING", defaultDatasetId: `ds-${run}` }
    })
    const id = await novoFunil()
    expect(await ateOFim(id)).toBe("falhou")
    const primeira = (await funilDe(id)).buscaId
    falhar = false
    expect((await pedir(`/funis/${id}/continuar`, { method: "POST" })).status).toBe(202)
    expect(await ateOFim(id)).toBe("pronto")
    expect((await funilDe(id)).buscaId).not.toBe(primeira)
    expect(chamadas()).toMatchObject({ busca: 2, paginas: 1, anuncios: 3, sintese: 1 })
  })

  it("só se continua um funil que falhou", async () => {
    const id = await novoFunil()
    expect((await pedir(`/funis/${id}/continuar`, { method: "POST" })).status).toBe(409)
    expect(await ateOFim(id)).toBe("pronto")
    expect((await pedir(`/funis/${id}/continuar`, { method: "POST" })).status).toBe(409)
    expect((await pedir("/funis/99999999-9999-4999-8999-999999999999/continuar", { method: "POST" })).status).toBe(404)
  })

  // ---- cancelar ------------------------------------------------------------------------------------------------------------

  it("cancelar impede qualquer passo novo: a tarefa que já estava na fila vê `cancelado` e não faz nada", async () => {
    const id = await novoFunil()
    await umPasso(id)
    await passada((t) => t.tipo === "buscar_google")
    await passada((t) => t.tipo === "classificar_resultados_google")
    const antes = { ...chamadas(), tarefas: (await db.select().from(schema.tarefas)).length }
    expect((await funilDe(id)).estado).toBe("buscando")

    const r = await pedir(`/funis/${id}/cancelar`, { method: "POST" })
    expect(r.status).toBe(200)
    expect(await funilDe(id)).toMatchObject({ estado: "cancelado", etapa: "buscando" })
    expect((await funilDe(id)).concluidoEm).not.toBeNull()

    // a tarefa do funil ainda está na fila: roda, não faz nada e termina
    expect(await umPasso(id)).toBeNull()
    expect(await funilDe(id)).toMatchObject({ estado: "cancelado" })
    expect(await concorrentesDe(id)).toHaveLength(0)
    expect({ ...chamadas(), tarefas: (await db.select().from(schema.tarefas)).length }).toEqual(antes)
    expect((await tarefasDe("funil_avancar")).map((t) => t.status)).toEqual(["concluida"])
    // e nenhuma outra chamada traz o funil de volta
    expect(await ateOFim(id)).toBe("cancelado")
    expect(chamadas().paginas).toBe(0)
    expect((await detalhe(id)).etapas.map((e) => e.estado)).toEqual(["pendente", "pendente", "pendente", "pendente", "pendente"])
  })

  it("cancelar só vale para funil em andamento, e o funil cancelado não continua", async () => {
    const id = await novoFunil()
    expect(await ateOFim(id)).toBe("pronto")
    expect((await pedir(`/funis/${id}/cancelar`, { method: "POST" })).status).toBe(409)
    expect((await pedir("/funis/99999999-9999-4999-8999-999999999999/cancelar", { method: "POST" })).status).toBe(404)
    const outro = await novoFunil()
    expect((await pedir(`/funis/${outro}/cancelar`, { method: "POST" })).status).toBe(200)
    expect((await pedir(`/funis/${outro}/cancelar`, { method: "POST" })).status).toBe(409)
    expect((await pedir(`/funis/${outro}/continuar`, { method: "POST" })).status).toBe(409)
  })

  it("cancelar enquanto o modelo escreve a síntese: o resultado é descartado e o funil continua cancelado (o custo já pago fica registrado)", async () => {
    const id = await novoFunil()
    await preparar(id, "anuncios")
    mocks.gerarSintese.mockImplementation(async () => {
      expect((await pedir(`/funis/${id}/cancelar`, { method: "POST" })).status).toBe(200)
      return respostaDaSintese(SINTESE_BOA)
    })
    await umPasso(id)
    expect(await funilDe(id)).toMatchObject({ estado: "cancelado", etapa: "sintetizando", sintese: null })
    expect(await db.select().from(schema.custos).where(eq(schema.custos.operacao, "sintese_funil"))).toHaveLength(1)
  })

  // ---- limites de gasto ----------------------------------------------------------------------------------------------------

  it("limite do dia: antes de cada passo pago a tarefa confere, e estourando espera 1 hora sem gastar tentativa nem mudar o funil", async () => {
    const id = await novoFunil()
    await ajustes.definirOrcamentoUsdDia(0.1)
    await db.insert(schema.custos).values({ espacoId: ESPACO_PADRAO, provedor: "apify", operacao: "gasto_de_antes", usd: "0.099" })
    const espera = await umPasso(id)
    expect(espera).toBeInstanceOf(ErroTemporario)
    expect(espera!.esperaSeg).toBe(3600)
    expect(espera!.contaTentativa).toBe(false)
    expect(await funilDe(id)).toMatchObject({ estado: "criado", buscaId: null })
    expect(await db.select().from(schema.buscasGoogle)).toHaveLength(0)
    expect(chamadas()).toEqual(SEM_GASTO)
    // o limite sobe: o funil segue de onde estava
    await ajustes.definirOrcamentoUsdDia(1000)
    expect(await ateOFim(id)).toBe("pronto")
  })

  it("limite do dia no meio do caminho: a etapa seguinte espera sem pagar, e o que já foi pago não se repete", async () => {
    const id = await novoFunil()
    await preparar(id, "varrida")
    // a varredura já foi paga e terminou; o limite estoura antes da leitura (sobra menos do que ela custa)
    const gasto = await db.select({ usd: schema.custos.usd }).from(schema.custos)
    await ajustes.definirOrcamentoUsdDia(gasto.reduce((soma, c) => soma + Number(c.usd), 0) + 0.005)
    const antes = chamadas()
    const espera = await umPasso(id)
    expect(espera).toBeInstanceOf(ErroTemporario)
    expect(espera!.esperaSeg).toBe(3600)
    expect(espera!.contaTentativa).toBe(false)
    // passou para a leitura (de graça), mas não a pediu
    expect(await funilDe(id)).toMatchObject({ estado: "lendo" })
    expect(await tarefasDe("ler_paginas_google")).toHaveLength(0)
    expect(chamadas()).toEqual(antes)
    expect((await db.select({ s: schema.paginasGoogle.statusLeitura }).from(schema.paginasGoogle).where(eq(schema.paginasGoogle.escolhida, true))).map((p) => p.s)).toEqual(["varrida", "varrida", "varrida"])
    // o limite sobe, e o funil termina sem repetir a busca nem a varredura
    await ajustes.definirOrcamentoUsdDia(1000)
    expect(await ateOFim(id)).toBe("pronto")
    expect(chamadas()).toEqual({ busca: 1, paginas: 1, anuncios: 3, descricoes: 3, sintese: 1 })
  })

  it("teto: antes do primeiro passo pago, o gasto acima do teto faz o funil falhar com o motivo, sem pagar nada", async () => {
    const id = await novoFunil()
    const { estimativaUsd } = await funilDe(id)
    // o gasto desde que o funil começou passa do teto (de qualquer origem: o livro de custos não sabe de funil)
    await db.insert(schema.custos).values({ espacoId: ESPACO_PADRAO, provedor: "apify", operacao: "gasto_inesperado", usd: (tetoDoFunil(Number(estimativaUsd)) + 0.01).toFixed(6) })
    expect(await ateOFim(id)).toBe("falhou")
    const funil = await funilDe(id)
    expect(funil).toMatchObject({ estado: "falhou", etapa: "criado" })
    expect(funil.erro).toMatch(/passou do teto/)
    expect(chamadas()).toEqual(SEM_GASTO)
    // o Continuar não adianta: o gasto até a falha já passou do teto
    const r = await pedir(`/funis/${id}/continuar`, { method: "POST" })
    expect(r.status).toBe(409)
    expect((await json<{ erro: string }>(r)).erro).toMatch(/passou do teto/)
    expect(await funilDe(id)).toMatchObject({ estado: "falhou" })
  })

  it("teto no meio do caminho: o gasto passa do teto e o próximo passo pago (a leitura) não é dado", async () => {
    const id = await novoFunil()
    await preparar(id, "varrida")
    const { estimativaUsd } = await funilDe(id)
    await db.insert(schema.custos).values({ espacoId: ESPACO_PADRAO, provedor: "apify", operacao: "varredura_mais_cara_que_o_previsto", usd: tetoDoFunil(Number(estimativaUsd)).toFixed(6) })
    expect(await ateOFim(id)).toBe("falhou")
    // a passagem de `varrendo` para `lendo` é de graça; o teto é conferido antes de pagar a leitura
    expect(await funilDe(id)).toMatchObject({ estado: "falhou", etapa: "lendo" })
    expect(await tarefasDe("ler_paginas_google")).toHaveLength(0)
    expect(chamadas()).toMatchObject({ busca: 1, paginas: 1, anuncios: 0, descricoes: 0, sintese: 0 })
  })

  it("o teto só vale antes de um passo pago: o funil que já entregou tudo termina, mesmo com o gasto acima do teto", async () => {
    const id = await novoFunil({ sintese: false })
    await preparar(id, "anuncios")
    const { estimativaUsd } = await funilDe(id)
    await db.insert(schema.custos).values({ espacoId: ESPACO_PADRAO, provedor: "apify", operacao: "gasto_depois_de_tudo_pago", usd: (tetoDoFunil(Number(estimativaUsd)) * 2).toFixed(6) })
    // os anúncios chegaram e a síntese está desligada: a passagem para `pronto` é de graça, e não confere o teto
    expect(await umPasso(id)).toBeNull()
    expect(await funilDe(id)).toMatchObject({ estado: "pronto", erro: null })
    expect(chamadas()).toMatchObject({ sintese: 0 })
  })

  it("o teto não é conferido numa volta de espera: o funil que só espera a Pesquisa não falha, e falha no próximo passo pago", async () => {
    const id = await novoFunil()
    await umPasso(id)
    const { estimativaUsd } = await funilDe(id)
    await db.insert(schema.custos).values({ espacoId: ESPACO_PADRAO, provedor: "apify", operacao: "gasto_enquanto_espera", usd: (tetoDoFunil(Number(estimativaUsd)) + 0.5).toFixed(6) })
    // esperando a busca que já foi paga: nada a conferir
    expect(await umPasso(id)).toBeInstanceOf(ErroTemporario)
    expect(await funilDe(id)).toMatchObject({ estado: "buscando", erro: null })
    // a busca termina; o próximo passo (a varredura) é pago, e aí o teto vale
    await pesquisa()
    expect(await umPasso(id)).toBeNull()
    expect(await funilDe(id)).toMatchObject({ estado: "falhou", etapa: "varrendo" })
    expect(chamadas().paginas).toBe(0)
  })

  it("o teto é o maior entre 1,5 vez a estimativa e a estimativa mais US$ 0,30: o funil pequeno tem folga", async () => {
    const pequeno = { concorrentes: 1, anuncios: false, lerPaginas: false, sintese: false }
    const id = await novoFunil(pequeno)
    const { estimativaUsd } = await funilDe(id)
    expect(Number(estimativaUsd)).toBeCloseTo(0.0885, 4)
    // US$ 0,25 passa de 1,5 vez a estimativa (US$ 0,13), mas não da estimativa mais US$ 0,30 (US$ 0,39): o funil segue e termina
    await db.insert(schema.custos).values({ espacoId: ESPACO_PADRAO, provedor: "apify", operacao: "gasto_de_funil_pequeno", usd: "0.250000" })
    expect(await ateOFim(id)).toBe("pronto")

    // um funil novo, e agora o gasto passa dos dois: falha antes de pagar
    const outro = await novoFunil(pequeno)
    await db.insert(schema.custos).values({ espacoId: ESPACO_PADRAO, provedor: "apify", operacao: "gasto_acima_da_folga", usd: "0.400000" })
    const antes = chamadas()
    expect(await ateOFim(outro)).toBe("falhou")
    expect(chamadas()).toEqual(antes)
    expect((await funilDe(outro)).erro).toMatch(/passou do teto \(US\$ 0\.38[89]/)
  })

  it("o Continuar não conta contra o funil o que o app gastou entre a falha e o clique, e o gasto do funil nunca o inclui", async () => {
    let falhar = true
    mocks.iniciarBuscaGoogle.mockImplementation(async () => {
      const run = `run-busca-${++mocks.sequencia}`
      if (falhar) mocks.falhas.add(run)
      mocks.conjuntos[`ds-${run}`] = LINHAS_DA_BUSCA
      mocks.usos[run] = 0.0301
      return { id: run, status: "RUNNING", defaultDatasetId: `ds-${run}` }
    })
    const id = await novoFunil()
    expect(await ateOFim(id)).toBe("falhou")
    const falhou = await funilDe(id)
    expect(falhou.concluidoEm).not.toBeNull()
    expect(falhou.gastoForaUsd).toBe("0.000000")
    // outra atividade do projeto gasta, depois da falha, bem acima do teto do funil
    const fora = tetoDoFunil(Number(falhou.estimativaUsd)) * 3
    await db.insert(schema.custos).values({ espacoId: ESPACO_PADRAO, provedor: "apify", operacao: "outra_atividade_do_projeto", usd: fora.toFixed(6), criadoEm: new Date(falhou.concluidoEm!.getTime() + 60_000) })
    falhar = false
    expect((await pedir(`/funis/${id}/continuar`, { method: "POST" })).status).toBe(202)
    const continuado = await funilDe(id)
    expect(Number(continuado.gastoForaUsd)).toBeCloseTo(fora, 4)
    // sem descontar, o funil falharia no primeiro passo pago: o gasto de fora conta contra o teto
    expect(await ateOFim(id)).toBe("pronto")
    const d = await detalhe(id)
    expect(d.funil.gastoUsd).toBeLessThan(0.5)
    expect(d.funil.gastoUsd).toBeLessThan(fora)
  })

  it("o Continuar de um funil cujo gasto até a falha já passou do teto é 409, mesmo que depois nada mais tenha sido gasto", async () => {
    mocks.iniciarBuscaGoogle.mockImplementation(async () => {
      const run = `run-busca-${++mocks.sequencia}`
      mocks.falhas.add(run)
      mocks.conjuntos[`ds-${run}`] = LINHAS_DA_BUSCA
      return { id: run, status: "RUNNING", defaultDatasetId: `ds-${run}` }
    })
    const id = await novoFunil()
    expect(await ateOFim(id)).toBe("falhou")
    const falhou = await funilDe(id)
    // o gasto do funil, até a falha, passa do teto
    await db.insert(schema.custos).values({ espacoId: ESPACO_PADRAO, provedor: "apify", operacao: "gasto_ate_a_falha", usd: (tetoDoFunil(Number(falhou.estimativaUsd)) + 0.1).toFixed(6), criadoEm: new Date(falhou.concluidoEm!.getTime() - 1) })
    const r = await pedir(`/funis/${id}/continuar`, { method: "POST" })
    expect(r.status).toBe(409)
    expect((await json<{ erro: string }>(r)).erro).toMatch(/passou do teto/)
    expect(await funilDe(id)).toMatchObject({ estado: "falhou", gastoForaUsd: "0.000000" })
  })

  // ---- a Pesquisa que parou de vez ------------------------------------------------------------------------------------------

  /** A tarefa da Pesquisa esgotou as tentativas (a Apify fora do ar): ela fica `falhou` e o que ela tratava fica no meio do caminho. */
  const matarTarefa = (tipo: string, onde?: (carga: Record<string, unknown>) => boolean) =>
    tarefasDe(tipo).then(async (lista) => {
      for (const t of lista.filter((x) => x.status === "pendente" && (!onde || onde(x.carga)))) await db.update(schema.tarefas).set({ status: "falhou", erro: "Apify indisponível (503)" }).where(eq(schema.tarefas.id, t.id))
    })

  it("a busca que esgotou as tentativas: o funil falha com o motivo (em vez de esperar para sempre), e o Continuar cria outra busca", async () => {
    const id = await novoFunil()
    await umPasso(id)
    const primeira = (await funilDe(id)).buscaId
    await matarTarefa("buscar_google")
    expect(await umPasso(id)).toBeNull()
    expect(await funilDe(id)).toMatchObject({ estado: "falhou", etapa: "buscando" })
    expect((await funilDe(id)).erro).toBe('A etapa "Busca no Google" parou antes de terminar: Apify indisponível (503)')
    // enquanto a tarefa anda, esperar é o certo: o Continuar só refaz a busca que parou
    expect((await pedir(`/funis/${id}/continuar`, { method: "POST" })).status).toBe(202)
    expect((await funilDe(id)).buscaId).toBeNull()
    expect(await ateOFim(id)).toBe("pronto")
    expect((await funilDe(id)).buscaId).not.toBe(primeira)
    expect(await db.select().from(schema.buscasGoogle)).toHaveLength(2)
    expect(chamadas()).toMatchObject({ busca: 1, paginas: 1, anuncios: 3, sintese: 1 })
  })

  it("a varredura que esgotou as tentativas: o funil falha, e o Continuar varre de novo só as páginas que ficaram paradas", async () => {
    const id = await novoFunil()
    await preparar(id, "classificada")
    await umPasso(id)
    expect(await tarefasDe("varrer_paginas_google")).toHaveLength(1)
    await matarTarefa("varrer_paginas_google")
    expect(await umPasso(id)).toBeNull()
    expect(await funilDe(id)).toMatchObject({ estado: "falhou", etapa: "varrendo" })
    expect((await funilDe(id)).erro).toMatch(/Abertura das páginas.*Apify indisponível/)
    expect(chamadas().paginas).toBe(0)
    expect((await pedir(`/funis/${id}/continuar`, { method: "POST" })).status).toBe(202)
    expect(await ateOFim(id)).toBe("pronto")
    // a varredura que morreu nunca chegou ao Apify; a nova é a única
    expect(chamadas()).toMatchObject({ busca: 1, paginas: 1, anuncios: 3, sintese: 1 })
  })

  it("a leitura que esgotou as tentativas: o funil falha, e o Continuar lê de novo as páginas que ficaram na fila", async () => {
    const id = await novoFunil()
    await preparar(id, "varrida")
    await umPasso(id)
    await matarTarefa("ler_paginas_google")
    expect(await umPasso(id)).toBeNull()
    expect(await funilDe(id)).toMatchObject({ estado: "falhou", etapa: "lendo" })
    expect((await db.select({ s: schema.paginasGoogle.statusLeitura }).from(schema.paginasGoogle).where(eq(schema.paginasGoogle.escolhida, true))).map((p) => p.s)).toEqual(["na_fila", "na_fila", "na_fila"])
    expect((await pedir(`/funis/${id}/continuar`, { method: "POST" })).status).toBe(202)
    expect(await ateOFim(id)).toBe("pronto")
    expect(chamadas()).toMatchObject({ busca: 1, paginas: 1, descricoes: 3, anuncios: 3, sintese: 1 })
  })

  it("o pedido de anúncios que esgotou as tentativas: o funil falha, e o Continuar pede de novo só esse concorrente (os outros nunca se repetem)", async () => {
    const id = await novoFunil()
    await preparar(id, "lida")
    await umPasso(id)
    const antes = await concorrentesDe(id)
    await matarTarefa("coletar_anuncios", (carga) => carga.pedidoId === antes[0]!.pedidoId)
    await passada((t) => t.tipo === "coletar_anuncios")
    expect(await umPasso(id)).toBeNull()
    expect(await funilDe(id)).toMatchObject({ estado: "falhou", etapa: "anuncios" })
    expect(chamadas().anuncios).toBe(2)
    expect((await pedir(`/funis/${id}/continuar`, { method: "POST" })).status).toBe(202)
    const reaberto = await concorrentesDe(id)
    expect(reaberto[0]!.pedidoId).toBeNull()
    expect(reaberto.slice(1).map((c) => c.pedidoId)).toEqual(antes.slice(1).map((c) => c.pedidoId))
    expect(await ateOFim(id)).toBe("pronto")
    // dois pedidos já tinham sido coletados; o terceiro é novo
    expect(chamadas().anuncios).toBe(3)
    expect(await db.select().from(schema.pedidos)).toHaveLength(4)
    expect((await concorrentesDe(id))[0]!.pedidoId).not.toBe(antes[0]!.pedidoId)
  })

  it("o Continuar não reabre o que a Pesquisa ainda faz: a varredura que anda não é refeita (nada é pago duas vezes)", async () => {
    const id = await novoFunil()
    await preparar(id, "classificada")
    await umPasso(id)
    // o funil parou por um erro qualquer, mas a tarefa de varrer ainda está na fila
    await db.update(schema.funis).set({ estado: "falhou", etapa: "varrendo", erro: "erro inesperado", concluidoEm: new Date() }).where(eq(schema.funis.id, id))
    expect((await pedir(`/funis/${id}/continuar`, { method: "POST" })).status).toBe(202)
    expect((await db.select({ s: schema.paginasGoogle.statusLeitura }).from(schema.paginasGoogle).where(eq(schema.paginasGoogle.escolhida, true))).map((p) => p.s)).toEqual(["varrendo", "varrendo", "varrendo"])
    expect(await ateOFim(id)).toBe("pronto")
    expect(await tarefasDe("varrer_paginas_google")).toHaveLength(1)
    expect(chamadas()).toMatchObject({ busca: 1, paginas: 1, anuncios: 3, sintese: 1 })
  })

  it("queda do servidor no meio de um passo do funil: a fila devolve a tarefa travada e o funil segue de onde estava, sem pagar de novo", async () => {
    const id = await novoFunil()
    await preparar(id, "varrida")
    await umPasso(id)
    expect(await tarefasDe("ler_paginas_google")).toHaveLength(1)
    // o servidor caiu com a tarefa do funil rodando, 20 minutos atrás
    const [tarefa] = await tarefasDe("funil_avancar")
    await db.update(schema.tarefas).set({ status: "rodando", atualizadoEm: new Date(Date.now() - 20 * 60_000) }).where(eq(schema.tarefas.id, tarefa!.id))
    expect(await queue.recuperarTravadas()).toBe(1)
    expect((await tarefasDe("funil_avancar"))[0]!.status).toBe("pendente")
    expect(await ateOFim(id)).toBe("pronto")
    expect(chamadas()).toEqual({ busca: 1, paginas: 1, anuncios: 3, descricoes: 3, sintese: 1 })
    expect(await tarefasDe("ler_paginas_google")).toHaveLength(1)
    expect(await tarefasDe("coletar_anuncios")).toHaveLength(3)
  })

  it("uma página que não pôde ser lida não para o funil: o mapa dela fica sem a leitura funda, e a síntese a usa pelo que a varredura achou", async () => {
    mocks.gerarJson.mockImplementation(async (prompt: string) => {
      if (!prompt.includes("TEXTO DA PÁGINA:")) return { texto: '{"1":"negocio"}', modelo: "m", tokensEntrada: 1, tokensSaida: 1, usd: 0.0001 }
      if (prompt.includes("hofpro.com.br")) throw new Error("O modelo recusou a página.")
      return { texto: JSON.stringify(DESCRICAO), modelo: "google/gemini-3.5-flash-lite", tokensEntrada: 5000, tokensSaida: 600, usd: 0.0031 }
    })
    const id = await novoFunil()
    expect(await ateOFim(id)).toBe("pronto")
    const d = await detalhe(id)
    const pro = d.concorrentes.find((c) => c.dominio === "hofpro.com.br")!
    expect(pro.pagina).toMatchObject({ aberta: true, statusLeitura: "falhou", leitura: null })
    expect(pro.destinos.whatsapp).toEqual(["https://wa.me/5511988887777"])
    expect(pro.caminho).toEqual(["pagina", "whatsapp", "formulario", "redes"])
    expect(d.etapas.find((e) => e.id === "lendo")!.detalhe).toBe("2 de 3 páginas lidas.")
    expect(d.sintese!.concorrentes).toHaveLength(3)
  })

  // ---- checkout nunca é concorrente, nunca é aberto -----------------------------------------------------------------------------

  /** A busca do Google passa a mostrar estes resultados orgânicos, nesta ordem. */
  const usarBusca = (organicos: [string, string][]) =>
    mocks.iniciarBuscaGoogle.mockImplementation(async () => {
      const id = `run-busca-${++mocks.sequencia}`
      mocks.conjuntos[`ds-${id}`] = [{ searchQuery: { term: "curso de hof online", page: 1 }, paidResults: [], organicResults: organicos.map(([url, titulo]) => organico(url, titulo)) }]
      mocks.usos[id] = 0.0301
      return { id, status: "RUNNING", defaultDatasetId: `ds-${id}` }
    })

  /**
   * Um funil já em `varrendo`, escrito direto no banco (a busca pronta, as páginas escolhidas, uma tarefa do funil na fila): é a forma de
   * provar a trava que não depende da escolha dos concorrentes.
   */
  async function funilEmVarredura(paginas: { url: string; dominio: string; tipo: "venda_direta" | "captura" }[]) {
    const [busca] = await db.insert(schema.buscasGoogle).values({ espacoId: ESPACO_PADRAO, termo: "curso de hof online", pais: "br", idioma: "pt", resultados: 30, status: "buscado" }).returning()
    const linhas = await db.insert(schema.paginasGoogle).values(paginas.map((p, i) => ({ buscaId: busca!.id, posicao: i + 1, url: p.url, dominio: p.dominio, tipo: p.tipo, escolhida: true }))).returning()
    const [funil] = await db
      .insert(schema.funis)
      .values({ espacoId: ESPACO_PADRAO, termo: "curso de hof online", pais: "br", opcoes: { concorrentes: paginas.length, anuncios: false, anunciosPorConcorrente: 10, lerPaginas: false, sintese: false }, estado: "varrendo", etapa: "varrendo", buscaId: busca!.id, estimativaUsd: "0.5" })
      .returning()
    await db.insert(schema.funilConcorrentes).values(linhas.map((l, ordem) => ({ funilId: funil!.id, dominio: l.dominio, posicao: l.posicao, paginaId: l.id, ordem })))
    await noProjeto(() => queue.enfileirar("funil_avancar", { funilId: funil!.id }))
    return { id: funil!.id, paginas: linhas }
  }

  it("o resultado de checkout (Hotmart, Greenn, Stripe) nunca vira concorrente, mesmo classificado como venda, e o Apify só abre as páginas dos concorrentes", async () => {
    usarBusca([
      ["https://pay.hotmart.com/produto-x", "Compre agora"],
      ["https://payfast.greenn.com.br/123", "Checkout seguro"],
      ["https://checkout.stripe.com/c/pay/abc", "Pagamento"],
      ["https://cursohof.com.br/", "Curso de HOF Online"],
      ["https://escolahof.com.br/", "Escola HOF"],
    ])
    const id = await novoFunil({ concorrentes: 5, anuncios: false, lerPaginas: false, sintese: false })
    expect(await ateOFim(id)).toBe("pronto")
    expect((await concorrentesDe(id)).map((c) => c.dominio)).toEqual(["cursohof.com.br", "escolahof.com.br"])
    expect(mocks.iniciarLeituraDePaginas.mock.calls.flatMap((c) => c[0].urls as string[])).toEqual(["https://cursohof.com.br/", "https://escolahof.com.br/"])
  })

  it("trava extra: mesmo que a escolha deixe passar uma página de checkout, o Apify nunca recebe o endereço dela, e ela não é paga", async () => {
    const { id, paginas } = await funilEmVarredura([
      { url: "https://pay.hotmart.com/produto-x", dominio: "pay.hotmart.com", tipo: "venda_direta" },
      { url: "https://cursohof.com.br/", dominio: "cursohof.com.br", tipo: "venda_direta" },
      { url: "https://checkout.stripe.com/c/pay/abc", dominio: "checkout.stripe.com", tipo: "captura" },
    ])
    expect(await umPasso(id)).toBeInstanceOf(ErroTemporario)
    const estados = Object.fromEntries((await db.select().from(schema.paginasGoogle)).map((p) => [p.url, [p.statusLeitura, p.erro]]))
    expect(estados["https://pay.hotmart.com/produto-x"]).toEqual(["falhou", "Página de checkout: o funil nunca abre uma página de pagamento."])
    expect(estados["https://checkout.stripe.com/c/pay/abc"]).toEqual(["falhou", "Página de checkout: o funil nunca abre uma página de pagamento."])
    expect(estados["https://cursohof.com.br/"]![0]).toBe("varrendo")
    // o funil segue com a página que não é checkout, e só ela chega ao Apify
    expect(paginas).toHaveLength(3)
    expect(await ateOFim(id)).toBe("pronto")
    expect(mocks.iniciarLeituraDePaginas).toHaveBeenCalledTimes(1)
    expect(mocks.iniciarLeituraDePaginas.mock.calls.flatMap((c) => c[0].urls as string[])).toEqual(["https://cursohof.com.br/"])
  })

  it("A1: checkout em domínio próprio (`pay.`, `checkout.`, caminho `/checkout`) e link encurtado nunca viram concorrente, e o Apify só abre as páginas dos concorrentes", async () => {
    usarBusca([
      ["https://pay.cursoproprio.com.br/checkout/abc", "Compre agora"],
      ["https://checkout.lojaalfa.com.br/p/abc", "Checkout seguro"],
      ["https://marca.com.br/checkout/abc", "Pagamento"],
      ["https://abre.ai/clinicazap", "Fale no WhatsApp"],
      ["https://hotm.art/xyz", "Hotmart"],
      ["https://cursohof.com.br/", "Curso de HOF Online"],
      ["https://escolahof.com.br/", "Escola HOF"],
    ])
    const id = await novoFunil({ concorrentes: 5, anuncios: false, lerPaginas: false, sintese: false })
    expect(await ateOFim(id)).toBe("pronto")
    expect((await concorrentesDe(id)).map((c) => c.dominio)).toEqual(["cursohof.com.br", "escolahof.com.br"])
    expect(mocks.iniciarLeituraDePaginas.mock.calls.flatMap((c) => c[0].urls as string[])).toEqual(["https://cursohof.com.br/", "https://escolahof.com.br/"])
  })

  it("A1: a trava extra também recusa checkout em domínio próprio e link encurtado, com o motivo de cada um, e só a página comum chega ao Apify", async () => {
    const { id } = await funilEmVarredura([
      { url: "https://pay.cursoproprio.com.br/checkout/abc", dominio: "pay.cursoproprio.com.br", tipo: "venda_direta" },
      { url: "https://abre.ai/clinicazap", dominio: "abre.ai", tipo: "captura" },
      { url: "https://marca.com.br/checkout/abc?pref_id=123-abc", dominio: "marca.com.br", tipo: "venda_direta" },
      { url: "https://cursohof.com.br/", dominio: "cursohof.com.br", tipo: "venda_direta" },
    ])
    expect(await umPasso(id)).toBeInstanceOf(ErroTemporario)
    const estados = Object.fromEntries((await db.select().from(schema.paginasGoogle)).map((p) => [p.url, [p.statusLeitura, p.erro]]))
    const checkout = ["falhou", "Página de checkout: o funil nunca abre uma página de pagamento."]
    expect(estados["https://pay.cursoproprio.com.br/checkout/abc"]).toEqual(checkout)
    expect(estados["https://marca.com.br/checkout/abc?pref_id=123-abc"]).toEqual(checkout)
    expect(estados["https://abre.ai/clinicazap"]).toEqual(["falhou", "Link encurtado: o funil nunca segue redirecionamento, então não sabe para onde ele leva e não o abre."])
    expect(estados["https://cursohof.com.br/"]![0]).toBe("varrendo")
    expect(await ateOFim(id)).toBe("pronto")
    expect(mocks.iniciarLeituraDePaginas.mock.calls.flatMap((c) => c[0].urls as string[])).toEqual(["https://cursohof.com.br/"])
  })

  it("só páginas de checkout: nada vai ao Apify, e o funil falha com o motivo de sempre", async () => {
    const { id } = await funilEmVarredura([
      { url: "https://payfast.greenn.com.br/123", dominio: "payfast.greenn.com.br", tipo: "venda_direta" },
      { url: "https://pay.hub.la/abc", dominio: "pay.hub.la", tipo: "venda_direta" },
    ])
    expect(await umPasso(id)).toBeNull()
    expect(await funilDe(id)).toMatchObject({ estado: "falhou", etapa: "varrendo", erro: "Nenhuma página dos concorrentes abriu. Use Continuar para tentar de novo." })
    expect(chamadas()).toEqual(SEM_GASTO)
    // o Continuar reabre as páginas, e a trava as recusa de novo, sem gastar
    expect((await pedir(`/funis/${id}/continuar`, { method: "POST" })).status).toBe(202)
    expect(await ateOFim(id)).toBe("falhou")
    expect(chamadas()).toEqual(SEM_GASTO)
  })

  // ---- o domínio do pedido de anúncios --------------------------------------------------------------------------------------

  it("o pedido de anúncios pesquisa o domínio registrável, não o subdomínio da página; construtor de páginas mantém o host", async () => {
    usarBusca([
      ["https://lp.cursohof.com.br/", "Curso de HOF"],
      ["https://cursohof.com.br/blog", "Blog do curso"],
      ["https://joao.lowify.com.br/", "Joao HOF"],
    ])
    const id = await novoFunil({ concorrentes: 3, lerPaginas: false, sintese: false })
    expect(await ateOFim(id)).toBe("pronto")
    // na tela continua o host da página
    const concorrentes = await concorrentesDe(id)
    expect(concorrentes.map((c) => c.dominio)).toEqual(["lp.cursohof.com.br", "joao.lowify.com.br"])
    // o pedido pesquisa o domínio registrável
    expect((await db.select().from(schema.pedidos)).map((p) => p.termo).sort()).toEqual(["cursohof.com.br", "joao.lowify.com.br"])
    const buscados = mocks.iniciarColetaAnuncios.mock.calls.map((c) => new URL((c[0].urls as string[])[0]!).searchParams.get("q")).sort()
    expect(buscados).toEqual(["cursohof.com.br", "joao.lowify.com.br"])
    // e os anúncios que levam a qualquer página do negócio entram no mapa
    const d = await detalhe(id)
    expect(d.concorrentes[0]!.anuncios).toMatchObject({ status: "coletado", total: 4 })
    expect(d.concorrentes[0]!.dominio).toBe("lp.cursohof.com.br")
  })

  // ---- Continuar revive a mesma tarefa quando o Apify já começou ---------------------------------------------------------------

  /** A tarefa foi rodada até o fim das tentativas (a Apify fora do ar): carrega o `runId`, e o job marcou o que dava. Depois a fila a deu por falhada. */
  const esgotar = async (tipo: string, onde?: (carga: Record<string, unknown>) => boolean) => {
    const { rodarNoProjeto } = await import("../../projeto-atual")
    mocks.esperaErro = new ErroTemporario("Apify indisponível (503)")
    for (const tarefa of (await tarefasDe(tipo)).filter((t) => t.status === "pendente" && (!onde || onde(t.carga)))) {
      await expect(rodarNoProjeto(tarefa.espacoId, () => handlers()[tipo]!({ ...tarefa, tentativas: tarefa.maxTentativas }))).rejects.toBeInstanceOf(ErroTemporario)
      await db.update(schema.tarefas).set({ status: "falhou", erro: "Apify indisponível (503)" }).where(eq(schema.tarefas.id, tarefa.id))
    }
    mocks.esperaErro = null
  }

  it("a busca com execução do Apify já iniciada: o Continuar revive a MESMA tarefa e a execução continua uma só", async () => {
    const id = await novoFunil()
    await umPasso(id)
    const buscaId = (await funilDe(id)).buscaId
    const [tarefaDaBusca] = await tarefasDe("buscar_google")
    await esgotar("buscar_google")
    expect(((await tarefasDe("buscar_google"))[0]!.carga as { runId?: string }).runId).toBe("run-busca-1")
    expect(await umPasso(id)).toBeNull()
    expect(await funilDe(id)).toMatchObject({ estado: "falhou", etapa: "buscando" })
    expect(chamadas().busca).toBe(1)

    expect((await pedir(`/funis/${id}/continuar`, { method: "POST" })).status).toBe(202)
    // a mesma busca, a mesma tarefa, de volta à fila e com as tentativas zeradas
    expect((await funilDe(id)).buscaId).toBe(buscaId)
    const revivida = (await tarefasDe("buscar_google"))[0]!
    expect(revivida).toMatchObject({ id: tarefaDaBusca!.id, status: "pendente", tentativas: 0, erro: null })
    expect(await ateOFim(id)).toBe("pronto")
    // uma busca, uma execução do Apify, uma tarefa, mesmo depois do Continuar
    expect(chamadas().busca).toBe(1)
    expect(await tarefasDe("buscar_google")).toHaveLength(1)
    expect(await db.select().from(schema.buscasGoogle)).toHaveLength(1)
  })

  it("a varredura com execução do Apify já iniciada: o Continuar revive a mesma tarefa, as páginas voltam a `varrendo`, e o Apify abre uma vez só", async () => {
    const id = await novoFunil()
    await preparar(id, "classificada")
    await umPasso(id)
    const [varrer] = await tarefasDe("varrer_paginas_google")
    await esgotar("varrer_paginas_google")
    expect(((await tarefasDe("varrer_paginas_google"))[0]!.carga as { runId?: string }).runId).toMatch(/^run-paginas-/)
    // a última tentativa marcou as páginas como falhadas; o funil falha por isso
    expect((await db.select({ s: schema.paginasGoogle.statusLeitura }).from(schema.paginasGoogle).where(eq(schema.paginasGoogle.escolhida, true))).map((p) => p.s)).toEqual(["falhou", "falhou", "falhou"])
    expect(await umPasso(id)).toBeNull()
    expect(await funilDe(id)).toMatchObject({ estado: "falhou", etapa: "varrendo" })

    expect((await pedir(`/funis/${id}/continuar`, { method: "POST" })).status).toBe(202)
    expect((await db.select({ s: schema.paginasGoogle.statusLeitura }).from(schema.paginasGoogle).where(eq(schema.paginasGoogle.escolhida, true))).map((p) => p.s)).toEqual(["varrendo", "varrendo", "varrendo"])
    expect((await tarefasDe("varrer_paginas_google"))[0]).toMatchObject({ id: varrer!.id, status: "pendente", tentativas: 0 })
    expect(await ateOFim(id)).toBe("pronto")
    expect(chamadas().paginas).toBe(1)
    expect(await tarefasDe("varrer_paginas_google")).toHaveLength(1)
  })

  it("a leitura que esgotou as tentativas: o Continuar revive a mesma tarefa (nada de leitura nova na fila), e cada página é descrita uma vez", async () => {
    const id = await novoFunil()
    await preparar(id, "varrida")
    await umPasso(id)
    const [ler] = await tarefasDe("ler_paginas_google")
    await matarTarefa("ler_paginas_google")
    expect(await umPasso(id)).toBeNull()
    expect(await funilDe(id)).toMatchObject({ estado: "falhou", etapa: "lendo" })
    expect((await pedir(`/funis/${id}/continuar`, { method: "POST" })).status).toBe(202)
    expect((await tarefasDe("ler_paginas_google"))[0]).toMatchObject({ id: ler!.id, status: "pendente", tentativas: 0 })
    expect(await ateOFim(id)).toBe("pronto")
    expect(await tarefasDe("ler_paginas_google")).toHaveLength(1)
    expect(chamadas()).toMatchObject({ descricoes: 3, paginas: 1 })
  })

  it("a descrição de uma página que ficou lendo, parada: o Continuar revive a tarefa dela, e só ela", async () => {
    const id = await novoFunil()
    await preparar(id, "varrida")
    await umPasso(id)
    await passada((t) => t.tipo === "ler_paginas_google")
    const descricoes = await tarefasDe("descrever_pagina_google")
    expect(descricoes).toHaveLength(3)
    await matarTarefa("descrever_pagina_google", (carga) => carga.paginaId === descricoes[0]!.carga.paginaId)
    await passada((t) => t.tipo === "descrever_pagina_google")
    expect(await umPasso(id)).toBeNull()
    expect(await funilDe(id)).toMatchObject({ estado: "falhou", etapa: "lendo" })
    expect((await pedir(`/funis/${id}/continuar`, { method: "POST" })).status).toBe(202)
    expect((await tarefasDe("descrever_pagina_google")).filter((t) => t.status === "pendente").map((t) => t.id)).toEqual([descricoes[0]!.id])
    expect(await ateOFim(id)).toBe("pronto")
    expect(await tarefasDe("descrever_pagina_google")).toHaveLength(3)
    expect(chamadas().descricoes).toBe(3)
  })

  it("os anúncios com execução do Apify já iniciada: o Continuar revive as mesmas tarefas e cada concorrente tem um pedido e uma execução só", async () => {
    const id = await novoFunil()
    await preparar(id, "lida")
    await umPasso(id)
    const antes = await concorrentesDe(id)
    const tarefasAntes = (await tarefasDe("coletar_anuncios")).map((t) => t.id).sort()
    await esgotar("coletar_anuncios")
    expect(chamadas().anuncios).toBe(3)
    expect(await umPasso(id)).toBeNull()
    expect(await funilDe(id)).toMatchObject({ estado: "falhou", etapa: "anuncios" })

    expect((await pedir(`/funis/${id}/continuar`, { method: "POST" })).status).toBe(202)
    expect((await concorrentesDe(id)).map((c) => c.pedidoId)).toEqual(antes.map((c) => c.pedidoId))
    expect((await tarefasDe("coletar_anuncios")).filter((t) => t.status === "pendente").map((t) => t.id).sort()).toEqual(tarefasAntes)
    expect(await ateOFim(id)).toBe("pronto")
    expect(chamadas().anuncios).toBe(3)
    expect(await db.select().from(schema.pedidos)).toHaveLength(3)
    expect(await tarefasDe("coletar_anuncios")).toHaveLength(3)
  })

  // ---- tarefa zumbi --------------------------------------------------------------------------------------------------------

  const velha = (minutos: number) => new Date(Date.now() - minutos * 60_000)

  it("funil em andamento cuja tarefa falhou: o Continuar revive a tarefa dele e o funil termina", async () => {
    const id = await novoFunil()
    await umPasso(id)
    const [tarefa] = await tarefasDe("funil_avancar")
    await db.update(schema.tarefas).set({ status: "falhou", erro: "erro inesperado" }).where(eq(schema.tarefas.id, tarefa!.id))
    expect(await funilDe(id)).toMatchObject({ estado: "buscando" })
    const r = await pedir(`/funis/${id}/continuar`, { method: "POST" })
    expect(r.status).toBe(202)
    expect((await tarefasDe("funil_avancar")).map((t) => [t.id, t.status])).toEqual([[tarefa!.id, "pendente"]])
    expect(await ateOFim(id)).toBe("pronto")
    expect(chamadas()).toMatchObject({ busca: 1, paginas: 1, anuncios: 3, sintese: 1 })
  })

  it("a tarefa do funil ficou `rodando` há mais de 15 minutos (uma queda): o Continuar a revive; antes disso, não há o que continuar", async () => {
    const id = await novoFunil()
    await umPasso(id)
    const [tarefa] = await tarefasDe("funil_avancar")
    // rodando há 5 minutos: ainda está viva
    await db.update(schema.tarefas).set({ status: "rodando", atualizadoEm: velha(5) }).where(eq(schema.tarefas.id, tarefa!.id))
    expect((await pedir(`/funis/${id}/continuar`, { method: "POST" })).status).toBe(409)
    expect((await tarefasDe("funil_avancar"))[0]!.status).toBe("rodando")
    // rodando há 20 minutos: zumbi
    await db.update(schema.tarefas).set({ atualizadoEm: velha(20) }).where(eq(schema.tarefas.id, tarefa!.id))
    expect((await pedir(`/funis/${id}/continuar`, { method: "POST" })).status).toBe(202)
    expect((await tarefasDe("funil_avancar"))[0]).toMatchObject({ id: tarefa!.id, status: "pendente", tentativas: 0 })
    expect(await ateOFim(id)).toBe("pronto")
    expect(chamadas().busca).toBe(1)
  })

  it("a tarefa da Pesquisa ficou `rodando` há mais de 15 minutos com o funil esperando: o Continuar a revive (a mesma execução do Apify), sem pagar de novo", async () => {
    const id = await novoFunil()
    await umPasso(id)
    // a coleta começou (a execução do Apify foi iniciada e paga) e o servidor caiu no meio
    mocks.esperaErro = new ErroTemporario("o servidor caiu")
    await passada((t) => t.tipo === "buscar_google")
    mocks.esperaErro = null
    const [busca] = await tarefasDe("buscar_google")
    expect((busca!.carga as { runId?: string }).runId).toBe("run-busca-1")
    await db.update(schema.tarefas).set({ status: "rodando", atualizadoEm: velha(20) }).where(eq(schema.tarefas.id, busca!.id))
    expect((await tarefasDe("funil_avancar"))[0]!.status).toBe("pendente")

    expect((await pedir(`/funis/${id}/continuar`, { method: "POST" })).status).toBe(202)
    expect((await tarefasDe("buscar_google"))[0]).toMatchObject({ id: busca!.id, status: "pendente", tentativas: 0 })
    // a tarefa do funil estava viva: não ganhou outra
    expect(await tarefasDe("funil_avancar")).toHaveLength(1)
    expect(await ateOFim(id)).toBe("pronto")
    expect(chamadas().busca).toBe(1)
    expect(await tarefasDe("buscar_google")).toHaveLength(1)
  })

  it("funil em andamento e saudável: o Continuar não tem o que fazer (409), e nada que falhou de verdade é refeito sozinho", async () => {
    delete PAGINAS["https://hofpro.com.br/inscricao"]
    try {
      const id = await novoFunil()
      await preparar(id, "varrida")
      // uma página não abriu (falhou de verdade) e o funil anda, com a tarefa na fila
      const paginaFalhada = (await db.select().from(schema.paginasGoogle).where(eq(schema.paginasGoogle.statusLeitura, "falhou")))[0]!
      expect(paginaFalhada.dominio).toBe("hofpro.com.br")
      const antes = { ...chamadas(), tarefas: (await db.select().from(schema.tarefas)).length }
      const r = await pedir(`/funis/${id}/continuar`, { method: "POST" })
      expect(r.status).toBe(409)
      expect((await json<{ erro: string }>(r)).erro).toBe("Só dá para continuar um funil que falhou ou que ficou parado.")
      expect({ ...chamadas(), tarefas: (await db.select().from(schema.tarefas)).length }).toEqual(antes)
      expect((await db.select().from(schema.paginasGoogle).where(eq(schema.paginasGoogle.id, paginaFalhada.id)))[0]!.statusLeitura).toBe("falhou")
      expect(await ateOFim(id)).toBe("pronto")
      expect(chamadas().paginas).toBe(1)
    } finally {
      PAGINAS["https://hofpro.com.br/inscricao"] = { url: "https://hofpro.com.br/inscricao", markdown: `# HOF Pro\n${FILLER}\nFale conosco https://wa.me/5511988887777 Instagram https://www.instagram.com/hofpro/` }
    }
  })

  // ---- cancelar segura o que ainda não começou --------------------------------------------------------------------------------

  const MOTIVO = "Cancelado pelo funil"
  const paginasDosConcorrentes = async () => (await db.select({ s: schema.paginasGoogle.statusLeitura }).from(schema.paginasGoogle).where(eq(schema.paginasGoogle.escolhida, true))).map((p) => p.s)

  it("cancelar com a busca ainda na fila e sem execução do Apify: a tarefa e a busca viram `falhou` (Cancelado pelo funil), e nada é pago", async () => {
    const id = await novoFunil()
    await umPasso(id)
    expect((await pedir(`/funis/${id}/cancelar`, { method: "POST" })).status).toBe(200)
    expect((await tarefasDe("buscar_google"))[0]).toMatchObject({ status: "falhou", erro: MOTIVO })
    expect((await db.select().from(schema.buscasGoogle))[0]).toMatchObject({ status: "falhou", erro: MOTIVO })
    await pesquisa()
    expect(chamadas()).toEqual(SEM_GASTO)
  })

  it("cancelar com a varredura na fila e sem execução: a tarefa vira `falhou`, as páginas voltam fechadas e o Apify não é chamado", async () => {
    const id = await novoFunil()
    await preparar(id, "classificada")
    await umPasso(id)
    expect(await paginasDosConcorrentes()).toEqual(["varrendo", "varrendo", "varrendo"])
    expect((await pedir(`/funis/${id}/cancelar`, { method: "POST" })).status).toBe(200)
    expect((await tarefasDe("varrer_paginas_google"))[0]).toMatchObject({ status: "falhou", erro: MOTIVO })
    expect(await paginasDosConcorrentes()).toEqual(["nao_lida", "nao_lida", "nao_lida"])
    await pesquisa()
    expect(chamadas().paginas).toBe(0)
  })

  it("cancelar com a varredura que já tem execução do Apify: ela segue (o gasto foi feito) e as páginas ficam como estão", async () => {
    const id = await novoFunil()
    await preparar(id, "classificada")
    await umPasso(id)
    const [varrer] = await tarefasDe("varrer_paginas_google")
    await db.update(schema.tarefas).set({ carga: { ...varrer!.carga, runId: "run-ja-iniciado" } }).where(eq(schema.tarefas.id, varrer!.id))
    expect((await pedir(`/funis/${id}/cancelar`, { method: "POST" })).status).toBe(200)
    expect((await tarefasDe("varrer_paginas_google"))[0]!.status).toBe("pendente")
    expect(await paginasDosConcorrentes()).toEqual(["varrendo", "varrendo", "varrendo"])
  })

  it("cancelar com a leitura e as descrições na fila: as tarefas viram `falhou` e as páginas voltam varridas, prontas para ler quando a pessoa quiser", async () => {
    const id = await novoFunil()
    await preparar(id, "varrida")
    await umPasso(id)
    expect(await paginasDosConcorrentes()).toEqual(["na_fila", "na_fila", "na_fila"])
    expect((await pedir(`/funis/${id}/cancelar`, { method: "POST" })).status).toBe(200)
    expect((await tarefasDe("ler_paginas_google"))[0]).toMatchObject({ status: "falhou", erro: MOTIVO })
    expect(await paginasDosConcorrentes()).toEqual(["varrida", "varrida", "varrida"])

    // e com a leitura já aberta, cancelar tira da fila as descrições que ainda não começaram
    await limparTabelas(["funis", "etiquetas", "paginas_google", "buscas_google", "pedido_anuncios", "pedidos", "publicacoes", "perfis", "tarefas", "custos"])
    const outro = await novoFunil()
    await preparar(outro, "varrida")
    await umPasso(outro)
    await passada((t) => t.tipo === "ler_paginas_google")
    expect(await paginasDosConcorrentes()).toEqual(["lendo", "lendo", "lendo"])
    expect((await pedir(`/funis/${outro}/cancelar`, { method: "POST" })).status).toBe(200)
    expect((await tarefasDe("descrever_pagina_google")).map((t) => [t.status, t.erro])).toEqual([["falhou", MOTIVO], ["falhou", MOTIVO], ["falhou", MOTIVO]])
    expect(await paginasDosConcorrentes()).toEqual(["varrida", "varrida", "varrida"])
    expect(chamadas().descricoes).toBe(0)
  })

  it("cancelar nos anúncios: a coleta sem execução vira `falhou` e o pedido também; a que já tem execução do Apify segue", async () => {
    const id = await novoFunil()
    await preparar(id, "lida")
    await umPasso(id)
    const coletas = await tarefasDe("coletar_anuncios")
    expect(coletas).toHaveLength(3)
    // uma delas já iniciou a execução do Apify
    await db.update(schema.tarefas).set({ carga: { ...coletas[0]!.carga, runId: "run-ja-iniciado" } }).where(eq(schema.tarefas.id, coletas[0]!.id))
    expect((await pedir(`/funis/${id}/cancelar`, { method: "POST" })).status).toBe(200)
    const depois = await tarefasDe("coletar_anuncios")
    expect(depois.map((t) => t.status)).toEqual(["pendente", "falhou", "falhou"])
    expect(depois.slice(1).every((t) => t.erro === MOTIVO)).toBe(true)
    const porPedido = Object.fromEntries((await db.select().from(schema.pedidos)).map((p) => [p.id, [p.status, p.erro]]))
    expect(porPedido[(coletas[0]!.carga as { pedidoId: string }).pedidoId]![0]).toBe("coletando")
    for (const t of coletas.slice(1)) expect(porPedido[(t.carga as { pedidoId: string }).pedidoId]).toEqual(["falhou", MOTIVO])
    await pesquisa()
    // a coleta que já tinha execução retoma a mesma (não inicia outra), e as outras duas nunca chegaram ao Apify
    expect(chamadas().anuncios).toBe(0)
  })

  // ---- 20 concorrentes: busca maior, leitura em lotes ---------------------------------------------------------------------------

  const GERADOS = Array.from({ length: 24 }, (_, i) => `concorrente${String(i + 1).padStart(2, "0")}.com.br`)
  /** A busca de 50 resultados: 24 negócios (com ruído no meio: rede social, marketplace e um checkout). */
  const buscaDeVinte = () =>
    usarBusca([
      ["https://www.instagram.com/concorrentes/", "Instagram"],
      ...GERADOS.slice(0, 10).map((d): [string, string] => [`https://${d}/`, `Curso ${d}`]),
      ["https://hotmart.com/pt-br/marketplace", "Marketplace"],
      ["https://pay.hotmart.com/produto-z", "Checkout"],
      ...GERADOS.slice(10).map((d): [string, string] => [`https://${d}/`, `Curso ${d}`]),
    ])
  const VINTE = { concorrentes: 20, anunciosPorConcorrente: 10 }

  /** Três cópias da tarefa do funil rodam juntas, como operários que pegaram a mesma tarefa. */
  const emTrioDeVinte = async (id: string) => {
    const [tarefa] = (await tarefasDe("funil_avancar")).filter((t) => (t.carga as { funilId: string }).funilId === id)
    const { rodarNoProjeto } = await import("../../projeto-atual")
    const resultados = await Promise.allSettled([1, 2, 3].map(() => rodarNoProjeto(tarefa!.espacoId, () => handlers().funil_avancar!(tarefa!))))
    for (const r of resultados) if (r.status === "rejected") expect(r.reason).toBeInstanceOf(ErroTemporario)
  }
  const tamanhosDosLotes = async () => (await tarefasDe("ler_paginas_google")).map((t) => (t.carga as { paginaIds: string[] }).paginaIds.length).sort((a, b) => a - b)

  it("20 concorrentes: a busca pede 50 resultados, e o funil passa por todas as etapas sem repetir passo pago; a estimativa bate com as chamadas contadas", async () => {
    buscaDeVinte()
    const id = await novoFunil(VINTE)
    expect(await ateOFim(id)).toBe("pronto")

    // a busca é de 50 resultados (5 páginas), e escolhe os 20 primeiros negócios, sem rede social, marketplace nem checkout
    expect(mocks.iniciarBuscaGoogle.mock.calls[0]![0]).toMatchObject({ paginas: 5, comAnuncios: true })
    const [busca] = await db.select().from(schema.buscasGoogle)
    expect(busca).toMatchObject({ resultados: 50, comAnuncios: true, status: "buscado" })
    const concorrentes = await concorrentesDe(id)
    expect(concorrentes.map((c) => c.dominio)).toEqual(GERADOS.slice(0, 20))

    // um passo pago de cada, e nada além: uma varredura de 20 páginas, 2 lotes de leitura, 20 pedidos de anúncios, 1 síntese
    expect(chamadas()).toEqual({ busca: 1, paginas: 1, anuncios: 20, descricoes: 20, sintese: 1 })
    const urlsVarridas = mocks.iniciarLeituraDePaginas.mock.calls.flatMap((c) => c[0].urls as string[])
    expect(urlsVarridas).toHaveLength(20)
    expect(new Set(urlsVarridas).size).toBe(20)
    expect(await tarefasDe("varrer_paginas_google")).toHaveLength(1)
    expect(await tamanhosDosLotes()).toEqual([5, 15])
    expect(await tarefasDe("coletar_anuncios")).toHaveLength(20)
    expect(await db.select().from(schema.pedidos)).toHaveLength(20)
    for (const tipo of ["sintetizar_google", "baixar_midia", "ler_publicacao"]) expect(await tarefasDe(tipo), tipo).toHaveLength(0)
    // cada página foi descrita uma vez só
    expect(await db.select().from(schema.custos).where(eq(schema.custos.operacao, "ler_pagina_google"))).toHaveLength(20)
    expect(await db.select().from(schema.custos).where(eq(schema.custos.operacao, "sintese_funil"))).toHaveLength(1)

    // a estimativa é a das chamadas: busca de 50, varredura de 20 páginas, leitura de 20, 20 pedidos de 10 anúncios e a síntese de 20 funis
    const { custoDaBusca, custoDaLeitura, custoDaSintese, custoDaVarredura, custoDosAnuncios } = await import("./estimativa")
    const pedidoPorUrl = (mocks.iniciarColetaAnuncios.mock.calls[0]![0] as { limitePorUrl: number }).limitePorUrl / 2
    const doQueSeContou = custoDaBusca((mocks.iniciarBuscaGoogle.mock.calls[0]![0] as { paginas: number }).paginas * 10) + custoDaVarredura(urlsVarridas.length) + custoDaLeitura(chamadas().descricoes) + custoDosAnuncios(chamadas().anuncios, pedidoPorUrl) + custoDaSintese(20)
    const funil = await funilDe(id)
    expect(Number(funil.estimativaUsd)).toBeCloseTo(doQueSeContou, 3)
    expect(Number(funil.estimativaUsd)).toBeCloseTo(2.7425, 3)
    // o gasto de verdade (o Apify e o modelo de mentira) fica abaixo da estimativa
    expect((await detalhe(id)).funil.gastoUsd).toBeLessThan(Number(funil.estimativaUsd))

    const d = await detalhe(id)
    expect(d.concorrentes).toHaveLength(20)
    expect(d.etapas.every((e) => e.estado === "pronta")).toBe(true)
    expect(d.etapas[0]!.detalhe).toBe("20 concorrentes escolhidos (até 20).")
    expect(d.etapas[2]!.detalhe).toBe("20 de 20 páginas lidas.")
    expect(d.sintese!.concorrentes).toHaveLength(20)
    // a síntese leu os 20 funis, em resumo compacto
    expect((mocks.gerarSintese.mock.calls[0]![0] as string).match(/^\[\d+\] concorrente/gm)).toHaveLength(20)
  })

  it("com menos negócios que N, o funil segue com os que existem, e as etapas dizem quantos (até N)", async () => {
    usarBusca([
      ["https://www.instagram.com/concorrentes/", "Instagram"],
      ...GERADOS.slice(0, 6).map((d): [string, string] => [`https://${d}/`, `Curso ${d}`]),
      ["https://hotmart.com/pt-br/marketplace", "Marketplace"],
    ])
    const id = await novoFunil(VINTE)
    expect(await ateOFim(id)).toBe("pronto")
    expect(await concorrentesDe(id)).toHaveLength(6)
    const d = await detalhe(id)
    expect(d.etapas[0]!.detalhe).toBe("6 concorrentes escolhidos (até 20).")
    expect(d.etapas[2]!.detalhe).toBe("6 de 6 páginas lidas.")
    expect(d.sintese!.concorrentes).toHaveLength(6)
    // um lote só: 6 páginas
    expect(await tamanhosDosLotes()).toEqual([6])
    expect(chamadas()).toMatchObject({ busca: 1, paginas: 1, anuncios: 6, descricoes: 6, sintese: 1 })
  })

  it("a leitura de 20 páginas vai em lotes de 15 e 5, na mesma etapa `lendo`: o funil só sai dela quando os dois terminam", async () => {
    buscaDeVinte()
    const id = await novoFunil(VINTE)
    await preparar(id, "varrida")
    await umPasso(id)
    expect(await funilDe(id)).toMatchObject({ estado: "lendo" })
    expect(await tamanhosDosLotes()).toEqual([5, 15])
    // só o primeiro lote termina: o funil continua em `lendo`, esperando o outro
    const lotes = await tarefasDe("ler_paginas_google")
    const grande = lotes.find((t) => (t.carga as { paginaIds: string[] }).paginaIds.length === 15)!
    await passada((t) => t.id === grande.id)
    await passada((t) => t.tipo === "descrever_pagina_google")
    expect(await umPasso(id)).toBeInstanceOf(ErroTemporario)
    expect(await funilDe(id)).toMatchObject({ estado: "lendo" })
    expect(await tarefasDe("coletar_anuncios")).toHaveLength(0)
    // o resto termina: aí sim passa para os anúncios
    await pesquisa()
    await umPasso(id)
    expect(await funilDe(id)).toMatchObject({ estado: "anuncios" })
    expect(chamadas().descricoes).toBe(20)
  })

  it("a leitura em lotes não paga duas vezes: três tarefas ao mesmo tempo reivindicam cada lote uma vez só", async () => {
    buscaDeVinte()
    const id = await novoFunil(VINTE)
    await preparar(id, "varrida")
    await emTrioDeVinte(id)
    expect(await tamanhosDosLotes()).toEqual([5, 15])
    expect(await db.select({ s: schema.paginasGoogle.statusLeitura }).from(schema.paginasGoogle).where(eq(schema.paginasGoogle.escolhida, true))).toHaveLength(20)
    expect((await db.select({ s: schema.paginasGoogle.statusLeitura }).from(schema.paginasGoogle).where(eq(schema.paginasGoogle.escolhida, true))).every((p) => p.s === "na_fila")).toBe(true)
    await pesquisa()
    expect(chamadas().descricoes).toBe(20)
    expect(await tarefasDe("descrever_pagina_google")).toHaveLength(20)
  })

  it("uma queda entre o primeiro lote e o segundo: o que sobrou é lido na próxima olhada, e nenhuma página é lida duas vezes", async () => {
    buscaDeVinte()
    const id = await novoFunil(VINTE)
    await preparar(id, "varrida")
    // o primeiro lote foi reivindicado e o servidor caiu antes do segundo
    const { iniciarLeitura } = await import("../pesquisa/acoes-google")
    const paginas = await db.select().from(schema.paginasGoogle).where(eq(schema.paginasGoogle.escolhida, true)).orderBy(asc(schema.paginasGoogle.posicao))
    expect((await noProjeto(() => iniciarLeitura(paginas[0]!.buscaId, paginas.slice(0, 15).map((p) => p.id), { semSintese: true }))).ok).toBe(true)
    await umPasso(id)
    expect(await tamanhosDosLotes()).toEqual([5, 15])
    expect(await ateOFim(id)).toBe("pronto")
    expect(chamadas().descricoes).toBe(20)
    expect(await tarefasDe("ler_paginas_google")).toHaveLength(2)
  })

  it("lotes parados: o Continuar revive cada tarefa parada pelas páginas dela, sem criar leitura nova", async () => {
    buscaDeVinte()
    const id = await novoFunil(VINTE)
    await preparar(id, "varrida")
    await umPasso(id)
    const lotes = await tarefasDe("ler_paginas_google")
    const grande = lotes.find((t) => (t.carga as { paginaIds: string[] }).paginaIds.length === 15)!
    const pequeno = lotes.find((t) => t.id !== grande.id)!
    // o primeiro lote termina; o segundo esgota as tentativas
    await passada((t) => t.id === grande.id)
    await db.update(schema.tarefas).set({ status: "falhou", erro: "Apify indisponível (503)" }).where(eq(schema.tarefas.id, pequeno.id))
    await passada((t) => t.tipo === "descrever_pagina_google")
    expect(await umPasso(id)).toBeNull()
    expect(await funilDe(id)).toMatchObject({ estado: "falhou", etapa: "lendo" })
    expect((await pedir(`/funis/${id}/continuar`, { method: "POST" })).status).toBe(202)
    expect((await tarefasDe("ler_paginas_google")).map((t) => [t.id, t.status]).sort()).toEqual([[grande.id, "concluida"], [pequeno.id, "pendente"]].sort())
    expect(await ateOFim(id)).toBe("pronto")
    expect(await tarefasDe("ler_paginas_google")).toHaveLength(2)
    expect(chamadas().descricoes).toBe(20)
  })

  it("cancelar com os dois lotes de leitura na fila tira os dois, e as 20 páginas voltam varridas", async () => {
    buscaDeVinte()
    const id = await novoFunil(VINTE)
    await preparar(id, "varrida")
    await umPasso(id)
    expect((await pedir(`/funis/${id}/cancelar`, { method: "POST" })).status).toBe(200)
    expect((await tarefasDe("ler_paginas_google")).map((t) => [t.status, t.erro])).toEqual([["falhou", "Cancelado pelo funil"], ["falhou", "Cancelado pelo funil"]])
    expect((await db.select({ s: schema.paginasGoogle.statusLeitura }).from(schema.paginasGoogle).where(eq(schema.paginasGoogle.escolhida, true))).every((p) => p.s === "varrida")).toBe(true)
  })

  // ---- as regras de segurança ----------------------------------------------------------------------------------------------

  it("nunca segue link de página para página nem abre checkout: o Apify só recebe as páginas que o Google listou para os concorrentes", async () => {
    const id = await novoFunil()
    expect(await ateOFim(id)).toBe("pronto")
    const todasAsUrls = [
      ...mocks.iniciarLeituraDePaginas.mock.calls.flatMap((c) => c[0].urls as string[]),
      ...mocks.iniciarBuscaGoogle.mock.calls.map((c) => String(c[0].termo)),
      ...mocks.iniciarColetaAnuncios.mock.calls.flatMap((c) => c[0].urls as string[]),
    ].join("\n")
    // o checkout, o WhatsApp e as redes que as páginas mostram são só registrados
    expect(todasAsUrls).not.toMatch(/hotmart|kiwify|wa\.me|instagram\.com\/(cursohof|hofpro)/)
    expect(mocks.iniciarLeituraDePaginas.mock.calls.every((c) => (c[0].urls as string[]).length <= 3)).toBe(true)
    const d = await detalhe(id)
    expect(d.concorrentes[0]!.destinos.checkout[0]!.url).toBe("https://pay.hotmart.com/ABC123")
  })

  it("as tarefas rodam dentro do projeto do funil: busca, páginas, pedidos, custos e filas ficam no projeto B, e o A não vê nada", async () => {
    const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"
    const { sql } = await import("drizzle-orm")
    await db.execute(sql`insert into espacos (id, nome) values (${B}, 'Projeto B') on conflict do nothing`)
    try {
      const r = await pedir("/funis", { method: "POST", body: JSON.stringify(CORPO), headers: { "X-Projeto": B } })
      expect(r.status).toBe(202)
      const { id } = await json<{ id: string }>(r)
      expect(await ateOFim(id)).toBe("pronto")
      expect((await funilDe(id)).espacoId).toBe(B)
      const doB = async (tabela: string) => ((await db.execute(sql.raw(`select count(*)::int as n from ${tabela} where espaco_id = '${B}'`))) as unknown as { n: number }[])[0]!.n
      for (const tabela of ["buscas_google", "pedidos", "custos", "tarefas"]) expect(await doB(tabela), tabela).toBeGreaterThan(0)
      expect(await db.select().from(schema.tarefas).where(sql`${schema.tarefas.espacoId} <> ${B}`)).toHaveLength(0)
      expect(await db.select().from(schema.custos).where(sql`${schema.custos.espacoId} <> ${B}`)).toHaveLength(0)
      // o projeto padrão não enxerga o funil do B, nem pelo id
      expect(await json(await pedir("/funis"))).toEqual([])
      expect((await pedir(`/funis/${id}`)).status).toBe(404)
      const doProjetoB = await json<unknown[]>(await pedir("/funis", { headers: { "X-Projeto": B } }))
      expect(doProjetoB).toHaveLength(1)
    } finally {
      await limparTabelas(["funis", "etiquetas", "paginas_google", "buscas_google", "pedido_anuncios", "pedidos", "publicacoes", "perfis", "tarefas", "custos"])
      await db.execute(sql`delete from espacos where id = ${B}`)
    }
  })

  it("funil apagado no meio do caminho: a tarefa que ficou na fila termina sem fazer nada, e a Pesquisa mantém o que já tem", async () => {
    const id = await novoFunil()
    await umPasso(id)
    await passada((t) => t.tipo === "buscar_google")
    expect((await pedir(`/funis/${id}`, { method: "DELETE" })).status).toBe(200)
    expect(await db.select().from(schema.funis)).toHaveLength(0)
    expect(await umPasso(id)).toBeNull()
    expect(await db.select().from(schema.buscasGoogle)).toHaveLength(1)
    expect(chamadas().paginas).toBe(0)
  })
})
