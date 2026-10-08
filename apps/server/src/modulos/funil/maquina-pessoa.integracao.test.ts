/**
 * O modo `pessoa` do funil de ponta a ponta: API e banco de verdade, com o Apify (anúncios e páginas), o
 * Jev e o OpenRouter de mentira (nenhum teste gasta um centavo). O funil parte da página de uma pessoa ou empresa na Biblioteca de
 * Anúncios, agrupa os anúncios ativos dela pelo destino (cada destino é uma oferta), PARA em `aguardando` para a pessoa escolher quais
 * ofertas entram, e só depois da confirmação abre e lê as páginas e escreve o resumo executivo.
 * A reivindicação de cada passo pago, o Continuar, o cancelar e a pausa são os do modo `anuncios` (maquina-anuncios.integracao.test.ts),
 * já provados lá: aqui só se prova o que o modo `pessoa` tem de novo.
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
  iniciarTransparencia: vi.fn(),
  chamarJev: vi.fn(),
  gerarJson: vi.fn(),
  gerarSintese: vi.fn(),
  conjuntos: {} as Record<string, unknown[]>,
  usos: {} as Record<string, number>,
  falhas: new Set<string>(),
  /** Os anúncios que a Meta "devolve" para a página. */
  anunciosDaPagina: [] as unknown[],
  /** Os anúncios que o Transparency Center do Google "devolve" (nunca vem texto do anúncio: só quem anuncia, o formato e as datas). */
  anunciosDoGoogle: [] as unknown[],
  /** Quando ligado, a execução do Google termina como FAILED no Apify. */
  googleFalha: false,
  /** Quando preenchido, esperar a execução do Apify dá este erro (a Apify fora do ar): a tarefa já guardou o `runId`. */
  esperaErro: null as Error | null,
  sequencia: 0,
}))
vi.mock("../../providers/apify", () => ({ esperarColeta: mocks.esperarColeta, baixarItens: mocks.baixarItens, chamar: vi.fn() }))
vi.mock("../pesquisa/providers/apify-google", () => ({ iniciarBuscaGoogle: mocks.iniciarBuscaGoogle, iniciarLeituraDePaginas: mocks.iniciarLeituraDePaginas }))
vi.mock("../pesquisa/providers/apify-anuncios", () => ({ iniciarColetaAnuncios: mocks.iniciarColetaAnuncios }))
vi.mock("./providers/apify-transparencia", () => ({ iniciarTransparencia: mocks.iniciarTransparencia }))
vi.mock("../../providers/jev", async (original) => ({ ...(await original<typeof import("../../providers/jev")>()), chamarJev: mocks.chamarJev }))
vi.mock("../../providers/openrouter", async (original) => ({ ...(await original<typeof import("../../providers/openrouter")>()), gerarJson: mocks.gerarJson, gerarSintese: mocks.gerarSintese }))

// ---- o que o Apify, o Jev e o modelo "devolvem" -----------------------------------------------------------------------------

const PAGINA = "738424242687707"
const NOME = "Pedro Sobral - CST"
const BIBLIOTECA = `https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=ALL&view_all_page_id=${PAGINA}&search_type=page&media_type=all`

const DIA = 86_400_000
const segundosHa = (dias: number) => Math.floor((Date.now() - dias * DIA) / 1000)
let numero = 0
interface Extra {
  formato?: "IMAGE" | "VIDEO" | "CAROUSEL"
  ativo?: boolean
  titulo?: string
  texto?: string
  pagina?: string
}
/** Um anúncio no formato do Facebook Ads Library Scraper, no ar há `dias` dias. Cada um é um criativo (tem o próprio collationId). */
function anuncio(destino: string, dias: number, { formato = "IMAGE", ativo = true, titulo = "Live gratuita", texto = "Entre na live e aprenda a vender.", pagina = PAGINA }: Extra = {}) {
  const id = `82${String(++numero).padStart(12, "0")}`
  return {
    adArchiveID: id,
    pageID: pagina,
    pageName: NOME,
    isActive: ativo,
    startDate: segundosHa(dias),
    collationCount: 1,
    collationId: `G${id}`,
    snapshot: {
      caption: new URL(destino).hostname,
      displayFormat: formato,
      title: titulo,
      body: { text: texto },
      linkUrl: destino,
      ctaText: "Cadastre-se",
      pageProfileUri: `https://www.facebook.com/${pagina}`,
      images: formato === "IMAGE" ? [{ originalImageUrl: `https://scontent.xx.fbcdn.net/${id}.jpg` }] : [],
      videos: formato === "VIDEO" ? [{ videoHdUrl: `https://video.xx.fbcdn.net/${id}.mp4`, videoPreviewImageUrl: `https://scontent.xx.fbcdn.net/${id}.jpg` }] : [],
      cards: formato === "CAROUSEL" ? [{ originalImageUrl: `https://scontent.xx.fbcdn.net/${id}-1.jpg` }, { originalImageUrl: `https://scontent.xx.fbcdn.net/${id}-2.jpg` }] : [],
    },
  }
}
const criativos = (n: number, dias: number, destino: string, extra: Extra = {}) => Array.from({ length: n }, () => anuncio(destino, dias, extra))

/**
 * As ofertas da página, como o ranking as vê (criativo-dias, com teto de 365 por criativo):
 * A (cadastro da live, com e sem `www`, barra e rastreio: a mesma oferta) 6x200 + 2x100 = 1400; B (a mentoria, no mesmo host da A, outro
 * caminho) 4x150 = 600; C (WhatsApp direto) 5x100 = 500; D (checkout direto) 3x100 = 300; E (uma escola, outro domínio) 2x60 = 120.
 * Os que levam a um link encurtado ou ao Instagram são descartados (5 criativos), e o que só tem anúncio parado nem entra na conta.
 */
const anunciosBons = () => [
  ...criativos(6, 200, "https://go.pedrosobral.com.br/lives-semanais/cadastro?utm_source=fb&fbclid=abc"),
  ...criativos(2, 100, "https://www.go.pedrosobral.com.br/lives-semanais/cadastro/?utm_source=ig"),
  ...criativos(4, 150, "https://go.pedrosobral.com.br/mentoria", { formato: "VIDEO", titulo: "Mentoria de tráfego", texto: "Vagas abertas para a turma de outubro." }),
  ...criativos(5, 100, "https://wa.me/5511999998888?text=oi"),
  ...criativos(3, 100, "https://pay.hotmart.com/ABC123?off=1"),
  ...criativos(2, 60, "https://escolabeta.com.br/matricula?utm_campaign=x"),
  ...criativos(3, 100, "https://abre.ai/oferta"),
  ...criativos(2, 300, "https://www.instagram.com/pedrosobral"),
  ...criativos(2, 400, "https://parado.com.br/", { ativo: false }),
]

const FILLER = "Texto da página de venda, com a promessa, o método, as provas e a oferta. ".repeat(6)
const PAGINAS: Record<string, Record<string, unknown>> = {
  "https://go.pedrosobral.com.br/lives-semanais/cadastro": { url: "https://go.pedrosobral.com.br/lives-semanais/cadastro", markdown: `# Lives semanais\n${FILLER}\nNome, e-mail e WhatsApp. Quero entrar na live. Instagram https://www.instagram.com/pedrosobral/` },
  "https://go.pedrosobral.com.br/mentoria": { url: "https://go.pedrosobral.com.br/mentoria", markdown: `# Mentoria\n${FILLER}\nComprar https://pay.kiwify.com.br/xyz789 WhatsApp https://wa.me/5511977776666` },
  "https://escolabeta.com.br/matricula": { url: "https://escolabeta.com.br/matricula", markdown: `# Escola Beta\n${FILLER}\nMatricule-se https://pay.kiwify.com.br/abc123` },
}

const DESCRICAO = {
  idioma: "pt",
  resumo: "Curso de tráfego online",
  promessaPrincipal: "Aprenda tráfego em 6 meses",
  publico: "Donos de negócio",
  oferta: { descricao: "Mentoria completa", preco: "12x de R$ 97", condicoes: ["7 dias de garantia"], garantia: "7 dias" },
  provasSociais: [{ tipo: "depoimento", texto: "Dobrei o faturamento" }],
  objecoesTratadas: [{ objecao: "Não tenho tempo", como: "Aulas curtas" }],
  estrutura: ["promessa", "método", "preço"],
  chamadas: [{ texto: "Quero entrar", destino: "formulario" }],
  urgencia: "",
  tomDeVoz: "direto",
  incerto: [],
  formulario: { campos: ["Nome", "E-mail", "WhatsApp"], botao: "Quero entrar na live" },
}

const TIPO_POR_DOMINIO: Record<string, string> = { "pedrosobral.com.br": "venda_direta" }

const SINTESE_BOA = {
  resumo: {
    lead: { quem: "Donos de negócio que querem vender todo dia", nivel: "intermediário", consciencia: "sabe do problema e procura a solução", dor: "vender pouco", confianca: "alta", ofertas: [1, 2] },
    argumentos: [
      { titulo: "Aprender a vender todo dia", descricao: "A live e a mentoria prometem venda diária.", paginas: [1, 2], confianca: "alta" },
      { titulo: "Inventado", descricao: "Cita uma oferta que não existe.", paginas: [9], confianca: "alta" },
    ],
    objecoes: [{ titulo: "Falta de tempo", descricao: "As aulas são curtas.", paginas: [1], confianca: "alta" }],
    estruturasDeAnuncio: [{ titulo: "Vídeo curto chamando para a live", descricao: "O gancho é a live gratuita.", paginas: [1, 2, 3], confianca: "alta" }],
    estruturasDePagina: [{ titulo: "Promessa, prova e formulário", descricao: "A página de entrada pede nome, e-mail e WhatsApp.", paginas: [1], confianca: "alta" }],
    caminho: [{ titulo: "Anúncio, página, formulário", descricao: "O anúncio leva à página da live, que pede o cadastro.", paginas: [1, 2], confianca: "alta" }],
  },
  padroes: [{ titulo: "Quem sustenta há meses chama para uma live", descricao: "Os criativos mais antigos são da live.", paginas: [1, 2], confianca: "alta" }],
  diferenciais: [{ titulo: "Ninguém mostra o preço no anúncio", descricao: "Em 0 das 5 ofertas.", paginas: [], confianca: "alta" }],
  ressalvas: ["Só 5 ofertas"],
}
const respostaDaSintese = (corpo: unknown, usd = 0.045) => ({ texto: JSON.stringify(corpo), modelo: "anthropic/claude-sonnet-5.5", tokensEntrada: 9000, tokensSaida: 1800, usd })

const MSG_SEM_ANUNCIOS = "Essa página não tem anúncios ativos agora"
const MSG_SEM_CANDIDATOS = "Os anúncios dessa página levam só a redes sociais, links encurtados ou lojas de aplicativo, e o funil não os segue."

const NOMES = {
  A: "go.pedrosobral.com.br/lives-semanais/cadastro",
  B: "go.pedrosobral.com.br/mentoria",
  C: "wa.me/5511999998888",
  D: "pay.hotmart.com/abc123",
  E: "escolabeta.com.br/matricula",
}

describe.skipIf(!bancoLigado)("Funil por pessoa: a máquina de estados, de ponta a ponta", () => {
  let pedir: Awaited<ReturnType<typeof iniciarApp>>["pedir"]
  let db: Awaited<ReturnType<typeof iniciarApp>>["db"]
  let app: Awaited<ReturnType<typeof iniciarApp>>
  let schema: typeof import("../../db/schema") & typeof import("../pesquisa/schema") & typeof import("./schema")
  let segredos: typeof import("../../segredos")
  let ajustes: typeof import("../../ajustes")
  let eq: typeof import("drizzle-orm").eq
  let asc: typeof import("drizzle-orm").asc
  let sql: typeof import("drizzle-orm").sql
  let inArray: typeof import("drizzle-orm").inArray
  let ErroTemporario: typeof import("../../queue").ErroTemporario
  let ESPACO_PADRAO: string

  const json = async <T = Record<string, unknown>>(r: Response) => (await r.json()) as T
  const CORPO = { modo: "pessoa", termo: NOME, pais: "br", anunciante: { id: PAGINA, nome: NOME }, concorrentes: 5, estudarAnuncios: false, lerPaginas: true, sintese: true, anunciosNaBusca: 50, cruzarComGoogle: false }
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
  const custosDe = async (prefixo: string) => (await db.select().from(schema.custos)).filter((c) => c.operacao.startsWith(prefixo))

  interface Metricas {
    criativosAtivos: number
    criativoDias: number
    sustentados90: number
    maisAntigoDias: number | null
    copias: number
    distribuicao: Record<string, number>
    formatos: { video: number; imagem: number; carrossel: number }
    amostra?: { id: string; url: string; formato: string; diasNoAr: number | null; titulo: string; texto: string; cta: string }[]
  }
  type Entrada = { tipo: "pagina"; url: string; dominio: string } | { tipo: "whatsapp"; url: string } | { tipo: "checkout"; url: string; plataforma: string | null }
  const detalhe = async (id: string, headers: Record<string, string> = {}) =>
    json<{
      funil: { id: string; modo: string; opcoes: Record<string, unknown>; estado: string; etapa: string | null; erro: string | null; buscaId: string | null; estimativaUsd: number; gastoUsd: number; sinteseStatus: string }
      etapas: { id: string; rotulo: string; estado: string; detalhe: string }[]
      concorrentes: {
        id: string
        indice: number
        dominio: string
        posicao: number
        pagina: { url: string; statusLeitura: string; aberta: boolean; leitura: { promessa: string; formulario?: { campos: string[]; botao: string } } | null } | null
        destinos: { checkout: { plataforma: string; url: string }[]; whatsapp: string[]; redes: { rede: string; url: string }[] }
        anuncios: { total: number; ativos: number; formatos: { video: number; imagem: number; carrossel: number } } | null
        caminho: string[]
        anunciante: { anuncianteId: string; nome: string; pageUrl: string | null; metricas: Metricas; entrada: Entrada } | null
        google: { anunciosPagos: boolean; posicao: number | null } | null
      }[]
      candidatos: { id: string; posicao: number; anuncianteId: string; nome: string; pageUrl: string | null; escolhido: boolean; metricas: Metricas; entrada: Entrada }[]
      descartados: number
      sintese: {
        padroes: { titulo: string; paginas: number[]; confianca: string }[]
        ressalvas: string[]
        concorrentes: { indice: number; dominio: string; nome?: string }[]
        resumo?: { lead: { quem: string; confianca: string; ofertas: number[] }; argumentos: { titulo: string; paginas: number[]; confianca: string }[]; objecoes: unknown[]; estruturasDeAnuncio: unknown[]; estruturasDePagina: unknown[]; caminho: unknown[] }
      } | null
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
  async function ate(id: string, estados: string[], passadas = 40, filtro: (t: Tarefa) => boolean = () => true) {
    for (let i = 0; i < passadas; i++) {
      const estado = (await funilDe(id)).estado
      if (estados.includes(estado)) return estado
      if ((await passada(filtro)) === 0) return estado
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
  /**
   * O relógio do banco anda uns 20 a 30 ms à frente do computador, e o gasto do funil na pausa é medido até a hora (do computador) em que
   * ele parou: o custo da Fase 1, carimbado pelo banco, às vezes cai depois dela, e o gasto sai zero. Os testes que conferem o gasto na
   * pausa empurram essa hora um pouco para frente (pelo relógio do banco), o que deixa a conta estável sem mudar o que ela prova.
   */
  const fixarAPausa = (id: string) => db.execute(sql`update funis set atualizado_em = clock_timestamp() + interval '60 milliseconds' where id = ${id}`)
  /** Os ids dos candidatos de um funil, na ordem pedida, pelo destino de cada um (A a E). */
  const idsDe = async (id: string, ofertas: (keyof typeof NOMES)[]) => {
    const todos = await candidatosDe(id)
    return ofertas.map((o) => todos.find((c) => c.nome === NOMES[o])!.id)
  }
  const TODAS = ["A", "B", "C", "D", "E"] as (keyof typeof NOMES)[]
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
    ;({ eq, asc, sql, inArray } = await import("drizzle-orm"))
    ErroTemporario = (await import("../../queue")).ErroTemporario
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
    mocks.googleFalha = false
    mocks.anunciosDoGoogle = []
    mocks.anunciosDaPagina = anunciosBons()
    mocks.iniciarBuscaGoogle.mockReset().mockImplementation(async () => {
      const id = `run-busca-${++mocks.sequencia}`
      mocks.conjuntos[`ds-${id}`] = []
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
      mocks.conjuntos[`ds-${id}`] = mocks.anunciosDaPagina
      mocks.usos[id] = 0.29
      return { id, status: "RUNNING", defaultDatasetId: `ds-${id}` }
    })
    mocks.iniciarTransparencia.mockReset().mockImplementation(async () => {
      const id = `run-google-${++mocks.sequencia}`
      mocks.conjuntos[`ds-${id}`] = mocks.anunciosDoGoogle
      mocks.usos[id] = 0.034
      if (mocks.googleFalha) mocks.falhas.add(id)
      return { id, status: "RUNNING", defaultDatasetId: `ds-${id}` }
    })
    mocks.esperarColeta.mockReset().mockImplementation(async (id: string) => {
      if (mocks.esperaErro) throw mocks.esperaErro
      return { id, status: mocks.falhas.has(id) ? "FAILED" : "SUCCEEDED", defaultDatasetId: `ds-${id}`, usageTotalUsd: mocks.usos[id] ?? 0.01 }
    })
    mocks.baixarItens.mockReset().mockImplementation(async (dataset: string) => mocks.conjuntos[dataset] ?? [])
    mocks.chamarJev.mockReset().mockImplementation(async (estado: Record<string, unknown>, perguntas: Record<string, { type: string }>) => {
      if ("tipo" in perguntas) return { answers: { tipo: { type: "choice", choice: TIPO_POR_DOMINIO[String(estado.dominio)] ?? "institucional", confidence: 0.9 } }, usage: { input_tokens: 120 }, model: "jev-teste" }
      const answers = Object.fromEntries(Object.entries(perguntas).map(([k, p]) => [k, p.type === "noul" ? { type: "noul", noul: false, confidence: 0.9 } : { type: "choice", choice: k === "chamada" ? "formulario" : "pagina_longa", confidence: 0.9 }]))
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

  it("do clique ao mapa: a Fase 1 puxa a página, a pausa mostra as ofertas, a confirmação abre as páginas e o resumo sai, cada passo pago uma vez só", async () => {
    const id = await novoFunil()
    expect(await funilDe(id)).toMatchObject({
      estado: "criado",
      etapa: null,
      termo: NOME,
      pedidoId: null,
      buscaId: null,
      buscaCruzamentoId: null,
      opcoes: { modo: "pessoa", concorrentes: 5, anunciosNaBusca: 50, anunciante: { id: PAGINA, nome: NOME } },
    })
    // a estimativa de teto do funil inteiro, com 5 ofertas: US$ 0,29 de anúncios, varredura, leitura e o resumo
    expect(Number((await funilDe(id)).estimativaUsd)).toBeCloseTo(0.4458, 3)
    expect(chamadas()).toEqual(SEM_GASTO)

    // Fase 1: um pedido de anúncios POR PÁGINA, com o endereço exato da Biblioteca, sem a leitura de cada anúncio
    expect(await ateAguardar(id)).toBe("aguardando")
    const pausado = await funilDe(id)
    expect(pausado).toMatchObject({ estado: "aguardando", etapa: "aguardando", erro: null, buscaId: null, buscaCruzamentoId: null })
    expect(chamadas()).toEqual({ ...SEM_GASTO, anuncios: 1 })
    expect(mocks.iniciarColetaAnuncios.mock.calls[0]![0]).toMatchObject({ urls: [BIBLIOTECA], limitePorUrl: 50 })
    const [pedido] = await db.select().from(schema.pedidos)
    expect(pedido).toMatchObject({ id: pausado.pedidoId, tipo: "pagina", termo: PAGINA, limite: 50, pais: "br", semLeitura: true, incluirVideos: true, apenasAtivos: true, status: "coletado" })
    for (const tipo of ["baixar_midia", "ler_publicacao", "buscar_google", "varrer_paginas_google"]) expect(await tarefasDe(tipo), tipo).toHaveLength(0)
    // a tarefa do funil terminou: ele não fica esperando em loop
    expect((await tarefasDe("funil_avancar")).map((t) => t.status)).toEqual(["concluida"])

    // as ofertas: A (as três grafias do mesmo cadastro juntas), B (mesmo host, outro caminho), C, D e E; os dois descartados não entram
    const candidatos = await candidatosDe(id)
    expect(candidatos.map((c) => [c.posicao, c.nome, c.anuncianteId, c.escolhido, c.outrosAnunciantes])).toEqual(TODAS.map((o, i) => [i + 1, NOMES[o], PAGINA, true, []]))
    expect(candidatos.map((c) => c.metricas.criativoDias)).toEqual([1400, 600, 500, 300, 120])
    expect(candidatos.every((c) => c.pageUrl === BIBLIOTECA)).toBe(true)
    expect(candidatos[0]!.metricas).toMatchObject({ criativosAtivos: 8, sustentados90: 8, maisAntigoDias: 200, copias: 0, distribuicao: { ate30: 0, de31a90: 0, de91a180: 2, de181a365: 6, acima365: 0 }, formatos: { video: 0, imagem: 8, carrossel: 0 } })
    expect(candidatos[0]!.entrada).toEqual({ tipo: "pagina", url: "https://go.pedrosobral.com.br/lives-semanais/cadastro", dominio: "go.pedrosobral.com.br" })
    expect(candidatos[2]!.entrada).toEqual({ tipo: "whatsapp", url: "https://wa.me/5511999998888?text=oi" })
    expect(candidatos[3]!.entrada).toEqual({ tipo: "checkout", url: "https://pay.hotmart.com/ABC123?off=1", plataforma: "Hotmart" })
    // a amostra de cada oferta: os anúncios mais antigos primeiro, com o link do anúncio na Biblioteca
    const amostraA = candidatos[0]!.metricas.amostra!
    expect(amostraA.map((a) => a.diasNoAr)).toEqual([200, 200, 200, 200, 200, 200, 100, 100])
    expect(amostraA[0]).toMatchObject({ formato: "imagem", titulo: "Live gratuita", texto: "Entre na live e aprenda a vender.", cta: "Cadastre-se" })
    expect(amostraA[0]!.url).toBe(`https://www.facebook.com/ads/library/?id=${amostraA[0]!.id}`)
    expect(candidatos[1]!.metricas.amostra![0]).toMatchObject({ formato: "video", titulo: "Mentoria de tráfego", texto: "Vagas abertas para a turma de outubro." })

    // a pausa na API: as ofertas marcadas, os descartados (5 criativos: 3 de link encurtado e 2 do Instagram) e nenhum concorrente ainda.
    // São 29 anúncios guardados: os 27 ativos e os 2 parados que a Meta devolveu mesmo assim (só os ativos entram no ranking).
    await fixarAPausa(id)
    const d1 = await detalhe(id)
    expect(d1.funil).toMatchObject({ modo: "pessoa", estado: "aguardando", etapa: "aguardando", opcoes: { anunciante: { id: PAGINA, nome: NOME } } })
    expect(d1.etapas.map((e) => [e.id, e.estado])).toEqual([["colhendo", "pronta"], ["aguardando", "andando"], ["varrendo", "pendente"], ["lendo", "pendente"], ["cruzando", "pulada"], ["sintetizando", "pendente"]])
    expect(d1.etapas.map((e) => e.rotulo)).toEqual(["Anúncios ativos da página", "Escolha das ofertas", "Abertura das páginas", "Leitura das páginas", "Anúncios do Google", "Resumo executivo"])
    expect(d1.etapas[0]!.detalhe).toBe("29 anúncios ativos da página.")
    expect(d1.etapas[1]!.detalhe).toBe("Escolha as ofertas que entram no mapa e confirme.")
    expect(d1.candidatos.map((c) => [c.nome, c.escolhido])).toEqual(TODAS.map((o) => [NOMES[o], true]))
    expect(d1.candidatos[0]!.metricas.amostra).toHaveLength(8)
    expect(d1.descartados).toBe(5)
    expect(d1.concorrentes).toEqual([])
    // os US$ 0,29 da coleta e, junto, os US$ 0,0031 do modelo que dá nome às etiquetas dos anunciantes
    expect(d1.funil.gastoUsd).toBeCloseTo(0.29, 2)

    // Fase 2: a pessoa confirma as cinco
    const ids = await idsDe(id, TODAS)
    const r = await confirmar(id, ids)
    expect(r.status).toBe(202)
    expect(await json(r)).toEqual({ ok: true })
    const confirmado = await funilDe(id)
    expect(confirmado).toMatchObject({ estado: "varrendo", etapa: "varrendo" })
    // a busca de páginas: só as três páginas de entrada, na ordem, sem consultar o Google e sem custo
    const [buscaDePaginas] = await db.select().from(schema.buscasGoogle)
    expect(buscaDePaginas).toMatchObject({ id: confirmado.buscaId, termo: NOME, pais: "br", status: "buscado", comAnuncios: false, resultados: 3 })
    expect((await db.select().from(schema.paginasGoogle).orderBy(asc(schema.paginasGoogle.posicao))).map((p) => [p.posicao, p.url, p.dominio])).toEqual([
      [1, "https://go.pedrosobral.com.br/lives-semanais/cadastro", "go.pedrosobral.com.br"],
      [2, "https://go.pedrosobral.com.br/mentoria", "go.pedrosobral.com.br"],
      [3, "https://escolabeta.com.br/matricula", "escolabeta.com.br"],
    ])
    // os concorrentes são as ofertas: o dominio é o destino (único por funil), WhatsApp e checkout sem página
    expect((await concorrentesDe(id)).map((c) => [c.ordem, c.dominio, c.posicao, c.paginaId !== null, c.pedidoId, c.candidatoId, c.google])).toEqual(TODAS.map((o, i) => [i, NOMES[o], i + 1, ["A", "B", "E"].includes(o), null, ids[i], null]))
    expect(chamadas()).toEqual({ ...SEM_GASTO, anuncios: 1 })

    expect(await ateOFim(id)).toBe("pronto")
    const funil = await funilDe(id)
    expect(funil).toMatchObject({ estado: "pronto", sinteseStatus: "pronta", erro: null, buscaCruzamentoId: null })
    expect(funil.concluidoEm).not.toBeNull()
    // um passo pago de cada: o pedido da página, uma varredura, três descrições e a síntese. Nenhuma busca nem cruzamento com o Google.
    expect(chamadas()).toEqual({ busca: 0, paginas: 1, anuncios: 1, descricoes: 3, sintese: 1 })
    expect(urlsAbertas()).toEqual(["https://go.pedrosobral.com.br/lives-semanais/cadastro", "https://go.pedrosobral.com.br/mentoria", "https://escolabeta.com.br/matricula"])
    for (const tipo of ["baixar_midia", "ler_publicacao", "sintetizar_google", "gerar_modelo_google", "buscar_google"]) expect(await tarefasDe(tipo), tipo).toHaveLength(0)
    expect(await tarefasDe("coletar_anuncios")).toHaveLength(1)
    expect(await tarefasDe("varrer_paginas_google")).toHaveLength(1)
    expect(await tarefasDe("ler_paginas_google")).toHaveLength(1)
    const custos = await db.select().from(schema.custos)
    expect(custos.filter((c) => c.operacao === "sintese_funil")).toHaveLength(1)
    expect(custos.filter((c) => c.operacao.startsWith("coletar:run-anuncios"))).toHaveLength(1)
    expect(custos.filter((c) => c.operacao === "ler_pagina_google")).toHaveLength(3)

    const d = await detalhe(id)
    expect(d.funil).toMatchObject({ estado: "pronto", etapa: "sintetizando", sinteseStatus: "pronta" })
    expect(d.funil.gastoUsd).toBeLessThan(d.funil.estimativaUsd * 1.5)
    expect(d.etapas.map((e) => [e.id, e.estado])).toEqual([["colhendo", "pronta"], ["aguardando", "pronta"], ["varrendo", "pronta"], ["lendo", "pronta"], ["cruzando", "pulada"], ["sintetizando", "pronta"]])
    expect(d.etapas.map((e) => e.detalhe)).toEqual(["29 anúncios ativos da página.", "5 ofertas escolhidas de 5.", "3 de 3 páginas abertas. (2 sem página: WhatsApp ou checkout.)", "3 de 3 páginas lidas.", "", ""])
    expect(d.candidatos).toHaveLength(5)
    expect(d.descartados).toBe(5)

    // o mapa: a oferta, os anúncios dela (do pedido único, filtrados pelo destino) e o formulário
    const [a, b, c, dd, e] = d.concorrentes
    expect(d.concorrentes.map((x) => [x.indice, x.dominio, x.posicao])).toEqual(TODAS.map((o, i) => [i + 1, NOMES[o], i + 1]))
    expect(a!.anunciante).toMatchObject({ anuncianteId: PAGINA, nome: NOMES.A, pageUrl: BIBLIOTECA, entrada: { tipo: "pagina", dominio: "go.pedrosobral.com.br" } })
    expect(a!.anunciante!.metricas.amostra).toHaveLength(8)
    expect(a!.anuncios).toMatchObject({ total: 8, ativos: 8, formatos: { video: 0, imagem: 8, carrossel: 0 } })
    expect(b!.anuncios).toMatchObject({ total: 4, ativos: 4, formatos: { video: 4, imagem: 0, carrossel: 0 } })
    expect([c!.anuncios!.total, dd!.anuncios!.total, e!.anuncios!.total]).toEqual([5, 3, 2])
    expect(a!.pagina).toMatchObject({ url: "https://go.pedrosobral.com.br/lives-semanais/cadastro", statusLeitura: "lida", aberta: true, leitura: { promessa: "Aprenda tráfego em 6 meses", formulario: { campos: ["Nome", "E-mail", "WhatsApp"], botao: "Quero entrar na live" } } })
    expect(a!.caminho).toEqual(["anuncio", "pagina", "formulario", "redes"])
    expect(b!.caminho).toEqual(["anuncio", "pagina", "checkout", "whatsapp", "formulario"])
    // o WhatsApp e o checkout diretos não têm página: o endereço vem do anúncio, e o caminho é só anúncio e o destino
    expect(c!.pagina).toBeNull()
    expect(c!.destinos).toEqual({ checkout: [], whatsapp: ["https://wa.me/5511999998888?text=oi"], redes: [] })
    expect(c!.caminho).toEqual(["anuncio", "whatsapp"])
    expect(dd!.pagina).toBeNull()
    expect(dd!.caminho).toEqual(["anuncio", "checkout"])
    expect(d.concorrentes.every((x) => x.google === null)).toBe(true)

    // a síntese recebeu as ofertas, a amostra e o formulário; a citação foi conferida em código
    const prompt = String(mocks.gerarSintese.mock.calls[0]![0])
    expect(prompt).toContain('o funil completo de UMA pessoa ou empresa: "Pedro Sobral - CST"')
    expect(prompt).toContain(`[1] ${NOMES.A} (oferta nº 1 entre as ofertas da página)`)
    expect(prompt).toContain("[3] WhatsApp direto (oferta nº 3")
    expect(prompt).toContain("[4] checkout direto (Hotmart) (oferta nº 4")
    expect(prompt).toContain("Amostra dos anúncios desta oferta")
    expect(prompt).toContain('título "Mentoria de tráfego" | texto "Vagas abertas para a turma de outubro."')
    expect(prompt).toContain("Formulário que a página mostra (só o que está visível): campos: Nome, E-mail, WhatsApp; botão: Quero entrar na live")
    expect(prompt).toContain("Leva a: formulário")
    expect(prompt).not.toMatch(/5511999998888|pay\.hotmart\.com|ABC123/)
    expect(d.sintese!.resumo!.lead).toEqual({ quem: "Donos de negócio que querem vender todo dia", nivel: "intermediário", consciencia: "sabe do problema e procura a solução", dor: "vender pouco", confianca: "media", ofertas: [1, 2] })
    // o argumento que citava uma oferta que não existe caiu
    expect(d.sintese!.resumo!.argumentos.map((x) => [x.titulo, x.paginas, x.confianca])).toEqual([["Aprender a vender todo dia", [1, 2], "media"]])
    expect(d.sintese!.padroes.map((p) => [p.titulo, p.paginas])).toEqual([["Quem sustenta há meses chama para uma live", [1, 2]]])
    expect(d.sintese!.ressalvas).toEqual(["Só 5 ofertas"])
    expect(d.sintese!.concorrentes).toEqual(TODAS.map((o, i) => ({ indice: i + 1, dominio: NOMES[o], nome: NOMES[o] })))
    // o print só vai pela rota da Pesquisa: a resposta nunca traz caminho de arquivo nem texto da página
    expect(JSON.stringify(d)).not.toMatch(/capturaCaminho|storage|\.jpg|\.png|Texto da página de venda/)
  })

  it("duas ofertas no mesmo host, com caminhos diferentes, são dois concorrentes com dois destinos, e só as páginas dos marcados são abertas", async () => {
    const id = await ateAPausa({ concorrentes: 3 })
    expect((await candidatosDe(id)).map((c) => c.escolhido)).toEqual([true, true, true, false, false])
    expect((await confirmar(id, await idsDe(id, ["A", "B", "C"]))).status).toBe(202)
    const concorrentes = await concorrentesDe(id)
    expect(concorrentes.map((c) => c.dominio)).toEqual([NOMES.A, NOMES.B, NOMES.C])
    expect(concorrentes.map((c) => c.paginaId !== null)).toEqual([true, true, false])
    expect(await ateOFim(id)).toBe("pronto")
    expect(urlsAbertas()).toEqual(["https://go.pedrosobral.com.br/lives-semanais/cadastro", "https://go.pedrosobral.com.br/mentoria"])
    const d = await detalhe(id)
    // cada oferta fica com os anúncios dela
    expect(d.concorrentes.map((c) => [c.dominio, c.anuncios!.total])).toEqual([[NOMES.A, 8], [NOMES.B, 4], [NOMES.C, 5]])
    expect(d.concorrentes.map((c) => c.pagina?.url ?? null)).toEqual(["https://go.pedrosobral.com.br/lives-semanais/cadastro", "https://go.pedrosobral.com.br/mentoria", null])
  })

  // ---- WhatsApp, checkout e encurtador -----------------------------------------------------------------------------------

  it("WhatsApp, checkout e link encurtado como destino nunca vão ao Apify: só as páginas vão, e o funil termina", async () => {
    mocks.anunciosDaPagina = [
      ...criativos(5, 150, "https://wa.me/5511999998888?text=oi"),
      ...criativos(4, 150, "https://pay.hotmart.com/ABC123?off=1"),
      ...criativos(3, 150, "https://pay.marca.com.br/checkout/abc?utm_source=fb"),
      ...criativos(3, 150, "https://abre.ai/oferta"),
      ...criativos(2, 150, "https://bit.ly/oferta"),
      ...criativos(6, 200, "https://go.pedrosobral.com.br/lives-semanais/cadastro"),
    ]
    const id = await ateAPausa({ concorrentes: 8 })
    const candidatos = await candidatosDe(id)
    expect(candidatos.map((c) => [c.nome, c.entrada.tipo])).toEqual([
      [NOMES.A, "pagina"],
      [NOMES.C, "whatsapp"],
      [NOMES.D, "checkout"],
      ["pay.marca.com.br/checkout/abc", "checkout"],
    ])
    expect((await detalhe(id)).descartados).toBe(5)
    expect((await confirmar(id, candidatos.map((c) => c.id))).status).toBe(202)
    expect(await ateOFim(id)).toBe("pronto")

    // o Apify só recebeu a página da marca: nem o WhatsApp, nem os checkouts, nem os links encurtados
    expect(urlsAbertas()).toEqual(["https://go.pedrosobral.com.br/lives-semanais/cadastro"])
    expect(JSON.stringify([mocks.iniciarLeituraDePaginas.mock.calls, mocks.iniciarBuscaGoogle.mock.calls])).not.toMatch(/wa\.me|whatsapp|hotmart|pay\.marca|abre\.ai|bit\.ly/i)
    expect(chamadas()).toEqual({ busca: 0, paginas: 1, anuncios: 1, descricoes: 1, sintese: 1 })
    const d = await detalhe(id)
    expect(d.concorrentes.map((c) => [c.dominio, c.pagina !== null])).toEqual([[NOMES.A, true], [NOMES.C, false], [NOMES.D, false], ["pay.marca.com.br/checkout/abc", false]])
    const prompt = String(mocks.gerarSintese.mock.calls[0]![0])
    expect(prompt).toContain("[2] WhatsApp direto")
    expect(prompt).toContain("[3] checkout direto (Hotmart)")
    expect(prompt).not.toMatch(/5511999998888|pay\.hotmart\.com|pay\.marca/)
  })

  it("só WhatsApp e checkout: nenhuma busca de páginas nem página aberta, e o funil segue até o fim com o que os anúncios mostram", async () => {
    const id = await ateAPausa()
    expect((await confirmar(id, await idsDe(id, ["C", "D"]))).status).toBe(202)
    expect(await funilDe(id)).toMatchObject({ estado: "varrendo", buscaId: null })
    expect(await db.select().from(schema.buscasGoogle)).toHaveLength(0)
    expect(await ateOFim(id)).toBe("pronto")
    expect(chamadas()).toEqual({ busca: 0, paginas: 0, anuncios: 1, descricoes: 0, sintese: 1 })
    const d = await detalhe(id)
    expect(d.concorrentes.map((c) => c.caminho)).toEqual([["anuncio", "whatsapp"], ["anuncio", "checkout"]])
    expect(d.sintese).not.toBeNull()
  })

  // ---- sem anúncios ativos -------------------------------------------------------------------------------------------------

  it("a página não tem anúncio ativo: o funil falha com a mensagem, e o Continuar é 409 com ela, sem pagar de novo", async () => {
    mocks.anunciosDaPagina = []
    const id = await novoFunil()
    expect(await ateOFim(id)).toBe("falhou")
    expect(await funilDe(id)).toMatchObject({ estado: "falhou", etapa: "colhendo", erro: MSG_SEM_ANUNCIOS })
    expect(await candidatosDe(id)).toHaveLength(0)
    const d = await detalhe(id)
    expect(d.etapas[0]).toMatchObject({ id: "colhendo", estado: "falhou", detalhe: MSG_SEM_ANUNCIOS })
    expect((await db.select().from(schema.pedidos))[0]).toMatchObject({ tipo: "pagina", status: "falhou", erro: MSG_SEM_ANUNCIOS })

    const antes = { ...chamadas(), tarefas: (await db.select().from(schema.tarefas)).length, pedidos: (await db.select().from(schema.pedidos)).length }
    const r = await pedir(`/funis/${id}/continuar`, { method: "POST" })
    expect(r.status).toBe(409)
    expect((await json<{ erro: string }>(r)).erro).toBe(MSG_SEM_ANUNCIOS)
    expect({ ...chamadas(), tarefas: (await db.select().from(schema.tarefas)).length, pedidos: (await db.select().from(schema.pedidos)).length }).toEqual(antes)
    expect(chamadas().anuncios).toBe(1)
  })

  it("só anúncio parado, ou só anúncio que leva a rede social ou link encurtado: o funil falha na escolha com o conselho certo, e o Continuar é 409 sem pagar", async () => {
    mocks.anunciosDaPagina = criativos(3, 400, "https://parado.com.br/", { ativo: false })
    const parado = await novoFunil()
    expect(await ateOFim(parado)).toBe("falhou")
    expect(await funilDe(parado)).toMatchObject({ estado: "falhou", etapa: "escolhendo", erro: MSG_SEM_ANUNCIOS })
    const r1 = await pedir(`/funis/${parado}/continuar`, { method: "POST" })
    expect(r1.status).toBe(409)
    expect((await json<{ erro: string }>(r1)).erro).toBe(MSG_SEM_ANUNCIOS)

    mocks.anunciosDaPagina = [...criativos(3, 300, "https://www.instagram.com/pedrosobral"), ...criativos(2, 90, "https://abre.ai/oferta")]
    const social = await novoFunil()
    expect(await ateOFim(social)).toBe("falhou")
    expect(await funilDe(social)).toMatchObject({ estado: "falhou", etapa: "escolhendo", erro: MSG_SEM_CANDIDATOS })
    const r2 = await pedir(`/funis/${social}/continuar`, { method: "POST" })
    expect(r2.status).toBe(409)
    expect((await json<{ erro: string }>(r2)).erro).toBe(MSG_SEM_CANDIDATOS)
    expect(chamadas().anuncios).toBe(2)
    expect(await db.select().from(schema.funilCandidatos)).toHaveLength(0)
  })

  // ---- a API do modo -------------------------------------------------------------------------------------------------------

  it("estudar os anúncios de um funil pronto: reabre na leitura, reivindica cada anúncio uma vez, espera a análise da Pesquisa e refaz o resumo; o que não baixou não para o funil", async () => {
    const id = await ateAPausa()
    expect((await confirmar(id, await idsDe(id, TODAS))).status).toBe(202)
    expect(await ateOFim(id)).toBe("pronto")
    expect((await funilDe(id)).opcoes.estudarAnuncios).toBe(false)
    const antes = chamadas()

    // fora de hora ou de modo: 400 e 409, sem mexer em nada
    expect((await pedir(`/funis/${id}/estudar-anuncios`, { method: "POST", body: JSON.stringify({ porOferta: 7 }) })).status).toBe(400)
    expect((await pedir("/funis/99999999-9999-4999-8999-999999999999/estudar-anuncios", { method: "POST", body: "{}" })).status).toBe(404)

    const r = await pedir(`/funis/${id}/estudar-anuncios`, { method: "POST", body: JSON.stringify({ porOferta: 3 }) })
    expect(r.status, JSON.stringify(await r.clone().json())).toBe(202)
    expect(await funilDe(id)).toMatchObject({ estado: "lendo", etapa: "lendo", concluidoEm: null, sinteseStatus: "nenhuma", opcoes: { estudarAnuncios: true, anunciosPorOferta: 3 } })
    // um funil em andamento não aceita outro pedido igual
    expect((await pedir(`/funis/${id}/estudar-anuncios`, { method: "POST", body: "{}" })).status).toBe(409)

    // 1o passo: cada anúncio é reivindicado (de `sem_leitor` para `pendente`) e a baixa da mídia entra na fila, uma por anúncio
    expect(await umPasso(id)).toBeInstanceOf(ErroTemporario)
    const baixas = await tarefasDe("baixar_midia")
    expect(baixas.length).toBeGreaterThan(0)
    expect(baixas.length).toBeLessThanOrEqual(TODAS.length * 3)
    const pendentes = (await db.select().from(schema.publicacoes)).filter((p) => p.statusLeitura === "pendente")
    expect(pendentes).toHaveLength(baixas.length)
    // 2o passo: com as tarefas vivas, só espera; nada é enfileirado de novo
    expect(await umPasso(id)).toBeInstanceOf(ErroTemporario)
    expect(await tarefasDe("baixar_midia")).toHaveLength(baixas.length)
    expect(await tarefasDe("ler_publicacao")).toHaveLength(0)

    // a Pesquisa leu uns, e a mídia de um não baixou (a tarefa falhou): o funil segue, e o resumo é refeito
    const [semMidia, ...lidos] = pendentes
    await db.update(schema.publicacoes).set({ statusLeitura: "lida", leitura: { gancho: "Gancho de teste", resumo: "Resumo de teste" } }).where(inArray(schema.publicacoes.id, lidos.map((p) => p.id)))
    await db.update(schema.tarefas).set({ status: "concluida" }).where(eq(schema.tarefas.tipo, "baixar_midia"))
    expect(await ate(id, ["pronto", "falhou"], 30, (t) => t.tipo === "funil_avancar")).toBe("pronto")
    expect(await funilDe(id)).toMatchObject({ estado: "pronto", sinteseStatus: "pronta", erro: null })
    expect((await db.select().from(schema.publicacoes).where(eq(schema.publicacoes.id, semMidia!.id)))[0]!.statusLeitura).toBe("falhou")
    // o estudo não coletou nem abriu nada de novo: só o resumo foi chamado outra vez
    expect(chamadas()).toEqual({ ...antes, sintese: antes.sintese + 1 })
    // o detalhe conta o estudo
    const d = await detalhe(id)
    expect((d as unknown as { estudo: unknown }).estudo).toMatchObject({ lidos: lidos.length, falharam: 1, andando: 0, aEstudar: 0 })
    expect(JSON.stringify(d.candidatos)).toContain("Gancho de teste")
  })

  it("o POST do modo pessoa guarda o que a pessoa escolheu (página, quantos anúncios e o Google) e a estimativa", async () => {
    const r = await criar({ concorrentes: 3, anunciosNaBusca: 100, cruzarComGoogle: true, lerPaginas: false, sintese: false, estudarAnuncios: true, anunciosPorOferta: 6, anunciante: { id: `  ${PAGINA} `, nome: "  Pedro   Sobral \n CST  " } })
    expect(r.status, JSON.stringify(r.corpo)).toBe(202)
    const funil = await funilDe(r.corpo.id!)
    expect(funil.termo).toBe(NOME)
    expect(funil.opcoes).toEqual({ modo: "pessoa", concorrentes: 3, anuncios: true, anunciosPorConcorrente: 10, lerPaginas: false, sintese: false, anunciosNaBusca: 100, anunciante: { id: PAGINA, nome: "Pedro Sobral CST" }, estudarAnuncios: true, anunciosPorOferta: 6, cruzarComGoogle: true })
    // US$ 0,58 de anúncios, a varredura de US$ 0,05, o estudo de até 6 anúncios por oferta (3 x 6 x US$ 0,011) e o Google (3 x US$ 0,04): sem leitura de página e sem resumo
    expect(Number(funil.estimativaUsd)).toBeCloseTo(0.58 + 0.05 + 3 * 6 * 0.011 + 3 * 0.04, 3)
    expect(await db.select().from(schema.pedidos)).toHaveLength(0)
    expect((await json<{ modo: string; termo: string }[]>(await pedir("/funis")))[0]).toMatchObject({ modo: "pessoa", termo: NOME })
  })

  it("sem as opções, o modo pessoa assume 50 anúncios e 5 ofertas; sem a página, com número torto, ou com quantidade que não vale, é 400 e nada nasce", async () => {
    const r = await pedir("/funis", { method: "POST", body: JSON.stringify({ modo: "pessoa", termo: NOME, anunciante: { id: PAGINA, nome: NOME } }) })
    expect(r.status).toBe(202)
    expect((await funilDe((await json<{ id: string }>(r)).id)).opcoes).toMatchObject({ modo: "pessoa", concorrentes: 5, anunciosNaBusca: 50, anunciante: { id: PAGINA, nome: NOME } })
    await limparTabelas(TABELAS)
    const ruins: [string, Record<string, unknown>][] = [
      ["sem a página", { anunciante: undefined }],
      ["página que não é objeto", { anunciante: PAGINA }],
      ["número com letra", { anunciante: { id: "7384242426877a7", nome: NOME } }],
      ["número curto demais", { anunciante: { id: "1234", nome: NOME } }],
      ["número comprido demais", { anunciante: { id: "1".repeat(26), nome: NOME } }],
      ["sem nome", { anunciante: { id: PAGINA, nome: "   " } }],
      ["200 anúncios (só vale na palavra)", { anunciosNaBusca: 200 }],
      ["75 anúncios", { anunciosNaBusca: 75 }],
    ]
    for (const [nome, extra] of ruins) {
      const ruim = await criar(extra)
      expect(ruim.status, nome).toBe(400)
      expect(ruim.corpo.erro, nome).toMatch(/Escreva a palavra/)
    }
    expect(await db.select().from(schema.funis)).toHaveLength(0)
    expect(await db.select().from(schema.tarefas)).toHaveLength(0)
  })

  it("a estimativa do modo pessoa traz as duas fases, e só aceita 30, 50 ou 100 anúncios", async () => {
    const e = await json<{ modo: string; totalUsd: number; fase1Usd: number; fase2Usd: number; etapas: { id: string; fase?: number }[] }>(await pedir("/funis/estimativa?modo=pessoa"))
    expect(e.modo).toBe("pessoa")
    expect(e.fase1Usd).toBeCloseTo(0.29, 4)
    // A Fase 2 de teto: varredura 0,05, leitura das páginas 0,0258, estudo de 5 x 6 anúncios (US$ 0,011 cada, como vídeo) e o resumo 0,08
    expect(e.fase2Usd).toBeCloseTo(0.05 + 0.0258 + 5 * 6 * 0.011 + 0.08, 3)
    expect(e.etapas.map((x) => [x.id, x.fase])).toEqual([["colhendo", 1], ["varrendo", 2], ["lendo", 2], ["cruzando", 2], ["sintetizando", 2]])
    // Sem o estudo, a Fase 2 volta a custar só o que custava
    expect((await json<{ fase2Usd: number }>(await pedir("/funis/estimativa?modo=pessoa&estudarAnuncios=false"))).fase2Usd).toBeCloseTo(0.1558, 3)
    expect((await json<{ fase1Usd: number }>(await pedir("/funis/estimativa?modo=pessoa&anunciosNaBusca=100"))).fase1Usd).toBeCloseTo(0.58, 4)
    expect((await pedir("/funis/estimativa?modo=pessoa&anunciosNaBusca=200")).status).toBe(400)
    expect((await pedir("/funis/estimativa?modo=anuncios&anunciosNaBusca=30")).status).toBe(400)
  })

  it("GET /funis/paginas-conhecidas: as páginas de anúncio ligadas a etiquetas do projeto, as favoritas primeiro, sem as ocultas nem as de outro projeto", async () => {
    const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"
    await db.execute(sql`insert into espacos (id, nome) values (${B}, 'Projeto B') on conflict do nothing`)
    try {
      const etiqueta = async (espaco: string, nome: string, extra: { favorita?: boolean; oculta?: boolean } = {}) =>
        ((await db.execute(sql`insert into etiquetas (espaco_id, nome, favorita, oculta) values (${espaco}, ${nome}, ${extra.favorita ?? false}, ${extra.oculta ?? false}) returning id`)) as unknown as { id: string }[])[0]!.id
      const perfil = async (espaco: string, usuario: string, nome: string | null, etiquetaId: string | null, plataforma = "meta_ads") =>
        ((await db.execute(sql`insert into perfis (espaco_id, plataforma, usuario, nome, etiqueta_id) values (${espaco}, ${plataforma}, ${usuario}, ${nome}, ${etiquetaId}) returning id`)) as unknown as { id: string }[])[0]!.id
      const anuncios = async (espaco: string, perfilId: string, n: number) => {
        for (let i = 0; i < n; i++) await db.execute(sql`insert into publicacoes (espaco_id, perfil_id, externo_id, formato, anuncio) values (${espaco}, ${perfilId}, ${`ad${perfilId}${i}`}, 'imagem', '{"pageId":"1"}'::jsonb)`)
      }
      const pedro = await etiqueta(ESPACO_PADRAO, "Pedro Sobral", { favorita: true })
      const loja = await etiqueta(ESPACO_PADRAO, "Loja Delta")
      const escondida = await etiqueta(ESPACO_PADRAO, "Escondida", { oculta: true })
      const doB = await etiqueta(B, "Segredo do B")
      await anuncios(ESPACO_PADRAO, await perfil(ESPACO_PADRAO, PAGINA, "Pedro Sobral - CST", pedro), 3)
      await anuncios(ESPACO_PADRAO, await perfil(ESPACO_PADRAO, "555000111", null, loja), 5)
      await anuncios(ESPACO_PADRAO, await perfil(ESPACO_PADRAO, "555000222", "Oculta", escondida), 9)
      // não entram: sem etiqueta, de outra plataforma e com um usuário que não é número de página
      await perfil(ESPACO_PADRAO, "555000333", "Sem etiqueta", null)
      await perfil(ESPACO_PADRAO, "pedrosobral", "Instagram", pedro, "instagram")
      await perfil(ESPACO_PADRAO, "texto", "Torto", pedro)
      await anuncios(B, await perfil(B, "666000111", "Segredo do B", doB), 2)

      const lista = await json<{ etiquetaId: string; etiquetaNome: string; favorita: boolean; anuncianteId: string; nome: string; anunciosVistos: number }[]>(await pedir("/funis/paginas-conhecidas"))
      expect(lista).toEqual([
        { etiquetaId: pedro, etiquetaNome: "Pedro Sobral", favorita: true, anuncianteId: PAGINA, nome: "Pedro Sobral - CST", anunciosVistos: 3 },
        // sem nome no perfil, vale o da etiqueta
        { etiquetaId: loja, etiquetaNome: "Loja Delta", favorita: false, anuncianteId: "555000111", nome: "Loja Delta", anunciosVistos: 5 },
      ])
      expect(JSON.stringify(lista)).not.toContain("Segredo do B")
      expect(await json(await pedir("/funis/paginas-conhecidas", { headers: { "X-Projeto": B } }))).toEqual([{ etiquetaId: doB, etiquetaNome: "Segredo do B", favorita: false, anuncianteId: "666000111", nome: "Segredo do B", anunciosVistos: 2 }])
    } finally {
      await limparTabelas(TABELAS)
      await db.execute(sql`delete from espacos where id = ${B}`)
    }
  })

  it("um funil de outro projeto é 404 no modo pessoa também (ver, confirmar, continuar, cancelar), e nada muda", async () => {
    const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"
    await db.execute(sql`insert into espacos (id, nome) values (${B}, 'Projeto B') on conflict do nothing`)
    try {
      const id = await ateAPausa()
      const ids = await idsDe(id, ["A", "B"])
      const comoB = { "X-Projeto": B }
      const antes = { funil: JSON.stringify(await funilDe(id)), candidatos: JSON.stringify(await candidatosDe(id)), tarefas: (await db.select().from(schema.tarefas)).length }
      expect((await pedir(`/funis/${id}`, { headers: comoB })).status).toBe(404)
      expect((await confirmar(id, ids, comoB)).status).toBe(404)
      expect((await pedir(`/funis/${id}/continuar`, { method: "POST", headers: comoB })).status).toBe(404)
      expect((await pedir(`/funis/${id}/cancelar`, { method: "POST", headers: comoB })).status).toBe(404)
      expect(await json(await pedir("/funis", { headers: comoB }))).toEqual([])
      expect({ funil: JSON.stringify(await funilDe(id)), candidatos: JSON.stringify(await candidatosDe(id)), tarefas: (await db.select().from(schema.tarefas)).length }).toEqual(antes)
      // o B pode ter o próprio funil por pessoa ao mesmo tempo
      expect((await criar({}, comoB)).status).toBe(202)
    } finally {
      await limparTabelas(TABELAS)
      await db.execute(sql`delete from espacos where id = ${B}`)
    }
  })

  // ---- os anúncios do Google (Transparency Center) --------------------------------------------------------------------------

  const anunciosDoGoogle = () => [
    { creativeId: "CR1", advertiserId: "AR1", advertiserName: "Pedro Sobral Educação", domain: "go.pedrosobral.com.br", format: "IMAGE", shownForDays: 210 },
    { creativeId: "CR2", advertiserId: "AR1", advertiserName: "Pedro Sobral Educação", domain: "pedrosobral.com.br", format: "VIDEO", shownForDays: 35 },
    { creativeId: "CR3", advertiserId: "AR2", advertiserName: "Escola Beta", domain: "escolabeta.com.br", format: "TEXT", shownForDays: 12 },
  ]
  const googleDe = async (id: string) => (await concorrentesDe(id)).map((c) => [c.dominio, c.google?.transparencia ? [c.google.transparencia.status, c.google.transparencia.dominio, c.google.transparencia.anuncios] : null])
  const custosDoGoogle = async () => (await db.select().from(schema.custos)).filter((c) => c.operacao.startsWith("transparencia:"))
  /** Roda tudo, menos a consulta ao Google, até ela entrar na fila. */
  async function ateAConsultaDoGoogle(id: string) {
    for (let i = 0; i < 40 && (await tarefasDe("consultar_transparencia")).length === 0; i++) await passada((t) => t.tipo !== "consultar_transparencia")
    return tarefasDe("consultar_transparencia")
  }
  const AB_E = ["A", "B", "E"] as (keyof typeof NOMES)[]

  it("com o Google ligado: uma consulta só, com os domínios de marca própria das ofertas marcadas, o resultado vai para cada oferta e o resumo o cita", async () => {
    mocks.anunciosDoGoogle = anunciosDoGoogle()
    const id = await ateAPausa({ cruzarComGoogle: true })
    expect((await funilDe(id)).opcoes).toMatchObject({ cruzarComGoogle: true })
    // o teto do funil inteiro ganha US$ 0,04 por oferta (5 x US$ 0,04)
    expect(Number((await funilDe(id)).estimativaUsd)).toBeCloseTo(0.4458 + 0.2, 3)
    expect((await confirmar(id, await idsDe(id, TODAS))).status).toBe(202)
    expect(await ateOFim(id)).toBe("pronto")

    // A e B são o mesmo domínio e E é outro; C (WhatsApp) e D (checkout) não têm domínio de marca: uma consulta, dois domínios
    expect(mocks.iniciarTransparencia).toHaveBeenCalledTimes(1)
    expect(mocks.iniciarTransparencia.mock.calls[0]![0]).toEqual({ dominios: ["pedrosobral.com.br", "escolabeta.com.br"], tetoUsd: 0.12 })
    expect(await googleDe(id)).toEqual([
      [NOMES.A, ["ok", "pedrosobral.com.br", 2]],
      [NOMES.B, ["ok", "pedrosobral.com.br", 2]],
      [NOMES.C, null],
      [NOMES.D, null],
      [NOMES.E, ["ok", "escolabeta.com.br", 1]],
    ])
    const [a] = await concorrentesDe(id)
    expect(a!.google).toMatchObject({ anunciosPagos: false, posicao: null, transparencia: { maisAntigoDias: 210, formatos: { imagem: 1, video: 1, texto: 0, outros: 0 }, anunciantes: [{ nome: "Pedro Sobral Educação", anuncios: 2 }], url: "https://adstransparency.google.com/?region=BR&domain=pedrosobral.com.br" } })
    // o gasto real da execução entra no livro de custos, uma vez
    expect((await custosDoGoogle()).map((c) => [c.operacao, Number(c.usd)])).toEqual([["transparencia:run-google-" + mocks.sequencia, 0.034]])
    // o mapa: a etapa fecha contando quem tem anúncio no Google, e o resumo recebe o que o Google mostrou, dito como do domínio
    const d = await detalhe(id)
    expect(d.etapas.find((e) => e.id === "cruzando")).toMatchObject({ rotulo: "Anúncios do Google", estado: "pronta", detalhe: "3 de 3 ofertas com anúncios no Google." })
    const prompt = String(mocks.gerarSintese.mock.calls[0]![0])
    expect(prompt).toContain("No Google (domínio pedrosobral.com.br, qualquer página dele; a consulta traz no máximo 20 anúncios): 2 anúncios")
    expect(prompt).toContain("o mais antigo aparece há 210 dias")
    expect(prompt).not.toContain("não aparece nos anúncios pagos")
  })

  it("três cópias do passo do funil na hora de pedir o Google pedem uma consulta só, e uma execução do Apify só", async () => {
    mocks.anunciosDoGoogle = anunciosDoGoogle()
    const id = await ateAPausa({ cruzarComGoogle: true })
    expect((await confirmar(id, await idsDe(id, AB_E))).status).toBe(202)
    // pula a abertura e a leitura das páginas: o que se prova aqui é só a reivindicação do passo do Google
    await db.update(schema.funis).set({ estado: "cruzando", etapa: "cruzando" }).where(eq(schema.funis.id, id))
    await emTrio(id)
    const consultas = await tarefasDe("consultar_transparencia")
    expect(consultas).toHaveLength(1)
    expect(consultas[0]!.carga).toMatchObject({ funilId: id, tetoUsd: 0.12, alvos: [{ dominio: "pedrosobral.com.br" }, { dominio: "escolabeta.com.br" }] })
    expect((await funilDe(id)).buscaCruzamentoId).toBe((consultas[0]!.carga as { cruzamentoId: string }).cruzamentoId)
    expect(mocks.iniciarTransparencia).not.toHaveBeenCalled()
    // a tarefa roda duas vezes (a fila a entregou de novo depois de uma queda): a execução e o custo continuam um só
    await passada((t) => t.tipo === "consultar_transparencia")
    await executar({ ...consultas[0]!, ...(await tarefasDe("consultar_transparencia"))[0]! })
    expect(mocks.iniciarTransparencia).toHaveBeenCalledTimes(1)
    expect(await custosDoGoogle()).toHaveLength(1)
    expect(await googleDe(id)).toEqual(expect.arrayContaining([[NOMES.A, ["ok", "pedrosobral.com.br", 2]]]))
    // o funil sai do Google sem pedir outra consulta
    await passada((t) => t.tipo === "funil_avancar")
    expect((await funilDe(id)).estado).not.toBe("cruzando")
    expect(await tarefasDe("consultar_transparencia")).toHaveLength(1)
  })

  it("o Apify falha no Google: o funil NÃO falha, as ofertas ficam marcadas como não consultadas (nunca como sem anúncios), a etapa conta como pulada e o resumo avisa", async () => {
    mocks.googleFalha = true
    const id = await ateAPausa({ cruzarComGoogle: true })
    expect((await confirmar(id, await idsDe(id, AB_E))).status).toBe(202)
    expect(await ateOFim(id)).toBe("pronto")
    expect(await googleDe(id)).toEqual([
      [NOMES.A, ["falhou", "pedrosobral.com.br", 0]],
      [NOMES.B, ["falhou", "pedrosobral.com.br", 0]],
      [NOMES.E, ["falhou", "escolabeta.com.br", 0]],
    ])
    expect((await custosDoGoogle()).length).toBe(1)
    const d = await detalhe(id)
    expect(d.etapas.find((e) => e.id === "cruzando")).toMatchObject({ estado: "pulada", detalhe: "O Google não respondeu: o funil seguiu sem os anúncios dele." })
    expect(String(mocks.gerarSintese.mock.calls[0]![0])).toContain("No Google: não consultado (o Google não respondeu para pedrosobral.com.br)")
  })

  it("domínio sem anúncio no Google fica marcado como sem anúncios, e só WhatsApp e checkout nem chamam o Google", async () => {
    mocks.anunciosDoGoogle = [{ creativeId: "CR3", advertiserName: "Escola Beta", domain: "escolabeta.com.br", format: "TEXT", shownForDays: 12 }]
    const id = await ateAPausa({ cruzarComGoogle: true })
    expect((await confirmar(id, await idsDe(id, ["A", "E"]))).status).toBe(202)
    expect(await ateOFim(id)).toBe("pronto")
    expect(await googleDe(id)).toEqual([[NOMES.A, ["sem_anuncios", "pedrosobral.com.br", 0]], [NOMES.E, ["ok", "escolabeta.com.br", 1]]])

    mocks.iniciarTransparencia.mockClear()
    await limparTabelas(TABELAS)
    const sem = await ateAPausa({ cruzarComGoogle: true })
    expect((await confirmar(sem, await idsDe(sem, ["C", "D"]))).status).toBe(202)
    expect(await ateOFim(sem)).toBe("pronto")
    expect(mocks.iniciarTransparencia).not.toHaveBeenCalled()
    expect(await tarefasDe("consultar_transparencia")).toHaveLength(0)
    expect(await custosDoGoogle()).toHaveLength(0)
  })

  it("cancelar antes de a consulta começar tira a tarefa da fila: o Apify nunca é chamado e nada se paga", async () => {
    mocks.anunciosDoGoogle = anunciosDoGoogle()
    const id = await ateAPausa({ cruzarComGoogle: true })
    expect((await confirmar(id, await idsDe(id, AB_E))).status).toBe(202)
    const [tarefa] = await ateAConsultaDoGoogle(id)
    expect(tarefa!.status).toBe("pendente")
    expect((await pedir(`/funis/${id}/cancelar`, { method: "POST" })).status).toBe(200)
    expect((await tarefasDe("consultar_transparencia")).map((t) => [t.status, t.erro])).toEqual([["falhou", "Cancelado pelo funil"]])
    await passada()
    expect(mocks.iniciarTransparencia).not.toHaveBeenCalled()
    expect(await custosDoGoogle()).toHaveLength(0)
    expect((await funilDe(id)).estado).toBe("cancelado")
  })

  it("a consulta que parou depois de começar: o funil mostra o motivo, e o Continuar retoma a MESMA execução do Apify, sem pagar outra", async () => {
    mocks.anunciosDoGoogle = anunciosDoGoogle()
    const id = await ateAPausa({ cruzarComGoogle: true })
    expect((await confirmar(id, await idsDe(id, AB_E))).status).toBe(202)
    await ateAConsultaDoGoogle(id)
    // o Apify aceita a consulta (e já cobra), mas a espera pelo resultado cai com um erro que não passa sozinho
    mocks.esperaErro = new Error("O Apify ficou sem crédito")
    await passada((t) => t.tipo === "consultar_transparencia")
    const [parada] = await tarefasDe("consultar_transparencia")
    expect(parada).toMatchObject({ status: "falhou" })
    expect((parada!.carga as { runId?: string }).runId).toMatch(/^run-google-/)
    mocks.esperaErro = null
    expect(await ate(id, ["falhou", "pronto"])).toBe("falhou")
    const falhou = await funilDe(id)
    expect(falhou.erro).toContain("Anúncios do Google")
    expect(falhou.erro).toContain("O Apify ficou sem crédito")

    expect((await pedir(`/funis/${id}/continuar`, { method: "POST" })).status).toBe(202)
    expect(await ateOFim(id)).toBe("pronto")
    expect(mocks.iniciarTransparencia).toHaveBeenCalledTimes(1)
    expect(await tarefasDe("consultar_transparencia")).toHaveLength(1)
    expect(await custosDoGoogle()).toHaveLength(1)
    expect(await googleDe(id)).toEqual(expect.arrayContaining([[NOMES.A, ["ok", "pedrosobral.com.br", 2]]]))
  })

  it("consultar o Google de um funil pronto feito sem ele: paga só os domínios sem resposta e o resumo novo, reabre na etapa do Google e não repete o que já veio", async () => {
    mocks.anunciosDoGoogle = anunciosDoGoogle()
    const id = await ateAPausa()
    // ainda na pausa, pronto não é: recusa
    expect((await pedir(`/funis/${id}/consultar-google`, { method: "POST" })).status).toBe(409)
    expect((await confirmar(id, await idsDe(id, AB_E))).status).toBe(202)
    expect(await ateOFim(id)).toBe("pronto")
    expect(mocks.iniciarTransparencia).not.toHaveBeenCalled()
    expect(mocks.gerarSintese).toHaveBeenCalledTimes(1)

    // o detalhe diz quanto custa: 2 domínios (A e B dividem um) a até US$ 0,04
    const antes = await detalhe(id)
    expect((antes as unknown as { google: unknown }).google).toEqual({ dominios: 2, custoUsd: 0.08 })
    expect(antes.etapas.find((e) => e.id === "cruzando")).toMatchObject({ estado: "pulada" })
    const estimativaAntes = Number((await funilDe(id)).estimativaUsd)

    const r = await pedir(`/funis/${id}/consultar-google`, { method: "POST" })
    expect(r.status, JSON.stringify(await json(r.clone()))).toBe(202)
    // reabre na etapa do Google, com o teto subindo o que a consulta e o resumo novo custam
    const reaberto = await funilDe(id)
    expect(reaberto).toMatchObject({ estado: "cruzando", etapa: "cruzando", erro: null, sinteseStatus: "nenhuma", buscaCruzamentoId: null })
    expect(reaberto.opcoes).toMatchObject({ cruzarComGoogle: true })
    expect(Number(reaberto.estimativaUsd)).toBeCloseTo(estimativaAntes + 0.08 + 0.08, 3)
    // enquanto anda, outro pedido igual é recusado (um funil de cada vez) e nada é pedido duas vezes
    expect((await pedir(`/funis/${id}/consultar-google`, { method: "POST" })).status).toBe(409)

    expect(await ateOFim(id)).toBe("pronto")
    expect(mocks.iniciarTransparencia).toHaveBeenCalledTimes(1)
    expect(mocks.iniciarTransparencia.mock.calls[0]![0]).toMatchObject({ dominios: ["pedrosobral.com.br", "escolabeta.com.br"] })
    expect(mocks.gerarSintese).toHaveBeenCalledTimes(2)
    expect(String(mocks.gerarSintese.mock.calls[1]![0])).toContain("No Google (domínio pedrosobral.com.br")
    expect(await googleDe(id)).toEqual(expect.arrayContaining([[NOMES.A, ["ok", "pedrosobral.com.br", 2]], [NOMES.E, ["ok", "escolabeta.com.br", 1]]]))
    // tudo respondido: não há o que consultar de novo, e o detalhe mostra zero
    expect((await detalhe(id) as unknown as { google: unknown }).google).toEqual({ dominios: 0, custoUsd: 0 })
    expect((await pedir(`/funis/${id}/consultar-google`, { method: "POST" })).status).toBe(409)
    expect(mocks.iniciarTransparencia).toHaveBeenCalledTimes(1)
    expect(await custosDoGoogle()).toHaveLength(1)
  })

  it("consultar o Google não vale para funil de outro projeto (404) nem para funil sem domínio de marca (409), e nada muda", async () => {
    const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"
    await db.execute(sql`insert into espacos (id, nome) values (${B}, 'Projeto B') on conflict do nothing`)
    try {
      const id = await ateAPausa()
      expect((await confirmar(id, await idsDe(id, ["C", "D"]))).status).toBe(202)
      expect(await ateOFim(id)).toBe("pronto")
      const antes = JSON.stringify(await funilDe(id))
      // só WhatsApp e checkout: nenhum domínio para consultar
      expect((await pedir(`/funis/${id}/consultar-google`, { method: "POST" })).status).toBe(409)
      expect((await pedir(`/funis/${id}/consultar-google`, { method: "POST", headers: { "X-Projeto": B } })).status).toBe(404)
      expect(JSON.stringify(await funilDe(id))).toBe(antes)
      expect(mocks.iniciarTransparencia).not.toHaveBeenCalled()
    } finally {
      await limparTabelas(TABELAS)
      await db.execute(sql`delete from espacos where id = ${B}`)
    }
  })
})
