import { afterEach, describe, expect, it } from "vitest"
import { definirIdioma, limparMensagens } from "@/lib/i18n"
import {
  MAX_LETRAS,
  MAX_PALAVRAS,
  consultaDaEstimativa,
  corpoDoFunil,
  erroDaPalavra,
  limparPalavra,
  parametrosDaEstimativa,
  rascunhoInicial,
  type RascunhoDoFunil,
} from "./novo"

afterEach(() => limparMensagens())

const rascunho = (extra: Partial<RascunhoDoFunil> = {}): RascunhoDoFunil => ({
  ...rascunhoInicial(),
  palavra: "curso de hof online",
  ...extra,
})

describe("a palavra de busca", () => {
  it("espaço repetido vira um só e as pontas saem", () => {
    expect(limparPalavra("  curso   de hof \t online  ")).toBe(
      "curso de hof online"
    )
  })

  it("com menos de 2 letras, ou em branco, é curta", () => {
    expect(erroDaPalavra("")).toBe("curta")
    expect(erroDaPalavra("   ")).toBe("curta")
    expect(erroDaPalavra("a")).toBe("curta")
    expect(erroDaPalavra(" a ")).toBe("curta")
    expect(erroDaPalavra("hof")).toBeNull()
    expect(erroDaPalavra("ab")).toBeNull()
    expect(limparPalavra("a")).toBeNull()
  })

  it("aceita 32 palavras e recusa 33", () => {
    const palavras = (n: number) =>
      Array.from({ length: n }, (_, i) => `p${i}`).join(" ")
    expect(MAX_PALAVRAS).toBe(32)
    expect(erroDaPalavra(palavras(32))).toBeNull()
    expect(erroDaPalavra(palavras(33))).toBe("palavras")
    expect(limparPalavra(palavras(33))).toBeNull()
  })

  it("recusa texto de mais de 200 letras, mesmo com poucas palavras", () => {
    expect(erroDaPalavra("a".repeat(MAX_LETRAS))).toBeNull()
    expect(erroDaPalavra("a".repeat(MAX_LETRAS + 1))).toBe("longa")
  })
})

describe("o rascunho inicial", () => {
  it("vem com as escolhas padrão e o país do idioma da tela", () => {
    definirIdioma("pt")
    expect(rascunhoInicial()).toEqual({
      palavra: "",
      pais: "br",
      concorrentes: 5,
      anuncios: true,
      anunciosPorConcorrente: 10,
      lerPaginas: true,
      sintese: true,
    })
    definirIdioma("en")
    expect(rascunhoInicial().pais).toBe("us")
    definirIdioma("es")
    expect(rascunhoInicial().pais).toBe("es")
  })
})

describe("o pedido que vai ao servidor", () => {
  it("leva a palavra limpa e todas as escolhas", () => {
    expect(
      corpoDoFunil(rascunho({ palavra: "  curso de   hof online " }))
    ).toEqual({
      termo: "curso de hof online",
      pais: "br",
      concorrentes: 5,
      anuncios: true,
      anunciosPorConcorrente: 10,
      lerPaginas: true,
      sintese: true,
    })
  })

  it("sem palavra que valha, não há pedido", () => {
    expect(corpoDoFunil(rascunho({ palavra: "x" }))).toBeNull()
  })

  it("número fora das listas volta ao padrão: a tela nunca manda o que o servidor recusaria", () => {
    expect(
      corpoDoFunil(rascunho({ concorrentes: 4, anunciosPorConcorrente: 7 }))
    ).toMatchObject({ concorrentes: 5, anunciosPorConcorrente: 10 })
  })

  it("20 concorrentes passa até o servidor, no pedido e na estimativa", () => {
    expect(corpoDoFunil(rascunho({ concorrentes: 20 }))).toMatchObject({
      concorrentes: 20,
    })
    expect(
      consultaDaEstimativa(
        parametrosDaEstimativa(rascunho({ concorrentes: 20 }))
      )
    ).toContain("concorrentes=20&")
  })

  it("etapa desligada vai desligada", () => {
    expect(
      corpoDoFunil(
        rascunho({ anuncios: false, lerPaginas: false, sintese: false })
      )
    ).toMatchObject({ anuncios: false, lerPaginas: false, sintese: false })
  })
})

describe("a consulta da estimativa", () => {
  it("leva só as escolhas que mudam o custo: a palavra e o país não entram", () => {
    expect(
      parametrosDaEstimativa(rascunho({ palavra: "curso de hof", pais: "pt" }))
    ).toEqual({
      concorrentes: 5,
      anuncios: true,
      anunciosPorConcorrente: 10,
      lerPaginas: true,
      sintese: true,
    })
  })

  it("é a mesma com a palavra escrita, em branco ou torta", () => {
    expect(parametrosDaEstimativa(rascunho({ palavra: "" }))).toEqual(
      parametrosDaEstimativa(rascunho({ palavra: "outra coisa" }))
    )
  })

  it("monta a URL na ordem que o servidor lê", () => {
    expect(
      consultaDaEstimativa(
        parametrosDaEstimativa(
          rascunho({
            concorrentes: 8,
            anunciosPorConcorrente: 30,
            sintese: false,
          })
        )
      )
    ).toBe(
      "concorrentes=8&anuncios=true&anunciosPorConcorrente=30&lerPaginas=true&sintese=false"
    )
  })

  it("etapa desligada vai desligada, e número fora das listas volta ao padrão", () => {
    expect(
      consultaDaEstimativa(
        parametrosDaEstimativa(
          rascunho({
            anuncios: false,
            lerPaginas: false,
            concorrentes: 4,
            anunciosPorConcorrente: 7,
          })
        )
      )
    ).toBe(
      "concorrentes=5&anuncios=false&anunciosPorConcorrente=10&lerPaginas=false&sintese=true"
    )
  })
})
