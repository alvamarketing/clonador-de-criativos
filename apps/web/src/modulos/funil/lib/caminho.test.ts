import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { definirIdioma, limparMensagens, registrarMensagens } from "@/lib/i18n"
import en from "../i18n/en"
import es from "../i18n/es"
import pt from "../i18n/pt"
import { passosDoCaminho, resumoDoCaminho, rotuloDoPasso } from "./caminho"
import type { PassoDoCaminho } from "./types"

beforeEach(() => {
  registrarMensagens({ pt, en, es })
})
afterEach(() => limparMensagens())

const TODOS: PassoDoCaminho[] = [
  "anuncio",
  "pagina",
  "checkout",
  "whatsapp",
  "formulario",
  "redes",
]

describe("os passos do caminho", () => {
  it("mantêm a ordem em que o servidor os mandou", () => {
    expect(passosDoCaminho(["anuncio", "pagina", "whatsapp"])).toEqual([
      "anuncio",
      "pagina",
      "whatsapp",
    ])
    expect(passosDoCaminho(["pagina", "anuncio", "redes", "checkout"])).toEqual(
      ["pagina", "anuncio", "redes", "checkout"]
    )
  })

  it("passo repetido conta uma vez, na primeira posição", () => {
    expect(
      passosDoCaminho(["pagina", "anuncio", "pagina", "checkout", "anuncio"])
    ).toEqual(["pagina", "anuncio", "checkout"])
  })

  it("passo que a tela não conhece fica de fora, em vez de aparecer como chave solta", () => {
    expect(
      passosDoCaminho(["anuncio", "telefone", "pagina", "", "REDES"])
    ).toEqual(["anuncio", "pagina"])
  })

  it("caminho ausente ou vazio não tem passo", () => {
    expect(passosDoCaminho(undefined)).toEqual([])
    expect(passosDoCaminho(null)).toEqual([])
    expect(passosDoCaminho([])).toEqual([])
  })
})

describe("o resumo do caminho em uma linha", () => {
  it("escreve os rótulos em português, separados por vírgula", () => {
    expect(resumoDoCaminho(["anuncio", "pagina", "whatsapp"])).toBe(
      "Anúncio, Página, WhatsApp"
    )
    expect(resumoDoCaminho(["pagina", "formulario", "checkout", "redes"])).toBe(
      "Página, Formulário, Checkout, Redes"
    )
  })

  it("segue o idioma da tela", () => {
    definirIdioma("en")
    expect(resumoDoCaminho(["anuncio", "pagina", "whatsapp"])).toBe(
      "Ad, Page, WhatsApp"
    )
    definirIdioma("es")
    expect(resumoDoCaminho(["anuncio", "pagina", "whatsapp"])).toBe(
      "Anuncio, Página, WhatsApp"
    )
  })

  it("sem nenhum passo, diz que não achou, em vez de ficar em branco", () => {
    expect(resumoDoCaminho([])).toBe("Nenhum degrau encontrado")
    expect(resumoDoCaminho(["desconhecido"])).toBe("Nenhum degrau encontrado")
    expect(resumoDoCaminho(undefined)).toBe("Nenhum degrau encontrado")
  })

  it("todo passo tem rótulo nos três idiomas (nunca aparece a chave)", () => {
    for (const idioma of ["pt", "en", "es"] as const) {
      definirIdioma(idioma)
      for (const passo of TODOS)
        expect(rotuloDoPasso(passo), `${idioma}:${passo}`).not.toMatch(
          /^funil\./
        )
    }
  })
})
