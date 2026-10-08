import { describe, expect, it } from "vitest"
import type { EntradaDoFunil } from "./schema"
import {
  alvosDaTransparencia,
  ANUNCIOS_POR_DOMINIO,
  custoDaTransparencia,
  normalizarTransparencia,
  resumirTransparencia,
  tetoDaTransparencia,
  transparenciaQueFalhou,
  urlDaTransparencia,
} from "./transparencia"

const pagina = (url: string): EntradaDoFunil => ({ tipo: "pagina", url, dominio: new URL(url).hostname })

describe("a conta da consulta ao Google", () => {
  it("20 anúncios a US$ 0,002 dão até US$ 0,04 por domínio, e o teto do Apify é uma vez e meia isso, nunca menos que US$ 0,05", () => {
    expect(ANUNCIOS_POR_DOMINIO).toBe(20)
    expect(custoDaTransparencia(1)).toBeCloseTo(0.04, 4)
    expect(custoDaTransparencia(5)).toBeCloseTo(0.2, 4)
    expect(custoDaTransparencia(0)).toBe(0)
    expect(tetoDaTransparencia(1)).toBe(0.06)
    expect(tetoDaTransparencia(5)).toBeCloseTo(0.3, 4)
    expect(tetoDaTransparencia(0)).toBe(0.05)
  })

  it("o link do Transparency Center leva o domínio na consulta, no Brasil, e nada mais", () => {
    expect(urlDaTransparencia("v4company.com")).toBe("https://adstransparency.google.com/?region=BR&domain=v4company.com")
  })
})

describe("quais domínios entram na consulta", () => {
  it("só páginas de marca própria; lp.marca.com.br e marca.com.br dividem uma consulta", () => {
    const alvos = alvosDaTransparencia([
      { id: "a", entrada: pagina("https://lp.cursohof.com.br/oferta") },
      { id: "b", entrada: pagina("https://www.cursohof.com.br/") },
      { id: "c", entrada: pagina("https://v4company.com/mentoria") },
    ])
    expect(alvos).toEqual([
      { dominio: "cursohof.com.br", concorrenteIds: ["a", "b"] },
      { dominio: "v4company.com", concorrenteIds: ["c"] },
    ])
  })

  it("WhatsApp, checkout, encurtador, formulário de terceiros e entrada ausente ficam de fora: nada disso é domínio de uma marca", () => {
    const alvos = alvosDaTransparencia([
      { id: "zap", entrada: { tipo: "whatsapp", url: "https://wa.me/5511999999999" } },
      { id: "pay", entrada: { tipo: "checkout", url: "https://pay.hotmart.com/A1", plataforma: "Hotmart" } },
      { id: "checkout-em-pagina", entrada: pagina("https://pay.marca.com.br/checkout/abc") },
      { id: "curto", entrada: pagina("https://bit.ly/3abc") },
      { id: "form", entrada: pagina("https://form.typeform.com/to/AAA") },
      { id: "sem", entrada: null },
    ])
    expect(alvos).toEqual([])
  })
})

describe("o que o ator devolve", () => {
  it("lê o formato, quem anuncia e os dias no ar; cópias do mesmo criativo contam uma vez", () => {
    const lidos = normalizarTransparencia([
      { creativeId: "CR1", advertiserName: "  Marca   LTDA ", domain: "www.Marca.com.br", format: "IMAGE", shownForDays: 120 },
      { creativeId: "CR1", advertiserName: "Marca LTDA", domain: "marca.com.br", format: "IMAGE", shownForDays: 120 },
      { creativeId: "CR2", advertiserName: "Marca LTDA", domain: "marca.com.br", format: "Video", firstShown: "2026-01-01", lastShown: "2026-01-31" },
      { creativeId: "CR3", advertiserName: "Outra", domain: "marca.com.br", format: "TEXT", shownForDays: "7" },
      { creativeId: "CR4", advertiserName: "Outra", domain: "marca.com.br", format: "Shopping" },
    ])
    expect(lidos).toEqual([
      { id: "CR1", dominio: "marca.com.br", anunciante: "Marca LTDA", formato: "imagem", dias: 120 },
      { id: "CR2", dominio: "marca.com.br", anunciante: "Marca LTDA", formato: "video", dias: 30 },
      { id: "CR3", dominio: "marca.com.br", anunciante: "Outra", formato: "texto", dias: 7 },
      { id: "CR4", dominio: "marca.com.br", anunciante: "Outra", formato: "outros", dias: null },
    ])
  })

  it("linha estranha é ignorada em vez de derrubar a consulta", () => {
    expect(normalizarTransparencia([null, "texto", 7, {}, { creativeId: "" }, { advertiserName: "sem id" }, { creativeId: "OK" }])).toEqual([{ id: "OK", dominio: "", anunciante: "", formato: "outros", dias: null }])
    expect(normalizarTransparencia([])).toEqual([])
  })
})

describe("o resumo de um domínio", () => {
  const anuncios = normalizarTransparencia([
    { creativeId: "1", advertiserName: "Marca", domain: "lp.marca.com.br", format: "IMAGE", shownForDays: 400 },
    { creativeId: "2", advertiserName: "Marca", domain: "marca.com.br", format: "VIDEO", shownForDays: 10 },
    { creativeId: "3", advertiserName: "Agência X", domain: "marca.com.br", format: "TEXT", shownForDays: 55 },
    { creativeId: "4", advertiserName: "Outro negócio", domain: "outro.com.br", format: "TEXT", shownForDays: 900 },
  ])

  it("conta só os anúncios do domínio (lp.marca.com.br é marca.com.br), com o mais antigo, os formatos e quem anuncia", () => {
    const r = resumirTransparencia(anuncios, "marca.com.br", 2)
    expect(r).toMatchObject({ status: "ok", dominio: "marca.com.br", anuncios: 3, maisAntigoDias: 400, formatos: { texto: 1, imagem: 1, video: 1, outros: 0 } })
    expect(r.anunciantes).toEqual([{ nome: "Marca", anuncios: 2 }, { nome: "Agência X", anuncios: 1 }])
    expect(r.url).toBe("https://adstransparency.google.com/?region=BR&domain=marca.com.br")
  })

  it("domínio sem nenhum anúncio diz que o Google não mostrou nada, e isso não é o mesmo que não ter consultado", () => {
    expect(resumirTransparencia(anuncios, "sem-anuncio.com.br", 2)).toMatchObject({ status: "sem_anuncios", anuncios: 0, maisAntigoDias: null, anunciantes: [] })
    expect(transparenciaQueFalhou("marca.com.br")).toMatchObject({ status: "falhou", anuncios: 0, maisAntigoDias: null })
  })

  it("anúncio sem domínio só vale quando a consulta foi de um domínio só; com vários, não há como saber de qual", () => {
    const soUm = normalizarTransparencia([{ creativeId: "1", advertiserName: "Marca", format: "IMAGE", shownForDays: 3 }])
    expect(resumirTransparencia(soUm, "marca.com.br", 1).anuncios).toBe(1)
    expect(resumirTransparencia(soUm, "marca.com.br", 2).anuncios).toBe(0)
  })
})
