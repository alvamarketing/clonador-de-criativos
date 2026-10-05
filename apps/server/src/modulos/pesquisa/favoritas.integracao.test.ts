/**
 * Favoritos (a estrela das etiquetas), de ponta a ponta: a migração e o backfill, a sincronização que faz de quem se acompanha um favorito,
 * a escolha à mão que nunca é desfeita, o PATCH, a ordem da lista e dos selos, a junção e o isolamento entre projetos. API e banco de verdade.
 * As regras puras (junção, ordem) ficam em etiquetas-favoritas.test.ts. Os selos dos criativos ficam em modulos/criacao/integracao.test.ts.
 * Como rodar: veja testes/ajuda-integracao.ts.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import { bancoLigado, exigirBancoDeTeste, iniciarApp, limparTabelas, noProjeto } from "../../testes/ajuda-integracao"

exigirBancoDeTeste()

// O OpenRouter é de mentira: nenhum teste chama o serviço de verdade nem gasta crédito.
const openrouter = vi.hoisted(() => ({ gerarJson: vi.fn() }))
vi.mock("../../providers/openrouter", async (original) => ({ ...(await original<typeof import("../../providers/openrouter")>()), gerarJson: openrouter.gerarJson }))
// O Jev também: se uma chave dele estiver no ambiente de quem roda os testes, nenhuma chamada sai daqui.
vi.mock("../../providers/jev", async (original) => ({ ...(await original<typeof import("../../providers/jev")>()), chamarJev: vi.fn() }))

const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa04"
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb04"

interface EtiquetaApi {
  id: string
  nome: string
  tipo: string | null
  oculta: boolean
  favorita: boolean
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

describe.skipIf(!bancoLigado)("Favoritos: a estrela das etiquetas", () => {
  let app: Awaited<ReturnType<typeof iniciarApp>>["app"]
  let db: Awaited<ReturnType<typeof iniciarApp>>["db"]
  let modulos: Awaited<ReturnType<typeof iniciarApp>>["modulos"]
  let schema: typeof import("../../db/schema") & typeof import("./schema")
  let etq: typeof import("./etiquetas")
  let migrador: typeof import("../../migrador")
  let segredos: typeof import("../../segredos")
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
  const patch = (rota: ReturnType<typeof como>, id: string, dados: unknown) => rota(`/etiquetas/${id}`, { method: "PATCH", ...corpo(dados) })

  // ---- Dados de teste, direto no banco ----

  let n = 0
  const acompanhado = async (espacoId: string, nome: string, contas: [string, string][] = []) => {
    const [a] = await db.insert(schema.acompanhados).values({ espacoId, nome }).returning()
    for (const [plataforma, usuario] of contas) await db.insert(schema.perfis).values({ espacoId, acompanhadoId: a!.id, plataforma, usuario, nome: usuario })
    return a!
  }
  const anunciante = async (espacoId: string, nome: string, extras: Partial<typeof schema.perfis.$inferInsert> = {}) =>
    (await db.insert(schema.perfis).values({ espacoId, plataforma: "meta_ads", usuario: `pg${++n}`, nome, ...extras }).returning())[0]!
  const busca = async (espacoId: string, termo = "curso") =>
    (await db.insert(schema.buscasGoogle).values({ espacoId, termo, pais: "br", idioma: "pt", resultados: 30, status: "buscado" }).returning())[0]!
  const pagina = async (buscaId: string, url: string, tipo: string | null) =>
    (await db.insert(schema.paginasGoogle).values({ buscaId, posicao: ++n, url, dominio: new URL(url).hostname.replace(/^www\./, ""), tipo: tipo as never }).returning())[0]!
  const pedido = async (espacoId: string, tipo: "palavra" | "site", termo: string) =>
    (await db.insert(schema.pedidos).values({ espacoId, tipo, termo, limite: 10, status: "coletado" }).returning())[0]!
  const anuncio = async (pedidoId: string, perfil: { id: string; espacoId: string }) => {
    const [pub] = await db.insert(schema.publicacoes).values({ espacoId: perfil.espacoId, perfilId: perfil.id, externoId: `ad${++n}`, formato: "imagem" }).returning()
    await db.insert(schema.pedidoAnuncios).values({ pedidoId, publicacaoId: pub!.id })
    return pub!
  }
  const nova = async (espacoId: string, nome: string, extras: Partial<typeof schema.etiquetas.$inferInsert> = {}) =>
    (await db.insert(schema.etiquetas).values({ espacoId, nome, ...extras }).returning())[0]!

  const sincronizar = (projeto = A) => noProjeto(() => etq.sincronizarEtiquetas(), projeto)
  const etiquetaDe = async (nome: string, projeto = A) => {
    const [e] = await db.select().from(schema.etiquetas).where(drizzle.and(drizzle.eq(schema.etiquetas.nome, nome), drizzle.eq(schema.etiquetas.espacoId, projeto)))
    return e!
  }
  /** A estrela e a ocultação como estão gravadas no banco. */
  const estado = async (id: string) => {
    const [e] = await db.select().from(schema.etiquetas).where(drizzle.eq(schema.etiquetas.id, id))
    return { favorita: e!.favorita, favoritaManual: e!.favoritaManual, oculta: e!.oculta, ocultaManual: e!.ocultaManual }
  }
  const tarefasDeTipo = async () => db.select().from(schema.tarefas).where(drizzle.eq(schema.tarefas.tipo, "classificar_etiquetas"))
  const todasAsEtiquetas = async () => db.select().from(schema.etiquetas).orderBy(schema.etiquetas.id)

  beforeAll(async () => {
    const iniciado = await iniciarApp(["pesquisa"])
    app = iniciado.app
    db = iniciado.db
    modulos = iniciado.modulos
    schema = { ...(await import("../../db/schema")), ...(await import("./schema")) }
    drizzle = await import("drizzle-orm")
    etq = await import("./etiquetas")
    migrador = await import("../../migrador")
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
    openrouter.gerarJson.mockReset()
  })

  afterAll(limpar)

  describe("migração 0008_favoritas", () => {
    it("cria as colunas e marca como favorita toda etiqueta que já tinha acompanhado ligado, sem escolha da pessoa", async () => {
      const { sql } = drizzle
      const linhas = async (consulta: ReturnType<typeof sql>) => (await db.execute(consulta)) as unknown as Record<string, unknown>[]
      // Volta o banco ao estado de antes da 0008: sem as colunas e sem o registro de que ela rodou.
      await db.execute(sql`alter table etiquetas drop column favorita, drop column favorita_manual`)
      await db.execute(sql`delete from _migracoes where modulo = 'pesquisa' and arquivo = '0008_favoritas.sql'`)
      try {
        const ids = { comAcompanhado: crypto.randomUUID(), comDois: crypto.randomUUID(), semNinguem: crypto.randomUUID(), oculta: crypto.randomUUID(), doB: crypto.randomUUID(), soAnunciante: crypto.randomUUID() }
        for (const [chave, espaco, nome, oculta] of [
          ["comAcompanhado", A, "Pedro Sobral", false],
          ["comDois", A, "Maria Souza", false],
          ["semNinguem", A, "vivadehof.com.br", false],
          ["oculta", A, "Escondida", true],
          ["doB", B, "Joana Lima", false],
          ["soAnunciante", A, "Escola Alfa", false],
        ] as const) {
          await db.execute(sql`insert into etiquetas (id, espaco_id, nome, oculta) values (${ids[chave]}, ${espaco}, ${nome}, ${oculta})`)
        }
        const [pedro, mariaUm, mariaDois, escondida, joana] = [crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID()]
        for (const [id, espaco, nome, etiqueta] of [
          [pedro, A, "Pedro Sobral", ids.comAcompanhado],
          [mariaUm, A, "Maria Souza", ids.comDois],
          [mariaDois, A, "Maria S.", ids.comDois],
          [escondida, A, "Escondida", ids.oculta],
          [joana, B, "Joana Lima", ids.doB],
        ] as const) {
          await db.execute(sql`insert into acompanhados (id, espaco_id, nome, etiqueta_id) values (${id}, ${espaco}, ${nome}, ${etiqueta})`)
        }
        await db.execute(sql`insert into perfis (espaco_id, plataforma, usuario, nome, etiqueta_id) values (${A}, 'meta_ads', 'pgx', 'Escola Alfa', ${ids.soAnunciante})`)

        await migrador.aplicarMigracoes(modulos.map((m) => ({ id: m.id, pasta: m.migracoes })))

        const lidas = new Map((await linhas(sql`select id, favorita, favorita_manual, oculta from etiquetas`)).map((l) => [l.id as string, l]))
        // quem tem acompanhado ligado (em qualquer projeto, visível ou oculta) vira favorito, e nunca com escolha da pessoa
        for (const chave of ["comAcompanhado", "comDois", "oculta", "doB"] as const) expect(lidas.get(ids[chave]), chave).toMatchObject({ favorita: true, favorita_manual: false })
        // anunciante e domínio, sem acompanhado, não
        for (const chave of ["semNinguem", "soAnunciante"] as const) expect(lidas.get(ids[chave]), chave).toMatchObject({ favorita: false, favorita_manual: false })
        // a ocultação não muda
        expect(lidas.get(ids.oculta)).toMatchObject({ oculta: true })
        expect(lidas.get(ids.comAcompanhado)).toMatchObject({ oculta: false })
        expect(await migrador.migracoesAplicadas()).toMatchObject({ pesquisa: expect.arrayContaining(["0008_favoritas.sql"]) })
      } finally {
        // Se algo acima falhou antes da migração rodar, devolve o banco ao estado de depois dela para os outros arquivos de teste.
        await db.execute(sql`alter table etiquetas add column if not exists favorita boolean default false not null`)
        await db.execute(sql`alter table etiquetas add column if not exists favorita_manual boolean default false not null`)
        await db.execute(sql`insert into _migracoes (modulo, arquivo) values ('pesquisa', '0008_favoritas.sql') on conflict do nothing`)
      }
    })

    it("etiqueta nova nasce sem estrela e sem escolha da pessoa", async () => {
      const e = await nova(A, "Qualquer")
      expect(await estado(e.id)).toMatchObject({ favorita: false, favoritaManual: false })
    })
  })

  describe("sincronização", () => {
    it("acompanhado ligado a uma etiqueta nova nasce favorito; anunciante, domínio de página e pedido por site, não", async () => {
      await acompanhado(A, "Pedro Sobral", [["instagram", "pedrosobral"]])
      await anunciante(A, "Escola Alfa")
      const b = await busca(A)
      await pagina(b.id, "https://vivadehof.com.br/", "venda_direta")
      await pedido(A, "site", "clinicasol.com.br")
      await sincronizar()

      expect(await estado((await etiquetaDe("Pedro Sobral")).id)).toMatchObject({ favorita: true, favoritaManual: false })
      for (const nome of ["Escola Alfa", "vivadehof.com.br", "clinicasol.com.br"]) expect(await estado((await etiquetaDe(nome)).id), nome).toMatchObject({ favorita: false, favoritaManual: false })
      const lista = await json<EtiquetaApi[]>(await doA("/etiquetas?ocultas=1"))
      expect(lista.filter((e) => e.favorita).map((e) => e.nome)).toEqual(["Pedro Sobral"])
    })

    it("acompanhado que se liga a uma etiqueta que já existia (de um anunciante) a torna favorita", async () => {
      await anunciante(A, "Escola Alfa")
      await sincronizar()
      const antes = await etiquetaDe("Escola Alfa")
      expect(await estado(antes.id)).toMatchObject({ favorita: false })

      await acompanhado(A, "Escola Alfa", [["instagram", "escolaalfa"]])
      await sincronizar()
      expect((await todasAsEtiquetas()).map((e) => e.nome)).toEqual(["Escola Alfa"])
      expect(await estado(antes.id)).toMatchObject({ favorita: true, favoritaManual: false })
    })

    it("escolha manual vale mais: com a estrela tirada à mão, o acompanhado que chega não a recoloca", async () => {
      await anunciante(A, "Escola Alfa")
      await sincronizar()
      const e = await etiquetaDe("Escola Alfa")
      // tirar a estrela de quem nunca teve também é uma escolha
      expect((await patch(doA, e.id, { favorita: false })).status).toBe(200)

      await acompanhado(A, "Escola Alfa")
      await sincronizar()
      expect(await estado(e.id)).toMatchObject({ favorita: false, favoritaManual: true })
    })

    it("favoritar e desfavoritar à mão nunca é desfeito por rodadas seguintes, nem por acompanhados novos da mesma etiqueta", async () => {
      const doPedro = await acompanhado(A, "Pedro Sobral", [["instagram", "pedrosobral"]])
      await anunciante(A, "Escola Alfa")
      await sincronizar()
      const pedro = await etiquetaDe("Pedro Sobral")
      const alfa = await etiquetaDe("Escola Alfa")
      expect(await estado(pedro.id)).toMatchObject({ favorita: true })

      await patch(doA, pedro.id, { favorita: false })
      await patch(doA, alfa.id, { favorita: true })
      // várias rodadas, uma conta nova, outro acompanhado com o mesmo nome (cai na mesma etiqueta) e mais um anúncio da Alfa
      await sincronizar()
      await db.insert(schema.perfis).values({ espacoId: A, acompanhadoId: doPedro.id, plataforma: "tiktok", usuario: "pedro.sobral", nome: "pedro.sobral" })
      await acompanhado(A, "Pedro Sobral", [["youtube", "@PedroSobral"]])
      await anunciante(A, "Escola Alfa")
      await sincronizar()
      await sincronizar()
      await json<EtiquetaApi[]>(await doA("/etiquetas"))

      expect(await estado(pedro.id)).toMatchObject({ favorita: false, favoritaManual: true })
      expect(await estado(alfa.id)).toMatchObject({ favorita: true, favoritaManual: true })
      const lista = await json<EtiquetaApi[]>(await doA("/etiquetas"))
      expect(lista.map((e) => [e.nome, e.favorita])).toEqual([
        ["Escola Alfa", true],
        ["Pedro Sobral", false],
      ])

      // e marcar de novo, depois de desmarcar, também vale
      expect((await json<EtiquetaApi>(await patch(doA, pedro.id, { favorita: true }))).favorita).toBe(true)
      await sincronizar()
      expect(await estado(pedro.id)).toMatchObject({ favorita: true, favoritaManual: true })
    })

    it("é idempotente: rodar de novo não muda nenhuma etiqueta", async () => {
      await acompanhado(A, "Pedro Sobral", [["instagram", "pedrosobral"]])
      await acompanhado(A, "Maria Souza")
      await anunciante(A, "Escola Alfa")
      await sincronizar()
      const antes = await todasAsEtiquetas()
      await sincronizar()
      await sincronizar()
      expect(await todasAsEtiquetas()).toEqual(antes)
      expect(antes.filter((e) => e.favorita).map((e) => e.nome).sort()).toEqual(["Maria Souza", "Pedro Sobral"])
    })

    it("cada projeto tem as suas estrelas: sincronizar o B não mexe nas etiquetas do A, e a escolha do A não vale para o B", async () => {
      await anunciante(A, "Pedro Sobral")
      await sincronizar(A)
      const doProjetoA = await etiquetaDe("Pedro Sobral", A)
      await patch(doA, doProjetoA.id, { favorita: false })

      await acompanhado(B, "Pedro Sobral")
      await sincronizar(B)
      const doProjetoB = await etiquetaDe("Pedro Sobral", B)
      expect(doProjetoB.id).not.toBe(doProjetoA.id)
      expect(await estado(doProjetoB.id)).toMatchObject({ favorita: true, favoritaManual: false })
      expect(await estado(doProjetoA.id)).toMatchObject({ favorita: false, favoritaManual: true })
    })
  })

  describe("PATCH /etiquetas/:id com favorita", () => {
    it("grava a estrela como escolha da pessoa e devolve `favorita`; sem o campo, nada muda", async () => {
      const e = await nova(A, "Escola Alfa")
      const marcada = await patch(doA, e.id, { favorita: true })
      expect(marcada.status).toBe(200)
      expect(await json<EtiquetaApi>(marcada)).toMatchObject({ id: e.id, nome: "Escola Alfa", favorita: true, oculta: false })
      expect(await estado(e.id)).toMatchObject({ favorita: true, favoritaManual: true })

      expect((await json<EtiquetaApi>(await patch(doA, e.id, { nome: "Escola Alfa 2" }))).favorita).toBe(true)
      expect(await estado(e.id)).toMatchObject({ favorita: true, favoritaManual: true })

      const tirada = await patch(doA, e.id, { favorita: false })
      expect(await json<EtiquetaApi>(tirada)).toMatchObject({ favorita: false })
      expect(await estado(e.id)).toMatchObject({ favorita: false, favoritaManual: true })
      // GET também traz o campo
      expect((await json<EtiquetaApi>(await doA(`/etiquetas/${e.id}`))).favorita).toBe(false)
    })

    it("favoritar não mexe em nome, tipo e ocultação de uma etiqueta que já aparece", async () => {
      const e = await nova(A, "Escola Alfa", { tipo: "negocio" })
      await patch(doA, e.id, { favorita: true })
      const [linha] = await db.select().from(schema.etiquetas).where(drizzle.eq(schema.etiquetas.id, e.id))
      expect(linha).toMatchObject({ nome: "Escola Alfa", nomeManual: false, tipo: "negocio", tipoManual: false, oculta: false, ocultaManual: false })
      // desfavoritar também não esconde
      await patch(doA, e.id, { favorita: false })
      expect(await estado(e.id)).toMatchObject({ oculta: false, ocultaManual: false })
    })

    it("favoritar uma etiqueta oculta a torna visível, como escolha da pessoa, e ela passa a aparecer na lista", async () => {
      const b = await busca(A)
      await pagina(b.id, "https://vivadehof.com.br/", "venda_direta")
      await sincronizar()
      const e = await etiquetaDe("vivadehof.com.br")
      expect(e.oculta).toBe(true)
      expect((await json<EtiquetaApi[]>(await doA("/etiquetas"))).map((x) => x.id)).not.toContain(e.id)

      const r = await patch(doA, e.id, { favorita: true })
      expect(await json<EtiquetaApi>(r)).toMatchObject({ favorita: true, oculta: false })
      expect(await estado(e.id)).toMatchObject({ favorita: true, favoritaManual: true, oculta: false, ocultaManual: true })
      expect((await json<EtiquetaApi[]>(await doA("/etiquetas"))).map((x) => x.id)).toContain(e.id)
      // e a sincronização seguinte não a esconde de novo
      await sincronizar()
      expect(await estado(e.id)).toMatchObject({ oculta: false })
    })

    it("favoritar uma etiqueta que a pessoa já tinha ocultado a torna visível e mantém a escolha de ocultação como da pessoa", async () => {
      const e = await nova(A, "Escondida", { oculta: true, ocultaManual: true })
      await patch(doA, e.id, { favorita: true })
      expect(await estado(e.id)).toMatchObject({ favorita: true, oculta: false, ocultaManual: true })
    })

    it("a etiqueta que passa a aparecer sem tipo entra na fila de classificação, uma vez só", async () => {
      const b = await busca(A)
      await pagina(b.id, "https://vivadehof.com.br/", "venda_direta")
      await sincronizar()
      const e = await etiquetaDe("vivadehof.com.br")
      expect(await tarefasDeTipo()).toHaveLength(0)
      await patch(doA, e.id, { favorita: true })
      const tarefas = await tarefasDeTipo()
      expect(tarefas).toHaveLength(1)
      expect((tarefas[0]!.carga as { etiquetaIds: string[] }).etiquetaIds).toEqual([e.id])
      // favoritar e desfavoritar de novo não enfileira outra
      await patch(doA, e.id, { favorita: false })
      await patch(doA, e.id, { favorita: true })
      expect(await tarefasDeTipo()).toHaveLength(1)
    })

    it("se o mesmo pedido manda favoritar e ocultar, a estrela vence (favorito nunca fica escondido); ocultar sozinho continua valendo", async () => {
      const e = await nova(A, "Escola Alfa")
      const r = await patch(doA, e.id, { favorita: true, oculta: true })
      expect(await json<EtiquetaApi>(r)).toMatchObject({ favorita: true, oculta: false })
      // quem já é favorito pode ser ocultado à mão (a página mostra os ocultos com o interruptor), e continua favorito
      await patch(doA, e.id, { oculta: true })
      expect(await estado(e.id)).toMatchObject({ favorita: true, oculta: true, ocultaManual: true })
      expect((await json<EtiquetaApi[]>(await doA("/etiquetas?ocultas=1"))).find((x) => x.id === e.id)).toMatchObject({ favorita: true, oculta: true })
    })

    it("recusa valor que não é verdadeiro ou falso (400) e etiqueta que não existe (404)", async () => {
      const e = await nova(A, "Escola Alfa")
      for (const ruim of [{ favorita: "sim" }, { favorita: 1 }, { favorita: null }]) expect((await patch(doA, e.id, ruim)).status, JSON.stringify(ruim)).toBe(400)
      expect(await estado(e.id)).toMatchObject({ favorita: false, favoritaManual: false })
      expect((await patch(doA, "dddddddd-dddd-4ddd-8ddd-dddddddddddd", { favorita: true })).status).toBe(404)
      expect((await patch(doA, "nao-e-uuid", { favorita: true })).status).toBe(400)
    })

    it("etiqueta de outro projeto é 404, nas duas direções, e nada muda nela", async () => {
      const doProjetoA = await nova(A, "Escola Alfa")
      const doProjetoB = await nova(B, "Joana Lima", { oculta: true })
      expect((await patch(doB, doProjetoA.id, { favorita: true })).status).toBe(404)
      expect((await patch(doA, doProjetoB.id, { favorita: true })).status).toBe(404)
      expect(await estado(doProjetoA.id)).toMatchObject({ favorita: false, favoritaManual: false })
      expect(await estado(doProjetoB.id)).toMatchObject({ favorita: false, favoritaManual: false, oculta: true, ocultaManual: false })
      expect((await json<EtiquetaApi[]>(await doB("/etiquetas?ocultas=1"))).map((e) => e.id)).toEqual([doProjetoB.id])
      // do próprio projeto funciona
      expect((await patch(doB, doProjetoB.id, { favorita: true })).status).toBe(200)
    })
  })

  describe("GET /etiquetas: ordem", () => {
    /** Uma etiqueta com `quantos` pedidos por palavra com anúncio de um anunciante dela. */
    const comAnuncios = async (nome: string, quantos: number, extras: Partial<typeof schema.etiquetas.$inferInsert> = {}) => {
      const e = await nova(A, nome, extras)
      const perfil = await anunciante(A, nome, { etiquetaId: e.id })
      for (let i = 0; i < quantos; i++) await anuncio((await pedido(A, "palavra", `${nome} ${i}`)).id, perfil)
      return e
    }

    it("favoritas primeiro, mesmo as menos cheias; em cada grupo, as mais cheias e depois por nome; nome igual desempata pelo id", async () => {
      await comAnuncios("Alfa cheia", 3)
      const beta = await comAnuncios("Beta", 1, { favorita: true })
      const carla = await comAnuncios("Carla", 1, { favorita: true, favoritaManual: true })
      const zeta = await nova(A, "Zeta", { favorita: true })
      const gemeaUm = await nova(A, "Gêmea", { favorita: true })
      const gemeaDois = await nova(A, "Gêmea", { favorita: true })
      const oculta = await nova(A, "Oculta favorita", { favorita: true, oculta: true })
      const [primeiraGemea, segundaGemea] = [gemeaUm.id, gemeaDois.id].sort()

      const lista = await json<EtiquetaApi[]>(await doA("/etiquetas"))
      expect(lista.map((e) => e.id)).toEqual([beta.id, carla.id, primeiraGemea, segundaGemea, zeta.id, (await etiquetaDe("Alfa cheia")).id])
      expect(lista.map((e) => e.favorita)).toEqual([true, true, true, true, true, false])
      // a mesma ordem a cada chamada
      expect((await json<EtiquetaApi[]>(await doA("/etiquetas"))).map((e) => e.id)).toEqual(lista.map((e) => e.id))

      // as ocultas só entram quando pedidas, e a oculta favorita fica entre as favoritas
      const comOcultas = await json<EtiquetaApi[]>(await doA("/etiquetas?ocultas=1"))
      expect(comOcultas.map((e) => e.id)).toEqual([beta.id, carla.id, primeiraGemea, segundaGemea, oculta.id, zeta.id, (await etiquetaDe("Alfa cheia")).id])
    })

    it("sem nenhuma favorita, a ordem é a de antes: mais cheias primeiro e depois por nome", async () => {
      await comAnuncios("Beta", 1)
      await comAnuncios("Alfa", 1)
      await comAnuncios("Cheia", 3)
      await nova(A, "Vazia")
      const lista = await json<EtiquetaApi[]>(await doA("/etiquetas"))
      expect(lista.map((e) => e.nome)).toEqual(["Cheia", "Alfa", "Beta", "Vazia"])
      expect(lista.every((e) => !e.favorita)).toBe(true)
    })

    it("marcar a estrela leva a etiqueta para o topo, e tirar a devolve ao lugar de antes", async () => {
      await comAnuncios("Cheia", 3)
      const vazia = await nova(A, "Vazia")
      expect((await json<EtiquetaApi[]>(await doA("/etiquetas"))).map((e) => e.nome)).toEqual(["Cheia", "Vazia"])
      await patch(doA, vazia.id, { favorita: true })
      expect((await json<EtiquetaApi[]>(await doA("/etiquetas"))).map((e) => e.nome)).toEqual(["Vazia", "Cheia"])
      await patch(doA, vazia.id, { favorita: false })
      expect((await json<EtiquetaApi[]>(await doA("/etiquetas"))).map((e) => e.nome)).toEqual(["Cheia", "Vazia"])
    })
  })

  describe("juntar", () => {
    const juntar = async (origem: { id: string }, destino: { id: string }) => {
      const r = await doA(`/etiquetas/${origem.id}/juntar`, { method: "POST", ...corpo({ comId: destino.id }) })
      expect(r.status).toBe(200)
      expect((await json<EtiquetaApi>(r)).id).toBe(destino.id)
      return estado(destino.id)
    }
    interface Estrela {
      favorita: boolean
      favoritaManual: boolean
    }
    const estrela = (favorita: boolean, favoritaManual = false): Estrela => ({ favorita, favoritaManual })

    it.each<[string, Estrela, Estrela, Estrela]>([
      ["origem favorita, destino não: o destino passa a favorito", estrela(false), estrela(true), estrela(true)],
      ["destino favorito, origem não: continua favorito", estrela(true), estrela(false), estrela(true)],
      ["nenhum dos dois: continua sem estrela", estrela(false), estrela(false), estrela(false)],
      ["destino sem estrela por escolha da pessoa, origem favorita: vale a escolha do destino", estrela(false, true), estrela(true), estrela(false, true)],
      ["destino favorito por escolha da pessoa, origem sem estrela: continua favorito", estrela(true, true), estrela(false), estrela(true, true)],
      ["origem favoritada à mão, destino sem escolha: favorito, e a escolha agora é da pessoa", estrela(false), estrela(true, true), estrela(true, true)],
      ["origem desfavoritada à mão, destino sem estrela: sem estrela, e a escolha agora é da pessoa", estrela(false), estrela(false, true), estrela(false, true)],
    ])("%s", async (_nome, destino, origem, esperado) => {
      const d = await nova(A, "Destino", destino)
      const o = await nova(A, "Origem", origem)
      expect(await juntar(o, d)).toMatchObject(esperado)
      expect(await db.select().from(schema.etiquetas).where(drizzle.eq(schema.etiquetas.id, o.id))).toHaveLength(0)
    })

    it("junção de verdade: o anunciante junto ao acompanhado herda a estrela, e a sincronização seguinte não muda nada", async () => {
      await acompanhado(A, "Pedro Sobral", [["instagram", "pedrosobral"]])
      await anunciante(A, "Mentoria PS")
      await sincronizar()
      const pedro = await etiquetaDe("Pedro Sobral")
      const mentoria = await etiquetaDe("Mentoria PS")
      expect(await estado(pedro.id)).toMatchObject({ favorita: true })
      expect(await estado(mentoria.id)).toMatchObject({ favorita: false })

      // a favorita dentro da que não era: o destino (anunciante) passa a favorito, com o nome dele
      expect(await juntar(pedro, mentoria)).toMatchObject({ favorita: true, favoritaManual: false })
      expect((await etiquetaDe("Mentoria PS")).favorita).toBe(true)
      const antes = await todasAsEtiquetas()
      await sincronizar()
      expect(await todasAsEtiquetas()).toEqual(antes)
    })

    it("junção de verdade no outro sentido: a que não era favorita dentro da favorita deixa a favorita como está", async () => {
      await acompanhado(A, "Pedro Sobral", [["instagram", "pedrosobral"]])
      await anunciante(A, "Mentoria PS")
      await sincronizar()
      const pedro = await etiquetaDe("Pedro Sobral")
      const mentoria = await etiquetaDe("Mentoria PS")
      expect(await juntar(mentoria, pedro)).toMatchObject({ favorita: true, favoritaManual: false })
    })

    it("o acompanhado que muda de etiqueta na junção não a recoloca como favorita se a pessoa tirou a estrela do destino", async () => {
      await acompanhado(A, "Pedro Sobral", [["instagram", "pedrosobral"]])
      await anunciante(A, "Mentoria PS")
      await sincronizar()
      const pedro = await etiquetaDe("Pedro Sobral")
      const mentoria = await etiquetaDe("Mentoria PS")
      await patch(doA, mentoria.id, { favorita: false })
      expect(await juntar(pedro, mentoria)).toMatchObject({ favorita: false, favoritaManual: true })
      await sincronizar()
      expect(await estado(mentoria.id)).toMatchObject({ favorita: false, favoritaManual: true })
    })
  })

  describe("selos nas listas", () => {
    /** Escola Alfa (favorita) e Beta Ads, os dois com anúncio no pedido `palavra` (Beta com mais anúncios), as duas com página na `busca`. */
    const cenario = async () => {
      const alfa = await anunciante(A, "Escola Alfa")
      const beta = await anunciante(A, "Beta Ads")
      const palavra = await pedido(A, "palavra", "curso")
      await anuncio(palavra.id, alfa)
      for (let i = 0; i < 3; i++) await anuncio(palavra.id, beta)
      const site = await pedido(A, "site", "outraescola.com.br")
      await anuncio(site.id, beta)
      const b = await busca(A, "curso de inglês")
      await pagina(b.id, "https://escolaalfa.com.br/", "venda_direta")
      await pagina(b.id, "https://betaads.com.br/", "venda_direta")
      await pagina(b.id, "https://betaads.com.br/blog", "conteudo")
      const pedro = await acompanhado(A, "Pedro Sobral", [["instagram", "pedrosobral"]])
      const maria = await acompanhado(A, "Maria Souza")
      await sincronizar()
      await patch(doA, (await etiquetaDe("Escola Alfa")).id, { favorita: true })
      await patch(doA, (await etiquetaDe("Maria Souza")).id, { favorita: false })
      return { alfa, beta, palavra, site, b, pedro, maria }
    }

    it("pedidos, buscas do Google e acompanhados trazem `favorita` em cada selo, com as favoritas primeiro", async () => {
      const c = await cenario()
      const alfa = (await etiquetaDe("Escola Alfa")).id
      const beta = (await etiquetaDe("Beta Ads")).id
      const pedro = (await etiquetaDe("Pedro Sobral")).id
      const maria = (await etiquetaDe("Maria Souza")).id

      // Beta tem mais anúncios (3 contra 1), mas a Alfa é favorita e vem primeiro
      const pedidos = await json<ComSelos[]>(await doA("/pedidos"))
      expect(pedidos.find((p) => p.id === c.palavra.id)).toMatchObject({
        etiquetas: [
          { id: alfa, nome: "Escola Alfa", tipo: null, favorita: true },
          { id: beta, nome: "Beta Ads", tipo: null, favorita: false },
        ],
        etiquetasMais: 0,
      })
      // no pedido por site, o domínio pesquisado vem primeiro e depois o anunciante; nenhum dos dois tem estrela
      const doSite = pedidos.find((p) => p.id === c.site.id)!
      expect(doSite.etiquetas.map((e) => [e.nome, e.favorita])).toEqual([
        ["outraescola.com.br", false],
        ["Beta Ads", false],
      ])

      const buscas = await json<ComSelos[]>(await doA("/buscas-google"))
      expect(buscas.find((b) => b.id === c.b.id)!.etiquetas).toEqual([
        { id: alfa, nome: "Escola Alfa", tipo: null, favorita: true },
        { id: beta, nome: "Beta Ads", tipo: null, favorita: false },
      ])

      const acompanhados = await json<ComSelos[]>(await doA("/acompanhados"))
      expect(acompanhados.find((a) => a.id === c.pedro.id)!.etiquetas).toEqual([{ id: pedro, nome: "Pedro Sobral", tipo: null, favorita: true }])
      expect(acompanhados.find((a) => a.id === c.maria.id)!.etiquetas).toEqual([{ id: maria, nome: "Maria Souza", tipo: null, favorita: false }])

      // o filtro por etiqueta não muda, e os selos continuam com `favorita` e na mesma ordem
      const filtrado = await json<ComSelos[]>(await doA(`/pedidos?etiqueta=${beta}`))
      expect(filtrado.map((p) => p.id).sort()).toEqual([c.palavra.id, c.site.id].sort())
      expect(filtrado.find((p) => p.id === c.palavra.id)!.etiquetas.map((e) => e.favorita)).toEqual([true, false])
    })

    it("o selo da etiqueta que perdeu a estrela volta a seguir só a frequência", async () => {
      const c = await cenario()
      await patch(doA, (await etiquetaDe("Escola Alfa")).id, { favorita: false })
      const pedidos = await json<ComSelos[]>(await doA("/pedidos"))
      expect(pedidos.find((p) => p.id === c.palavra.id)!.etiquetas.map((e) => e.nome)).toEqual(["Beta Ads", "Escola Alfa"])
    })

    it("a etiqueta do próprio pedido por site vem antes das outras, mas depois de uma favorita", async () => {
      const dono = await anunciante(A, "Outra Escola")
      const site = await pedido(A, "site", "outraescola.com.br")
      await anuncio(site.id, dono)
      const famosa = await anunciante(A, "Pedro Sobral")
      await anuncio(site.id, famosa)
      await sincronizar()
      // o domínio pesquisado e o anunciante dele têm a mesma chave (outraescola): são a mesma etiqueta, a do próprio pedido por site
      expect((await etiquetaDe("Outra Escola")).favorita).toBe(false)
      const sem = await json<ComSelos[]>(await doA("/pedidos"))
      expect(sem.find((p) => p.id === site.id)!.etiquetas.map((e) => e.nome)).toEqual(["Outra Escola", "Pedro Sobral"])
      await patch(doA, (await etiquetaDe("Pedro Sobral")).id, { favorita: true })
      const com = await json<ComSelos[]>(await doA("/pedidos"))
      expect(com.find((p) => p.id === site.id)!.etiquetas.map((e) => e.nome)).toEqual(["Pedro Sobral", "Outra Escola"])
    })

    it("até 6 selos: as favoritas entram primeiro, e `etiquetasMais` conta as que ficaram de fora, sem as ocultas", async () => {
      const grande = await pedido(A, "palavra", "mercado")
      // Anúncios de cada marca no pedido: A 8, B 7, C 6, D 5, E 4, F 3, G 2 e H 1.
      const pesos = [8, 7, 6, 5, 4, 3, 2, 1]
      for (const [i, peso] of pesos.entries()) {
        const perfil = await anunciante(A, `Nome ${String.fromCharCode(65 + i).repeat(4)}`)
        for (let k = 0; k < peso; k++) await anuncio(grande.id, perfil)
      }
      await sincronizar()
      const selosDoPedido = async () => (await json<ComSelos[]>(await doA("/pedidos"))).find((p) => p.id === grande.id)!
      const nomes = async () => (await selosDoPedido()).etiquetas.map((e) => e.nome)

      expect(await nomes()).toEqual(["Nome AAAA", "Nome BBBB", "Nome CCCC", "Nome DDDD", "Nome EEEE", "Nome FFFF"])
      expect((await selosDoPedido()).etiquetasMais).toBe(2)

      // a H (a menos frequente) e a G viram favoritas: entram na frente e empurram as mais frequentes para fora
      await patch(doA, (await etiquetaDe("Nome HHHH")).id, { favorita: true })
      await patch(doA, (await etiquetaDe("Nome GGGG")).id, { favorita: true })
      const comFavoritas = await selosDoPedido()
      expect(comFavoritas.etiquetas.map((e) => e.nome)).toEqual(["Nome GGGG", "Nome HHHH", "Nome AAAA", "Nome BBBB", "Nome CCCC", "Nome DDDD"])
      expect(comFavoritas.etiquetas.map((e) => e.favorita)).toEqual([true, true, false, false, false, false])
      expect(comFavoritas.etiquetasMais).toBe(2)

      // esconder uma favorita tira o selo dela e do total de fora; esconder uma que ficou de fora baixa o total
      await patch(doA, (await etiquetaDe("Nome GGGG")).id, { oculta: true })
      await patch(doA, (await etiquetaDe("Nome FFFF")).id, { oculta: true })
      const escondidas = await selosDoPedido()
      expect(escondidas.etiquetas.map((e) => e.nome)).toEqual(["Nome HHHH", "Nome AAAA", "Nome BBBB", "Nome CCCC", "Nome DDDD", "Nome EEEE"])
      expect(escondidas.etiquetasMais).toBe(0)
    })
  })

  describe("isolamento", () => {
    it("o projeto B não vê a estrela do A, e GET /etiquetas do B não traz nada do A", async () => {
      const doProjetoA = await nova(A, "Escola Alfa", { favorita: true, favoritaManual: true })
      expect((await doB(`/etiquetas/${doProjetoA.id}`)).status).toBe(404)
      expect(await json<EtiquetaApi[]>(await doB("/etiquetas?ocultas=1"))).toEqual([])
      expect((await json<EtiquetaApi[]>(await doA("/etiquetas"))).map((e) => [e.nome, e.favorita])).toEqual([["Escola Alfa", true]])
    })
  })
})
