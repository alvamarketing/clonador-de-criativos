/**
 * O modo `anuncios` do funil de ponta a ponta: API e banco de verdade, com o Apify, o Jev e o OpenRouter de mentira (nenhum teste gasta
 * um centavo). O funil parte dos anúncios da Meta que a palavra encontra, rankeia os anunciantes por criativo-dias, PARA em `aguardando`
 * para a pessoa escolher quem entra, e só depois da confirmação varre e lê as páginas, cruza com o Google e compara.
 * O ponto crítico é o mesmo da máquina do modo google: cada passo pago é reivindicado de forma atômica, então repetir a tarefa, rodar
 * três ao mesmo tempo ou confirmar duas vezes nunca paga duas vezes o pedido de anúncios, a busca do cruzamento, a varredura, a leitura
 * ou a síntese.
 * Como rodar: veja testes/ajuda-integracao.ts.
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import { bancoLigado, exigirBancoDeTeste, iniciarApp, limparTabelas } from "../../testes/ajuda-integracao"
import type { Tarefa } from "../../queue"
import { estimarFase2, tetoDoFunil } from "./estimativa"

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
  /** Os anúncios que a Meta "devolve" para a palavra. */
  anunciosDaPalavra: [] as unknown[],
  /** Quando preenchido, esperar a execução do Apify dá este erro (a Apify fora do ar): a tarefa já guardou o `runId`. */
  esperaErro: null as Error | null,
  sequencia: 0,
}))
vi.mock("../../providers/apify", () => ({ esperarColeta: mocks.esperarColeta, baixarItens: mocks.baixarItens, chamar: vi.fn() }))
vi.mock("../pesquisa/providers/apify-google", () => ({ iniciarBuscaGoogle: mocks.iniciarBuscaGoogle, iniciarLeituraDePaginas: mocks.iniciarLeituraDePaginas }))
vi.mock("../pesquisa/providers/apify-anuncios", () => ({ iniciarColetaAnuncios: mocks.iniciarColetaAnuncios }))
vi.mock("../../providers/jev", async (original) => ({ ...(await original<typeof import("../../providers/jev")>()), chamarJev: mocks.chamarJev }))
vi.mock("../../providers/openrouter", async (original) => ({ ...(await original<typeof import("../../providers/openrouter")>()), gerarJson: mocks.gerarJson, gerarSintese: mocks.gerarSintese }))

// ---- o que o Apify, o Jev e o modelo "devolvem" -----------------------------------------------------------------------------

const DIA = 86_400_000
const segundosHa = (dias: number) => Math.floor((Date.now() - dias * DIA) / 1000)
let numero = 0
interface Extra {
  formato?: "IMAGE" | "VIDEO" | "CAROUSEL"
  ativo?: boolean
}
/** Um anúncio no formato do Facebook Ads Library Scraper, no ar há `dias` dias. Cada um é um criativo (tem o próprio collationId). */
function anuncio(pagina: string, nome: string, destino: string, dias: number, { formato = "IMAGE", ativo = true }: Extra = {}) {
  const id = `82${String(++numero).padStart(12, "0")}`
  return {
    adArchiveID: id,
    pageID: pagina,
    pageName: nome,
    isActive: ativo,
    startDate: segundosHa(dias),
    collationCount: 1,
    collationId: `G${id}`,
    snapshot: {
      caption: new URL(destino).hostname,
      displayFormat: formato,
      title: "Curso de HOF",
      body: { text: "Inscrições abertas." },
      linkUrl: destino,
      pageProfileUri: `https://www.facebook.com/${pagina}`,
      images: formato === "IMAGE" ? [{ originalImageUrl: `https://scontent.xx.fbcdn.net/${id}.jpg` }] : [],
      videos: formato === "VIDEO" ? [{ videoHdUrl: `https://video.xx.fbcdn.net/${id}.mp4`, videoPreviewImageUrl: `https://scontent.xx.fbcdn.net/${id}.jpg` }] : [],
      cards: formato === "CAROUSEL" ? [{ originalImageUrl: `https://scontent.xx.fbcdn.net/${id}-1.jpg` }, { originalImageUrl: `https://scontent.xx.fbcdn.net/${id}-2.jpg` }] : [],
    },
  }
}
const criativos = (pagina: string, nome: string, n: number, dias: number, destino: string, extra: Extra = {}) => Array.from({ length: n }, () => anuncio(pagina, nome, destino, dias, extra))

/**
 * Os anunciantes da palavra, como o ranking os vê (criativo-dias, com teto de 365 por criativo):
 * Alfa (1 e 2, o mesmo negócio por dois pageId) 6x200 + 2x60 = 1320; Zap (WhatsApp direto) 5x150 = 750; Beta 4x100 = 400;
 * Delta (checkout direto) 3x120 = 360; Épsilon 2x20 = 40. Os que só apontam para o Instagram são descartados, e o que só tem anúncio
 * parado nem entra na conta.
 */
const anunciosBons = () => [
  ...criativos("101", "Clínica Alfa", 6, 200, "https://lp.cursohof.com.br/oferta?utm_source=fb&fbclid=abc"),
  ...criativos("102", "Clínica Alfa Oficial", 2, 60, "https://cursohof.com.br/inscricao"),
  ...criativos("103", "Escola Beta", 4, 100, "https://escolabeta.com.br/matricula?utm_campaign=x", { formato: "VIDEO" }),
  ...criativos("104", "Zap Gama", 5, 150, "https://wa.me/5511999998888?text=oi"),
  ...criativos("105", "Loja Delta", 3, 120, "https://pay.hotmart.com/ABC123?off=1"),
  ...criativos("106", "Só Instagram", 3, 300, "https://www.instagram.com/clinicax"),
  ...criativos("107", "Épsilon", 2, 20, "https://epsilonhof.com.br/"),
  ...criativos("108", "Parado", 2, 400, "https://parado.com.br/", { ativo: false }),
]

const organico = (url: string, titulo: string) => ({ title: titulo, url, displayedUrl: url, description: `Trecho de ${titulo}`, type: "organic" })
/** A busca no Google do cruzamento: a Escola Beta anuncia ali, e o domínio da Alfa (cursohof.com.br) é o primeiro resultado. */
const LINHAS_DO_CRUZAMENTO = [
  {
    searchQuery: { term: "curso de hof online", page: 1 },
    paidResults: [{ title: "Matrículas abertas na Beta", description: "Matrículas abertas na BetaAnúncio Escola Betahttps://escolabeta.com.br        Matrículas abertas", url: "https://www.google.com/aclk?sa=L&gclid=abc", displayedUrl: "https://escolabeta.com.br" }],
    organicResults: [organico("https://cursohof.com.br/", "Curso de HOF Online"), organico("https://www.instagram.com/cursohof/", "Instagram"), organico("https://hofpro.com.br/inscricao", "HOF Pro")],
  },
]
const TIPO_POR_DOMINIO: Record<string, string> = { "cursohof.com.br": "venda_direta", "hofpro.com.br": "captura" }

const FILLER = "Texto da página de venda do curso, com a promessa, o método, as provas e a oferta. ".repeat(6)
const PAGINAS: Record<string, Record<string, unknown>> = {
  "https://lp.cursohof.com.br/oferta": { url: "https://lp.cursohof.com.br/oferta", markdown: `# Curso de HOF Online\n${FILLER}\nWhatsApp https://wa.me/5511999998888 Instagram https://www.instagram.com/cursohof/ Comprar https://pay.hotmart.com/ABC123?off=1` },
  "https://escolabeta.com.br/matricula": { url: "https://escolabeta.com.br/matricula", markdown: `# Escola Beta\n${FILLER}\nMatricule-se https://pay.kiwify.com.br/xyz789` },
  "https://epsilonhof.com.br/": { url: "https://epsilonhof.com.br/", markdown: `# Épsilon\n${FILLER}\nFale conosco https://wa.me/5511977776666` },
  "https://form.typeform.com/to/AAA": { url: "https://form.typeform.com/to/AAA", markdown: `# Formulário A\n${FILLER}` },
  "https://form.typeform.com/to/BBB": { url: "https://form.typeform.com/to/BBB", markdown: `# Formulário B\n${FILLER}` },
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
    { titulo: "Quem sustenta anúncio há meses leva a uma página com checkout externo", descricao: "Os dois com mais criativos sustentados terminam numa plataforma de pagamento.", paginas: [1, 3], confianca: "alta" },
    { titulo: "Inventado", descricao: "Cita um concorrente que não existe.", paginas: [9], confianca: "alta" },
  ],
  diferenciais: [{ titulo: "Ninguém mostra o preço no anúncio", descricao: "Em 0 dos 3 funis.", paginas: [], confianca: "alta" }],
  ressalvas: ["Só 3 concorrentes"],
}
const respostaDaSintese = (corpo: unknown, usd = 0.033) => ({ texto: JSON.stringify(corpo), modelo: "anthropic/claude-sonnet-5.5", tokensEntrada: 9000, tokensSaida: 1500, usd })

const MSG_SEM_ANUNCIOS = "A Meta não devolveu anúncios ativos para essas palavras. Tente outras palavras (até 3, separadas por vírgula)."
const MSG_SEM_CANDIDATOS = "Os anúncios que a Meta devolveu não levam a página, WhatsApp nem checkout (só a redes sociais ou lojas de aplicativo). Tente outras palavras (até 3, separadas por vírgula)."

describe.skipIf(!bancoLigado)("Funil pelos anúncios: a máquina de estados, de ponta a ponta", () => {
  let pedir: Awaited<ReturnType<typeof iniciarApp>>["pedir"]
  let db: Awaited<ReturnType<typeof iniciarApp>>["db"]
  let app: Awaited<ReturnType<typeof iniciarApp>>
  let schema: typeof import("../../db/schema") & typeof import("../pesquisa/schema") & typeof import("./schema")
  let queue: typeof import("../../queue")
  let segredos: typeof import("../../segredos")
  let ajustes: typeof import("../../ajustes")
  let eq: typeof import("drizzle-orm").eq
  let asc: typeof import("drizzle-orm").asc
  let sql: typeof import("drizzle-orm").sql
  let ErroTemporario: typeof import("../../queue").ErroTemporario
  let ESPACO_PADRAO: string

  const json = async <T = Record<string, unknown>>(r: Response) => (await r.json()) as T
  const CORPO = { modo: "anuncios", termo: "curso de hof online, hof", pais: "br", concorrentes: 3, lerPaginas: true, sintese: true, cruzarComGoogle: true, anunciosNaBusca: 100 }
  const criar = async (corpo: Record<string, unknown> = {}, headers: Record<string, string> = {}) => {
    const r = await pedir("/funis", { method: "POST", body: JSON.stringify({ ...CORPO, ...corpo }), headers })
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
  const candidatosDe = (id: string) => db.select().from(schema.funilCandidatos).where(eq(schema.funilCandidatos.funilId, id)).orderBy(asc(schema.funilCandidatos.posicao))

  interface Metricas {
    criativosAtivos: number
    criativoDias: number
    sustentados90: number
    maisAntigoDias: number | null
    copias: number
    distribuicao: Record<string, number>
    formatos: { video: number; imagem: number; carrossel: number }
  }
  type Entrada = { tipo: "pagina"; url: string; dominio: string } | { tipo: "whatsapp"; url: string } | { tipo: "checkout"; url: string; plataforma: string | null }
  const detalhe = async (id: string, headers: Record<string, string> = {}) =>
    json<{
      funil: { id: string; modo: string; estado: string; etapa: string | null; erro: string | null; buscaId: string | null; estimativaUsd: number; gastoUsd: number; sinteseStatus: string }
      etapas: { id: string; rotulo: string; estado: string; detalhe: string }[]
      concorrentes: {
        id: string
        indice: number
        dominio: string
        posicao: number
        pagina: { url: string; statusLeitura: string; aberta: boolean; leitura: { promessa: string } | null } | null
        destinos: { checkout: { plataforma: string; url: string }[]; whatsapp: string[]; redes: { rede: string; url: string }[] }
        anuncios: { total: number; ativos: number; formatos: { video: number; imagem: number; carrossel: number } } | null
        caminho: string[]
        anunciante: { nome: string; pageUrl: string | null; metricas: Metricas; entrada: Entrada } | null
        google: { anunciosPagos: boolean; posicao: number | null } | null
      }[]
      candidatos: { id: string; posicao: number; anuncianteId: string; nome: string; pageUrl: string | null; escolhido: boolean; metricas: Metricas; entrada: Entrada }[]
      descartados: number
      sintese: { padroes: { titulo: string; paginas: number[]; confianca: string }[]; concorrentes: { indice: number; dominio: string; nome?: string }[] } | null
    }>(await pedir(`/funis/${id}`, { headers }))
  const confirmar = (id: string, candidatos: unknown, headers: Record<string, string> = {}) => pedir(`/funis/${id}/confirmar`, { method: "POST", body: JSON.stringify({ candidatos }), headers })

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
  const pesquisa = async () => {
    await passada(soDaPesquisa)
    await passada(soDaPesquisa)
  }

  /** Roda o funil (as tarefas dele e as da Pesquisa) até ele chegar a um destes estados, ou até não haver mais o que rodar. */
  async function ate(id: string, estados: string[], passadas = 40) {
    for (let i = 0; i < passadas; i++) {
      const estado = (await funilDe(id)).estado
      if (estados.includes(estado)) return estado
      if ((await passada()) === 0) return estado
    }
    return (await funilDe(id)).estado
  }
  const ateAguardar = (id: string) => ate(id, ["aguardando", "pronto", "falhou", "cancelado"])
  const ateOFim = (id: string) => ate(id, ["pronto", "falhou", "cancelado"])
  /** Roda só a tarefa do funil, uma vez, e devolve a espera que ela pediu (ou nulo, se terminou). */
  async function umPasso(id: string) {
    const [tarefa] = (await tarefasDe("funil_avancar")).filter((t) => t.status === "pendente" && (t.carga as { funilId: string }).funilId === id)
    expect(tarefa, "tarefa do funil na fila").toBeDefined()
    return executar(tarefa!)
  }
  /** Três cópias da tarefa do funil rodam juntas, como operários que pegaram a mesma tarefa. */
  async function emTrio(id: string) {
    const [tarefa] = (await tarefasDe("funil_avancar")).filter((t) => (t.carga as { funilId: string }).funilId === id)
    const { rodarNoProjeto } = await import("../../projeto-atual")
    const resultados = await Promise.allSettled([1, 2, 3].map(() => rodarNoProjeto(tarefa!.espacoId, () => handlers().funil_avancar!(tarefa!))))
    // ou espera (ErroTemporario), ou termina: nunca falha
    for (const r of resultados) if (r.status === "rejected") expect(r.reason).toBeInstanceOf(ErroTemporario)
  }
  /** Leva o funil à pausa: a Fase 1 paga e o ranking gravado. */
  async function ateAPausa(corpo: Record<string, unknown> = {}) {
    const id = await novoFunil(corpo)
    expect(await ateAguardar(id)).toBe("aguardando")
    return id
  }
  /** Os ids dos candidatos de um funil, na ordem do ranking, dos nomes pedidos. */
  const idsDe = async (id: string, nomes: string[]) => {
    const todos = await candidatosDe(id)
    return nomes.map((n) => todos.find((c) => c.nome === n)!.id)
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
  const urlsAbertas = () => mocks.iniciarLeituraDePaginas.mock.calls.flatMap((c) => c[0].urls as string[])
  const TABELAS = ["funis", "etiquetas", "paginas_google", "buscas_google", "pedido_anuncios", "pedidos", "publicacoes", "perfis", "tarefas", "custos"]

  beforeAll(async () => {
    app = await iniciarApp(["pesquisa", "funil"])
    ;({ pedir, db } = app)
    schema = { ...(await import("../../db/schema")), ...(await import("../pesquisa/schema")), ...(await import("./schema")) }
    ;({ eq, asc, sql } = await import("drizzle-orm"))
    queue = await import("../../queue")
    ErroTemporario = queue.ErroTemporario
    segredos = await import("../../segredos")
    ajustes = await import("../../ajustes")
    ;({ ESPACO_PADRAO } = await import("../../db"))
    await ajustes.definirOrcamentoUsdDia(1000)
  })

  beforeEach(async () => {
    await limparTabelas(TABELAS)
    await ajustes.definirOrcamentoUsdDia(1000)
    await segredos.guardarSegredo("apify", "token-de-teste-123")
    await segredos.guardarSegredo("openrouter", "chave-de-teste-123")
    await segredos.guardarSegredo("jev", "chave-do-jev-123")
    mocks.conjuntos = {}
    mocks.usos = {}
    mocks.falhas = new Set()
    mocks.esperaErro = null
    mocks.sequencia = 0
    mocks.anunciosDaPalavra = anunciosBons()
    mocks.iniciarBuscaGoogle.mockReset().mockImplementation(async () => {
      const id = `run-busca-${++mocks.sequencia}`
      mocks.conjuntos[`ds-${id}`] = LINHAS_DO_CRUZAMENTO
      mocks.usos[id] = 0.0301
      return { id, status: "RUNNING", defaultDatasetId: `ds-${id}` }
    })
    mocks.iniciarLeituraDePaginas.mockReset().mockImplementation(async ({ urls }: { urls: string[] }) => {
      const id = `run-paginas-${++mocks.sequencia}`
      mocks.conjuntos[`ds-${id}`] = urls.map((u) => PAGINAS[u] ?? { url: u, markdown: "Acesso negado" })
      mocks.usos[id] = 0.0066 * urls.length
      return { id, status: "RUNNING", defaultDatasetId: `ds-${id}` }
    })
    mocks.iniciarColetaAnuncios.mockReset().mockImplementation(async () => {
      const id = `run-anuncios-${++mocks.sequencia}`
      mocks.conjuntos[`ds-${id}`] = mocks.anunciosDaPalavra
      mocks.usos[id] = 0.58
      return { id, status: "RUNNING", defaultDatasetId: `ds-${id}` }
    })
    mocks.esperarColeta.mockReset().mockImplementation(async (id: string) => {
      if (mocks.esperaErro) throw mocks.esperaErro
      return { id, status: mocks.falhas.has(id) ? "FAILED" : "SUCCEEDED", defaultDatasetId: `ds-${id}`, usageTotalUsd: mocks.usos[id] ?? 0.01 }
    })
    mocks.baixarItens.mockReset().mockImplementation(async (dataset: string) => mocks.conjuntos[dataset] ?? [])
    mocks.chamarJev.mockReset().mockImplementation(async (estado: Record<string, unknown>, perguntas: Record<string, { type: string }>) => {
      if ("tipo" in perguntas) return { answers: { tipo: { type: "choice", choice: TIPO_POR_DOMINIO[String(estado.dominio)] ?? "institucional", confidence: 0.9 } }, usage: { input_tokens: 120 }, model: "jev-teste" }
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

  it("do clique ao mapa: a Fase 1 paga, a pausa com o ranking, a confirmação, e a Fase 2 (páginas, cruzamento, comparação), cada passo pago uma vez só", async () => {
    const id = await novoFunil()
    expect(await funilDe(id)).toMatchObject({ estado: "criado", etapa: null, pedidoId: null, buscaId: null, buscaCruzamentoId: null, opcoes: { modo: "anuncios", concorrentes: 3, anunciosNaBusca: 100, cruzarComGoogle: true } })
    // a estimativa do funil inteiro com 3 concorrentes: os US$ 0,58 da Fase 1 e o resto da Fase 2
    expect(Number((await funilDe(id)).estimativaUsd)).toBeCloseTo(0.744, 3)
    expect(chamadas()).toEqual(SEM_GASTO)

    // Fase 1: um pedido de anúncios pela palavra (com as duas palavras), sem a leitura de cada anúncio
    expect(await ateAguardar(id)).toBe("aguardando")
    const pausado = await funilDe(id)
    expect(pausado).toMatchObject({ estado: "aguardando", etapa: "aguardando", erro: null, buscaId: null, buscaCruzamentoId: null })
    expect(chamadas()).toEqual({ ...SEM_GASTO, anuncios: 1 })
    const [pedido] = await db.select().from(schema.pedidos)
    expect(pedido).toMatchObject({ id: pausado.pedidoId, tipo: "palavra", termo: "curso de hof online, hof", limite: 100, pais: "br", semLeitura: true, incluirVideos: true, apenasAtivos: true, status: "coletado" })
    expect(await db.select().from(schema.pedidos)).toHaveLength(1)
    for (const tipo of ["baixar_midia", "ler_publicacao", "buscar_google", "varrer_paginas_google"]) expect(await tarefasDe(tipo), tipo).toHaveLength(0)
    // a tarefa do funil terminou: ele não fica esperando em loop
    expect((await tarefasDe("funil_avancar")).map((t) => t.status)).toEqual(["concluida"])
    expect(await db.select().from(schema.buscasGoogle)).toHaveLength(0)

    // o ranking: Alfa (1 e 2 juntos), Zap, Beta, Delta e Épsilon; o do Instagram foi descartado e o parado nem entrou na conta
    const candidatos = await candidatosDe(id)
    expect(candidatos.map((c) => [c.posicao, c.nome, c.anuncianteId, c.escolhido, c.outrosAnunciantes])).toEqual([
      [1, "Clínica Alfa", "101", true, ["102"]],
      [2, "Zap Gama", "104", true, []],
      [3, "Escola Beta", "103", true, []],
      [4, "Loja Delta", "105", false, []],
      [5, "Épsilon", "107", false, []],
    ])
    expect(candidatos.map((c) => c.metricas.criativoDias)).toEqual([1320, 750, 400, 360, 40])
    expect(candidatos[0]!.metricas).toMatchObject({ criativosAtivos: 8, sustentados90: 6, maisAntigoDias: 200, copias: 0, distribuicao: { ate30: 0, de31a90: 2, de91a180: 0, de181a365: 6, acima365: 0 }, formatos: { video: 0, imagem: 8, carrossel: 0 } })
    expect(candidatos[0]!.entrada).toEqual({ tipo: "pagina", url: "https://lp.cursohof.com.br/oferta", dominio: "lp.cursohof.com.br" })
    expect(candidatos[1]!.entrada).toEqual({ tipo: "whatsapp", url: "https://wa.me/5511999998888?text=oi" })
    expect(candidatos[3]!.entrada).toEqual({ tipo: "checkout", url: "https://pay.hotmart.com/ABC123?off=1", plataforma: "Hotmart" })

    // a pausa na API: o ranking com os 3 primeiros marcados, o descartado, e nenhum concorrente ainda
    const d1 = await detalhe(id)
    expect(d1.funil).toMatchObject({ modo: "anuncios", estado: "aguardando", etapa: "aguardando" })
    expect(d1.etapas.map((e) => [e.id, e.estado])).toEqual([["colhendo", "pronta"], ["aguardando", "andando"], ["varrendo", "pendente"], ["lendo", "pendente"], ["cruzando", "pendente"], ["sintetizando", "pendente"]])
    expect(d1.etapas[0]!.detalhe).toBe("27 anúncios no ar de 8 anunciantes.")
    expect(d1.etapas[1]).toMatchObject({ rotulo: "Escolha dos concorrentes", detalhe: "Escolha quem entra no funil e confirme." })
    expect(d1.candidatos.map((c) => [c.nome, c.escolhido])).toEqual([["Clínica Alfa", true], ["Zap Gama", true], ["Escola Beta", true], ["Loja Delta", false], ["Épsilon", false]])
    expect(d1.descartados).toBe(1)
    expect(d1.concorrentes).toEqual([])
    expect(d1.funil.gastoUsd).toBeCloseTo(0.58, 3)

    // Fase 2: a pessoa confirma os três marcados
    const ids = await idsDe(id, ["Clínica Alfa", "Zap Gama", "Escola Beta"])
    const r = await confirmar(id, ids)
    expect(r.status).toBe(202)
    expect(await json(r)).toEqual({ ok: true })
    const confirmado = await funilDe(id)
    expect(confirmado).toMatchObject({ estado: "varrendo", etapa: "varrendo" })
    expect(confirmado.buscaId).toBeTruthy()
    // a busca de páginas: só as duas páginas de entrada, na ordem, sem consultar o Google e sem custo (e com a primeira palavra-chave como termo)
    const [buscaDePaginas] = await db.select().from(schema.buscasGoogle)
    expect(buscaDePaginas).toMatchObject({ id: confirmado.buscaId, termo: "curso de hof online", pais: "br", status: "buscado", comAnuncios: false, resultados: 2 })
    expect((await db.select().from(schema.paginasGoogle).orderBy(asc(schema.paginasGoogle.posicao))).map((p) => [p.posicao, p.url, p.dominio, p.tipo])).toEqual([
      [1, "https://lp.cursohof.com.br/oferta", "lp.cursohof.com.br", null],
      [2, "https://escolabeta.com.br/matricula", "escolabeta.com.br", null],
    ])
    // os concorrentes: na ordem do ranking, o WhatsApp sem página, e cada um ligado ao candidato dele
    const concorrentes = await concorrentesDe(id)
    expect(concorrentes.map((c) => [c.ordem, c.dominio, c.posicao, c.paginaId !== null, c.pedidoId, c.candidatoId])).toEqual([
      [0, "lp.cursohof.com.br", 1, true, null, ids[0]],
      [1, "wa.me/5511999998888", 2, false, null, ids[1]],
      [2, "escolabeta.com.br", 3, true, null, ids[2]],
    ])
    expect((await candidatosDe(id)).map((c) => c.escolhido)).toEqual([true, true, true, false, false])
    expect(chamadas()).toEqual({ ...SEM_GASTO, anuncios: 1 })

    expect(await ateOFim(id)).toBe("pronto")
    const funil = await funilDe(id)
    expect(funil).toMatchObject({ estado: "pronto", sinteseStatus: "pronta", erro: null })
    expect(funil.concluidoEm).not.toBeNull()
    // um passo pago de cada: o pedido de anúncios, a busca do cruzamento, uma varredura, duas descrições e a síntese
    expect(chamadas()).toEqual({ busca: 1, paginas: 1, anuncios: 1, descricoes: 2, sintese: 1 })
    expect(urlsAbertas()).toEqual(["https://lp.cursohof.com.br/oferta", "https://escolabeta.com.br/matricula"])
    for (const tipo of ["baixar_midia", "ler_publicacao", "sintetizar_google", "gerar_modelo_google"]) expect(await tarefasDe(tipo), tipo).toHaveLength(0)
    expect(await tarefasDe("coletar_anuncios")).toHaveLength(1)
    expect(await tarefasDe("varrer_paginas_google")).toHaveLength(1)
    expect(await tarefasDe("ler_paginas_google")).toHaveLength(1)
    expect(await tarefasDe("buscar_google")).toHaveLength(1)
    // a busca do cruzamento é a da primeira palavra, e não a lista inteira
    expect(mocks.iniciarBuscaGoogle.mock.calls[0]![0]).toMatchObject({ termo: expect.stringMatching(/^curso de hof online -site:gov\.br/), pais: "br", comAnuncios: true })
    expect(funil.buscaCruzamentoId).toBeTruthy()
    expect(funil.buscaCruzamentoId).not.toBe(funil.buscaId)
    const custos = await db.select().from(schema.custos)
    expect(custos.filter((c) => c.operacao === "sintese_funil")).toHaveLength(1)
    expect(custos.filter((c) => c.operacao.startsWith("coletar:run-anuncios"))).toHaveLength(1)
    expect(custos.filter((c) => c.operacao === "ler_pagina_google")).toHaveLength(2)

    const d = await detalhe(id)
    expect(d.funil).toMatchObject({ estado: "pronto", etapa: "sintetizando", sinteseStatus: "pronta" })
    expect(d.funil.gastoUsd).toBeLessThan(d.funil.estimativaUsd * 1.5)
    expect(d.etapas.map((e) => [e.id, e.estado])).toEqual([["colhendo", "pronta"], ["aguardando", "pronta"], ["varrendo", "pronta"], ["lendo", "pronta"], ["cruzando", "pronta"], ["sintetizando", "pronta"]])
    expect(d.etapas.map((e) => e.detalhe)).toEqual([
      "27 anúncios no ar de 8 anunciantes.",
      "3 concorrentes escolhidos de 5 anunciantes.",
      "2 de 2 páginas abertas. (1 sem página: WhatsApp ou checkout.)",
      "2 de 2 páginas lidas.",
      "2 de 3 concorrentes aparecem no Google.",
      "",
    ])
    expect(d.candidatos).toHaveLength(5)
    expect(d.descartados).toBe(1)

    // o mapa: o anunciante, os anúncios dele (do pedido único, pelos pageId juntados) e as marcas do Google
    const [alfa, zap, beta] = d.concorrentes
    expect(d.concorrentes.map((c) => [c.indice, c.dominio, c.posicao])).toEqual([[1, "lp.cursohof.com.br", 1], [2, "wa.me/5511999998888", 2], [3, "escolabeta.com.br", 3]])
    expect(alfa!.anunciante).toMatchObject({ nome: "Clínica Alfa", pageUrl: "https://www.facebook.com/101", entrada: { tipo: "pagina", dominio: "lp.cursohof.com.br" } })
    expect(alfa!.anunciante!.metricas.criativosAtivos).toBe(8)
    expect(alfa!.anuncios).toMatchObject({ total: 8, ativos: 8, formatos: { video: 0, imagem: 8, carrossel: 0 } })
    expect(alfa!.pagina).toMatchObject({ url: "https://lp.cursohof.com.br/oferta", statusLeitura: "lida", aberta: true, leitura: { promessa: "Aprenda HOF em 6 meses" } })
    expect(alfa!.destinos).toEqual({ checkout: [{ plataforma: "Hotmart", url: "https://pay.hotmart.com/ABC123" }], whatsapp: ["https://wa.me/5511999998888"], redes: [{ rede: "instagram", url: "https://www.instagram.com/cursohof" }] })
    expect(alfa!.caminho).toEqual(["anuncio", "pagina", "checkout", "whatsapp", "redes"])
    expect(alfa!.google).toEqual({ anunciosPagos: false, posicao: 1 })
    // o WhatsApp direto não tem página: o endereço vem do anúncio, e o caminho é só anúncio e WhatsApp
    expect(zap!.pagina).toBeNull()
    expect(zap!.anuncios).toMatchObject({ total: 5, ativos: 5 })
    expect(zap!.destinos).toEqual({ checkout: [], whatsapp: ["https://wa.me/5511999998888?text=oi"], redes: [] })
    expect(zap!.caminho).toEqual(["anuncio", "whatsapp"])
    expect(zap!.google).toEqual({ anunciosPagos: false, posicao: null })
    expect(beta!.anuncios).toMatchObject({ total: 4, formatos: { video: 4, imagem: 0, carrossel: 0 } })
    expect(beta!.google).toEqual({ anunciosPagos: true, posicao: null })

    // a síntese recebeu as métricas e a pergunta central, e a citação foi conferida em código
    const prompt = String(mocks.gerarSintese.mock.calls[0]![0])
    expect(prompt).toContain("O que os anunciantes que sustentam anúncio há meses têm em comum?")
    expect(prompt).toContain("[1] Clínica Alfa (lp.cursohof.com.br, nº 1 no ranking dos anunciantes)")
    expect(prompt).toContain("Criativo-dias: 1320")
    expect(prompt).toContain("[2] Zap Gama (sem página, nº 2 no ranking dos anunciantes)")
    expect(prompt).toContain("Entrada do funil: WhatsApp direto")
    expect(prompt).not.toContain("5511999998888")
    expect(d.sintese!.padroes.map((p) => [p.titulo, p.paginas, p.confianca])).toEqual([["Quem sustenta anúncio há meses leva a uma página com checkout externo", [1, 3], "media"]])
    expect(d.sintese!.concorrentes).toEqual([{ indice: 1, dominio: "lp.cursohof.com.br", nome: "Clínica Alfa" }, { indice: 2, dominio: "wa.me/5511999998888", nome: "Zap Gama" }, { indice: 3, dominio: "escolabeta.com.br", nome: "Escola Beta" }])
    // o print só vai pela rota da Pesquisa: a resposta nunca traz caminho de arquivo nem texto da página
    expect(JSON.stringify(d)).not.toMatch(/capturaCaminho|storage|\.jpg|\.png|Texto da página de venda/)
  })

  // ---- a pausa -------------------------------------------------------------------------------------------------------------

  it("na pausa nada é pago nem anda: rodar o funil de novo não muda nada, e o Continuar responde 409 (quem destrava é o Confirmar)", async () => {
    const id = await ateAPausa()
    const antes = { ...chamadas(), tarefas: (await db.select().from(schema.tarefas)).length, custos: (await db.select().from(schema.custos)).length }
    for (let i = 0; i < 3; i++) await passada()
    expect({ ...chamadas(), tarefas: (await db.select().from(schema.tarefas)).length, custos: (await db.select().from(schema.custos)).length }).toEqual(antes)
    expect(await funilDe(id)).toMatchObject({ estado: "aguardando" })

    const r = await pedir(`/funis/${id}/continuar`, { method: "POST" })
    expect(r.status).toBe(409)
    expect((await json<{ erro: string }>(r)).erro).toBe("O funil está esperando você escolher os concorrentes. Marque quem entra e confirme.")
    expect(await funilDe(id)).toMatchObject({ estado: "aguardando" })
    expect((await db.select().from(schema.tarefas)).length).toBe(antes.tarefas)
  })

  it("o gasto do projeto durante a pausa não conta contra o funil: nem na tela, nem no teto", async () => {
    const id = await ateAPausa()
    const antes = (await detalhe(id)).funil.gastoUsd
    // a pessoa demora, e o projeto gasta com outra coisa enquanto isso
    await db.insert(schema.custos).values({ espacoId: ESPACO_PADRAO, provedor: "openrouter", operacao: "outra_coisa_do_projeto", usd: "5.000000" })
    expect((await detalhe(id)).funil.gastoUsd).toBeCloseTo(antes, 4)
    expect((await confirmar(id, await idsDe(id, ["Clínica Alfa", "Zap Gama", "Escola Beta"]))).status).toBe(202)
    // sem isso, US$ 5 contra um teto de US$ 1,12 derrubariam o funil antes da primeira varredura (o que sobra é a classificação dos anunciantes)
    const fora = Number((await funilDe(id)).gastoForaUsd)
    expect(fora).toBeGreaterThanOrEqual(5)
    expect(fora).toBeLessThan(5.02)
    expect(await ateOFim(id)).toBe("pronto")
    expect(chamadas().paginas).toBe(1)
  })

  it("cancelar na pausa vale: o funil fecha, nada é pago e a vaga do projeto é liberada; confirmar depois é 409", async () => {
    const id = await ateAPausa()
    const ids = await idsDe(id, ["Clínica Alfa", "Zap Gama", "Escola Beta"])
    const r = await pedir(`/funis/${id}/cancelar`, { method: "POST" })
    expect(r.status).toBe(200)
    expect(await funilDe(id)).toMatchObject({ estado: "cancelado", etapa: "aguardando" })
    expect((await funilDe(id)).concluidoEm).not.toBeNull()
    expect(chamadas()).toEqual({ ...SEM_GASTO, anuncios: 1 })
    // o ranking fica guardado, mas ninguém o confirma
    expect(await candidatosDe(id)).toHaveLength(5)
    const depois = await confirmar(id, ids)
    expect(depois.status).toBe(409)
    expect((await json<{ erro: string }>(depois)).erro).toBe("Só dá para confirmar os concorrentes de um funil que está esperando a sua escolha.")
    expect(await concorrentesDe(id)).toHaveLength(0)
    expect(await db.select().from(schema.buscasGoogle)).toHaveLength(0)
    expect((await pedir(`/funis/${id}/continuar`, { method: "POST" })).status).toBe(409)
    // o projeto pode ter outro funil
    expect((await criar()).status).toBe(202)
    const d = await detalhe(id)
    expect(d.etapas.map((e) => [e.id, e.estado])).toEqual([["colhendo", "pronta"], ["aguardando", "pendente"], ["varrendo", "pendente"], ["lendo", "pendente"], ["cruzando", "pendente"], ["sintetizando", "pendente"]])
  })

  it("um funil por projeto: a pausa ocupa a vaga (a API e o índice único do banco), e os outros estados do modo também", async () => {
    const id = await ateAPausa()
    const outro = await criar({ termo: "outro funil" })
    expect(outro.status).toBe(409)
    expect(outro.corpo.erro).toBe("Já há um funil em andamento neste projeto. Cancele ou espere ele terminar.")
    expect((await json<{ avisos: string[] }>(await pedir("/funis/estimativa?modo=anuncios"))).avisos).toContain("Já há um funil em andamento neste projeto. Cancele ou espere ele terminar.")

    // o índice único segura cada estado em andamento do modo, mesmo por fora da API
    const opcoes = JSON.stringify((await funilDe(id)).opcoes)
    for (const estado of ["criado", "colhendo", "escolhendo", "aguardando", "cruzando"]) {
      const inserir = db.execute(sql`insert into funis (espaco_id, termo, pais, opcoes, estado) values (${ESPACO_PADRAO}, 'duplicado', 'br', ${opcoes}::jsonb, ${estado})`)
      await expect(inserir, estado).rejects.toMatchObject({ cause: { code: "23505" } })
    }
    // `pronto`, `falhou` e `cancelado` não ocupam a vaga
    for (const estado of ["pronto", "falhou", "cancelado"]) await db.execute(sql`insert into funis (espaco_id, termo, pais, opcoes, estado) values (${ESPACO_PADRAO}, 'encerrado', 'br', ${opcoes}::jsonb, ${estado})`)
    expect(await db.select().from(schema.funis)).toHaveLength(4)
  })

  // ---- confirmar: o que a API recusa --------------------------------------------------------------------------------------

  it("confirmar recusa o que não vale: corpo torto, ids que não são candidatos do funil e quantidade fora do intervalo (400), sem mudar nada", async () => {
    const primeiro = await ateAPausa()
    const doPrimeiro = await idsDe(primeiro, ["Clínica Alfa", "Zap Gama", "Escola Beta", "Loja Delta"])
    expect((await pedir(`/funis/${primeiro}/cancelar`, { method: "POST" })).status).toBe(200)
    // outro funil, outra pausa: os candidatos do primeiro não valem nele
    mocks.iniciarColetaAnuncios.mockClear()
    const id = await ateAPausa()
    const meus = await idsDe(id, ["Clínica Alfa", "Zap Gama", "Escola Beta", "Loja Delta"])
    const antes = { funil: await funilDe(id), tarefas: (await db.select().from(schema.tarefas)).length, buscas: (await db.select().from(schema.buscasGoogle)).length }

    const casos: [string, unknown][] = [
      ["corpo vazio", undefined],
      ["sem a lista", {}],
      ["lista que não é lista", "x"],
      ["lista vazia", []],
      ["id que não é uuid", ["isso-nao-e-um-id"]],
      ["id que não existe", ["99999999-9999-4999-8999-999999999999"]],
      ["candidato de outro funil", [doPrimeiro[0]]],
      ["um bom e um de outro funil", [meus[0], doPrimeiro[1]]],
      ["um bom e um que não existe", [meus[0], "99999999-9999-4999-8999-999999999999"]],
      ["mais do que o funil permite (3)", meus],
      ["mais de 20 ids", Array.from({ length: 21 }, (_, i) => `99999999-9999-4999-8999-${String(i).padStart(12, "0")}`)],
    ]
    for (const [nome, candidatos] of casos) {
      const r = await pedir(`/funis/${id}/confirmar`, { method: "POST", body: candidatos === undefined ? undefined : JSON.stringify({ candidatos }) })
      expect(r.status, nome).toBe(400)
      // o corpo que nem é JSON é recusado antes, pelo próprio servidor
      if (candidatos !== undefined) expect((await json<{ erro: string }>(r)).erro, nome).toMatch(/Escolha de 1 a \d+ anunciantes da lista\./)
    }
    expect((await pedir(`/funis/${id}/confirmar`, { method: "POST", body: JSON.stringify({ candidatos: [meus[0]], extra: 1 }) })).status).toBe(202)
    // a recusa nunca mudou nada: só o último pedido, que valia, andou
    expect(antes.funil.estado).toBe("aguardando")
    expect(antes.tarefas).toBe((await db.select().from(schema.tarefas)).length - 1)
    expect(antes.buscas).toBe(0)
  })

  it("confirmar um id repetido conta uma vez só, e escolher menos do que os marcados é permitido (de 1 até o limite)", async () => {
    const id = await ateAPausa()
    const [alfa] = await idsDe(id, ["Clínica Alfa"])
    expect((await confirmar(id, [alfa, alfa, alfa])).status).toBe(202)
    expect(await concorrentesDe(id)).toHaveLength(1)
    // só o escolhido fica marcado
    expect((await candidatosDe(id)).map((c) => [c.nome, c.escolhido])).toEqual([["Clínica Alfa", true], ["Zap Gama", false], ["Escola Beta", false], ["Loja Delta", false], ["Épsilon", false]])
    // um concorrente só: a síntese é pulada, sem gastar
    expect(await ateOFim(id)).toBe("pronto")
    expect(await funilDe(id)).toMatchObject({ sinteseStatus: "pulada" })
    expect(chamadas().sintese).toBe(0)
  })

  it("confirmar o que não é do momento ou não existe: 404 para o funil que não existe e 409 fora da pausa", async () => {
    expect((await confirmar("99999999-9999-4999-8999-999999999999", ["99999999-9999-4999-8999-999999999998"])).status).toBe(404)
    const id = await novoFunil()
    for (const [quando, preparar] of [
      ["recém-criado", async () => undefined],
      ["buscando os anúncios", async () => void (await umPasso(id))],
      ["varrendo", async () => {
        await ateAguardar(id)
        expect((await confirmar(id, await idsDe(id, ["Clínica Alfa"]))).status).toBe(202)
      }],
    ] as const) {
      await preparar()
      const r = await confirmar(id, ["99999999-9999-4999-8999-999999999998"])
      expect(r.status, quando).toBe(409)
      expect((await json<{ erro: string }>(r)).erro, quando).toBe("Só dá para confirmar os concorrentes de um funil que está esperando a sua escolha.")
    }
    expect(await ateOFim(id)).toBe("pronto")
    expect((await confirmar(id, ["99999999-9999-4999-8999-999999999998"])).status).toBe(409)
  })

  it("o limite do dia: a Fase 2 que não cabe é 409, o funil continua em `aguardando` sem nada criado, e confirmar cabe depois que o limite sobe", async () => {
    const id = await ateAPausa()
    const ids = await idsDe(id, ["Clínica Alfa", "Zap Gama", "Escola Beta"])
    const gasto = (await db.select({ usd: schema.custos.usd }).from(schema.custos)).reduce((soma, c) => soma + Number(c.usd), 0)
    // a Fase 2 custa cerca de US$ 0,17: sobram US$ 0,05
    await ajustes.definirOrcamentoUsdDia(gasto + 0.05)
    const antes = { tarefas: (await db.select().from(schema.tarefas)).length, buscas: (await db.select().from(schema.buscasGoogle)).length }
    const r = await confirmar(id, ids)
    expect(r.status).toBe(409)
    expect((await json<{ erro: string }>(r)).erro).toMatch(/^O limite de gasto do dia \(US\$ \d+\.\d{2}\) não comporta a segunda parte do funil: já foram US\$ \d+\.\d{2} hoje e ela custa cerca de US\$ 0\.1[0-9]\./)
    expect(await funilDe(id)).toMatchObject({ estado: "aguardando", buscaId: null })
    expect(await concorrentesDe(id)).toHaveLength(0)
    expect({ tarefas: (await db.select().from(schema.tarefas)).length, buscas: (await db.select().from(schema.buscasGoogle)).length }).toEqual(antes)
    expect((await candidatosDe(id)).map((c) => c.escolhido)).toEqual([true, true, true, false, false])

    // escolher menos (só o WhatsApp, que não abre página) custa menos e cabe
    await ajustes.definirOrcamentoUsdDia(1000)
    expect((await confirmar(id, ids)).status).toBe(202)
    expect(await funilDe(id)).toMatchObject({ estado: "varrendo" })
  })

  it("criar o funil só confere a Fase 1 contra o limite do dia: a Fase 2 fica para a confirmação, e a estimativa avisa", async () => {
    // US$ 0,60 cabe a busca de anúncios (US$ 0,58), mas não o funil inteiro (US$ 0,75)
    await ajustes.definirOrcamentoUsdDia(0.6)
    const est = await json<{ avisos: string[]; fase1Usd: number; fase2Usd: number }>(await pedir("/funis/estimativa?modo=anuncios"))
    expect(est.avisos).toContain("Depois da busca de anúncios, o limite de gasto do dia (US$ 0.60) não vai comportar a segunda parte do funil (cerca de US$ 0.17). Aumente o limite em Custos antes de confirmar os concorrentes.")
    expect((await criar()).status).toBe(202)
    await limparTabelas(TABELAS)

    // US$ 0,50 não cabe nem a busca de anúncios: recusa ao criar, e nada é criado
    await ajustes.definirOrcamentoUsdDia(0.5)
    const recusado = await criar()
    expect(recusado.status).toBe(409)
    expect(recusado.corpo.erro).toBe("O limite de gasto do dia (US$ 0.50) não comporta a busca de anúncios: já foram US$ 0.00 hoje e ela custa cerca de US$ 0.58. Aumente o limite em Custos.")
    expect(await db.select().from(schema.funis)).toHaveLength(0)
    expect(await db.select().from(schema.tarefas)).toHaveLength(0)
    expect((await json<{ avisos: string[] }>(await pedir("/funis/estimativa?modo=anuncios"))).avisos).toContain(recusado.corpo.erro)
  })

  // ---- WhatsApp e checkout como entrada ------------------------------------------------------------------------------------

  it("WhatsApp e checkout como entrada: viram concorrente sem página, o checkout nunca vai para o Apify, e o funil termina", async () => {
    const id = await ateAPausa()
    // Alfa (página), Zap (WhatsApp) e Delta (checkout, o quarto do ranking e desmarcado)
    const ids = await idsDe(id, ["Clínica Alfa", "Zap Gama", "Loja Delta"])
    expect((await confirmar(id, ids)).status).toBe(202)
    expect((await concorrentesDe(id)).map((c) => [c.dominio, c.posicao, c.paginaId !== null])).toEqual([["lp.cursohof.com.br", 1, true], ["wa.me/5511999998888", 2, false], ["pay.hotmart.com/abc123", 4, false]])
    expect(await ateOFim(id)).toBe("pronto")

    // o Apify só recebeu a página da Alfa: nem o WhatsApp nem o checkout, em nenhuma chamada
    expect(urlsAbertas()).toEqual(["https://lp.cursohof.com.br/oferta"])
    const tudoQueFoiAoApify = JSON.stringify([mocks.iniciarLeituraDePaginas.mock.calls, mocks.iniciarBuscaGoogle.mock.calls])
    expect(tudoQueFoiAoApify).not.toMatch(/wa\.me|hotmart|whatsapp/i)
    expect(chamadas()).toEqual({ busca: 1, paginas: 1, anuncios: 1, descricoes: 1, sintese: 1 })
    // as páginas da busca de páginas: só a da Alfa (as outras são os resultados da busca do cruzamento, que nunca é aberta)
    const doFunil = await funilDe(id)
    expect((await db.select().from(schema.paginasGoogle).where(eq(schema.paginasGoogle.buscaId, doFunil.buscaId!))).map((p) => p.url)).toEqual(["https://lp.cursohof.com.br/oferta"])

    const d = await detalhe(id)
    const [, zap, delta] = d.concorrentes
    expect(zap).toMatchObject({ dominio: "wa.me/5511999998888", pagina: null, caminho: ["anuncio", "whatsapp"], anunciante: { nome: "Zap Gama", entrada: { tipo: "whatsapp" } } })
    expect(delta).toMatchObject({ dominio: "pay.hotmart.com/abc123", pagina: null, caminho: ["anuncio", "checkout"], anunciante: { nome: "Loja Delta", entrada: { tipo: "checkout", plataforma: "Hotmart" } } })
    expect(delta!.destinos.checkout).toEqual([{ plataforma: "Hotmart", url: "https://pay.hotmart.com/ABC123?off=1" }])
    expect(delta!.google).toEqual({ anunciosPagos: false, posicao: null })
    expect(d.etapas.find((e) => e.id === "varrendo")!.detalhe).toBe("1 de 1 páginas abertas. (2 sem página: WhatsApp ou checkout.)")
    // a síntese não leva o telefone nem o endereço do checkout
    const prompt = String(mocks.gerarSintese.mock.calls[0]![0])
    expect(prompt).toContain("Entrada do funil: checkout direto (Hotmart)")
    expect(prompt).not.toMatch(/5511999998888|pay\.hotmart\.com/)
  })

  it("só WhatsApp e checkout: nenhuma busca de páginas, nenhuma página aberta, e o funil segue até o fim com o que os anúncios mostram", async () => {
    const id = await ateAPausa()
    expect((await confirmar(id, await idsDe(id, ["Zap Gama", "Loja Delta"]))).status).toBe(202)
    // sem página nenhuma, a busca de páginas nem é criada
    expect(await funilDe(id)).toMatchObject({ estado: "varrendo", buscaId: null })
    expect(await db.select().from(schema.buscasGoogle)).toHaveLength(0)
    expect(await ateOFim(id)).toBe("pronto")
    expect(chamadas()).toEqual({ busca: 1, paginas: 0, anuncios: 1, descricoes: 0, sintese: 1 })
    expect(await tarefasDe("varrer_paginas_google")).toHaveLength(0)
    expect(await tarefasDe("ler_paginas_google")).toHaveLength(0)
    // a única busca é a do cruzamento (os resultados dela nunca são abertos)
    const buscas = await db.select().from(schema.buscasGoogle)
    expect(buscas.map((b) => b.id)).toEqual([(await funilDe(id)).buscaCruzamentoId])
    expect(await funilDe(id)).toMatchObject({ buscaId: null })
    const d = await detalhe(id)
    expect(d.etapas.map((e) => [e.id, e.estado])).toEqual([["colhendo", "pronta"], ["aguardando", "pronta"], ["varrendo", "pronta"], ["lendo", "pronta"], ["cruzando", "pronta"], ["sintetizando", "pronta"]])
    expect(d.concorrentes.map((c) => c.caminho)).toEqual([["anuncio", "whatsapp"], ["anuncio", "checkout"]])
    expect(d.sintese).not.toBeNull()
  })

  it("com o cruzamento, a leitura e a síntese desligados o funil pula essas etapas e não paga nenhuma delas", async () => {
    const id = await ateAPausa({ cruzarComGoogle: false, lerPaginas: false, sintese: false })
    expect((await confirmar(id, await idsDe(id, ["Clínica Alfa", "Escola Beta"]))).status).toBe(202)
    expect(await ateOFim(id)).toBe("pronto")
    expect(chamadas()).toEqual({ busca: 0, paginas: 1, anuncios: 1, descricoes: 0, sintese: 0 })
    const d = await detalhe(id)
    expect(d.etapas.map((e) => [e.id, e.estado])).toEqual([["colhendo", "pronta"], ["aguardando", "pronta"], ["varrendo", "pronta"], ["lendo", "pulada"], ["cruzando", "pulada"], ["sintetizando", "pulada"]])
    expect(d.concorrentes.every((c) => c.google === null)).toBe(true)
    expect(await funilDe(id)).toMatchObject({ buscaCruzamentoId: null })
  })

  // ---- sem anúncios --------------------------------------------------------------------------------------------------------

  it("a Meta não devolve anúncio algum: o funil falha com o conselho, e o Continuar é 409 com o mesmo conselho, sem pagar de novo", async () => {
    mocks.anunciosDaPalavra = []
    const id = await novoFunil()
    expect(await ateOFim(id)).toBe("falhou")
    expect(await funilDe(id)).toMatchObject({ estado: "falhou", etapa: "colhendo", erro: MSG_SEM_ANUNCIOS })
    expect(await candidatosDe(id)).toHaveLength(0)
    const d = await detalhe(id)
    expect(d.etapas[0]).toMatchObject({ id: "colhendo", estado: "falhou" })
    expect(d.candidatos).toEqual([])

    const antes = { ...chamadas(), tarefas: (await db.select().from(schema.tarefas)).length, pedidos: (await db.select().from(schema.pedidos)).length }
    const r = await pedir(`/funis/${id}/continuar`, { method: "POST" })
    expect(r.status).toBe(409)
    expect((await json<{ erro: string }>(r)).erro).toBe(MSG_SEM_ANUNCIOS)
    expect(await funilDe(id)).toMatchObject({ estado: "falhou", etapa: "colhendo" })
    expect({ ...chamadas(), tarefas: (await db.select().from(schema.tarefas)).length, pedidos: (await db.select().from(schema.pedidos)).length }).toEqual(antes)
    expect(chamadas().anuncios).toBe(1)
  })

  it("só anúncio parado: o pedido volta, mas nenhum conta; o funil falha na escolha com o mesmo conselho, e o Continuar é 409 sem pagar", async () => {
    mocks.anunciosDaPalavra = criativos("108", "Parado", 3, 400, "https://parado.com.br/", { ativo: false })
    const id = await novoFunil()
    expect(await ateOFim(id)).toBe("falhou")
    expect(await funilDe(id)).toMatchObject({ estado: "falhou", etapa: "escolhendo", erro: MSG_SEM_ANUNCIOS })
    expect((await detalhe(id)).etapas[0]).toMatchObject({ id: "colhendo", estado: "falhou" })
    const r = await pedir(`/funis/${id}/continuar`, { method: "POST" })
    expect(r.status).toBe(409)
    expect((await json<{ erro: string }>(r)).erro).toBe(MSG_SEM_ANUNCIOS)
    expect(chamadas().anuncios).toBe(1)
  })

  it("só anúncio que leva a rede social: há anúncios, mas nenhum anunciante com página, WhatsApp ou checkout; o conselho é outro e o Continuar também é 409", async () => {
    mocks.anunciosDaPalavra = [...criativos("106", "Só Instagram", 3, 300, "https://www.instagram.com/clinicax"), ...criativos("109", "Só Facebook", 2, 90, "https://www.facebook.com/clinicay")]
    const id = await novoFunil()
    expect(await ateOFim(id)).toBe("falhou")
    expect(await funilDe(id)).toMatchObject({ estado: "falhou", etapa: "escolhendo", erro: MSG_SEM_CANDIDATOS })
    const r = await pedir(`/funis/${id}/continuar`, { method: "POST" })
    expect(r.status).toBe(409)
    expect((await json<{ erro: string }>(r)).erro).toBe(MSG_SEM_CANDIDATOS)
    expect(chamadas().anuncios).toBe(1)
    expect(await db.select().from(schema.funilCandidatos)).toHaveLength(0)
  })

  it("o pedido que falha por um erro do Apify (não por falta de anúncio) volta a ser tentado no Continuar, uma vez por clique", async () => {
    mocks.iniciarColetaAnuncios.mockImplementationOnce(async () => {
      const run = `run-anuncios-${++mocks.sequencia}`
      mocks.falhas.add(run)
      mocks.conjuntos[`ds-${run}`] = []
      return { id: run, status: "RUNNING", defaultDatasetId: `ds-${run}` }
    })
    const id = await novoFunil()
    expect(await ateOFim(id)).toBe("falhou")
    expect(await funilDe(id)).toMatchObject({ estado: "falhou", etapa: "colhendo", erro: "A busca falhou no Apify." })
    const primeiro = (await funilDe(id)).pedidoId
    expect(chamadas().anuncios).toBe(1)

    expect((await pedir(`/funis/${id}/continuar`, { method: "POST" })).status).toBe(202)
    // um pedido novo (o primeiro falhou de verdade), e só ele é pago
    expect((await funilDe(id)).pedidoId).toBeNull()
    expect(await ateAguardar(id)).toBe("aguardando")
    expect((await funilDe(id)).pedidoId).not.toBe(primeiro)
    expect(chamadas().anuncios).toBe(2)
    expect(await db.select().from(schema.pedidos)).toHaveLength(2)
    expect(await candidatosDe(id)).toHaveLength(5)
  })

  it("a coleta com execução do Apify já iniciada: o Continuar revive a MESMA tarefa e o pedido de anúncios é pago uma vez só", async () => {
    const id = await novoFunil()
    await umPasso(id)
    const pedidoId = (await funilDe(id)).pedidoId
    const [coleta] = await tarefasDe("coletar_anuncios")
    // a execução do Apify foi iniciada (e paga), e o Apify caiu enquanto se esperava por ela até esgotar as tentativas
    mocks.esperaErro = new ErroTemporario("Apify indisponível (503)")
    const { rodarNoProjeto } = await import("../../projeto-atual")
    await expect(rodarNoProjeto(coleta!.espacoId, () => handlers().coletar_anuncios!({ ...coleta!, tentativas: coleta!.maxTentativas }))).rejects.toBeInstanceOf(ErroTemporario)
    await db.update(schema.tarefas).set({ status: "falhou", erro: "Apify indisponível (503)" }).where(eq(schema.tarefas.id, coleta!.id))
    mocks.esperaErro = null
    expect(((await tarefasDe("coletar_anuncios"))[0]!.carga as { runId?: string }).runId).toBe("run-anuncios-1")
    expect(await umPasso(id)).toBeNull()
    expect(await funilDe(id)).toMatchObject({ estado: "falhou", etapa: "colhendo" })
    expect((await funilDe(id)).erro).toMatch(/A etapa "Anúncios da Meta pela palavra" parou antes de terminar/)
    expect(chamadas().anuncios).toBe(1)

    expect((await pedir(`/funis/${id}/continuar`, { method: "POST" })).status).toBe(202)
    // o mesmo pedido, a mesma tarefa de volta à fila, com as tentativas zeradas
    expect((await funilDe(id)).pedidoId).toBe(pedidoId)
    expect((await tarefasDe("coletar_anuncios"))[0]).toMatchObject({ id: coleta!.id, status: "pendente", tentativas: 0, erro: null })
    expect(await ateAguardar(id)).toBe("aguardando")
    expect(chamadas().anuncios).toBe(1)
    expect(await tarefasDe("coletar_anuncios")).toHaveLength(1)
    expect(await db.select().from(schema.pedidos)).toHaveLength(1)
  })

  it("a busca do cruzamento com execução do Apify já iniciada: o Continuar revive a mesma tarefa (igual ao funil do Google), sem outra busca", async () => {
    const id = await ateAPausa()
    expect((await confirmar(id, await idsDe(id, ["Clínica Alfa", "Escola Beta"]))).status).toBe(202)
    // varrer e ler, e entrar no cruzamento, que cria a busca (a coleta dela fica na fila, sem rodar)
    for (let i = 0; i < 15 && !(await funilDe(id)).buscaCruzamentoId; i++) {
      await passada((t) => t.tipo === "funil_avancar")
      await passada((t) => soDaPesquisa(t) && t.tipo !== "buscar_google")
    }
    expect(await funilDe(id)).toMatchObject({ estado: "cruzando" })
    const buscaId = (await funilDe(id)).buscaCruzamentoId
    expect(buscaId).toBeTruthy()
    const [tarefaDaBusca] = await tarefasDe("buscar_google")
    mocks.esperaErro = new ErroTemporario("Apify indisponível (503)")
    const { rodarNoProjeto } = await import("../../projeto-atual")
    await expect(rodarNoProjeto(tarefaDaBusca!.espacoId, () => handlers().buscar_google!({ ...tarefaDaBusca!, tentativas: tarefaDaBusca!.maxTentativas }))).rejects.toBeInstanceOf(ErroTemporario)
    await db.update(schema.tarefas).set({ status: "falhou", erro: "Apify indisponível (503)" }).where(eq(schema.tarefas.id, tarefaDaBusca!.id))
    mocks.esperaErro = null
    expect(await umPasso(id)).toBeNull()
    expect(await funilDe(id)).toMatchObject({ estado: "falhou", etapa: "cruzando" })
    expect(chamadas().busca).toBe(1)

    expect((await pedir(`/funis/${id}/continuar`, { method: "POST" })).status).toBe(202)
    expect((await funilDe(id)).buscaCruzamentoId).toBe(buscaId)
    expect((await tarefasDe("buscar_google"))[0]).toMatchObject({ id: tarefaDaBusca!.id, status: "pendente", tentativas: 0 })
    expect(await ateOFim(id)).toBe("pronto")
    expect(chamadas().busca).toBe(1)
    expect(await tarefasDe("buscar_google")).toHaveLength(1)
    expect(await db.select().from(schema.buscasGoogle)).toHaveLength(2)
  })

  // ---- cancelar ------------------------------------------------------------------------------------------------------------

  it("cancelar enquanto a Meta coleta: a coleta sem execução do Apify vira `falhou` e o pedido também, e nada é pago", async () => {
    const id = await novoFunil()
    await umPasso(id)
    expect((await funilDe(id)).estado).toBe("colhendo")
    expect((await pedir(`/funis/${id}/cancelar`, { method: "POST" })).status).toBe(200)
    expect(await funilDe(id)).toMatchObject({ estado: "cancelado", etapa: "colhendo" })
    expect((await tarefasDe("coletar_anuncios")).map((t) => [t.status, t.erro])).toEqual([["falhou", "Cancelado pelo funil"]])
    expect((await db.select().from(schema.pedidos)).map((p) => [p.status, p.erro])).toEqual([["falhou", "Cancelado pelo funil"]])
    await pesquisa()
    expect(chamadas()).toEqual(SEM_GASTO)
  })

  it("cancelar no cruzamento: a busca do cruzamento ainda sem execução do Apify é tirada da fila", async () => {
    const id = await ateAPausa()
    expect((await confirmar(id, await idsDe(id, ["Zap Gama", "Loja Delta"]))).status).toBe(202)
    for (let i = 0; i < 6 && !(await funilDe(id)).buscaCruzamentoId; i++) await passada((t) => t.tipo === "funil_avancar")
    const cruzamento = (await funilDe(id)).buscaCruzamentoId!
    expect(cruzamento).toBeTruthy()
    expect((await pedir(`/funis/${id}/cancelar`, { method: "POST" })).status).toBe(200)
    expect(await funilDe(id)).toMatchObject({ estado: "cancelado", etapa: "cruzando" })
    expect((await tarefasDe("buscar_google")).map((t) => [t.status, t.erro])).toEqual([["falhou", "Cancelado pelo funil"]])
    expect((await db.select().from(schema.buscasGoogle).where(eq(schema.buscasGoogle.id, cruzamento)))[0]).toMatchObject({ status: "falhou", erro: "Cancelado pelo funil" })
    await pesquisa()
    expect(chamadas().busca).toBe(0)
  })

  // ---- idempotência: o ponto crítico (dinheiro) ----------------------------------------------------------------------------

  it("rodar a tarefa duas vezes seguidas, em qualquer ponto, não repete passo pago (nem antes nem depois da confirmação)", async () => {
    const id = await novoFunil()
    const duasVezes = async () => {
      const [tarefa] = (await tarefasDe("funil_avancar")).filter((t) => t.status === "pendente")
      if (!tarefa) return false
      await executar(tarefa)
      await executar({ ...tarefa, tentativas: 0 })
      return true
    }
    for (let i = 0; i < 30 && (await funilDe(id)).estado !== "aguardando"; i++) {
      await passada(soDaPesquisa)
      if (!(await duasVezes())) break
    }
    expect(await funilDe(id)).toMatchObject({ estado: "aguardando" })
    expect(chamadas()).toEqual({ ...SEM_GASTO, anuncios: 1 })
    expect(await db.select().from(schema.funilCandidatos)).toHaveLength(5)
    expect((await confirmar(id, await idsDe(id, ["Clínica Alfa", "Zap Gama", "Escola Beta"]))).status).toBe(202)
    for (let i = 0; i < 40 && !["pronto", "falhou", "cancelado"].includes((await funilDe(id)).estado); i++) {
      await passada(soDaPesquisa)
      if (!(await duasVezes())) break
    }
    expect((await funilDe(id)).estado).toBe("pronto")
    expect(chamadas()).toEqual({ busca: 1, paginas: 1, anuncios: 1, descricoes: 2, sintese: 1 })
    expect(await tarefasDe("coletar_anuncios")).toHaveLength(1)
    expect(await tarefasDe("buscar_google")).toHaveLength(1)
    expect(await tarefasDe("varrer_paginas_google")).toHaveLength(1)
    expect(await tarefasDe("ler_paginas_google")).toHaveLength(1)
    expect(await db.select().from(schema.pedidos)).toHaveLength(1)
    expect(await db.select().from(schema.buscasGoogle)).toHaveLength(2)
    expect(await db.select().from(schema.funilCandidatos)).toHaveLength(5)
    expect(await concorrentesDe(id)).toHaveLength(3)
    expect(await db.select().from(schema.custos).where(eq(schema.custos.operacao, "sintese_funil"))).toHaveLength(1)
  })

  describe("corrida: três tarefas ao mesmo tempo no mesmo funil, cada uma no instante em que o passo pago ainda não foi reivindicado", () => {
    /** O funil que a corrida acabou de deixar andando continua o mesmo: nem falhou, nem foi cancelado. */
    const segue = async (id: string) => expect(["falhou", "cancelado"]).not.toContain((await funilDe(id)).estado)

    it("o pedido de anúncios: três tarefas num funil recém-criado criam um pedido só e enfileiram uma coleta só", async () => {
      const id = await novoFunil()
      await emTrio(id)
      expect(await db.select().from(schema.pedidos)).toHaveLength(1)
      expect(await tarefasDe("coletar_anuncios")).toHaveLength(1)
      const funil = await funilDe(id)
      expect(funil.estado).toBe("colhendo")
      expect((await db.select().from(schema.pedidos))[0]!.id).toBe(funil.pedidoId)
      await segue(id)
      await pesquisa()
      expect(chamadas().anuncios).toBe(1)
    })

    it("o ranking: três tarefas ao mesmo tempo gravam os candidatos uma vez só", async () => {
      const id = await novoFunil()
      await umPasso(id)
      await pesquisa()
      // o pedido terminou; o funil ainda está em `colhendo`
      await emTrio(id)
      expect(await db.select().from(schema.funilCandidatos)).toHaveLength(5)
      expect(await funilDe(id)).toMatchObject({ estado: "aguardando" })
      expect(chamadas().anuncios).toBe(1)
    })

    it("o cruzamento: três tarefas criam uma busca só e enfileiram uma coleta só", async () => {
      const id = await ateAPausa()
      expect((await confirmar(id, await idsDe(id, ["Zap Gama", "Loja Delta"]))).status).toBe(202)
      // sem páginas, varrer e ler passam de graça: o funil está no cruzamento, ainda sem a busca (é o instante da corrida)
      await db.update(schema.funis).set({ estado: "cruzando", etapa: "cruzando" }).where(eq(schema.funis.id, id))
      expect(await funilDe(id)).toMatchObject({ estado: "cruzando", buscaCruzamentoId: null })
      await emTrio(id)
      expect(await db.select().from(schema.buscasGoogle)).toHaveLength(1)
      expect(await tarefasDe("buscar_google")).toHaveLength(1)
      const funil = await funilDe(id)
      expect((await db.select().from(schema.buscasGoogle))[0]!.id).toBe(funil.buscaCruzamentoId)
      await segue(id)
      await pesquisa()
      expect(chamadas().busca).toBe(1)
    })

    it("a síntese: só quem ganha a reivindicação chama o modelo (e as outras esperam)", async () => {
      const id = await ateAPausa()
      expect((await confirmar(id, await idsDe(id, ["Zap Gama", "Loja Delta"]))).status).toBe(202)
      // os anúncios dos dois já estão guardados: o funil está na síntese, que é o instante da corrida
      await db.update(schema.funis).set({ estado: "sintetizando", etapa: "sintetizando" }).where(eq(schema.funis.id, id))
      expect(await funilDe(id)).toMatchObject({ estado: "sintetizando", sinteseStatus: "nenhuma" })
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

    it("a confirmação: três cliques ao mesmo tempo passam um de cada vez, e só o primeiro vale (uma busca de páginas, uma tarefa, os concorrentes uma vez)", async () => {
      const id = await ateAPausa()
      const ids = await idsDe(id, ["Clínica Alfa", "Zap Gama", "Escola Beta"])
      const tarefasAntes = (await db.select().from(schema.tarefas)).length
      const respostas = await Promise.all([1, 2, 3].map(() => confirmar(id, ids)))
      expect(respostas.map((r) => r.status).sort()).toEqual([202, 409, 409])
      expect(await concorrentesDe(id)).toHaveLength(3)
      expect(await db.select().from(schema.buscasGoogle)).toHaveLength(1)
      expect(await db.select().from(schema.paginasGoogle)).toHaveLength(2)
      expect((await db.select().from(schema.tarefas)).length).toBe(tarefasAntes + 1)
      expect(await tarefasDe("funil_avancar")).toHaveLength(2)
      await segue(id)
    })
  })

  // ---- isolamento entre projetos ---------------------------------------------------------------------------------------------

  it("um funil de outro projeto é 404 em tudo (ver, confirmar com um corpo bom, continuar, cancelar, apagar), e nada muda nem é enfileirado", async () => {
    const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"
    await db.execute(sql`insert into espacos (id, nome) values (${B}, 'Projeto B') on conflict do nothing`)
    try {
      const id = await ateAPausa()
      const ids = await idsDe(id, ["Clínica Alfa", "Zap Gama", "Escola Beta"])
      const comoB = { "X-Projeto": B }
      const antes = { funil: JSON.stringify(await funilDe(id)), candidatos: JSON.stringify(await candidatosDe(id)), tarefas: (await db.select().from(schema.tarefas)).length }

      expect((await pedir(`/funis/${id}`, { headers: comoB })).status).toBe(404)
      expect((await confirmar(id, ids, comoB)).status).toBe(404)
      expect((await pedir(`/funis/${id}/continuar`, { method: "POST", headers: comoB })).status).toBe(404)
      expect((await pedir(`/funis/${id}/cancelar`, { method: "POST", headers: comoB })).status).toBe(404)
      expect((await pedir(`/funis/${id}`, { method: "DELETE", headers: comoB })).status).toBe(404)
      // o corpo torto também nunca passa de 4xx
      expect((await pedir(`/funis/${id}/confirmar`, { method: "POST", body: JSON.stringify({}), headers: comoB })).status).toBeLessThan(500)
      expect(await json(await pedir("/funis", { headers: comoB }))).toEqual([])
      expect(JSON.stringify(await json(await pedir("/funis", { headers: comoB })))).not.toContain("Clínica Alfa")

      expect({ funil: JSON.stringify(await funilDe(id)), candidatos: JSON.stringify(await candidatosDe(id)), tarefas: (await db.select().from(schema.tarefas)).length }).toEqual(antes)
      expect(await concorrentesDe(id)).toHaveLength(0)
      expect(await db.select().from(schema.buscasGoogle)).toHaveLength(0)

      // o dono, sim, confirma; e o B pode ter o próprio funil, na própria pausa, ao mesmo tempo
      const doB = await criar({}, comoB)
      expect(doB.status).toBe(202)
      expect((await confirmar(id, ids)).status).toBe(202)
      expect((await funilDe(id)).espacoId).toBe(ESPACO_PADRAO)
      expect((await funilDe(doB.corpo.id!)).espacoId).toBe(B)
    } finally {
      await limparTabelas(TABELAS)
      await db.execute(sql`delete from espacos where id = ${B}`)
    }
  })

  it("as tarefas rodam dentro do projeto do funil: o pedido, a busca de páginas, o cruzamento, os custos e as filas ficam no projeto B", async () => {
    const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"
    await db.execute(sql`insert into espacos (id, nome) values (${B}, 'Projeto B') on conflict do nothing`)
    try {
      const { id } = (await criar({}, { "X-Projeto": B })).corpo as { id: string }
      expect(await ateAguardar(id)).toBe("aguardando")
      expect((await confirmar(id, await idsDe(id, ["Clínica Alfa", "Zap Gama", "Escola Beta"]), { "X-Projeto": B })).status).toBe(202)
      expect(await ateOFim(id)).toBe("pronto")
      const doB = async (tabela: string) => ((await db.execute(sql.raw(`select count(*)::int as n from ${tabela} where espaco_id = '${B}'`))) as unknown as { n: number }[])[0]!.n
      for (const tabela of ["buscas_google", "pedidos", "custos", "tarefas"]) expect(await doB(tabela), tabela).toBeGreaterThan(0)
      expect(await db.select().from(schema.tarefas).where(sql`${schema.tarefas.espacoId} <> ${B}`)).toHaveLength(0)
      expect(await db.select().from(schema.custos).where(sql`${schema.custos.espacoId} <> ${B}`)).toHaveLength(0)
      expect(await db.select().from(schema.buscasGoogle).where(sql`${schema.buscasGoogle.espacoId} <> ${B}`)).toHaveLength(0)
      expect(await db.select().from(schema.pedidos).where(sql`${schema.pedidos.espacoId} <> ${B}`)).toHaveLength(0)
      expect(await json(await pedir("/funis"))).toEqual([])
      expect((await pedir(`/funis/${id}`)).status).toBe(404)
    } finally {
      await limparTabelas(TABELAS)
      await db.execute(sql`delete from espacos where id = ${B}`)
    }
  })

  // ---- link encurtado e checkout em domínio próprio (A1, M5) ---------------------------------------------------------------

  it("A1: link encurtado e checkout em domínio próprio nunca chegam ao Apify como página: o encurtado é descartado e o `pay.` é só registrado", async () => {
    mocks.anunciosDaPalavra = [
      ...anunciosBons(),
      ...criativos("110", "Encurtado", 4, 100, "https://abre.ai/clinicazap"),
      ...criativos("111", "Pay Marca", 6, 140, "https://pay.marca.com.br/checkout/abc?utm_source=fb"),
      ...criativos("111", "Pay Marca", 2, 140, "https://marca.com.br/oferta"),
    ]
    const id = await ateAPausa({ concorrentes: 4 })
    const candidatos = await candidatosDe(id)
    expect(candidatos.map((c) => c.nome)).not.toContain("Encurtado")
    // o anunciante do `abre.ai` é descartado junto com o do Instagram
    expect((await detalhe(id)).descartados).toBe(2)
    const pay = candidatos.find((c) => c.nome === "Pay Marca")!
    expect(pay.entrada).toEqual({ tipo: "checkout", url: "https://pay.marca.com.br/checkout/abc", plataforma: null })

    expect((await confirmar(id, await idsDe(id, ["Clínica Alfa", "Pay Marca", "Zap Gama", "Escola Beta"]))).status).toBe(202)
    expect((await concorrentesDe(id)).map((c) => [c.dominio, c.paginaId !== null])).toEqual([
      ["lp.cursohof.com.br", true],
      ["pay.marca.com.br/checkout/abc", false],
      ["wa.me/5511999998888", false],
      ["escolabeta.com.br", true],
    ])
    expect(await ateOFim(id)).toBe("pronto")
    expect(urlsAbertas().sort()).toEqual(["https://escolabeta.com.br/matricula", "https://lp.cursohof.com.br/oferta"])
    expect(JSON.stringify([mocks.iniciarLeituraDePaginas.mock.calls, mocks.iniciarBuscaGoogle.mock.calls])).not.toMatch(/abre\.ai|pay\.marca|marca\.com\.br/)
  })

  it("A1: a trava dupla da varredura recusa o que parece checkout ou link encurtado (as mesmas regras do ranking), sem pagar, e o funil segue com as outras", async () => {
    const id = await ateAPausa()
    expect((await confirmar(id, await idsDe(id, ["Clínica Alfa", "Escola Beta"]))).status).toBe(202)
    // por fora da escolha (um banco antigo, uma página trocada): as páginas passam a apontar para checkout e encurtador
    const buscaId = (await funilDe(id)).buscaId!
    await db.update(schema.paginasGoogle).set({ url: "https://pay.cursoproprio.com.br/checkout/abc", dominio: "pay.cursoproprio.com.br" }).where(sql`${schema.paginasGoogle.buscaId} = ${buscaId} and ${schema.paginasGoogle.posicao} = 2`)
    await db.update(schema.paginasGoogle).set({ url: "https://abre.ai/clinicazap", dominio: "abre.ai" }).where(sql`${schema.paginasGoogle.buscaId} = ${buscaId} and ${schema.paginasGoogle.posicao} = 1`)
    await db.insert(schema.paginasGoogle).values({ buscaId, posicao: 3, url: "https://checkout.lojaalfa.com.br/p/abc", dominio: "checkout.lojaalfa.com.br" })
    expect(await umPasso(id)).toBeNull()
    // nenhuma passou: o funil falha com o motivo de sempre, e nada vai ao Apify
    expect(await funilDe(id)).toMatchObject({ estado: "falhou", etapa: "varrendo", erro: "Nenhuma página dos concorrentes abriu. Use Continuar para tentar de novo." })
    const estados = Object.fromEntries((await db.select().from(schema.paginasGoogle).where(eq(schema.paginasGoogle.buscaId, buscaId))).map((p) => [p.url, [p.statusLeitura, p.erro]]))
    expect(estados["https://pay.cursoproprio.com.br/checkout/abc"]).toEqual(["falhou", "Página de checkout: o funil nunca abre uma página de pagamento."])
    expect(estados["https://abre.ai/clinicazap"]).toEqual(["falhou", "Link encurtado: o funil nunca segue redirecionamento, então não sabe para onde ele leva e não o abre."])
    expect(chamadas().paginas).toBe(0)
  })

  // ---- junção só por marca própria (A2) ------------------------------------------------------------------------------------

  it("A2: formulários de um mesmo typeform e o mesmo WhatsApp em dois anunciantes viram concorrentes separados, cada um com um identificador único e legível", async () => {
    mocks.anunciosDaPalavra = [
      ...criativos("201", "Clínica A", 3, 100, "https://form.typeform.com/to/AAA"),
      ...criativos("202", "Clínica B", 3, 100, "https://form.typeform.com/to/BBB"),
      ...criativos("203", "Negócio Real", 5, 150, "https://negocioreal.com.br/oferta"),
      ...criativos("204", "Zap Um", 2, 80, "https://wa.me/5511888887777?text=a"),
      ...criativos("205", "Zap Dois", 2, 80, "https://wa.me/5511888887777?text=b"),
    ]
    const id = await ateAPausa({ concorrentes: 5 })
    const candidatos = await candidatosDe(id)
    // antes, os dois formulários viravam um candidato só, com a soma dos criativo-dias, à frente do negócio real
    expect(candidatos.map((c) => [c.nome, c.metricas.criativoDias, c.outrosAnunciantes])).toEqual([
      ["Negócio Real", 750, []],
      ["Clínica A", 300, []],
      ["Clínica B", 300, []],
      ["Zap Dois", 160, []],
      ["Zap Um", 160, []],
    ])
    expect((await confirmar(id, await idsDe(id, ["Clínica A", "Clínica B", "Zap Um", "Zap Dois", "Negócio Real"]))).status).toBe(202)
    // no empate de criativo-dias, sustentados e criativos, vale o nome: "Zap Dois" antes de "Zap Um"
    const dominios = (await concorrentesDe(id)).map((c) => c.dominio)
    expect(dominios).toEqual(["negocioreal.com.br", "form.typeform.com/to/aaa", "form.typeform.com/to/bbb", "wa.me/5511888887777#205", "wa.me/5511888887777#204"])
    expect(new Set(dominios).size).toBe(5)
    expect(await ateOFim(id)).toBe("pronto")
    // o host de um formulário não é de uma marca: ninguém ganha selo do Google por causa dele
    const d = await detalhe(id)
    expect(d.concorrentes.map((c) => c.google)).toEqual(Array(5).fill({ anunciosPagos: false, posicao: null }))
  })

  // ---- o termo (A3) --------------------------------------------------------------------------------------------------------

  it.each([
    ["33 palavras", Array.from({ length: 33 }, (_, i) => `p${i}x`).join(" ")],
    ["três frases de 11 palavras", [1, 2, 3].map((g) => Array.from({ length: 11 }, (_, i) => `f${g}p${i}`).join(" ")).join(", ")],
    ["três blocos de 66 letras (200 caracteres, que passam de 200 quando unidos por vírgula e espaço)", `${"a".repeat(66)};${"b".repeat(66)};${"c".repeat(66)}`],
  ])("A3: o termo que a Pesquisa recusaria é recusado ao criar (400), antes de pagar, e nenhum funil nasce: %s", async (_nome, termo) => {
    expect(termo.length).toBeLessThanOrEqual(200)
    const r = await criar({ termo })
    expect(r.status).toBe(400)
    expect(r.corpo.erro).toBe("Escreva a palavra de busca (até 32 palavras).")
    expect(await db.select().from(schema.funis)).toHaveLength(0)
    expect(await db.select().from(schema.tarefas)).toHaveLength(0)
    expect(chamadas()).toEqual(SEM_GASTO)
  })

  it("A3: o que cabe nas regras passa (3 palavras-chave, 32 palavras, 200 caracteres), e o termo guardado já é o que o resto do caminho usa", async () => {
    const trinta = Array.from({ length: 32 }, (_, i) => `q${i}`).join(" ")
    const ok = await criar({ termo: trinta })
    expect(ok.status).toBe(202)
    expect((await funilDe(ok.corpo.id!)).termo).toBe(trinta)
    await limparTabelas(TABELAS)
    const quase = await criar({ termo: `${"a".repeat(64)}, ${"b".repeat(64)}, ${"c".repeat(64)}` })
    expect(quase.status).toBe(202)
  })

  it("A3: o Confirmar nunca falha por causa do termo: a busca de páginas e a do cruzamento recebem a primeira palavra-chave, cortada", async () => {
    const id = await ateAPausa()
    // um funil de antes da regra, ou escrito por fora: o termo guardado é longo demais para a Pesquisa
    const primeira = Array.from({ length: 40 }, (_, i) => `palavra${i}`).join(" ")
    await db.update(schema.funis).set({ termo: `${primeira}, outra, mais uma` }).where(eq(schema.funis.id, id))
    const r = await confirmar(id, await idsDe(id, ["Clínica Alfa", "Escola Beta"]))
    expect(r.status, JSON.stringify(await r.clone().json())).toBe(202)
    // 32 palavras, e dentro dos 200 caracteres: as palavras que cabem
    const cortado = primeira.split(" ").slice(0, 32).join(" ").slice(0, 200).trim()
    expect(cortado.length).toBeLessThanOrEqual(200)
    const [busca] = await db.select().from(schema.buscasGoogle).where(eq(schema.buscasGoogle.id, (await funilDe(id)).buscaId!))
    expect(busca!.termo).toBe(cortado)
    expect(await ateOFim(id)).toBe("pronto")
    expect(mocks.iniciarBuscaGoogle.mock.calls[0]![0].termo).toContain(cortado)
    expect((await db.select().from(schema.buscasGoogle)).map((b) => b.termo)).toEqual([cortado, cortado])
  })

  // ---- coleta retomada (M1), cruzamento que falha (M2), cancelar na pausa (M4), teto (B4) -------------------------------------

  it("M1: o pedido que falhou DEPOIS de o Apify cobrar (erro ao baixar os anúncios) volta pela mesma tarefa no Continuar: nenhuma coleta nova, nenhum segundo pedido", async () => {
    mocks.baixarItens.mockRejectedValueOnce(new Error("conexão perdida ao baixar os anúncios"))
    const id = await novoFunil()
    await umPasso(id)
    const pedidoId = (await funilDe(id)).pedidoId
    const [coleta] = await tarefasDe("coletar_anuncios")
    await passada((t) => t.tipo === "coletar_anuncios")
    // o Apify rodou e cobrou (o runId está na tarefa), mas a coleta caiu ao baixar o resultado
    expect(((await tarefasDe("coletar_anuncios"))[0]!.carga as { runId?: string }).runId).toBe("run-anuncios-1")
    expect((await tarefasDe("coletar_anuncios"))[0]).toMatchObject({ status: "falhou" })
    expect((await db.select().from(schema.pedidos))[0]).toMatchObject({ status: "falhou", erro: "conexão perdida ao baixar os anúncios" })
    expect(await umPasso(id)).toBeNull()
    expect(await funilDe(id)).toMatchObject({ estado: "falhou", etapa: "colhendo", erro: "conexão perdida ao baixar os anúncios" })
    expect(chamadas().anuncios).toBe(1)

    expect((await pedir(`/funis/${id}/continuar`, { method: "POST" })).status).toBe(202)
    // o mesmo pedido, a mesma tarefa de volta à fila e o pedido de volta a `coletando`
    expect((await funilDe(id)).pedidoId).toBe(pedidoId)
    expect((await tarefasDe("coletar_anuncios"))[0]).toMatchObject({ id: coleta!.id, status: "pendente", tentativas: 0, erro: null })
    expect((await db.select().from(schema.pedidos))[0]).toMatchObject({ id: pedidoId, status: "coletando", erro: null })
    expect(await ateAguardar(id)).toBe("aguardando")
    expect(chamadas().anuncios).toBe(1)
    expect(await db.select().from(schema.pedidos)).toHaveLength(1)
    expect(await tarefasDe("coletar_anuncios")).toHaveLength(1)
    expect(await candidatosDe(id)).toHaveLength(5)
    // a coleta paga uma vez só
    expect((await db.select().from(schema.custos)).filter((c) => c.operacao.startsWith("coletar:run-anuncios"))).toHaveLength(1)
  })

  describe("M2: a busca do cruzamento que falha não derruba o funil depois de a Fase 2 paga", () => {
    const casos: [string, () => void][] = [
      [
        "o Apify devolve a execução como falha",
        () =>
          mocks.iniciarBuscaGoogle.mockImplementation(async () => {
            const id = `run-busca-${++mocks.sequencia}`
            mocks.falhas.add(id)
            return { id, status: "RUNNING", defaultDatasetId: `ds-${id}` }
          }),
      ],
      [
        "o Google não mostra nenhum resultado",
        () =>
          mocks.iniciarBuscaGoogle.mockImplementation(async () => {
            const id = `run-busca-${++mocks.sequencia}`
            mocks.conjuntos[`ds-${id}`] = [{ searchQuery: { term: "curso de hof online", page: 1 }, paidResults: [], organicResults: [] }]
            return { id, status: "RUNNING", defaultDatasetId: `ds-${id}` }
          }),
      ],
    ]
    it.each(casos)("%s: o funil chega a `pronto` com a síntese, sem os selos, e diz isso", async (_nome, falhar) => {
      falhar()
      const id = await ateAPausa()
      expect((await confirmar(id, await idsDe(id, ["Clínica Alfa", "Escola Beta", "Zap Gama"]))).status).toBe(202)
      expect(await ateOFim(id)).toBe("pronto")
      expect(await funilDe(id)).toMatchObject({ estado: "pronto", sinteseStatus: "pronta", erro: null })
      expect((await db.select().from(schema.buscasGoogle).where(eq(schema.buscasGoogle.id, (await funilDe(id)).buscaCruzamentoId!)))[0]!.status).toBe("falhou")
      expect(chamadas()).toEqual({ busca: 1, paginas: 1, anuncios: 1, descricoes: 2, sintese: 1 })
      const d = await detalhe(id)
      expect(d.concorrentes.map((c) => c.google)).toEqual([null, null, null])
      expect(d.etapas.find((e) => e.id === "cruzando")).toMatchObject({ rotulo: "Cruzamento com o Google", estado: "pulada", detalhe: "O cruzamento com o Google falhou e foi pulado." })
      expect(d.etapas.find((e) => e.id === "sintetizando")!.estado).toBe("pronta")
      // a síntese avisa, primeiro, que os selos do Google não aparecem
      expect(await db.select({ s: schema.funis.sintese }).from(schema.funis).where(eq(schema.funis.id, id))).toMatchObject([{ s: { ressalvas: ["O cruzamento com o Google falhou: os selos do Google não aparecem.", "Só 3 concorrentes"] } }])
    })

    it("com o cruzamento funcionando não há ressalva nenhuma sobre ele", async () => {
      const id = await ateAPausa()
      expect((await confirmar(id, await idsDe(id, ["Clínica Alfa", "Escola Beta", "Zap Gama"]))).status).toBe(202)
      expect(await ateOFim(id)).toBe("pronto")
      expect((await detalhe(id)).sintese!.padroes).toHaveLength(1)
      const [linha] = await db.select({ s: schema.funis.sintese }).from(schema.funis).where(eq(schema.funis.id, id))
      expect(linha!.s!.ressalvas).toEqual(["Só 3 concorrentes"])
    })
  })

  it("M4: cancelar na pausa não joga no funil o que o projeto gastou com outra coisa enquanto a pessoa decidia", async () => {
    const id = await ateAPausa()
    const antes = (await detalhe(id)).funil.gastoUsd
    expect(antes).toBeCloseTo(0.58, 3)
    await db.insert(schema.custos).values({ espacoId: ESPACO_PADRAO, provedor: "openrouter", operacao: "outra_coisa_do_projeto", usd: "5.000000" })
    // O banco carimba o custo com o relógio dele, que anda uns 20 a 30 ms à frente do computador: sem esta folga, o cancelamento
    // (carimbado pelo computador) pode cair antes do custo e o teste falha sem culpa do código.
    await new Promise((r) => setTimeout(r, 150))
    expect((await pedir(`/funis/${id}/cancelar`, { method: "POST" })).status).toBe(200)
    const fora = Number((await funilDe(id)).gastoForaUsd)
    expect(fora).toBeGreaterThanOrEqual(5)
    expect(fora).toBeLessThan(5.02)
    expect((await detalhe(id)).funil.gastoUsd).toBeCloseTo(antes, 2)
    expect((await json<{ gastoUsd: number }[]>(await pedir("/funis")))[0]!.gastoUsd).toBeCloseTo(antes, 2)
  })

  it("M4: cancelar fora da pausa não mexe no que o funil guarda como gasto de fora", async () => {
    const id = await novoFunil()
    await umPasso(id)
    expect((await pedir(`/funis/${id}/cancelar`, { method: "POST" })).status).toBe(200)
    expect(Number((await funilDe(id)).gastoForaUsd)).toBe(0)
  })

  it("B4: o gasto da Fase 1 já passou do teto do funil: o Confirmar é 409 (teto já estourado) e o funil continua em `aguardando`", async () => {
    const id = await ateAPausa()
    const funil = await funilDe(id)
    // a coleta custou muito mais que o previsto, ainda antes de o funil parar na pausa
    await db.insert(schema.custos).values({ espacoId: ESPACO_PADRAO, provedor: "apify", operacao: "coleta_mais_cara_que_o_previsto", usd: (tetoDoFunil(Number(funil.estimativaUsd)) + 0.01).toFixed(6), criadoEm: new Date(funil.criadoEm.getTime() + 1) })
    const antes = { tarefas: (await db.select().from(schema.tarefas)).length, buscas: (await db.select().from(schema.buscasGoogle)).length }
    const r = await confirmar(id, await idsDe(id, ["Clínica Alfa", "Escola Beta"]))
    expect(r.status).toBe(409)
    expect((await json<{ erro: string }>(r)).erro).toMatch(/^O gasto deste funil até a falha já passou do teto/)
    expect(await funilDe(id)).toMatchObject({ estado: "aguardando", buscaId: null })
    expect(await concorrentesDe(id)).toHaveLength(0)
    expect({ tarefas: (await db.select().from(schema.tarefas)).length, buscas: (await db.select().from(schema.buscasGoogle)).length }).toEqual(antes)
    // o gasto de outra atividade DEPOIS de o funil parar não conta: sem o gasto da Fase 1 acima, a confirmação passa
    await db.delete(schema.custos).where(eq(schema.custos.operacao, "coleta_mais_cara_que_o_previsto"))
    await db.insert(schema.custos).values({ espacoId: ESPACO_PADRAO, provedor: "openrouter", operacao: "outra_coisa_do_projeto", usd: "9.000000" })
    expect((await confirmar(id, await idsDe(id, ["Clínica Alfa", "Escola Beta"]))).status).toBe(202)
  })

  // ---- a Fase 2 antes de confirmar (B1) ------------------------------------------------------------------------------------

  describe("GET /funis/:id/fase2: o custo e o limite do dia da escolha, antes de confirmar", () => {
    const fase2 = (id: string, ids: string | string[], headers: Record<string, string> = {}) => pedir(`/funis/${id}/fase2?candidatos=${Array.isArray(ids) ? ids.join(",") : ids}`, { headers })
    type Resposta = { fase2Usd: number; hojeUsd: number; orcamentoUsdDia: number; passaLimite: boolean }

    it("devolve a conta do Confirmar: só quem tem página custa varredura e leitura, e o resto da Fase 2 vem junto", async () => {
      const id = await ateAPausa()
      const funil = await funilDe(id)
      const [alfa, zap, beta] = await idsDe(id, ["Clínica Alfa", "Zap Gama", "Escola Beta"])
      const r = await fase2(id, [alfa!, zap!, beta!])
      expect(r.status).toBe(200)
      const corpo = await json<Resposta>(r)
      // duas páginas (a Alfa e a Beta), um WhatsApp sem página, a busca do cruzamento e a comparação de 3 funis
      expect(corpo.fase2Usd).toBeCloseTo(estimarFase2(funil.opcoes, 3, 2), 4)
      expect(corpo.fase2Usd).toBeCloseTo(0.05 + 0.0103 + 0.0385 + 0.06, 3)
      expect(corpo.orcamentoUsdDia).toBe(1000)
      expect(corpo.hojeUsd).toBeCloseTo(0.58, 1)
      expect(corpo.passaLimite).toBe(false)
      expect(Object.keys(corpo).sort()).toEqual(["fase2Usd", "hojeUsd", "orcamentoUsdDia", "passaLimite"])
      // só o WhatsApp: nada de varredura nem de leitura
      const soZap = await json<Resposta>(await fase2(id, zap!))
      expect(soZap.fase2Usd).toBeCloseTo(0.0385 + 0.06, 4)
      // o que a rota diz é o que o Confirmar usa: nada foi escrito, e a pausa continua
      expect(await funilDe(id)).toMatchObject({ estado: "aguardando", buscaId: null })
      expect(await concorrentesDe(id)).toHaveLength(0)
      expect((await db.select().from(schema.tarefas).where(eq(schema.tarefas.tipo, "funil_avancar"))).map((t) => t.status)).toEqual(["concluida"])
    })

    it("`passaLimite` segue a mesma regra do Confirmar: verdadeiro quando a Fase 2 passa do limite do dia, e então o Confirmar é 409", async () => {
      const id = await ateAPausa()
      const ids = await idsDe(id, ["Clínica Alfa", "Zap Gama", "Escola Beta"])
      const { fase2Usd, hojeUsd } = await json<Resposta>(await fase2(id, ids))
      // o limite é guardado em centavos: sobra um pouco menos do que a Fase 2 custa
      const abaixo = Math.floor((hojeUsd + fase2Usd) * 100) / 100
      expect(abaixo).toBeLessThan(hojeUsd + fase2Usd)
      await ajustes.definirOrcamentoUsdDia(abaixo)
      const passa = await json<Resposta>(await fase2(id, ids))
      expect(passa.passaLimite).toBe(true)
      expect(passa.orcamentoUsdDia).toBeCloseTo(abaixo, 4)
      expect((await confirmar(id, ids)).status).toBe(409)
      // sobra um pouco mais: cabe, e o Confirmar passa
      await ajustes.definirOrcamentoUsdDia(abaixo + 0.01)
      expect((await json<Resposta>(await fase2(id, ids))).passaLimite).toBe(false)
      expect((await confirmar(id, ids)).status).toBe(202)
    })

    it("o mesmo funil, as mesmas recusas do Confirmar: 404, 409 fora da pausa e 400 para a escolha inválida", async () => {
      expect((await fase2("99999999-9999-4999-8999-999999999999", "99999999-9999-4999-8999-999999999998")).status).toBe(404)
      const id = await novoFunil()
      const fora = await fase2(id, "99999999-9999-4999-8999-999999999998")
      expect(fora.status).toBe(409)
      expect((await json<{ erro: string }>(fora)).erro).toBe("Só dá para confirmar os concorrentes de um funil que está esperando a sua escolha.")
      expect(await ateAguardar(id)).toBe("aguardando")
      const meus = await idsDe(id, ["Clínica Alfa", "Zap Gama", "Escola Beta", "Loja Delta"])
      const casos: [string, string][] = [
        ["sem a lista", ""],
        ["id que não é uuid", "isso-nao-e-um-id"],
        ["id que não existe", "99999999-9999-4999-8999-999999999999"],
        ["um bom e um que não existe", `${meus[0]},99999999-9999-4999-8999-999999999999`],
        ["mais do que o funil permite (3)", meus.join(",")],
      ]
      for (const [nome, ids] of casos) {
        const r = await pedir(`/funis/${id}/fase2${ids ? `?candidatos=${ids}` : ""}`)
        expect(r.status, nome).toBe(400)
        expect((await json<{ erro: string }>(r)).erro, nome).toMatch(/Escolha de 1 a 3 anunciantes da lista\./)
      }
      // sem o parâmetro e com a lista vazia também
      expect((await pedir(`/funis/${id}/fase2?candidatos=`)).status).toBe(400)
      // um id repetido conta uma vez, e a lista pode vir em mais de um parâmetro
      expect((await pedir(`/funis/${id}/fase2?candidatos=${meus[0]},${meus[0]}&candidatos=${meus[1]}`)).status).toBe(200)
    })

    it("a escolha é do funil: candidato de outro funil é 400, e funil de outro projeto é 404 (sem revelar nada)", async () => {
      const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"
      await db.execute(sql`insert into espacos (id, nome) values (${B}, 'Projeto B') on conflict do nothing`)
      try {
        const primeiro = await ateAPausa()
        const doPrimeiro = await idsDe(primeiro, ["Clínica Alfa"])
        expect((await pedir(`/funis/${primeiro}/cancelar`, { method: "POST" })).status).toBe(200)
        const id = await ateAPausa()
        expect((await fase2(id, doPrimeiro)).status).toBe(400)
        const meus = await idsDe(id, ["Clínica Alfa"])
        expect((await fase2(id, meus)).status).toBe(200)
        // o B nunca vê a pausa do A: nem com um id bom
        const doB = await fase2(id, meus, { "X-Projeto": B })
        expect(doB.status).toBe(404)
        expect(JSON.stringify(await doB.json())).not.toMatch(/fase2Usd|Clínica/)
        expect((await fase2(id, "", { "X-Projeto": B })).status).toBe(404)
      } finally {
        await limparTabelas(TABELAS)
        await db.execute(sql`delete from espacos where id = ${B}`)
      }
    })
  })

  // ---- as rotas do modo ----------------------------------------------------------------------------------------------------

  describe("rotas", () => {
    it("a API assume `google` quando o modo falta: o funil de sempre, sem os campos novos, e a lista e o detalhe dizem o modo", async () => {
      const r = await pedir("/funis", { method: "POST", body: JSON.stringify({ termo: "curso de hof online" }) })
      expect(r.status).toBe(202)
      const { id } = await json<{ id: string }>(r)
      const funil = await funilDe(id)
      expect(funil.opcoes).toEqual({ modo: "google", concorrentes: 5, anuncios: true, anunciosPorConcorrente: 10, lerPaginas: true, sintese: true })
      expect(Number(funil.estimativaUsd)).toBeCloseTo(0.7543, 3)
      expect((await json<{ modo: string }[]>(await pedir("/funis")))[0]!.modo).toBe("google")
      const d = await detalhe(id)
      expect(d.funil.modo).toBe("google")
      expect(d.candidatos).toEqual([])
      expect(d.descartados).toBe(0)
      expect(d.etapas.map((e) => e.id)).toEqual(["buscando", "varrendo", "lendo", "anuncios", "sintetizando"])
      // sem Fase 1 nem pausa: o funil do Google começa na busca
      expect(await ateAguardar(id)).not.toBe("aguardando")
    })

    it("no modo anuncios guarda as opções, aceita de 1 a 3 palavras separadas por vírgula e ignora os anúncios por concorrente", async () => {
      const r = await criar({ termo: "  harmonização facial,  curso de harmonização , hof, quarta palavra ", concorrentes: 8, anuncios: false, anunciosPorConcorrente: 30, anunciosNaBusca: 200, cruzarComGoogle: false })
      expect(r.status).toBe(202)
      const funil = await funilDe(r.corpo.id!)
      expect(funil.termo).toBe("harmonização facial, curso de harmonização, hof")
      expect(funil.opcoes).toMatchObject({ modo: "anuncios", concorrentes: 8, anunciosNaBusca: 200, cruzarComGoogle: false })
      // US$ 1,16 de anúncios, a varredura (US$ 0,064), a leitura e a comparação (sem o cruzamento)
      expect(Number(funil.estimativaUsd)).toBeCloseTo(1.16 + 0.064 + 0.0412 + 0.06, 3)
      expect((await json<{ modo: string; termo: string }[]>(await pedir("/funis")))[0]).toMatchObject({ modo: "anuncios", termo: "harmonização facial, curso de harmonização, hof" })
      const tarefas = await db.select().from(schema.tarefas)
      expect(tarefas).toHaveLength(1)
      expect(tarefas[0]).toMatchObject({ tipo: "funil_avancar", carga: { funilId: r.corpo.id } })
      expect(await db.select().from(schema.pedidos)).toHaveLength(0)
    })

    it.each([
      ["modo que não existe", { modo: "tudo" }],
      ["número de anúncios que não é 50, 100 nem 200", { anunciosNaBusca: 75 }],
      ["número de anúncios em texto", { anunciosNaBusca: "100" }],
      ["cruzar que não é verdadeiro ou falso", { cruzarComGoogle: "sim" }],
      ["palavra curta demais", { termo: "a" }],
      ["concorrentes demais", { concorrentes: 21 }],
    ])("corpo inválido: %s", async (_nome, extra) => {
      const r = await criar(extra)
      expect(r.status).toBe(400)
      expect(r.corpo.erro).toMatch(/Escreva a palavra/)
      expect(await db.select().from(schema.funis)).toHaveLength(0)
    })

    it("palavras que não sobram depois de limpar (cada uma com menos de 2 letras) são recusadas com 400", async () => {
      const r = await criar({ termo: "a, b, c" })
      expect(r.status).toBe(400)
      expect(r.corpo.erro).toBe("Escreva ao menos uma palavra de busca.")
      expect(await db.select().from(schema.funis)).toHaveLength(0)
    })

    it("falta de chave: sem o Apify o funil nem começa (409), e sem o OpenRouter só quando a leitura ou a comparação estão ligadas", async () => {
      await segredos.removerSegredo("openrouter")
      expect((await criar()).status).toBe(409)
      const sem = await criar({ lerPaginas: false, sintese: false })
      expect(sem.status).toBe(202)
      await limparTabelas(TABELAS)
      await segredos.removerSegredo("apify")
      const r = await criar({ lerPaginas: false, sintese: false })
      expect(r.status).toBe(409)
      expect(r.corpo.erro).toBe("Falta a chave do Apify. Cole em Configurações.")
    })

    it("B7: no modo google o `anunciosNaBusca` é ignorado, qualquer que seja o valor; no modo anuncios, só 50, 100 ou 200", async () => {
      for (const valor of [75, 0, -3, 1000, "100", "abc", null]) {
        const r = await criar({ modo: "google", anunciosNaBusca: valor })
        expect(r.status, JSON.stringify(valor)).toBe(202)
        const funil = await funilDe(r.corpo.id!)
        expect(funil.opcoes).toEqual({ modo: "google", concorrentes: 3, anuncios: true, anunciosPorConcorrente: 10, lerPaginas: true, sintese: true })
        await limparTabelas(TABELAS)
      }
      expect((await criar({ modo: "anuncios", anunciosNaBusca: 75 })).status).toBe(400)
      expect((await criar({ modo: "anuncios", anunciosNaBusca: null })).status).toBe(400)
      // a estimativa também: no google a quantidade de anúncios não conta, e no anuncios só valem as três opções
      expect((await pedir("/funis/estimativa?modo=google&anunciosNaBusca=75")).status).toBe(200)
      expect((await pedir("/funis/estimativa?modo=anuncios&anunciosNaBusca=75")).status).toBe(400)
      expect((await pedir("/funis/estimativa?modo=anuncios&anunciosNaBusca=50")).status).toBe(200)
    })

    it("a estimativa traz as duas fases: a busca de anúncios é a Fase 1, e o resto, a Fase 2; no modo google as duas são nulas e as etapas não têm fase", async () => {
      const e = await json<{ modo: string; totalUsd: number; fase1Usd: number; fase2Usd: number; etapas: { id: string; fase?: number; usd: number }[]; avisos: string[] }>(await pedir("/funis/estimativa?modo=anuncios"))
      expect(e.modo).toBe("anuncios")
      expect(e.fase1Usd).toBeCloseTo(0.58, 4)
      expect(e.fase2Usd).toBeCloseTo(0.1743, 3)
      expect(e.totalUsd).toBeCloseTo(0.7543, 3)
      expect(e.etapas.map((x) => [x.id, x.fase])).toEqual([["colhendo", 1], ["varrendo", 2], ["lendo", 2], ["cruzando", 2], ["sintetizando", 2]])

      const grande = await json<{ fase1Usd: number; totalUsd: number }>(await pedir("/funis/estimativa?modo=anuncios&anunciosNaBusca=200&cruzarComGoogle=false&lerPaginas=false"))
      expect(grande.fase1Usd).toBeCloseTo(1.16, 4)
      expect(grande.totalUsd).toBeCloseTo(1.16 + 0.05 + 0.06, 3)

      const google = await json<{ modo: string; fase1Usd: number | null; fase2Usd: number | null; etapas: { id: string; fase?: number }[] }>(await pedir("/funis/estimativa"))
      expect(google).toMatchObject({ modo: "google", fase1Usd: null, fase2Usd: null })
      expect(google.etapas.every((x) => !("fase" in x))).toBe(true)
      expect((await pedir("/funis/estimativa?modo=anuncios&anunciosNaBusca=75")).status).toBe(400)
    })
  })
})
