import { afterEach, describe, expect, it } from "vitest"
import { definirIdioma } from "./i18n"
import { instrucaoDeLeitura, nomeDoIdiomaParaEscrever, usarIdiomaDoConteudo } from "./idioma"

afterEach(() => {
  definirIdioma("pt")
  usarIdiomaDoConteudo("app")
})

describe("idioma do que a IA escreve", () => {
  it("por padrão segue o idioma do app", () => {
    expect(nomeDoIdiomaParaEscrever()).toBe("português do Brasil")
    definirIdioma("en")
    expect(nomeDoIdiomaParaEscrever()).toBe("inglês")
    definirIdioma("es")
    expect(nomeDoIdiomaParaEscrever()).toBe("espanhol")
  })

  it("um idioma fixo vale, qualquer que seja o idioma do app", () => {
    definirIdioma("pt")
    usarIdiomaDoConteudo("en")
    expect(nomeDoIdiomaParaEscrever()).toBe("inglês")
    expect(nomeDoIdiomaParaEscrever("es")).toBe("inglês")
  })

  it("o da referência usa o código que a leitura achou, e sem pista segue o app", () => {
    usarIdiomaDoConteudo("referencia")
    expect(nomeDoIdiomaParaEscrever("fr")).toBe("francês")
    expect(nomeDoIdiomaParaEscrever("pt-BR")).toBe("português")
    expect(nomeDoIdiomaParaEscrever("")).toBe("português do Brasil")
    expect(nomeDoIdiomaParaEscrever("xx!")).toBe("português do Brasil")
    definirIdioma("en")
    expect(nomeDoIdiomaParaEscrever(null)).toBe("inglês")
  })

  it("a instrução de leitura traduz só a descrição, nunca a fala nem o texto da tela", () => {
    definirIdioma("en")
    const fixa = instrucaoDeLeitura()
    expect(fixa).toContain("em inglês")
    expect(fixa).toContain('Em "fala" e "textoNaTela" não traduza nada')
    usarIdiomaDoConteudo("referencia")
    expect(instrucaoDeLeitura()).toContain("no mesmo idioma da fala ou do texto do material")
  })
})
