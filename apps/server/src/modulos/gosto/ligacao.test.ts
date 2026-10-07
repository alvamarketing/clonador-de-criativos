import { describe, expect, it } from "vitest"
import {
  chaveDoUsuario,
  contarAcompanhadas,
  escolherInteresse,
  LIMITE_POR_CHAMADA,
  ligacoesPorUsuario,
  nomeParaAcompanhar,
  perfisPorUsuario,
  planejarAcompanhar,
  type ContaParaAcompanhar,
  type PerfilDaPesquisa,
} from "./ligacao"

const perfil = (usuario: string, parte: Partial<PerfilDaPesquisa> = {}): PerfilDaPesquisa => ({ id: `perfil-${usuario}`, usuario, acompanhadoId: `acomp-${usuario}`, etiquetaId: null, ...parte })

const conta = (usuario: string, parte: Partial<ContaParaAcompanhar> = {}): ContaParaAcompanhar => ({ id: `id-${usuario}`, usuario, nome: null, decisao: null, sugestao: null, pontos: 0, ...parte })

describe("o @ e o nome", () => {
  it("o @ se compara em minúsculo e sem espaços", () => {
    expect(chaveDoUsuario("  Maria.Exemplo ")).toBe("maria.exemplo")
  })

  it("o acompanhado nasce com o nome de exibição do Instagram, ou com o @ quando ele não veio", () => {
    expect(nomeParaAcompanhar({ usuario: "pedrosobral", nome: "Pedro Sobral" })).toBe("Pedro Sobral")
    expect(nomeParaAcompanhar({ usuario: "pedrosobral", nome: "  Pedro Sobral  " })).toBe("Pedro Sobral")
    expect(nomeParaAcompanhar({ usuario: "pedrosobral", nome: null })).toBe("pedrosobral")
    expect(nomeParaAcompanhar({ usuario: "pedrosobral", nome: "   " })).toBe("pedrosobral")
  })
})

describe("ligacoesPorUsuario", () => {
  it("só entra perfil com acompanhado, e o @ da Pesquisa em maiúscula casa com o do Meu gosto", () => {
    const mapa = ligacoesPorUsuario([perfil("Maria.Exemplo", { etiquetaId: "e-1" }), perfil("solto", { acompanhadoId: null })])
    expect([...mapa.keys()]).toEqual(["maria.exemplo"])
    expect(mapa.get("maria.exemplo")).toEqual({ acompanhadoId: "acomp-Maria.Exemplo", etiquetaId: "e-1" })
  })

  it("com dois perfis do mesmo @ (digitados de outro jeito), vale o primeiro da lista, o mais antigo", () => {
    const mapa = ligacoesPorUsuario([perfil("Maria", { acompanhadoId: "velho" }), perfil("maria", { acompanhadoId: "novo" })])
    expect(mapa.get("maria")?.acompanhadoId).toBe("velho")
  })
})

describe("perfisPorUsuario", () => {
  it("o perfil que tem acompanhado vale mais que o solto do mesmo @", () => {
    const mapa = perfisPorUsuario([perfil("Maria", { id: "solto", acompanhadoId: null }), perfil("maria", { id: "com", acompanhadoId: "a" })])
    expect(mapa.get("maria")?.id).toBe("com")
    expect(perfisPorUsuario([perfil("maria", { id: "com", acompanhadoId: "a" }), perfil("Maria", { id: "solto", acompanhadoId: null })]).get("maria")?.id).toBe("com")
  })

  it("sem outro, o perfil solto vale", () => {
    expect(perfisPorUsuario([perfil("maria", { id: "solto", acompanhadoId: null })]).get("maria")?.id).toBe("solto")
  })
})

describe("contarAcompanhadas", () => {
  it("conta as acompanhadas e as de Interesse que ainda não são, pela classe efetiva", () => {
    const contas = [
      conta("a", { sugestao: "interesse" }),
      // decisão vence a sugestão: é relação, não entra em Interesse
      conta("b", { sugestao: "interesse", decisao: "relacao" }),
      conta("c", { decisao: "interesse" }),
      conta("d"),
      // acompanhada: não conta como "sem acompanhar", mesmo sendo de Interesse
      conta("e", { decisao: "interesse" }),
      conta("f", { decisao: "ignorar" }),
    ]
    const ligacoes = ligacoesPorUsuario([perfil("E"), perfil("f")])
    expect(contarAcompanhadas(contas, ligacoes)).toEqual({ acompanhadas: 2, interesseSemAcompanhar: 2 })
  })

  it("sem nenhuma conta, tudo zero", () => {
    expect(contarAcompanhadas([], new Map())).toEqual({ acompanhadas: 0, interesseSemAcompanhar: 0 })
  })
})

describe("escolherInteresse", () => {
  it("só as de Interesse que não são acompanhadas, as de mais pontos primeiro, e o empate pelo @", () => {
    const contas = [
      conta("b", { decisao: "interesse", pontos: 5 }),
      conta("a", { sugestao: "interesse", pontos: 5 }),
      conta("c", { decisao: "interesse", pontos: 30 }),
      conta("d", { decisao: "relacao", pontos: 99 }),
      conta("e", { decisao: "interesse", pontos: 50 }),
      conta("f", { pontos: 80 }),
    ]
    const { escolhidas, restantes } = escolherInteresse(contas, ligacoesPorUsuario([perfil("e")]))
    expect(escolhidas.map((c) => c.usuario)).toEqual(["c", "a", "b"])
    expect(restantes).toBe(0)
  })

  it("passando do limite, leva as de mais pontos e diz quantas ficaram para uma nova rodada", () => {
    const contas = Array.from({ length: 7 }, (_, i) => conta(`conta${i}`, { decisao: "interesse", pontos: i }))
    const { escolhidas, restantes } = escolherInteresse(contas, new Map(), 5)
    expect(escolhidas.map((c) => c.usuario)).toEqual(["conta6", "conta5", "conta4", "conta3", "conta2"])
    expect(restantes).toBe(2)
  })

  it("o limite padrão é 500 por chamada", () => {
    expect(LIMITE_POR_CHAMADA).toBe(500)
    const contas = Array.from({ length: 503 }, (_, i) => conta(`c${i}`, { decisao: "interesse" }))
    const { escolhidas, restantes } = escolherInteresse(contas, new Map())
    expect(escolhidas).toHaveLength(500)
    expect(restantes).toBe(3)
  })

  it("não muda a lista que recebeu", () => {
    const contas = [conta("b", { decisao: "interesse", pontos: 1 }), conta("a", { decisao: "interesse", pontos: 2 })]
    escolherInteresse(contas, new Map())
    expect(contas.map((c) => c.usuario)).toEqual(["b", "a"])
  })
})

describe("planejarAcompanhar", () => {
  it("cria quem não tem perfil, liga o perfil solto e deixa quem já é acompanhado", () => {
    const perfis = perfisPorUsuario([perfil("ja", { etiquetaId: "e-ja" }), perfil("solto", { acompanhadoId: null })])
    const plano = planejarAcompanhar([conta("novo"), conta("solto"), conta("ja")], perfis)
    expect(plano.criar.map((c) => c.conta.usuario)).toEqual(["novo"])
    expect(plano.ligar).toEqual([{ conta: expect.objectContaining({ usuario: "solto" }), perfilId: "perfil-solto" }])
    expect(plano.jaAcompanhadas).toEqual([{ conta: expect.objectContaining({ usuario: "ja" }), etiquetaId: "e-ja" }])
  })

  it("o @ da Pesquisa em maiúscula é o mesmo da conta do Meu gosto", () => {
    const plano = planejarAcompanhar([conta("maria.exemplo")], perfisPorUsuario([perfil("Maria.Exemplo")]))
    expect(plano.jaAcompanhadas).toHaveLength(1)
    expect(plano.criar).toHaveLength(0)
  })

  it("um @ repetido na lista conta uma vez só", () => {
    const plano = planejarAcompanhar([conta("a"), conta("A"), conta("a")], new Map())
    expect(plano.criar).toHaveLength(1)
  })

  it("lista vazia, plano vazio", () => {
    expect(planejarAcompanhar([], new Map())).toEqual({ jaAcompanhadas: [], ligar: [], criar: [] })
  })
})
