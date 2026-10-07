import { describe, expect, it } from "vitest"
import { definirIdioma, limparMensagens, registrarMensagens } from "@/lib/i18n"
import en from "../i18n/en"
import pt from "../i18n/pt"
import {
  BLOCOS_DO_RESUMO,
  blocosDoResumo,
  citadosDoAchado,
  colunaDoCitado,
  idDaColuna,
  leadTemConteudo,
  notaDoBlocoDoResumo,
  numerosCitaveis,
  sinteseVazia,
  tituloDoBlocoDoResumo,
} from "./sintese"
import type { ResumoExecutivo, SinteseDoFunil } from "./types"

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

describe("o resumo executivo (modo Pessoa)", () => {
  const achado = (titulo: string) => ({
    titulo,
    descricao: "d",
    paginas: [1],
    confianca: "alta" as const,
  })
  const lead = {
    quem: "Dono de negócio",
    nivel: "Iniciante",
    consciencia: "Sabe o problema",
    dor: "Vende pouco",
    confianca: "media" as const,
    ofertas: [1, 2],
  }
  const resumo = (extra: Partial<ResumoExecutivo> = {}): ResumoExecutivo => ({
    lead,
    argumentos: [achado("a")],
    objecoes: [achado("o")],
    estruturasDeAnuncio: [],
    estruturasDePagina: [achado("p")],
    caminho: [achado("c")],
    ...extra,
  })
  const sinteseCom = (r?: ResumoExecutivo): SinteseDoFunil => ({
    modelo: "m",
    geradaEm: "2026-10-07T12:00:00.000Z",
    padroes: [],
    diferenciais: [],
    concorrentes: [],
    ressalvas: [],
    ...(r ? { resumo: r } : {}),
  })

  it("os blocos saem na ordem argumentos, objeções, estruturas de anúncio, estruturas de página e caminho", () => {
    expect(BLOCOS_DO_RESUMO).toEqual([
      "argumentos",
      "objecoes",
      "estruturasDeAnuncio",
      "estruturasDePagina",
      "caminho",
    ])
  })

  it("bloco sem achado não aparece, e os outros ficam na ordem", () => {
    registrarMensagens({ pt })
    expect(blocosDoResumo(resumo()).map((b) => b.id)).toEqual([
      "argumentos",
      "objecoes",
      "estruturasDePagina",
      "caminho",
    ])
    limparMensagens()
  })

  it("cada bloco leva o título e a nota no idioma da tela", () => {
    registrarMensagens({ pt, en })
    const [primeiro] = blocosDoResumo(resumo())
    expect(primeiro?.titulo).toBe("Principais argumentos")
    expect(tituloDoBlocoDoResumo("objecoes")).toBe("Quebras de objeção")
    expect(notaDoBlocoDoResumo("objecoes")).toMatch(/desistir/)
    definirIdioma("en")
    expect(tituloDoBlocoDoResumo("objecoes")).toBe("Objection handling")
    limparMensagens()
  })

  it("o lead tem conteúdo quando ao menos uma resposta foi escrita", () => {
    expect(leadTemConteudo(lead)).toBe(true)
    expect(
      leadTemConteudo({ ...lead, quem: "", nivel: "", consciencia: "" })
    ).toBe(true)
    expect(
      leadTemConteudo({
        ...lead,
        quem: " ",
        nivel: "",
        consciencia: "",
        dor: "",
      })
    ).toBe(false)
    expect(leadTemConteudo(undefined)).toBe(false)
  })

  it("a síntese só é vazia quando não há padrão, lacuna, lead nem bloco", () => {
    expect(sinteseVazia(sinteseCom())).toBe(true)
    expect(sinteseVazia(sinteseCom(resumo()))).toBe(false)
    expect(
      sinteseVazia(
        sinteseCom(
          resumo({
            lead: { ...lead, quem: "", nivel: "", consciencia: "", dor: "" },
            argumentos: [],
            objecoes: [],
            estruturasDePagina: [],
            caminho: [],
          })
        )
      )
    ).toBe(true)
    expect(sinteseVazia({ ...sinteseCom(), padroes: [achado("repete")] })).toBe(
      false
    )
  })

  it("os chips do lead e dos achados usam o mesmo número de oferta: o do concorrente", () => {
    const s = {
      concorrentes: [
        { indice: 1, dominio: "go.x.com/lives" },
        { indice: 2, dominio: "x.com/blog" },
      ],
    }
    expect(citadosDoAchado({ paginas: lead.ofertas }, s)).toEqual([
      { indice: 1, dominio: "go.x.com/lives" },
      { indice: 2, dominio: "x.com/blog" },
    ])
  })
})
