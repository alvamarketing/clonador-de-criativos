import { describe, expect, it } from "vitest"
import { filtrarContas, ordenarContas, paraContaGosto, type LinhaDeConta } from "./contas"
import type { ContaGosto } from "./tipos"

const linha = (parte: Partial<LinhaDeConta> = {}): LinhaDeConta => ({
  id: "id-1",
  espacoId: "espaco-1",
  usuario: "maria.exemplo",
  nome: "Maria Exemplo",
  seguidores: null,
  seguidoresEm: null,
  seguidoresStatus: null,
  empresa: null,
  verificada: null,
  privada: null,
  categoria: null,
  contagens: {},
  pontos: "0.00",
  ultimaInteracao: null,
  sugestao: null,
  sugestaoMotivos: [],
  decisao: null,
  decididaEm: null,
  ...parte,
})

const conta = (usuario: string, parte: Partial<ContaGosto> = {}): ContaGosto => ({
  id: `id-${usuario}`,
  usuario,
  nome: null,
  seguidores: null,
  seguidoresStatus: null,
  empresa: null,
  verificada: null,
  contagens: {},
  interacoes: 0,
  pontos: 0,
  ultimaInteracao: null,
  classificados: 0,
  pessoalPct: null,
  sugestao: null,
  motivos: [],
  decisao: null,
  classe: null,
  acompanhadoId: null,
  etiquetaId: null,
  ...parte,
})

describe("paraContaGosto", () => {
  it("monta a conta da tela: interações somadas, pontos em número, data em ISO e classe efetiva", () => {
    const c = paraContaGosto(
      linha({ seguidores: 2300, seguidoresStatus: "ok", contagens: { curtida: 18, salvo: 1, comentario: 3 }, pontos: "52.50", ultimaInteracao: new Date("2026-10-01T10:00:00Z"), sugestao: "relacao", sugestaoMotivos: ["poucos_seguidores"], decisao: "interesse" }),
      { classificados: 4, pessoais: 3, incertos: 0 },
    )
    expect(c).toEqual({
      id: "id-1",
      usuario: "maria.exemplo",
      nome: "Maria Exemplo",
      seguidores: 2300,
      seguidoresStatus: "ok",
      empresa: null,
      verificada: null,
      contagens: { curtida: 18, salvo: 1, comentario: 3 },
      interacoes: 22,
      pontos: 52.5,
      ultimaInteracao: "2026-10-01T10:00:00.000Z",
      classificados: 4,
      pessoalPct: 75,
      sugestao: "relacao",
      motivos: ["poucos_seguidores"],
      decisao: "interesse",
      classe: "interesse",
      acompanhadoId: null,
      etiquetaId: null,
    })
  })

  it("acompanhadoId e etiquetaId vêm da ligação com a Pesquisa, e são nulos sem ela", () => {
    expect(paraContaGosto(linha(), undefined)).toMatchObject({ acompanhadoId: null, etiquetaId: null })
    expect(paraContaGosto(linha(), undefined, { acompanhadoId: "a-1", etiquetaId: "e-1" })).toMatchObject({ acompanhadoId: "a-1", etiquetaId: "e-1" })
    // acompanhada, mas a etiqueta ainda não nasceu
    expect(paraContaGosto(linha(), undefined, { acompanhadoId: "a-1", etiquetaId: null })).toMatchObject({ acompanhadoId: "a-1", etiquetaId: null })
  })

  it("sem item classificado não há porcentagem; com, ela é arredondada de 0 a 100", () => {
    expect(paraContaGosto(linha(), undefined)).toMatchObject({ classificados: 0, pessoalPct: null, classe: null })
    expect(paraContaGosto(linha(), { classificados: 1, pessoais: 0, incertos: 0 }).pessoalPct).toBe(0)
    expect(paraContaGosto(linha(), { classificados: 3, pessoais: 1, incertos: 0 }).pessoalPct).toBe(33)
    expect(paraContaGosto(linha(), { classificados: 3, pessoais: 3, incertos: 0 }).pessoalPct).toBe(100)
  })

  it("item de natureza `incerto` fica fora do denominador da porcentagem de conteúdo pessoal, mas conta em `classificados`", () => {
    // 1 pessoal e 2 incertos: 100% dos que têm natureza, e 3 classificados
    expect(paraContaGosto(linha(), { classificados: 3, pessoais: 1, incertos: 2 })).toMatchObject({ classificados: 3, pessoalPct: 100 })
    expect(paraContaGosto(linha(), { classificados: 4, pessoais: 1, incertos: 2 }).pessoalPct).toBe(50)
    // só incertos: nada a dizer
    expect(paraContaGosto(linha(), { classificados: 2, pessoais: 0, incertos: 2 })).toMatchObject({ classificados: 2, pessoalPct: null })
  })

  it("a classe é a sugestão quando a pessoa ainda não decidiu", () => {
    expect(paraContaGosto(linha({ sugestao: "interesse" }), undefined).classe).toBe("interesse")
  })
})

describe("filtrarContas", () => {
  const contas = [conta("a", { classe: "interesse" }), conta("b", { classe: "relacao" }), conta("c", { classe: "ignorar" }), conta("d", { classe: null }), conta("e", { classe: "interesse" })]

  it("vale a classe efetiva, e `sem_decisao` é a que não tem nem decisão nem sugestão", () => {
    expect(filtrarContas(contas, { classe: "todas" }).map((c) => c.usuario)).toEqual(["a", "b", "c", "d", "e"])
    expect(filtrarContas(contas, { classe: "interesse" }).map((c) => c.usuario)).toEqual(["a", "e"])
    expect(filtrarContas(contas, { classe: "relacao" }).map((c) => c.usuario)).toEqual(["b"])
    expect(filtrarContas(contas, { classe: "ignorar" }).map((c) => c.usuario)).toEqual(["c"])
    expect(filtrarContas(contas, { classe: "sem_decisao" }).map((c) => c.usuario)).toEqual(["d"])
  })

  it("a busca olha o @ e o nome, sem diferenciar maiúscula, acento nem o @ do começo", () => {
    const lista = [conta("maria.exemplo", { nome: "Maria Exemplo | Marketing" }), conta("joao.silva", { nome: "João Silva" }), conta("loja_x", { nome: null })]
    expect(filtrarContas(lista, { classe: "todas", q: "MARIA" }).map((c) => c.usuario)).toEqual(["maria.exemplo"])
    expect(filtrarContas(lista, { classe: "todas", q: "@joao" }).map((c) => c.usuario)).toEqual(["joao.silva"])
    expect(filtrarContas(lista, { classe: "todas", q: "joão" }).map((c) => c.usuario)).toEqual(["joao.silva"])
    expect(filtrarContas(lista, { classe: "todas", q: "loja_" }).map((c) => c.usuario)).toEqual(["loja_x"])
    expect(filtrarContas(lista, { classe: "todas", q: "marketing" }).map((c) => c.usuario)).toEqual(["maria.exemplo"])
    expect(filtrarContas(lista, { classe: "todas", q: "   " })).toHaveLength(3)
    expect(filtrarContas(lista, { classe: "todas", q: "nada" })).toHaveLength(0)
  })

  it("classe e busca juntas", () => {
    const lista = [conta("ana", { classe: "interesse" }), conta("ana.dois", { classe: "relacao" })]
    expect(filtrarContas(lista, { classe: "interesse", q: "ana" }).map((c) => c.usuario)).toEqual(["ana"])
  })
})

describe("ordenarContas", () => {
  it("seguidores: da maior para a menor, e a conta de seguidor desconhecido vai para o fim", () => {
    const lista = [conta("a", { seguidores: 500 }), conta("b", { seguidores: null, pontos: 99 }), conta("c", { seguidores: 2_000_000 }), conta("d", { seguidores: 0 }), conta("e", { seguidores: null, seguidoresStatus: "nao_encontrada" })]
    expect(ordenarContas(lista, "seguidores").map((c) => c.usuario)).toEqual(["c", "a", "d", "b", "e"])
  })

  it("pontos, interações e recentes, e o empate se desfaz por pontos e depois pelo @", () => {
    const lista = [
      conta("b", { pontos: 10, interacoes: 5, ultimaInteracao: "2026-09-01T00:00:00.000Z" }),
      conta("a", { pontos: 10, interacoes: 5, ultimaInteracao: "2026-09-01T00:00:00.000Z" }),
      conta("c", { pontos: 30, interacoes: 2, ultimaInteracao: "2026-10-01T00:00:00.000Z" }),
      conta("d", { pontos: 1, interacoes: 9, ultimaInteracao: null }),
    ]
    expect(ordenarContas(lista, "pontos").map((c) => c.usuario)).toEqual(["c", "a", "b", "d"])
    expect(ordenarContas(lista, "interacoes").map((c) => c.usuario)).toEqual(["d", "a", "b", "c"])
    expect(ordenarContas(lista, "recentes").map((c) => c.usuario)).toEqual(["c", "a", "b", "d"])
  })

  it("não muda a lista que recebeu", () => {
    const lista = [conta("b", { pontos: 1 }), conta("a", { pontos: 2 })]
    ordenarContas(lista, "pontos")
    expect(lista.map((c) => c.usuario)).toEqual(["b", "a"])
  })
})
