/**
 * Teste de integração da Pesquisa: API e banco de verdade, com o Apify de mentira, ligando só este módulo.
 * Como rodar: veja testes/ajuda-integracao.ts.
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import { bancoLigado, exigirBancoDeTeste, iniciarApp, limparTabelas, rodarTarefa } from "../../testes/ajuda-integracao"

exigirBancoDeTeste()

const apify = vi.hoisted(() => ({
  iniciarColetaAnuncios: vi.fn(),
  esperarColeta: vi.fn(),
  baixarItens: vi.fn(),
}))
vi.mock("../../providers/apify", () => ({ esperarColeta: apify.esperarColeta, baixarItens: apify.baixarItens, chamar: vi.fn() }))
vi.mock("./providers/apify-anuncios", () => ({ iniciarColetaAnuncios: apify.iniciarColetaAnuncios }))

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

const TABELAS = ["etiquetas", "pedidos", "pedido_anuncios", "publicacoes", "perfis", "tarefas", "custos", "ajustes"]

describe.skipIf(!bancoLigado)("Pesquisa: pedidos de anúncios, de ponta a ponta", () => {
  let pedir: Awaited<ReturnType<typeof iniciarApp>>["pedir"]
  let db: Awaited<ReturnType<typeof iniciarApp>>["db"]
  let schema: typeof import("../../db/schema") & typeof import("./schema")
  let coletarAnuncios: typeof import("./jobs/coletar-anuncios").coletarAnuncios
  let segredos: typeof import("../../segredos")
  let sql: typeof import("drizzle-orm").sql
  let eq: typeof import("drizzle-orm").eq

  const criar = async (corpo: Record<string, unknown>) => {
    const r = await pedir("/pedidos", { method: "POST", body: JSON.stringify(corpo) })
    return { status: r.status, corpo: (await r.json()) as { id?: string; erro?: string } }
  }
  const rodarColeta = async () => {
    const [tarefa] = await db.select().from(schema.tarefas).where(eq(schema.tarefas.tipo, "coletar_anuncios"))
    await rodarTarefa(tarefa!, coletarAnuncios)
  }

  beforeAll(async () => {
    ;({ pedir, db } = await iniciarApp(["pesquisa"]))
    schema = { ...(await import("../../db/schema")), ...(await import("./schema")) }
    ;({ sql, eq } = await import("drizzle-orm"))
    ;({ coletarAnuncios } = await import("./jobs/coletar-anuncios"))
    segredos = await import("../../segredos")
    await segredos.guardarSegredo("apify", "token-de-teste-123")
    await segredos.guardarSegredo("openrouter", "chave-de-teste-123")
  })

  beforeEach(async () => {
    await limparTabelas(TABELAS)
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

  it("ao fim da coleta, os anunciantes e o domínio do pedido por site ganham etiqueta, e a lista de pedidos mostra os selos", async () => {
    apify.baixarItens.mockResolvedValue([anuncio("7000000000001", "111", "https://clinicasol.com.br/botox"), anuncio("7000000000002", "222", "https://clinicasol.com.br/botox")])
    await criar({ tipo: "site", termo: "clinicasol.com.br", limite: 10 })
    await rodarColeta()

    const etiquetas = await db.select().from(schema.etiquetas)
    expect(etiquetas.map((e) => e.nome).sort()).toEqual(["Anunciante 111", "Anunciante 222", "clinicasol.com.br"])
    // uma tarefa só de tipo (pessoa ou negócio) para as 3 etiquetas da coleta
    const filas = await db.select().from(schema.tarefas).where(eq(schema.tarefas.tipo, "classificar_etiquetas"))
    expect(filas).toHaveLength(1)
    expect((filas[0]!.carga as { etiquetaIds: string[] }).etiquetaIds).toHaveLength(3)
    // o domínio pesquisado vem primeiro; os anunciantes têm um anúncio cada e o nome desempata
    const [pedido] = (await (await pedir("/pedidos?tipo=site")).json()) as { etiquetas: { nome: string }[]; etiquetasMais: number }[]
    expect(pedido!.etiquetas.map((e) => e.nome)).toEqual(["clinicasol.com.br", "Anunciante 111", "Anunciante 222"])
    expect(pedido!.etiquetasMais).toBe(0)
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

  describe("país do pedido", () => {
    type PedidoNaLista = { id: string; pais: string }
    const buscaFeita = (n = 0) => new URL((apify.iniciarColetaAnuncios.mock.calls[n]![0] as { urls: string[] }).urls[0]!).searchParams.get("country")
    const detalheDe = async (id: string) => (await (await pedir(`/pedidos/${id}`)).json()) as { pedido: PedidoNaLista }

    it("sem país, o pedido busca no Brasil: guarda nulo e devolve \"br\" na lista e no detalhe", async () => {
      apify.baixarItens.mockResolvedValue([anuncio("7000000000001", "111", "https://a.com/x")])
      const r = await criar({ tipo: "palavra", termo: "botox", limite: 5 })
      expect(r.status).toBe(202)
      expect((await db.select().from(schema.pedidos))[0]!.pais).toBeNull()

      await rodarColeta()
      expect(buscaFeita()).toBe("BR")

      const lista = (await (await pedir("/pedidos")).json()) as PedidoNaLista[]
      expect(lista).toHaveLength(1)
      expect(lista[0]!.pais).toBe("br")
      expect((await detalheDe(r.corpo.id!)).pedido.pais).toBe("br")
    })

    it("com país, a Ad Library recebe o país em maiúsculas, o banco guarda em minúsculas e a lista e o detalhe devolvem o país", async () => {
      apify.baixarItens.mockResolvedValue([anuncio("7000000000001", "111", "https://a.com/x")])
      const r = await criar({ tipo: "palavra", termo: "botox", limite: 5, pais: "pt" })
      expect(r.status).toBe(202)
      expect((await db.select().from(schema.pedidos))[0]!.pais).toBe("pt")

      await rodarColeta()
      expect(buscaFeita()).toBe("PT")

      const lista = (await (await pedir("/pedidos?tipo=palavra")).json()) as PedidoNaLista[]
      expect(lista.map((p) => p.pais)).toEqual(["pt"])
      expect((await detalheDe(r.corpo.id!)).pedido.pais).toBe("pt")
    })

    it("o pedido por site também busca no país escolhido, e o país não muda quem \"leva ao site\" nem a estimativa", async () => {
      apify.baixarItens.mockResolvedValue([
        anuncio("7000000000001", "111", "https://clinicasol.com.br/botox"),
        anuncio("7000000000002", "222", "https://outrosite.com/oferta"),
      ])
      const comPais = await criar({ tipo: "site", termo: "clinicasol.com.br", limite: 10, pais: "mx" })
      const semPais = await criar({ tipo: "site", termo: "clinicasol.com.br", limite: 10 })
      const estimativa = async (id: string) => (await db.select().from(schema.pedidos).where(eq(schema.pedidos.id, id)))[0]!.estimativaUsd
      expect(await estimativa(comPais.corpo.id!)).toBe(await estimativa(semPais.corpo.id!))

      // roda só a coleta do pedido com país
      const tarefas = await db.select().from(schema.tarefas).where(eq(schema.tarefas.tipo, "coletar_anuncios"))
      await rodarTarefa(tarefas.find((t) => (t.carga as { pedidoId: string }).pedidoId === comPais.corpo.id)!, coletarAnuncios)
      expect(buscaFeita()).toBe("MX")
      expect((await db.select().from(schema.publicacoes)).map((p) => p.externoId)).toEqual(["7000000000001"])
    })

    it("aceita o país em qualquer caixa e guarda em minúsculas", async () => {
      expect((await criar({ tipo: "palavra", termo: "botox", limite: 5, pais: " FR " })).status).toBe(202)
      expect((await db.select().from(schema.pedidos))[0]!.pais).toBe("fr")
    })

    it("país fora da lista da busca é recusado com 400, sem criar pedido nem gastar", async () => {
      for (const pais of ["xx", "brasil", "", "br,pt", "uk"]) {
        const r = await criar({ tipo: "palavra", termo: "botox", limite: 5, pais })
        expect(r.status, `pais "${pais}"`).toBe(400)
        expect(r.corpo.erro).toBe("Esse país não está na lista de buscas.")
      }
      // tipo errado no campo cai na validação geral do corpo
      expect((await criar({ tipo: "palavra", termo: "botox", limite: 5, pais: 55 })).status).toBe(400)
      expect(await db.select().from(schema.pedidos)).toHaveLength(0)
      expect(await db.select().from(schema.tarefas)).toHaveLength(0)
      expect(apify.iniciarColetaAnuncios).not.toHaveBeenCalled()
    })

    it("o país é do projeto: o outro projeto não vê o pedido, e cada coleta busca no país do pedido do próprio projeto", async () => {
      const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb02"
      await db.insert(schema.espacos).values({ id: B, nome: "Projeto B" })
      try {
        apify.baixarItens.mockResolvedValue([anuncio("7000000000001", "111", "https://a.com/x")])
        apify.iniciarColetaAnuncios
          .mockResolvedValueOnce({ id: "run-a", status: "RUNNING", defaultDatasetId: "ds-1" })
          .mockResolvedValueOnce({ id: "run-b", status: "RUNNING", defaultDatasetId: "ds-1" })
        const doA = await criar({ tipo: "palavra", termo: "botox", limite: 5, pais: "pt" })
        const respostaB = await pedir("/pedidos", {
          method: "POST",
          headers: { "X-Projeto": B },
          body: JSON.stringify({ tipo: "palavra", termo: "lipo", limite: 5, pais: "us" }),
        })
        expect(respostaB.status).toBe(202)
        const idB = ((await respostaB.json()) as { id: string }).id

        // cada projeto lê só o dele, com o país dele
        const listaA = (await (await pedir("/pedidos")).json()) as PedidoNaLista[]
        const listaB = (await (await pedir("/pedidos", { headers: { "X-Projeto": B } })).json()) as PedidoNaLista[]
        expect(listaA.map((p) => [p.id, p.pais])).toEqual([[doA.corpo.id, "pt"]])
        expect(listaB.map((p) => [p.id, p.pais])).toEqual([[idB, "us"]])
        expect((await pedir(`/pedidos/${doA.corpo.id}`, { headers: { "X-Projeto": B } })).status).toBe(404)
        expect((await pedir(`/pedidos/${idB}`)).status).toBe(404)

        // a tarefa de cada projeto busca no país do pedido do projeto
        const tarefas = await db.select().from(schema.tarefas).where(eq(schema.tarefas.tipo, "coletar_anuncios"))
        expect(tarefas).toHaveLength(2)
        for (const tarefa of tarefas.sort((x, y) => (x.espacoId === B ? 1 : 0) - (y.espacoId === B ? 1 : 0))) await rodarTarefa(tarefa, coletarAnuncios)
        expect([buscaFeita(0), buscaFeita(1)]).toEqual(["PT", "US"])
      } finally {
        await limparTabelas(TABELAS)
        await db.delete(schema.espacos).where(eq(schema.espacos.id, B))
      }
    })
  })

  it("estimativa e custos respondem mesmo vazios", async () => {
    const e = (await (await pedir("/pedidos/estimativa?tipo=site&limite=50&incluirVideos=false")).json()) as { coletaUsd: number; chaves: Record<string, boolean> }
    expect(e.coletaUsd).toBeCloseTo(0.58, 4)
    expect(e.chaves.apify).toBe(true)
    const custos = (await (await pedir("/custos")).json()) as { porProvedor: unknown[]; porDia: unknown[]; recentes: unknown[]; mesUsd: number }
    expect(custos.porProvedor).toEqual([])
    expect(custos.mesUsd).toBe(0)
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

})
