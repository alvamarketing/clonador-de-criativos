import { describe, expect, it } from "vitest"
import { USD_POR_PERFIL } from "../pesquisa/providers/apify-instagram"
import { ausenteProvaQueNaoExiste, custoDaClassificacao, custoDeSeguidores, FRACAO_DO_TETO_QUE_SUGERE_PARADA, PERFIS_POR_EXECUCAO, passaDoLimite, tetoDoLote, USD_POR_ITEM_CLASSIFICADO } from "./estimativa"
import { lerPerfis } from "./providers/apify-perfis"

describe("estimativas de custo", () => {
  it("seguidores: US$ 0,0026 por perfil (os números do desenho: 139 contas, cerca de US$ 0,36, e 453, cerca de US$ 1,18)", () => {
    expect(USD_POR_PERFIL).toBe(0.0026)
    expect(custoDeSeguidores(139)).toBeCloseTo(0.3614, 4)
    expect(custoDeSeguidores(453)).toBeCloseTo(1.1778, 4)
    expect(custoDeSeguidores(0)).toBe(0)
  })

  it("classificação: US$ 0,00015 por item, cerca de US$ 0,15 os 995", () => {
    expect(USD_POR_ITEM_CLASSIFICADO).toBe(0.00015)
    expect(custoDaClassificacao(995)).toBeCloseTo(0.1493, 3)
  })

  it("o teto de gasto de uma execução é uma vez e meia o preço dos perfis dela, e nunca menos que US$ 0,05", () => {
    expect(PERFIS_POR_EXECUCAO).toBe(50)
    expect(tetoDoLote(50)).toBeCloseTo(0.195, 3)
    expect(tetoDoLote(1)).toBe(0.05)
    expect(tetoDoLote(10)).toBe(0.05)
  })

  it("passa do limite quando o gasto de hoje mais o custo é maior que o limite (igual não passa)", () => {
    expect(passaDoLimite({ totalUsd: 0.4, hojeUsd: 0.7, orcamentoUsdDia: 1 })).toBe(true)
    expect(passaDoLimite({ totalUsd: 0.3, hojeUsd: 0.7, orcamentoUsdDia: 1 })).toBe(false)
    expect(passaDoLimite({ totalUsd: 2, hojeUsd: 0, orcamentoUsdDia: 1 })).toBe(true)
  })
})

describe("perfis que o Apify devolve", () => {
  it("lê os campos do ator, por @ em minúsculo", () => {
    const { perfis } = lerPerfis([
      { username: "Maria.Exemplo", fullName: "Maria Exemplo", followersCount: 2300, isBusinessAccount: true, verified: false, private: false, businessCategoryName: "Marketing" },
      { username: "joao.silva", fullName: "", followersCount: 12, isBusinessAccount: false, verified: true, private: true, businessCategoryName: null },
    ])
    expect(perfis.get("maria.exemplo")).toEqual({ usuario: "maria.exemplo", nome: "Maria Exemplo", seguidores: 2300, empresa: true, verificada: false, privada: false, categoria: "Marketing" })
    expect(perfis.get("joao.silva")).toEqual({ usuario: "joao.silva", nome: null, seguidores: 12, empresa: false, verificada: true, privada: true, categoria: null })
  })

  it("linha sem @ ou que nem é objeto não entra, e campo que falta vira nulo", () => {
    const { perfis, comErro, erroSemUsuario } = lerPerfis([{ fullName: "sem arroba" }, null, "texto", { username: "so.o.arroba" }, { username: "estranha", followersCount: "muitos" }])
    expect([...perfis.keys()].sort()).toEqual(["estranha", "so.o.arroba"])
    expect(perfis.get("so.o.arroba")).toEqual({ usuario: "so.o.arroba", nome: null, seguidores: null, empresa: null, verificada: null, privada: null, categoria: null })
    expect(perfis.get("estranha")!.seguidores).toBeNull()
    expect(comErro.size).toBe(0)
    expect(erroSemUsuario).toBe(0)
  })

  it("linha com `error` nunca vira perfil: o @ vai para `comErro` e, sem @, é contada à parte", () => {
    const lidos = lerPerfis([{ username: "Quebrada", error: "rate_limit" }, { error: "not_found", inputUrl: "https://instagram.com/x" }, { username: "boa", followersCount: 1 }])
    expect([...lidos.perfis.keys()]).toEqual(["boa"])
    expect([...lidos.comErro]).toEqual(["quebrada"])
    expect(lidos.erroSemUsuario).toBe(1)
  })
})

describe("quando uma conta ausente prova que não existe", () => {
  const ok = { status: "SUCCEEDED", perfisValidos: 3, erroSemUsuario: 0, usageUsd: 0.0078, tetoUsd: 0.05 }

  it("só numa execução bem-sucedida, com perfis válidos, sem erro sem dono e gastando claramente menos que o teto", () => {
    expect(ausenteProvaQueNaoExiste(ok)).toBe(true)
  })

  it("não prova nada quando a execução não terminou bem, veio vazia ou só com erros", () => {
    for (const status of ["FAILED", "ABORTED", "TIMED-OUT", "RUNNING"]) expect(ausenteProvaQueNaoExiste({ ...ok, status }), status).toBe(false)
    expect(ausenteProvaQueNaoExiste({ ...ok, perfisValidos: 0 })).toBe(false)
    expect(ausenteProvaQueNaoExiste({ ...ok, erroSemUsuario: 1 })).toBe(false)
  })

  it("não prova nada quando o gasto chegou perto do teto (o Apify para no teto e ainda termina como SUCCEEDED) ou é desconhecido", () => {
    expect(FRACAO_DO_TETO_QUE_SUGERE_PARADA).toBe(0.9)
    expect(ausenteProvaQueNaoExiste({ ...ok, usageUsd: 0.05 })).toBe(false)
    expect(ausenteProvaQueNaoExiste({ ...ok, usageUsd: 0.046 })).toBe(false)
    expect(ausenteProvaQueNaoExiste({ ...ok, usageUsd: 0.044 })).toBe(true)
    expect(ausenteProvaQueNaoExiste({ ...ok, usageUsd: undefined })).toBe(false)
    expect(ausenteProvaQueNaoExiste({ ...ok, usageUsd: 0 })).toBe(false)
  })
})
