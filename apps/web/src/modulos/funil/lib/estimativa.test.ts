import { describe, expect, it } from "vitest"
import {
  ANUNCIOS_POR_CONCORRENTE,
  CONCORRENTES,
  OPCOES_PADRAO,
  TETO_DO_GASTO,
  anunciosPorConcorrenteValidos,
  concorrentesValidos,
  etapasComCusto,
  linhasDoCusto,
  situacaoDoFunil,
  tetoDoFunil,
} from "./estimativa"
import type { EstimativaDoFunil, EtapaDaEstimativa } from "./types"

const etapa = (id: string, usd: number): EtapaDaEstimativa => ({
  id,
  rotulo: `Etapa ${id}`,
  usd,
  detalhe: "",
})

const ETAPAS = [
  etapa("busca", 0.034),
  etapa("concorrentes", 0),
  etapa("varredura", 0.04),
  etapa("leitura", 0.025),
  etapa("anuncios", 0.87),
  etapa("sintese", 0.06),
]

function estimativa(extra: Partial<EstimativaDoFunil> = {}): EstimativaDoFunil {
  return {
    etapas: ETAPAS,
    totalUsd: 1.029,
    hojeUsd: 0.5,
    orcamentoUsdDia: 5,
    chaves: { apify: true, openrouter: true, jev: true },
    avisos: [],
    ...extra,
  }
}

const TUDO = { lerPaginas: true, sintese: true }

describe("as escolhas permitidas", () => {
  it("o padrão é cinco concorrentes, 10 anúncios por concorrente e as três etapas ligadas", () => {
    expect(OPCOES_PADRAO).toEqual({
      concorrentes: 5,
      anuncios: true,
      anunciosPorConcorrente: 10,
      lerPaginas: true,
      sintese: true,
    })
    expect(CONCORRENTES).toContain(OPCOES_PADRAO.concorrentes)
    expect(ANUNCIOS_POR_CONCORRENTE).toContain(
      OPCOES_PADRAO.anunciosPorConcorrente
    )
  })

  it("número fora das listas volta ao padrão, e o das listas passa", () => {
    expect(CONCORRENTES).toEqual([3, 5, 8, 20])
    expect(CONCORRENTES.map(concorrentesValidos)).toEqual([3, 5, 8, 20])
    expect([0, 1, 4, 9, 19, 21, 100, NaN].map(concorrentesValidos)).toEqual([
      5, 5, 5, 5, 5, 5, 5, 5,
    ])
    expect(ANUNCIOS_POR_CONCORRENTE.map(anunciosPorConcorrenteValidos)).toEqual(
      [5, 10, 15, 30]
    )
    expect([0, 7, 31, 100].map(anunciosPorConcorrenteValidos)).toEqual([
      10, 10, 10, 10,
    ])
  })
})

describe("o custo por etapa", () => {
  it("só as etapas que custam entram nas linhas do detalhe, na ordem da estimativa", () => {
    expect(etapasComCusto(ETAPAS).map((e) => e.id)).toEqual([
      "busca",
      "varredura",
      "leitura",
      "anuncios",
      "sintese",
    ])
    expect(linhasDoCusto(estimativa())).toEqual([
      { rotulo: "Etapa busca", usd: 0.034 },
      { rotulo: "Etapa varredura", usd: 0.04 },
      { rotulo: "Etapa leitura", usd: 0.025 },
      { rotulo: "Etapa anuncios", usd: 0.87 },
      { rotulo: "Etapa sintese", usd: 0.06 },
    ])
  })

  it("sem nenhuma etapa que custe, não há linha", () => {
    expect(linhasDoCusto({ etapas: [etapa("concorrentes", 0)] })).toEqual([])
    expect(linhasDoCusto({ etapas: [] })).toEqual([])
  })
})

describe("o teto do gasto", () => {
  it("o funil para sozinho em 1,5 vez a estimativa", () => {
    expect(TETO_DO_GASTO).toBe(1.5)
    expect(tetoDoFunil(1.03)).toBeCloseTo(1.545, 6)
    expect(tetoDoFunil(0)).toBe(0)
  })
})

describe("o que a estimativa diz sobre poder pedir", () => {
  it("sem estimativa ainda, o pedido fica bloqueado e sem aviso", () => {
    expect(situacaoDoFunil(undefined, TUDO)).toEqual({
      faltam: [],
      semJev: false,
      excesso: 0,
      bloqueado: true,
    })
  })

  it("com as chaves e o limite do dia, pode pedir", () => {
    expect(situacaoDoFunil(estimativa(), TUDO)).toEqual({
      faltam: [],
      semJev: false,
      excesso: 0,
      bloqueado: false,
    })
  })

  it("sem a chave do Apify, bloqueia, mesmo sem nenhuma etapa de IA", () => {
    const e = estimativa({
      chaves: { apify: false, openrouter: true, jev: true },
    })
    expect(
      situacaoDoFunil(e, { lerPaginas: false, sintese: false })
    ).toMatchObject({ faltam: ["Apify"], bloqueado: true })
  })

  it("a chave do OpenRouter só faz falta com leitura ou comparação ligadas", () => {
    const e = estimativa({
      chaves: { apify: true, openrouter: false, jev: true },
    })
    expect(situacaoDoFunil(e, TUDO)).toMatchObject({
      faltam: ["OpenRouter"],
      bloqueado: true,
    })
    expect(
      situacaoDoFunil(e, { lerPaginas: true, sintese: false }).faltam
    ).toEqual(["OpenRouter"])
    expect(
      situacaoDoFunil(e, { lerPaginas: false, sintese: true }).faltam
    ).toEqual(["OpenRouter"])
    expect(
      situacaoDoFunil(e, { lerPaginas: false, sintese: false })
    ).toMatchObject({ faltam: [], bloqueado: false })
  })

  it("sem as duas chaves, lista as duas, na ordem Apify e OpenRouter", () => {
    const e = estimativa({
      chaves: { apify: false, openrouter: false, jev: true },
    })
    expect(situacaoDoFunil(e, TUDO).faltam).toEqual(["Apify", "OpenRouter"])
  })

  it("sem a chave do Jev, só avisa: não bloqueia", () => {
    const e = estimativa({
      chaves: { apify: true, openrouter: true, jev: false },
    })
    expect(situacaoDoFunil(e, TUDO)).toMatchObject({
      semJev: true,
      faltam: [],
      bloqueado: false,
    })
  })

  it("passar do limite do dia bloqueia e diz quanto passa", () => {
    const e = estimativa({ hojeUsd: 4.5, totalUsd: 1.03, orcamentoUsdDia: 5 })
    const s = situacaoDoFunil(e, TUDO)
    expect(s.bloqueado).toBe(true)
    expect(s.excesso).toBeCloseTo(0.53, 6)
  })

  it("caber exatamente no limite não bloqueia, mesmo com a conta de ponto flutuante (0,1 + 0,2 contra 0,3)", () => {
    expect(
      situacaoDoFunil(
        estimativa({ hojeUsd: 0.1, totalUsd: 0.2, orcamentoUsdDia: 0.3 }),
        TUDO
      )
    ).toMatchObject({ excesso: 0, bloqueado: false })
    expect(
      situacaoDoFunil(
        estimativa({ hojeUsd: 3.97, totalUsd: 1.03, orcamentoUsdDia: 5 }),
        TUDO
      )
    ).toMatchObject({ excesso: 0, bloqueado: false })
  })
})
