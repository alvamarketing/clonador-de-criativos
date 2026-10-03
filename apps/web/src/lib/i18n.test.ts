import { afterEach, describe, expect, it } from "vitest"
import { definirIdioma, idiomaDoNavegador, limparMensagens, registrarMensagens, t } from "./i18n"

afterEach(() => limparMensagens())

describe("t", () => {
  it("traduz pela chave, no idioma atual, e cai para o português quando falta", () => {
    registrarMensagens({
      pt: { "a.oi": "Olá", "a.so_pt": "Só em português" },
      en: { "a.oi": "Hello" },
    })
    expect(t("a.oi")).toBe("Olá")
    definirIdioma("en")
    expect(t("a.oi")).toBe("Hello")
    expect(t("a.so_pt")).toBe("Só em português")
    expect(t("a.nao_existe")).toBe("a.nao_existe")
  })

  it("coloca os valores nos marcadores e formata número no idioma", () => {
    registrarMensagens({ pt: { "a.ola": "Olá, {nome}! Você tem {n} itens." }, en: { "a.ola": "Hi, {nome}! You have {n} items." } })
    expect(t("a.ola", { nome: "Ana", n: 1234 })).toBe("Olá, Ana! Você tem 1.234 itens.")
    definirIdioma("en")
    expect(t("a.ola", { nome: "Ana", n: 1234 })).toBe("Hi, Ana! You have 1,234 items.")
    expect(t("a.ola", { nome: "Ana" })).toBe("Hi, Ana! You have {n} items.")
  })

  it("escolhe o plural certo em cada idioma, e zero é plural em português", () => {
    registrarMensagens({
      pt: { "a.itens_one": "{count} item", "a.itens_other": "{count} itens" },
      en: { "a.itens_one": "{count} item", "a.itens_other": "{count} items", "a.itens_zero": "no items" },
      es: { "a.itens_one": "{count} elemento", "a.itens_other": "{count} elementos" },
    })
    expect(t("a.itens", { count: 0 })).toBe("0 itens")
    expect(t("a.itens", { count: 1 })).toBe("1 item")
    expect(t("a.itens", { count: 5 })).toBe("5 itens")
    definirIdioma("en")
    expect(t("a.itens", { count: 0 })).toBe("no items")
    expect(t("a.itens", { count: 1 })).toBe("1 item")
    expect(t("a.itens", { count: 2 })).toBe("2 items")
    definirIdioma("es")
    expect(t("a.itens", { count: 1 })).toBe("1 elemento")
    expect(t("a.itens", { count: 3 })).toBe("3 elementos")
  })

  it("recusa a mesma chave com outro texto, mas aceita o mesmo texto de novo", () => {
    registrarMensagens({ pt: { "a.x": "um" } })
    expect(() => registrarMensagens({ pt: { "a.x": "um" } })).not.toThrow()
    expect(() => registrarMensagens({ pt: { "a.x": "dois" } })).toThrow(/já existe/)
  })
})

describe("idiomaDoNavegador", () => {
  it("acha o primeiro idioma conhecido da lista do navegador", () => {
    expect(idiomaDoNavegador(["en-US", "pt-BR"])).toBe("en")
    expect(idiomaDoNavegador(["fr-FR", "es-MX"])).toBe("es")
    expect(idiomaDoNavegador(["pt"])).toBe("pt")
    expect(idiomaDoNavegador(["fr-FR", "de"])).toBeNull()
    expect(idiomaDoNavegador([])).toBeNull()
  })
})
