import { afterEach, describe, expect, it } from "vitest"
import { definirIdioma, ehIdioma, limparMensagens, registrarMensagens, t } from "./index"

afterEach(() => limparMensagens())

describe("t (servidor)", () => {
  it("traduz, cai para o português e para a própria chave", () => {
    registrarMensagens({ pt: { "x.oi": "Olá", "x.so_pt": "Só pt" }, en: { "x.oi": "Hello" } })
    expect(t("x.oi")).toBe("Olá")
    definirIdioma("en")
    expect(t("x.oi")).toBe("Hello")
    expect(t("x.so_pt")).toBe("Só pt")
    expect(t("x.nada")).toBe("x.nada")
  })

  it("valores, números e plural", () => {
    registrarMensagens({
      pt: { "x.cobra": "Gastou US$ {valor} em {count_txt}", "x.itens_one": "{count} item", "x.itens_other": "{count} itens" },
      en: { "x.itens_one": "{count} item", "x.itens_other": "{count} items" },
    })
    expect(t("x.cobra", { valor: "0,03", count_txt: "hoje" })).toBe("Gastou US$ 0,03 em hoje")
    expect(t("x.itens", { count: 0 })).toBe("0 itens")
    expect(t("x.itens", { count: 1 })).toBe("1 item")
    expect(t("x.itens", { count: 1500 })).toBe("1.500 itens")
    definirIdioma("en")
    expect(t("x.itens", { count: 1500 })).toBe("1,500 items")
  })

  it("reconhece só os três idiomas e recusa chave repetida com outro texto", () => {
    expect(["pt", "en", "es"].every(ehIdioma)).toBe(true)
    expect(ehIdioma("fr")).toBe(false)
    registrarMensagens({ pt: { "x.a": "um" } })
    expect(() => registrarMensagens({ pt: { "x.a": "dois" } })).toThrow(/já existe/)
  })
})
