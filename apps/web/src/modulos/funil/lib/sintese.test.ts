import { describe, expect, it } from "vitest"
import {
  citadosDoAchado,
  colunaDoCitado,
  idDaColuna,
  numerosCitaveis,
} from "./sintese"

const sintese = {
  concorrentes: [
    { indice: 1, dominio: "alfa.com.br" },
    { indice: 2, dominio: "beta.com.br" },
    { indice: 3, dominio: "gama.com.br" },
  ],
}

describe("os concorrentes que sustentam um achado", () => {
  it("saem na ordem em que o achado os cita", () => {
    expect(citadosDoAchado({ paginas: [3, 1] }, sintese)).toEqual([
      { indice: 3, dominio: "gama.com.br" },
      { indice: 1, dominio: "alfa.com.br" },
    ])
  })

  it("número repetido conta uma vez, e número que a síntese não conhece fica de fora", () => {
    expect(
      citadosDoAchado({ paginas: [2, 2, 9, 0, 2, 1] }, sintese).map(
        (c) => c.indice
      )
    ).toEqual([2, 1])
  })

  it("achado sem citação, ou com a lista ausente, não cita ninguém", () => {
    expect(citadosDoAchado({ paginas: [] }, sintese)).toEqual([])
    expect(citadosDoAchado({} as { paginas: number[] }, sintese)).toEqual([])
  })
})

describe("a coluna do concorrente citado", () => {
  const colunas = [
    { indice: 1, dominio: "alfa.com.br" },
    { indice: 2, dominio: "beta.com.br" },
    { indice: 3, dominio: "gama.com.br" },
  ]

  it("acha pelo domínio e devolve o número que o concorrente tem hoje", () => {
    expect(colunaDoCitado({ indice: 3, dominio: "gama.com.br" }, colunas)).toBe(
      3
    )
    expect(colunaDoCitado({ indice: 1, dominio: "beta.com.br" }, colunas)).toBe(
      2
    )
  })

  it("sem o domínio, cai no número que a comparação citou", () => {
    expect(
      colunaDoCitado({ indice: 2, dominio: "outro.com.br" }, colunas)
    ).toBe(2)
  })

  it("sem domínio e com número que não existe, não há para onde rolar", () => {
    expect(colunaDoCitado({ indice: 0, dominio: "x.com" }, colunas)).toBeNull()
    expect(colunaDoCitado({ indice: 4, dominio: "x.com" }, colunas)).toBeNull()
    expect(colunaDoCitado({ indice: 1, dominio: "x.com" }, [])).toBeNull()
  })

  it("com os números fora de ordem, a coluna é a do indice, e não a da posição na lista", () => {
    const fora = [
      { indice: 3, dominio: "gama.com.br" },
      { indice: 1, dominio: "alfa.com.br" },
    ]
    expect(colunaDoCitado({ indice: 3, dominio: "gama.com.br" }, fora)).toBe(3)
    expect(colunaDoCitado({ indice: 1, dominio: "alfa.com.br" }, fora)).toBe(1)
  })
})

describe("o número do concorrente no texto e na coluna", () => {
  it("o texto cita o número do concorrente, que vale também como posição", () => {
    expect(numerosCitaveis(sintese)).toEqual([
      { indice: 1, posicao: 1 },
      { indice: 2, posicao: 2 },
      { indice: 3, posicao: 3 },
    ])
  })

  it("o id da coluna leva o número, para o chip achar o elemento", () => {
    expect(idDaColuna(2)).toBe("concorrente-2")
  })
})
