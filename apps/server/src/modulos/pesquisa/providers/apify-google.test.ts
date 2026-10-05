import { beforeEach, describe, expect, it, vi } from "vitest"

const chamar = vi.hoisted(() => vi.fn())
vi.mock("../../../providers/apify", () => ({ chamar }))

import { PAISES_BUSCA } from "../google"
import { iniciarBuscaGoogle, iniciarLeituraDePaginas, TETO_MINIMO_DA_BUSCA_USD } from "./apify-google"

const teto = (caminho: string) => Number(new URL(`https://x${caminho}`).searchParams.get("maxTotalChargeUsd"))

describe("pedidos ao Apify", () => {
  beforeEach(() => chamar.mockReset().mockResolvedValue({ data: { id: "run-1", status: "RUNNING", defaultDatasetId: "ds-1" } }))

  it("a busca no Google nunca pede teto abaixo do mínimo que o Apify aceita (US$ 0,50), mesmo com estimativa de centavos", async () => {
    await iniciarBuscaGoogle({ termo: "curso de hof online", pais: "br", paginas: 3, comAnuncios: true, tetoUsd: 0.051 })
    const [caminho, init] = chamar.mock.calls[0]!
    expect(caminho).toContain("apify~google-search-scraper")
    expect(teto(caminho)).toBe(TETO_MINIMO_DA_BUSCA_USD)
    expect(JSON.parse(init.body)).toMatchObject({ queries: "curso de hof online", maxPagesPerQuery: 3, countryCode: "br", languageCode: "pt-BR", focusOnPaidAds: true })
  })

  it("a consulta vai ao Google exatamente como foi dada, já com os -site: quando o chamador os acrescentou", async () => {
    await iniciarBuscaGoogle({ termo: "curso de hof online -site:gov.br -site:edu.br -site:jus.br", pais: "br", paginas: 1, comAnuncios: false, tetoUsd: 0.1 })
    expect(JSON.parse(chamar.mock.calls[0]![1].body).queries).toBe("curso de hof online -site:gov.br -site:edu.br -site:jus.br")
  })

  it("um teto maior que o mínimo é respeitado", async () => {
    await iniciarBuscaGoogle({ termo: "x y", pais: "us", paginas: 1, comAnuncios: false, tetoUsd: 1.2 })
    expect(teto(chamar.mock.calls[0]![0])).toBe(1.2)
  })

  it("a leitura de páginas abre cada endereço sem seguir links", async () => {
    await iniciarLeituraDePaginas({ urls: ["https://a.com/", "https://b.com/"], tetoUsd: 0.2 })
    const [caminho, init] = chamar.mock.calls[0]!
    expect(caminho).toContain("apify~website-content-crawler")
    expect(teto(caminho)).toBe(0.2)
    expect(JSON.parse(init.body)).toMatchObject({ startUrls: [{ url: "https://a.com/" }, { url: "https://b.com/" }], maxCrawlDepth: 0, maxCrawlPages: 2, maxResults: 2 })
  })

  it("a leitura de páginas pede as opções que o teste real de 5 de outubro de 2026 mostrou que funcionam: Firefox, sem conversão do texto, print e markdown", async () => {
    await iniciarLeituraDePaginas({ urls: ["https://a.com/"], tetoUsd: 0.2 })
    const corpo = JSON.parse(chamar.mock.calls[0]![1].body)
    expect(corpo).toMatchObject({
      crawlerType: "playwright:firefox",
      htmlTransformer: "none",
      removeElementsCssSelector: "script, style, noscript",
      saveScreenshots: true,
      saveMarkdown: true,
      removeCookieWarnings: true,
      maxScrollHeightPixels: 15000,
      requestTimeoutSecs: 90,
      maxRequestRetries: 1,
      maxCrawlDepth: 0,
    })
    // o HTML não é salvo: o markdown já traz os links, e salvar o HTML só encareceria a execução
    expect(corpo.saveHtml).not.toBe(true)
    expect(corpo.saveHtmlAsFile).not.toBe(true)
    // nada de seguir links nem de abrir mais do que as páginas pedidas
    expect(corpo.maxCrawlPages).toBe(1)
    expect(corpo.maxResults).toBe(1)
  })

  it("todo país da lista vai com um país e um idioma que o Apify aceita (listas copiadas do esquema público do ator em 4 de outubro de 2026)", async () => {
    const paisesAceitos = new Set(["br", "pt", "us", "gb", "es", "mx", "ar", "co", "cl", "fr", "de", "it"])
    const idiomasAceitos = new Set(["pt-BR", "pt-PT", "en", "es", "fr", "de", "it"])
    for (const pais of PAISES_BUSCA) {
      chamar.mockClear()
      await iniciarBuscaGoogle({ termo: "x y", pais, paginas: 1, comAnuncios: false, tetoUsd: 0.1 })
      const corpo = JSON.parse(chamar.mock.calls[0]![1].body)
      expect(paisesAceitos.has(corpo.countryCode), pais).toBe(true)
      expect(idiomasAceitos.has(corpo.languageCode), `${pais} -> ${corpo.languageCode}`).toBe(true)
    }
  })
})
