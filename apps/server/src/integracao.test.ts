/**
 * Teste de integração: passa pela API e pelo banco de verdade, com o Apify de mentira.
 * Só roda com TESTE_BANCO=1 e DATABASE_URL apontando para um banco chamado clonador_teste_int (ele APAGA as tabelas a cada teste),
 * para nunca tocar nos seus dados nem no banco da semente de teste:
 *
 *   docker exec clonador-postgres psql -U clonador -d postgres -c "create database clonador_teste_int"
 *   TESTE_BANCO=1 DATABASE_URL=postgres://clonador:clonador@localhost:5433/clonador_teste_int pnpm --filter server test
 */
import { mkdtempSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { Hono } from "hono"
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

const ligado = Boolean(process.env.TESTE_BANCO)
if (ligado) {
  if (!/\/clonador_teste_int(\?|$)/.test(process.env.DATABASE_URL ?? "")) {
    throw new Error("TESTE_BANCO exige DATABASE_URL de um banco chamado clonador_teste_int.")
  }
  process.env.STORAGE_DIR = mkdtempSync(join(tmpdir(), "clonador-int-"))
}

const apify = vi.hoisted(() => ({
  iniciarColetaAnuncios: vi.fn(),
  esperarColeta: vi.fn(),
  baixarItens: vi.fn(),
}))
vi.mock("./providers/apify", () => apify)

const segundos = (iso: string) => Math.floor(new Date(iso).getTime() / 1000)
const anuncio = (id: string, pagina: string, destino: string, extra: Record<string, unknown> = {}) => ({
  adArchiveID: id,
  pageID: pagina,
  pageName: `Anunciante ${pagina}`,
  isActive: true,
  startDate: segundos("2026-09-01T10:00:00Z"),
  collationCount: 1,
  snapshot: {
    caption: new URL(destino).hostname,
    displayFormat: "IMAGE",
    title: "Botox com avaliação grátis",
    body: { text: "Agende sua avaliação esta semana." },
    linkUrl: destino,
    images: [{ originalImageUrl: `https://scontent.xx.fbcdn.net/${id}.jpg` }],
    videos: [],
    cards: [],
  },
  ...extra,
})

describe.skipIf(!ligado)("pedidos de anúncios, de ponta a ponta", () => {
  let app: Hono
  let db: typeof import("./db").db
  let schema: typeof import("./db/schema")
  let coletarAnuncios: typeof import("./jobs/coletar-anuncios").coletarAnuncios
  let segredos: typeof import("./segredos")
  let sql: typeof import("drizzle-orm").sql
  let eq: typeof import("drizzle-orm").eq

  const pedir = (caminho: string, init: RequestInit = {}) =>
    app.request(`/api${caminho}`, { ...init, headers: { Host: "localhost", "Content-Type": "application/json", ...init.headers } })
  const criar = async (corpo: Record<string, unknown>) => {
    const r = await pedir("/pedidos", { method: "POST", body: JSON.stringify(corpo) })
    return { status: r.status, corpo: (await r.json()) as { id?: string; erro?: string } }
  }
  const rodarColeta = async () => {
    const [tarefa] = await db.select().from(schema.tarefas).where(eq(schema.tarefas.tipo, "coletar_anuncios"))
    await coletarAnuncios(tarefa!)
  }

  beforeAll(async () => {
    const banco = await import("./db")
    await banco.prepararBanco()
    db = banco.db
    schema = await import("./db/schema")
    ;({ sql, eq } = await import("drizzle-orm"))
    ;({ coletarAnuncios } = await import("./jobs/coletar-anuncios"))
    segredos = await import("./segredos")
    const { api } = await import("./routes/api")
    app = new Hono().route("/api", api)
    await segredos.guardarSegredo("apify", "token-de-teste-123")
    await segredos.guardarSegredo("openrouter", "chave-de-teste-123")
  })

  beforeEach(async () => {
    await db.execute(sql`truncate pedidos, pedido_anuncios, publicacoes, perfis, tarefas, custos, ajustes, materiais, marcas, clones, clone_imagens cascade`)
    apify.iniciarColetaAnuncios.mockReset().mockResolvedValue({ id: "run-1", status: "RUNNING", defaultDatasetId: "ds-1" })
    apify.esperarColeta.mockReset().mockResolvedValue({ id: "run-1", status: "SUCCEEDED", defaultDatasetId: "ds-1", usageTotalUsd: 0.0174 })
    apify.baixarItens.mockReset().mockResolvedValue([])
  })

  it("busca por site: coleta, guarda só quem leva ao site, baixa mídia, registra custo e agrupa por destino", async () => {
    apify.baixarItens.mockResolvedValue([
      anuncio("7000000000001", "111", "https://clinicasol.com.br/botox?utm_source=fb"),
      anuncio("7000000000002", "222", "https://www.clinicasol.com.br/botox/"),
      anuncio("7000000000003", "333", "https://outrosite.com/oferta"),
    ])
    const r = await criar({ tipo: "site", termo: "https://www.ClinicaSol.com.br/botox", limite: 10 })
    expect(r.status).toBe(202)

    await rodarColeta()
    // Busca por site pede o dobro de anúncios e abre a Ad Library com o domínio.
    const pedido = apify.iniciarColetaAnuncios.mock.calls[0]![0] as { urls: string[]; limitePorUrl: number; tetoUsd: number }
    expect(new URL(pedido.urls[0]!).searchParams.get("q")).toBe("clinicasol.com.br")
    expect(pedido.limitePorUrl).toBe(20)
    expect(pedido.tetoUsd).toBeGreaterThanOrEqual(0.05)

    const pubs = await db.select().from(schema.publicacoes)
    expect(pubs.map((p) => p.externoId).sort()).toEqual(["7000000000001", "7000000000002"])
    expect(pubs.every((p) => p.anuncio?.dominio === "clinicasol.com.br")).toBe(true)
    const adv = await db.select().from(schema.perfis)
    expect(adv.every((p) => p.plataforma === "meta_ads")).toBe(true)
    const baixar = await db.select().from(schema.tarefas).where(eq(schema.tarefas.tipo, "baixar_midia"))
    expect(baixar).toHaveLength(2)
    expect((baixar[0]!.carga as { capaUrl: string }).capaUrl).toMatch(/^https:\/\/scontent\.xx\.fbcdn\.net\//)
    const [custo] = await db.select().from(schema.custos)
    expect(custo).toMatchObject({ provedor: "apify", modelo: "facebook-ads-scraper", usd: "0.017400" })

    const lista = (await (await pedir("/pedidos?tipo=site")).json()) as { id: string; status: string; total: number; anunciantes: number; ativos: number }[]
    expect(lista).toHaveLength(1)
    expect(lista[0]).toMatchObject({ status: "coletado", total: 2, anunciantes: 2, ativos: 2 })

    const detalhe = (await (await pedir(`/pedidos/${r.corpo.id}`)).json()) as {
      anuncios: { diasNoAr: number; notaAnuncio: number | null }[]
      destinos: { chave: string; anuncios: number }[]
      progresso: { emAndamento: number; coletando: boolean }
      resumo: { total: number }
      titulosRepetidos: { anuncios: number }[]
    }
    expect(detalhe.anuncios).toHaveLength(2)
    expect(detalhe.anuncios[0]!.diasNoAr).toBeGreaterThan(0)
    expect(detalhe.destinos).toEqual([expect.objectContaining({ chave: "clinicasol.com.br/botox", anuncios: 2 })])
    expect(detalhe.titulosRepetidos[0]!.anuncios).toBe(2)
    expect(detalhe.progresso).toMatchObject({ coletando: false, emAndamento: 2 })
    expect(detalhe.resumo.total).toBe(2)
  })

  it("o Orgânico não mostra anunciantes da Ad Library", async () => {
    apify.baixarItens.mockResolvedValue([anuncio("7000000000001", "111", "https://a.com/x")])
    await criar({ tipo: "palavra", termo: "botox", limite: 5 })
    await rodarColeta()
    const perfis = (await (await pedir("/perfis")).json()) as unknown[]
    expect(perfis).toEqual([])
  })

  it("depois da leitura, dá nota pelo tempo no ar e sugere os melhores", async () => {
    const inicios = ["2026-06-01", "2026-08-01", "2026-09-10", "2026-09-28"]
    apify.baixarItens.mockResolvedValue(
      inicios.map((d, i) => anuncio(`700000000010${i}`, `10${i}`, "https://a.com/x", { startDate: segundos(`${d}T10:00:00Z`) })),
    )
    const r = await criar({ tipo: "palavra", termo: "botox, lipo", limite: 10, incluirVideos: false })
    await rodarColeta()
    expect(new URL((apify.iniciarColetaAnuncios.mock.calls[0]![0] as { urls: string[] }).urls[0]!).searchParams.get("media_type")).toBe("image")
    await db.update(schema.publicacoes).set({
      statusLeitura: "lida",
      classificacao: { labels: { gancho: { valor: "pergunta", confianca: 0.9 } } },
    })
    const d = (await (await pedir(`/pedidos/${r.corpo.id}`)).json()) as {
      anuncios: { externoId: string; notaAnuncio: number | null }[]
      sugeridos: string[]
      progresso: { lidas: number; emAndamento: number }
    }
    const notas = Object.fromEntries(d.anuncios.map((a) => [a.externoId, a.notaAnuncio]))
    expect(notas["7000000000100"]).toBeGreaterThan(notas["7000000000103"]!)
    expect(d.sugeridos).toHaveLength(4)
    expect(d.progresso).toMatchObject({ lidas: 4, emAndamento: 0 })
  })

  it("busca sem resultado marca o pedido como falhou, com o motivo", async () => {
    const r = await criar({ tipo: "palavra", termo: "palavra que ninguém usa", limite: 5 })
    await expect(rodarColeta()).rejects.toThrow(/não devolveu anúncios/)
    const d = (await (await pedir(`/pedidos/${r.corpo.id}`)).json()) as { pedido: { status: string }; progresso: { erroColeta: string } }
    expect(d.pedido.status).toBe("falhou")
    expect(d.progresso.erroColeta).toMatch(/não devolveu anúncios/)
  })

  it("recusa pedido inválido sem criar nada nem gastar", async () => {
    expect((await criar({ tipo: "site", termo: "não é site", limite: 10 })).status).toBe(400)
    expect((await criar({ tipo: "palavra", termo: " , ", limite: 10 })).status).toBe(400)
    expect((await criar({ tipo: "palavra", termo: "botox", limite: 1 })).status).toBe(400)
    await segredos.removerSegredo("openrouter")
    const semChave = await criar({ tipo: "palavra", termo: "botox", limite: 10 })
    await segredos.guardarSegredo("openrouter", "chave-de-teste-123")
    expect(semChave.status).toBe(409)
    expect(semChave.corpo.erro).toMatch(/OpenRouter/)
    expect(await db.select().from(schema.pedidos)).toHaveLength(0)
    expect(apify.iniciarColetaAnuncios).not.toHaveBeenCalled()
  })

  it("estimativa, custos e lista de clones respondem mesmo vazios", async () => {
    const e = (await (await pedir("/pedidos/estimativa?tipo=site&limite=50&incluirVideos=false")).json()) as { coletaUsd: number; chaves: Record<string, boolean> }
    expect(e.coletaUsd).toBeCloseTo(0.58, 4)
    expect(e.chaves.apify).toBe(true)
    const custos = (await (await pedir("/custos")).json()) as { porProvedor: unknown[]; porDia: unknown[]; recentes: unknown[]; mesUsd: number }
    expect(custos.porProvedor).toEqual([])
    expect(custos.mesUsd).toBe(0)
    expect(await (await pedir("/clones")).json()).toEqual([])
  })

  it("apagar o pedido tira da lista e mantém os anúncios guardados", async () => {
    apify.baixarItens.mockResolvedValue([anuncio("7000000000001", "111", "https://a.com/x")])
    const r = await criar({ tipo: "palavra", termo: "botox", limite: 5 })
    await rodarColeta()
    expect((await pedir(`/pedidos/${r.corpo.id}`, { method: "DELETE" })).status).toBe(200)
    expect(await (await pedir("/pedidos")).json()).toEqual([])
    expect(await db.select().from(schema.publicacoes)).toHaveLength(1)
    expect((await pedir(`/pedidos/${r.corpo.id}`)).status).toBe(404)
  })

  it("o limite diário muda pelo app e vale na hora, e o valor inválido é recusado", async () => {
    const inicial = (await (await pedir("/ajustes")).json()) as { orcamentoUsdDia: number; origem: string }
    expect(inicial.origem).toBe("ambiente")
    expect((await pedir("/ajustes", { method: "PUT", body: JSON.stringify({ orcamentoUsdDia: 0.01 }) })).status).toBe(400)
    expect((await pedir("/ajustes", { method: "PUT", body: JSON.stringify({ orcamentoUsdDia: 5000 }) })).status).toBe(400)
    expect((await pedir("/ajustes", { method: "PUT", body: JSON.stringify({ orcamentoUsdDia: "muito" }) })).status).toBe(400)

    await pedir("/ajustes", { method: "PUT", body: JSON.stringify({ orcamentoUsdDia: 0.2 }) })
    const depois = (await (await pedir("/ajustes")).json()) as { orcamentoUsdDia: number; origem: string }
    expect(depois).toMatchObject({ orcamentoUsdDia: 0.2, origem: "app" })
    // O pedido de 30 anúncios custa cerca de US$ 0,34: com limite de 0,20 é barrado e a mensagem diz onde mudar.
    const barrado = await criar({ tipo: "palavra", termo: "botox", limite: 30 })
    expect(barrado.status).toBe(409)
    expect(barrado.corpo.erro).toMatch(/Aumente o limite em Custos/)
    expect(((await (await pedir("/custos")).json()) as { orcamentoUsdDia: number }).orcamentoUsdDia).toBe(0.2)

    await pedir("/ajustes", { method: "PUT", body: JSON.stringify({ orcamentoUsdDia: 5 }) })
    expect((await criar({ tipo: "palavra", termo: "botox", limite: 30 })).status).toBe(202)
  })

  it("a lista de marcas traz até 3 imagens para a vitrine, logo primeiro e sem o tipo 'outro'", async () => {
    const [marca] = await db.insert(schema.marcas).values({ espacoId: "00000000-0000-0000-0000-000000000001", nome: "Marca de teste" }).returning()
    const material = (tipo: "logo" | "foto" | "produto" | "outro", nome: string) => ({
      espacoId: "00000000-0000-0000-0000-000000000001", marcaId: marca!.id, nome, tipo, caminho: `marcas/${nome}`, mime: "image/png", bytes: 10,
    })
    await db.insert(schema.materiais).values([material("foto", "f1.png"), material("outro", "o1.png"), material("foto", "f2.png"), material("produto", "p1.png"), material("logo", "l1.png")])
    const lista = (await (await pedir("/marcas")).json()) as { galeria: { tipo: string }[]; materiais: number }[]
    expect(lista[0]!.materiais).toBe(5)
    expect(lista[0]!.galeria.map((g) => g.tipo)).toEqual(["logo", "foto", "foto"])
  })

  it("apagar criativo remove o pedido, as imagens do banco e do disco, mas recusa enquanto gera", async () => {
    const ESPACO = "00000000-0000-0000-0000-000000000001"
    const { mkdir, writeFile, access } = await import("node:fs/promises")
    const [marca] = await db.insert(schema.marcas).values({ espacoId: ESPACO, nome: "Marca" }).returning()
    const [perfil] = await db.insert(schema.perfis).values({ espacoId: ESPACO, plataforma: "instagram", usuario: "u", nome: "U" }).returning()
    const [pub] = await db.insert(schema.publicacoes).values({ espacoId: ESPACO, perfilId: perfil!.id, externoId: "X1", formato: "imagem" }).returning()
    const novo = async (status: "rascunho" | "gerando") =>
      (await db.insert(schema.clones).values({ espacoId: ESPACO, publicacaoId: pub!.id, marcaId: marca!.id, status }).returning())[0]!

    const rascunho = await novo("rascunho")
    await db.insert(schema.cloneImagens).values({ espacoId: ESPACO, cloneId: rascunho.id, lamina: 1, status: "pronta", caminho: `clones/${rascunho.id}/01.png` })
    await mkdir(`${process.env.STORAGE_DIR}/clones/${rascunho.id}`, { recursive: true })
    await writeFile(`${process.env.STORAGE_DIR}/clones/${rascunho.id}/01.png`, "x")
    await db.insert(schema.tarefas).values({ espacoId: ESPACO, tipo: "gerar_imagem", carga: { cloneId: rascunho.id, lamina: 1 } })

    const gerando = await novo("gerando")
    expect((await pedir(`/clones/${gerando.id}`, { method: "DELETE" })).status).toBe(409)
    expect(await db.select().from(schema.clones).where(eq(schema.clones.id, gerando.id))).toHaveLength(1)

    expect((await pedir(`/clones/${rascunho.id}`, { method: "DELETE" })).status).toBe(200)
    expect(await db.select().from(schema.clones).where(eq(schema.clones.id, rascunho.id))).toHaveLength(0)
    expect(await db.select().from(schema.cloneImagens).where(eq(schema.cloneImagens.cloneId, rascunho.id))).toHaveLength(0)
    expect(await db.select().from(schema.tarefas).where(eq(schema.tarefas.tipo, "gerar_imagem"))).toHaveLength(0)
    await expect(access(`${process.env.STORAGE_DIR}/clones/${rascunho.id}/01.png`)).rejects.toThrow()
    expect((await pedir(`/clones/${rascunho.id}`, { method: "DELETE" })).status).toBe(404)
  })
})
