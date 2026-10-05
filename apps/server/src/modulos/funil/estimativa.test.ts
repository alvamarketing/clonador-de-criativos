import { beforeAll, describe, expect, it } from "vitest"
import { carregarModulos } from "../../modulos"
import { ANUNCIOS_POR_CONCORRENTE_PADRAO, custoDaBusca, custoDaLeitura, custoDaSintese, custoDaVarredura, custoDosAnuncios, estimarFunil, PISO_DA_VARREDURA_USD, tetoDoFunil } from "./estimativa"
import type { OpcoesDoFunil } from "./schema"

const TUDO: OpcoesDoFunil = { concorrentes: 5, anuncios: true, anunciosPorConcorrente: ANUNCIOS_POR_CONCORRENTE_PADRAO, lerPaginas: true, sintese: true }

describe("estimativa do funil", () => {
  beforeAll(async () => {
    // Os rótulos vêm do dicionário do módulo, que entra quando o módulo é carregado.
    await carregarModulos(["pesquisa", "funil"])
  })

  it("o padrão são 10 anúncios por concorrente, e cinco concorrentes com tudo ligado cabem no limite diário padrão (US$ 1)", () => {
    expect(ANUNCIOS_POR_CONCORRENTE_PADRAO).toBe(10)
    const { totalUsd } = estimarFunil(TUDO)
    expect(totalUsd).toBeCloseTo(0.7543, 3)
    expect(totalUsd).toBeLessThan(1)
    // com os 15 de antes o funil passava do limite diário padrão
    expect(estimarFunil({ ...TUDO, anunciosPorConcorrente: 15 }).totalUsd).toBeGreaterThan(1)
  })

  it("cada etapa usa as constantes da Pesquisa", () => {
    // a busca soma a classificação do Jev de cada um dos 30 resultados (US$ 0,00015 cada, cerca de US$ 0,0045)
    expect(custoDaBusca()).toBeCloseTo(0.034 + 30 * 0.00015, 4)
    expect(custoDaLeitura(5)).toBeCloseTo(0.0258, 4)
    // 10 anúncios por concorrente, o dobro pedido na busca por site, a US$ 0,0058 cada, e nenhuma leitura de cada anúncio
    expect(custoDosAnuncios(5, 10)).toBeCloseTo(5 * 10 * 2 * 0.0058, 4)
    expect(custoDaSintese()).toBeCloseTo(0.06, 4)
    const { etapas, totalUsd } = estimarFunil(TUDO)
    expect(etapas.map((e) => e.id)).toEqual(["buscando", "varrendo", "lendo", "anuncios", "sintetizando"])
    expect(totalUsd).toBeCloseTo(etapas.reduce((s, e) => s + e.usd, 0), 4)
  })

  it("a varredura tem um piso: o Apify cobra o navegador por execução, quase sem depender do número de páginas", () => {
    expect(PISO_DA_VARREDURA_USD).toBe(0.05)
    // 5 páginas custaram US$ 0,0485 de verdade (5 de outubro de 2026), e US$ 0,008 por página dava 0,04
    for (const paginas of [1, 2, 5, 6]) expect(custoDaVarredura(paginas), `${paginas} páginas`).toBe(0.05)
    // com mais páginas, vale o preço por página
    expect(custoDaVarredura(8)).toBeCloseTo(0.064, 4)
  })

  it("sem anúncios o funil custa cerca de US$ 0,17, e etapa desligada custa zero e diz que está desligada", () => {
    const { etapas, totalUsd } = estimarFunil({ ...TUDO, anuncios: false })
    expect(totalUsd).toBeCloseTo(0.1743, 3)
    expect(etapas.find((e) => e.id === "anuncios")).toMatchObject({ usd: 0, detalhe: "Desligada" })
    const minimo = estimarFunil({ ...TUDO, anuncios: false, lerPaginas: false, sintese: false })
    expect(minimo.totalUsd).toBeCloseTo(0.0385 + 0.05, 4)
    expect(minimo.etapas.filter((e) => e.usd === 0).map((e) => e.id)).toEqual(["lendo", "anuncios", "sintetizando"])
  })

  it("o custo cresce com os concorrentes e com os anúncios por concorrente", () => {
    const base = estimarFunil(TUDO).totalUsd
    expect(estimarFunil({ ...TUDO, concorrentes: 8 }).totalUsd).toBeGreaterThan(base)
    expect(estimarFunil({ ...TUDO, anunciosPorConcorrente: 30 }).totalUsd).toBeGreaterThan(base)
    expect(estimarFunil({ ...TUDO, concorrentes: 1, anunciosPorConcorrente: 5 }).totalUsd).toBeLessThan(base)
  })
})

describe("teto do funil", () => {
  it("é o maior entre 1,5 vez a estimativa e a estimativa mais US$ 0,30: o funil pequeno também tem folga", () => {
    // funil pequeno: a folga de US$ 0,30 vale mais que meia estimativa
    expect(tetoDoFunil(0.0885)).toBeCloseTo(0.3885, 4)
    expect(tetoDoFunil(0.5)).toBeCloseTo(0.8, 4)
    // a partir de US$ 0,60 de estimativa, vale 1,5 vez
    expect(tetoDoFunil(0.6)).toBeCloseTo(0.9, 4)
    expect(tetoDoFunil(0.7543)).toBeCloseTo(1.13145, 4)
    expect(tetoDoFunil(2)).toBeCloseTo(3, 4)
  })
})
