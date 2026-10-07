import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { definirIdioma, limparMensagens, registrarMensagens } from "@/lib/i18n"
import en from "../i18n/en"
import es from "../i18n/es"
import pt from "../i18n/pt"
import {
  amostraParaMostrar,
  ehBibliotecaDeAnuncios,
  linkDaPaginaNaBiblioteca,
  textoDoTempoNoAr,
  tituloDoAnuncioDaAmostra,
  trechoDoAnuncio,
  urlDoAnuncio,
} from "./anunciante"
import type { AnuncioDaAmostra } from "./types"

/** A amostra de anúncios de uma oferta e : os links, os cortes e as frases. */

beforeEach(() => {
  registrarMensagens({ pt, en, es })
  definirIdioma("pt")
})
afterEach(() => limparMensagens())

const anuncio = (extra: Partial<AnuncioDaAmostra> = {}): AnuncioDaAmostra => ({
  id: "1234567890123456",
  url: "https://www.facebook.com/ads/library/?id=1234567890123456",
  formato: "video",
  diasNoAr: 40,
  titulo: "Live gratuita",
  texto: "Aprenda a vender todos os dias",
  cta: "Cadastre-se",
  ...extra,
})

describe("o link do anúncio na Biblioteca de Anúncios", () => {
  it("é montado com o número do anúncio, nunca com o que veio de fora", () => {
    expect(
      urlDoAnuncio(
        anuncio({ id: "1234567890123456", url: "https://evil.com/x" })
      )
    ).toBe("https://www.facebook.com/ads/library/?id=1234567890123456")
  })

  it("sem número que valha, vale o endereço do servidor, só se for da Biblioteca", () => {
    expect(
      urlDoAnuncio(
        anuncio({
          id: "",
          url: "https://www.facebook.com/ads/library/?id=999999999999",
        })
      )
    ).toBe("https://www.facebook.com/ads/library/?id=999999999999")
    expect(
      urlDoAnuncio(
        anuncio({ id: "abc", url: "https://evil.com/ads/library/?id=1" })
      )
    ).toBeNull()
    expect(
      urlDoAnuncio(anuncio({ id: "abc", url: "javascript:alert(1)" }))
    ).toBeNull()
    expect(
      urlDoAnuncio(
        anuncio({ id: "abc", url: "https://www.facebook.com/outra" })
      )
    ).toBeNull()
    expect(urlDoAnuncio(anuncio({ id: "", url: "" }))).toBeNull()
  })

  it("só é da Biblioteca o endereço https do facebook.com no caminho /ads/library", () => {
    expect(
      ehBibliotecaDeAnuncios("https://www.facebook.com/ads/library/?id=1")
    ).toBe(true)
    expect(
      ehBibliotecaDeAnuncios("https://facebook.com/ads/library/?id=1")
    ).toBe(true)
    expect(
      ehBibliotecaDeAnuncios("http://www.facebook.com/ads/library/?id=1")
    ).toBe(false)
    expect(
      ehBibliotecaDeAnuncios("https://facebook.com.evil.example/ads/library/")
    ).toBe(false)
    expect(ehBibliotecaDeAnuncios("https://www.facebook.com/pedro")).toBe(false)
    expect(ehBibliotecaDeAnuncios(null)).toBe(false)
    expect(ehBibliotecaDeAnuncios("")).toBe(false)
  })

  it("a página na Biblioteca: o endereço montado com o número; sem ele, o do servidor, só se for da Biblioteca", () => {
    expect(linkDaPaginaNaBiblioteca("738424242687707")).toContain(
      "view_all_page_id=738424242687707"
    )
    expect(
      linkDaPaginaNaBiblioteca(
        "x",
        "https://www.facebook.com/ads/library/?view_all_page_id=555555"
      )
    ).toBe("https://www.facebook.com/ads/library/?view_all_page_id=555555")
    expect(linkDaPaginaNaBiblioteca("x", "https://evil.com/")).toBeNull()
    expect(
      linkDaPaginaNaBiblioteca("x", "https://www.facebook.com/pedro")
    ).toBeNull()
    expect(linkDaPaginaNaBiblioteca("x")).toBeNull()
  })
})

describe("o trecho e o título do anúncio da amostra", () => {
  it("texto curto fica como está, com os espaços arrumados", () => {
    expect(trechoDoAnuncio("  Aprenda   a\nvender  ")).toBe("Aprenda a vender")
  })

  it("texto longo é cortado numa palavra inteira, sem pontuação pendurada, e termina em reticências", () => {
    const texto = "palavra, ".repeat(60)
    const trecho = trechoDoAnuncio(texto, 50)
    expect(trecho.endsWith("…")).toBe(true)
    expect(trecho.length).toBeLessThanOrEqual(51)
    expect(trecho.slice(0, -1)).not.toMatch(/[\s,.;:!?-]$/)
    expect(trecho).toMatch(/palavra…$/)
  })

  it("palavra comprida sem espaço é cortada no limite", () => {
    expect(trechoDoAnuncio("a".repeat(100), 20)).toBe(`${"a".repeat(20)}…`)
  })

  it("o título é o que a Meta devolveu; sem título, o começo do texto; sem os dois, nulo", () => {
    expect(
      tituloDoAnuncioDaAmostra(anuncio({ titulo: " Live  gratuita " }))
    ).toBe("Live gratuita")
    expect(
      tituloDoAnuncioDaAmostra(
        anuncio({ titulo: "", texto: "Aprenda a vender" })
      )
    ).toBe("Aprenda a vender")
    expect(
      tituloDoAnuncioDaAmostra(anuncio({ titulo: "  ", texto: "  " }))
    ).toBeNull()
  })

  it("há quanto tempo está no ar, em frase curta, nos três idiomas", () => {
    expect(textoDoTempoNoAr(null)).toBeNull()
    expect(textoDoTempoNoAr(0)).toBe("no ar desde hoje")
    expect(textoDoTempoNoAr(1)).toBe("no ar há 1 dia")
    expect(textoDoTempoNoAr(40)).toBe("no ar há 40 dias")
    definirIdioma("en")
    expect(textoDoTempoNoAr(40)).toBe("running for 40 days")
    definirIdioma("es")
    expect(textoDoTempoNoAr(1)).toBe("en el aire desde hace 1 día")
  })
})

describe("a amostra que se mostra", () => {
  it("sem amostra, ou vazia, não há nada a mostrar", () => {
    expect(amostraParaMostrar(undefined)).toEqual([])
    expect(amostraParaMostrar([])).toEqual([])
  })

  it("anúncio sem link, sem título e sem texto fica de fora: não há o que ler nem conferir", () => {
    const bom = anuncio()
    const vazio = anuncio({ id: "", url: "", titulo: "", texto: "" })
    expect(amostraParaMostrar([bom, vazio])).toEqual([bom])
  })

  it("anúncio só com texto, ou só com link, fica", () => {
    expect(
      amostraParaMostrar([
        anuncio({ id: "", url: "", titulo: "", texto: "só texto" }),
        anuncio({ titulo: "", texto: "" }),
      ])
    ).toHaveLength(2)
  })

  it("a ordem que o servidor mandou (os mais antigos primeiro) fica", () => {
    const a = anuncio({ id: "11111", diasNoAr: 200 })
    const b = anuncio({ id: "22222", diasNoAr: 10 })
    expect(amostraParaMostrar([a, b]).map((x) => x.id)).toEqual([
      "11111",
      "22222",
    ])
  })
})
