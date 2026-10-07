import { describe, expect, it } from "vitest"
import { estimativaUsavel, linhasDaEstimativa, situacaoDoPasso } from "./custo"
import type { Estimativa, EtapaDaEstimativa } from "./types"

const etapa = (id: string, usd: number, detalhe = ""): EtapaDaEstimativa => ({
  id,
  rotulo: `Etapa ${id}`,
  usd,
  detalhe,
})

function estimativa(extra: Partial<Estimativa> = {}): Estimativa {
  return {
    etapas: [etapa("perfis", 0.36)],
    totalUsd: 0.36,
    hojeUsd: 0.5,
    orcamentoUsdDia: 5,
    chaves: { apify: true, jev: true },
    quantidade: 139,
    ...extra,
  }
}

describe("as linhas do cifrão", () => {
  it("uma linha por etapa que custa, com o detalhe quando há", () => {
    const e = estimativa({
      etapas: [
        etapa("perfis", 0.36, "139 perfis"),
        etapa("gratis", 0),
        etapa("extra", 0.01),
      ],
    })
    expect(linhasDaEstimativa(e)).toEqual([
      { rotulo: "Etapa perfis", usd: 0.36, detalhe: "139 perfis" },
      { rotulo: "Etapa extra", usd: 0.01 },
    ])
  })

  it("sem etapa que custe, não há linha", () => {
    expect(linhasDaEstimativa({ etapas: [etapa("gratis", 0)] })).toEqual([])
    expect(linhasDaEstimativa({ etapas: [] })).toEqual([])
  })
})

describe("o que a estimativa diz sobre poder pedir", () => {
  it("sem estimativa ainda, bloqueia sem dizer nada", () => {
    expect(situacaoDoPasso(undefined, "apify")).toEqual({
      faltaChave: false,
      excesso: 0,
      semNada: false,
      bloqueado: true,
    })
  })

  it("com a chave, o limite do dia e algo a fazer, pode pedir", () => {
    expect(situacaoDoPasso(estimativa(), "apify")).toEqual({
      faltaChave: false,
      excesso: 0,
      semNada: false,
      bloqueado: false,
    })
  })

  it("cada trabalho confere a sua chave: Apify para seguidores, Jev para classificar", () => {
    const e = estimativa({ chaves: { apify: false, jev: true } })
    expect(situacaoDoPasso(e, "apify")).toMatchObject({
      faltaChave: true,
      bloqueado: true,
    })
    expect(situacaoDoPasso(e, "jev")).toMatchObject({
      faltaChave: false,
      bloqueado: false,
    })
    const f = estimativa({ chaves: { apify: true, jev: false } })
    expect(situacaoDoPasso(f, "jev").faltaChave).toBe(true)
    expect(situacaoDoPasso(f, "apify").faltaChave).toBe(false)
  })

  it("passar do limite do dia bloqueia e diz quanto passa", () => {
    const e = estimativa({ hojeUsd: 4.9, totalUsd: 0.36, orcamentoUsdDia: 5 })
    const s = situacaoDoPasso(e, "apify")
    expect(s.bloqueado).toBe(true)
    expect(s.excesso).toBeCloseTo(0.26, 6)
  })

  it("caber exatamente no limite não bloqueia, mesmo com a conta de ponto flutuante (0,1 + 0,2 contra 0,3)", () => {
    expect(
      situacaoDoPasso(
        estimativa({ hojeUsd: 0.1, totalUsd: 0.2, orcamentoUsdDia: 0.3 }),
        "apify"
      )
    ).toMatchObject({ excesso: 0, bloqueado: false })
  })

  it("sem conta ou item a alcançar, bloqueia e avisa que não há nada a fazer", () => {
    expect(situacaoDoPasso(estimativa({ quantidade: 0 }), "jev")).toMatchObject(
      { semNada: true, bloqueado: true }
    )
  })
})

describe("a estimativa que a tela pode usar", () => {
  it("com a consulta em ordem, é a estimativa", () => {
    const e = estimativa()
    expect(estimativaUsavel({ data: e, isError: false })).toBe(e)
  })

  it("se a última consulta falhou, o número antigo não fica na tela: sem estimativa, o botão fica bloqueado", () => {
    const antiga = estimativa()
    expect(estimativaUsavel({ data: antiga, isError: true })).toBeUndefined()
    expect(
      situacaoDoPasso(
        estimativaUsavel({ data: antiga, isError: true }),
        "apify"
      ).bloqueado
    ).toBe(true)
  })

  it("antes da primeira resposta, não há estimativa", () => {
    expect(
      estimativaUsavel({ data: undefined, isError: false })
    ).toBeUndefined()
  })
})
