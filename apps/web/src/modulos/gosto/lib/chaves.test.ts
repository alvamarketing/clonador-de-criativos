import { afterEach, describe, expect, it } from "vitest"
import { definirProjeto } from "@/lib/projeto"
import { chavesDoGosto } from "./chaves"

afterEach(() => definirProjeto(null))

/** Todas as chaves de consulta do módulo, de todas as formas que ele as monta. */
const todas = () => [
  chavesDoGosto.raiz(),
  chavesDoGosto.estado(),
  chavesDoGosto.contas(),
  chavesDoGosto.contasTodas(),
  chavesDoGosto.contasDoServidor("interesse", "maria", "pontos"),
  chavesDoGosto.analise(),
  chavesDoGosto.analiseDe(true),
  chavesDoGosto.analiseDe(false),
  chavesDoGosto.estimativas(),
  chavesDoGosto.estimativaSeguidores("recorrentes"),
  chavesDoGosto.estimativaSeguidores("todas"),
  chavesDoGosto.estimativaClassificacao(),
  chavesDoGosto.decidir(),
  chavesDoGosto.acompanhar(),
]

describe("as chaves de consulta levam o projeto", () => {
  it("todas começam por gosto e pelo id do projeto atual", () => {
    definirProjeto("projeto-a")
    for (const chave of todas()) {
      expect(chave[0]).toBe("gosto")
      expect(chave[1]).toBe("projeto-a")
    }
  })

  it("ao mudar o projeto (por exemplo, em outra aba), nenhuma chave continua igual: o cache de um projeto não serve ao outro", () => {
    definirProjeto("projeto-a")
    const deA = todas().map((c) => JSON.stringify(c))
    definirProjeto("projeto-b")
    const deB = todas().map((c) => JSON.stringify(c))
    deA.forEach((chave, i) => expect(chave).not.toBe(deB[i]))
  })

  it("as chaves filhas começam pela chave pai (as invalidações por prefixo as alcançam)", () => {
    definirProjeto("p")
    const comeca = (filha: readonly unknown[], pai: readonly unknown[]) =>
      pai.every((parte, i) => filha[i] === parte)
    expect(comeca(chavesDoGosto.contasTodas(), chavesDoGosto.contas())).toBe(
      true
    )
    expect(
      comeca(
        chavesDoGosto.contasDoServidor("todas", "", "seguidores"),
        chavesDoGosto.contas()
      )
    ).toBe(true)
    expect(comeca(chavesDoGosto.analiseDe(true), chavesDoGosto.analise())).toBe(
      true
    )
    expect(
      comeca(
        chavesDoGosto.estimativaClassificacao(),
        chavesDoGosto.estimativas()
      )
    ).toBe(true)
    for (const chave of todas())
      expect(comeca(chave, chavesDoGosto.raiz())).toBe(true)
  })

  it("a lista filtrada pelo servidor tem uma chave para cada filtro, busca e ordem", () => {
    definirProjeto("p")
    const a = JSON.stringify(
      chavesDoGosto.contasDoServidor("todas", "", "seguidores")
    )
    expect(
      JSON.stringify(
        chavesDoGosto.contasDoServidor("relacao", "", "seguidores")
      )
    ).not.toBe(a)
    expect(
      JSON.stringify(
        chavesDoGosto.contasDoServidor("todas", "ana", "seguidores")
      )
    ).not.toBe(a)
    expect(
      JSON.stringify(chavesDoGosto.contasDoServidor("todas", "", "recentes"))
    ).not.toBe(a)
  })
})
