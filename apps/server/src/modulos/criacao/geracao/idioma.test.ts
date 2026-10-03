import { afterEach, describe, expect, it } from "vitest"
import { definirIdioma } from "../../../i18n"
import { usarIdiomaDoConteudo } from "../../../idioma"
import { montarPromptPlano } from "./plano"
import { montarPromptClone } from "./prompt"

afterEach(() => {
  definirIdioma("pt")
  usarIdiomaDoConteudo("app")
})

const marca = { nome: "Torra Norte", oQueVende: "café", publico: "", oferta: "", tom: "", cores: [] }

describe("idioma nos prompts da Criação", () => {
  it("o plano de textos pede o idioma escolhido e o prompt de imagem não fixa português", () => {
    expect(montarPromptPlano(marca, [{ n: 1, papel: "gancho", texto: "x" }], "")).toContain("em português do Brasil")
    expect(montarPromptPlano(marca, [{ n: 1, papel: "gancho", texto: "x" }], "", [], "inglês")).toContain("em inglês")
    const imagem = montarPromptClone({ marca, texto: "Hello", lamina: 1, total: 1, proporcao: "4:5", temLogo: false, temFotos: false, temAncora: false })
    expect(imagem).not.toMatch(/em português/)
    expect(imagem).toContain("no idioma do próprio texto")
  })
})
