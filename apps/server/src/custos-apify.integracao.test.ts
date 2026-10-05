/**
 * A conferência dos custos do Apify corrige o custo registrado com o total que o Apify fechou depois. Banco de verdade, Apify de mentira.
 * Como rodar: veja testes/ajuda-integracao.ts.
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import { bancoLigado, exigirBancoDeTeste, iniciarApp, limparTabelas } from "./testes/ajuda-integracao"

exigirBancoDeTeste()

const apify = vi.hoisted(() => ({ chamar: vi.fn() }))
vi.mock("./providers/apify", () => ({ chamar: apify.chamar, esperarColeta: vi.fn(), baixarItens: vi.fn() }))

describe.skipIf(!bancoLigado)("Conferência dos custos do Apify", () => {
  let db: Awaited<ReturnType<typeof iniciarApp>>["db"]
  let sql: typeof import("drizzle-orm").sql
  let eq: typeof import("drizzle-orm").eq
  let schema: typeof import("./db/schema")
  let ESPACO_PADRAO: string
  let conferirCustosDoApify: typeof import("./custos-apify").conferirCustosDoApify

  beforeAll(async () => {
    ;({ db } = await iniciarApp(["pesquisa"]))
    ;({ sql, eq } = await import("drizzle-orm"))
    schema = await import("./db/schema")
    ;({ ESPACO_PADRAO } = await import("./db"))
    ;({ conferirCustosDoApify } = await import("./custos-apify"))
  })

  beforeEach(async () => {
    await limparTabelas(["custos"])
    apify.chamar.mockReset()
  })

  const gravar = async (operacao: string, usd: string, idadeMin: number, provedor = "apify") => {
    const [linha] = await db
      .insert(schema.custos)
      .values({ espacoId: ESPACO_PADRAO, provedor, operacao, usd, criadoEm: sql`now() - make_interval(mins => ${idadeMin})` })
      .returning()
    return linha!
  }
  const usdDe = async (id: string) => Number((await db.select().from(schema.custos).where(eq(schema.custos.id, id)))[0]!.usd)

  it("corrige o custo registrado quando o Apify fechou a conta com um valor maior", async () => {
    const c = await gravar("coletar:run-1", "0.029900", 10)
    apify.chamar.mockResolvedValue({ data: { usageTotalUsd: 0.04 } })
    expect(await conferirCustosDoApify()).toEqual({ conferidos: 1, corrigidos: 1 })
    expect(apify.chamar).toHaveBeenCalledWith("/v2/actor-runs/run-1")
    expect(await usdDe(c.id)).toBeCloseTo(0.04, 6)
  })

  it("não mexe no que já está certo e não grava de novo sem necessidade", async () => {
    const c = await gravar("coletar:run-2", "0.040000", 10)
    apify.chamar.mockResolvedValue({ data: { usageTotalUsd: 0.040001 } })
    expect(await conferirCustosDoApify()).toEqual({ conferidos: 1, corrigidos: 0 })
    expect(await usdDe(c.id)).toBeCloseTo(0.04, 6)
  })

  it("só olha custo do Apify de coleta: outros provedores e outras operações ficam de fora", async () => {
    await gravar("coletar:run-3", "0.010000", 5, "openrouter")
    await gravar("ler_pagina_google", "0.003000", 5)
    expect(await conferirCustosDoApify()).toEqual({ conferidos: 0, corrigidos: 0 })
    expect(apify.chamar).not.toHaveBeenCalled()
  })

  it("respeita a janela de idade: o que é velho demais ou novo demais não é conferido", async () => {
    await gravar("coletar:antigo", "0.010000", 60 * 30)
    await gravar("coletar:agora", "0.010000", 1)
    const dentro = await gravar("coletar:no-meio", "0.010000", 20)
    apify.chamar.mockResolvedValue({ data: { usageTotalUsd: 0.02 } })
    expect(await conferirCustosDoApify({ desdeMin: 40, ateMin: 2 })).toEqual({ conferidos: 1, corrigidos: 1 })
    expect(apify.chamar).toHaveBeenCalledTimes(1)
    expect(await usdDe(dentro.id)).toBeCloseTo(0.02, 6)
  })

  it("erro do Apify, execução apagada e total ausente deixam o custo como está, sem derrubar a conferência", async () => {
    const a = await gravar("coletar:erro", "0.010000", 10)
    const b = await gravar("coletar:vazio", "0.011000", 10)
    const c = await gravar("coletar:ok", "0.012000", 10)
    apify.chamar.mockImplementation(async (caminho: string) => {
      if (caminho.endsWith("/erro")) throw new Error("sem rede")
      if (caminho.endsWith("/vazio")) return { data: {} }
      return { data: { usageTotalUsd: 0.05 } }
    })
    expect(await conferirCustosDoApify()).toEqual({ conferidos: 3, corrigidos: 1 })
    expect(await usdDe(a.id)).toBeCloseTo(0.01, 6)
    expect(await usdDe(b.id)).toBeCloseTo(0.011, 6)
    expect(await usdDe(c.id)).toBeCloseTo(0.05, 6)
  })
})
