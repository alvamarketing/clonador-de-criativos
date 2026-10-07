import { describe, expect, it } from "vitest"
import {
  aplicarDecisao,
  aplicarSugestoes,
  ATRASO_DA_BUSCA_MS,
  classeEfetiva,
  comDecisao,
  comSugestaoPendente,
  consultaDasContas,
  contaDoPainel,
  contarPorFiltro,
  decisaoDoClique,
  filtrarContas,
  idDoProximoFoco,
  LIMITE_DE_CONTAS,
  modoDaLista,
  normalizarBusca,
  numerosDaLista,
  ORDEM_PADRAO,
  ordenarContas,
} from "./contas"
import type { ContaGosto, EstadoGosto } from "./types"

let n = 0
function conta(extra: Partial<ContaGosto> = {}): ContaGosto {
  n += 1
  const base: ContaGosto = {
    id: `c${n}`,
    usuario: `conta${n}`,
    nome: null,
    seguidores: null,
    seguidoresStatus: null,
    empresa: null,
    verificada: null,
    contagens: { curtida: 1 },
    interacoes: 1,
    pontos: 2,
    ultimaInteracao: "2026-10-01T12:00:00Z",
    classificados: 0,
    pessoalPct: null,
    sugestao: null,
    motivos: [],
    decisao: null,
    classe: null,
    acompanhadoId: null,
    etiquetaId: null,
  }
  const c = { ...base, ...extra }
  // A classe efetiva acompanha a decisão e a sugestão, como o servidor a manda.
  return { ...c, classe: extra.classe ?? c.decisao ?? c.sugestao }
}

describe("a classe efetiva", () => {
  it("vale a decisão da pessoa, depois a sugestão, depois nada", () => {
    expect(classeEfetiva({ decisao: "ignorar", sugestao: "relacao" })).toBe(
      "ignorar"
    )
    expect(classeEfetiva({ decisao: null, sugestao: "relacao" })).toBe(
      "relacao"
    )
    expect(classeEfetiva({ decisao: null, sugestao: null })).toBeNull()
  })
})

describe("o filtro por classe", () => {
  const lista = [
    conta({ usuario: "a", decisao: "interesse" }),
    conta({ usuario: "b", sugestao: "interesse" }),
    conta({ usuario: "c", decisao: "relacao" }),
    conta({ usuario: "d", sugestao: "relacao", decisao: "ignorar" }),
    conta({ usuario: "e" }),
  ]
  const usuarios = (cs: ContaGosto[]) => cs.map((c) => c.usuario)

  it("todas devolve a lista inteira", () => {
    expect(usuarios(filtrarContas(lista, "todas"))).toEqual([
      "a",
      "b",
      "c",
      "d",
      "e",
    ])
  })

  it("interesse e relação valem pela classe efetiva: decisão ou sugestão", () => {
    expect(usuarios(filtrarContas(lista, "interesse"))).toEqual(["a", "b"])
    expect(usuarios(filtrarContas(lista, "relacao"))).toEqual(["c"])
    expect(usuarios(filtrarContas(lista, "ignorar"))).toEqual(["d"])
  })

  it("o filtro refaz a classe pela decisão e pela sugestão, sem confiar no campo classe que veio pronto", () => {
    const divergente = [
      conta({ usuario: "x", decisao: "ignorar", classe: "interesse" }),
      conta({ usuario: "y", sugestao: "relacao", classe: null }),
    ]
    expect(usuarios(filtrarContas(divergente, "ignorar"))).toEqual(["x"])
    expect(usuarios(filtrarContas(divergente, "relacao"))).toEqual(["y"])
    expect(contarPorFiltro(divergente)).toMatchObject({
      interesse: 0,
      relacao: 1,
      ignorar: 1,
      sem_decisao: 0,
    })
  })

  it("sem decisão é a conta que não tem nem decisão nem sugestão", () => {
    expect(usuarios(filtrarContas(lista, "sem_decisao"))).toEqual(["e"])
  })

  it("a busca olha o @ e o nome, sem acento, sem maiúscula e sem o @ do começo", () => {
    const contas = [
      conta({ usuario: "maria.evora", nome: "Maria Évora | Marketing" }),
      conta({ usuario: "joao", nome: "João da Silva" }),
    ]
    expect(usuarios(filtrarContas(contas, "todas", "@MARIA"))).toEqual([
      "maria.evora",
    ])
    expect(usuarios(filtrarContas(contas, "todas", "evora"))).toEqual([
      "maria.evora",
    ])
    expect(usuarios(filtrarContas(contas, "todas", " joao da "))).toEqual([
      "joao",
    ])
    expect(usuarios(filtrarContas(contas, "todas", "ninguem"))).toEqual([])
    expect(usuarios(filtrarContas(contas, "todas", "   "))).toHaveLength(2)
  })

  it("filtro e busca se somam", () => {
    const contas = [
      conta({ usuario: "ana1", decisao: "interesse" }),
      conta({ usuario: "ana2", decisao: "relacao" }),
    ]
    expect(usuarios(filtrarContas(contas, "relacao", "ana"))).toEqual(["ana2"])
  })

  it("normalizar tira acento, caixa, espaços e os @ do começo", () => {
    expect(normalizarBusca("  @@Maria.Évora ")).toBe("maria.evora")
  })
})

describe("a ordem das contas", () => {
  it("o padrão é por seguidores", () => {
    expect(ORDEM_PADRAO).toBe("seguidores")
  })

  it("seguidores: do maior para o menor, e os desconhecidos no fim", () => {
    const lista = [
      conta({ usuario: "pequena", seguidores: 800 }),
      conta({ usuario: "desconhecida", seguidores: null }),
      conta({ usuario: "grande", seguidores: 2_300_000 }),
      conta({ usuario: "media", seguidores: 12_000 }),
    ]
    expect(ordenarContas(lista, "seguidores").map((c) => c.usuario)).toEqual([
      "grande",
      "media",
      "pequena",
      "desconhecida",
    ])
  })

  it("seguidores empatados (ou desconhecidos) se desfazem por pontos e depois pelo @", () => {
    const lista = [
      conta({ usuario: "b", seguidores: 100, pontos: 5 }),
      conta({ usuario: "a", seguidores: 100, pontos: 5 }),
      conta({ usuario: "c", seguidores: 100, pontos: 9 }),
      conta({ usuario: "y", seguidores: null, pontos: 1 }),
      conta({ usuario: "z", seguidores: null, pontos: 3 }),
    ]
    expect(ordenarContas(lista, "seguidores").map((c) => c.usuario)).toEqual([
      "c",
      "a",
      "b",
      "z",
      "y",
    ])
  })

  it("pontos, interações e recentes, sempre do maior para o menor", () => {
    const lista = [
      conta({
        usuario: "a",
        pontos: 3,
        interacoes: 9,
        ultimaInteracao: "2026-09-01T00:00:00Z",
      }),
      conta({
        usuario: "b",
        pontos: 9,
        interacoes: 2,
        ultimaInteracao: "2026-10-05T00:00:00Z",
      }),
      conta({
        usuario: "c",
        pontos: 5,
        interacoes: 5,
        ultimaInteracao: null,
      }),
    ]
    const ordem = (o: Parameters<typeof ordenarContas>[1]) =>
      ordenarContas(lista, o).map((c) => c.usuario)
    expect(ordem("pontos")).toEqual(["b", "c", "a"])
    expect(ordem("interacoes")).toEqual(["a", "c", "b"])
    expect(ordem("recentes")).toEqual(["b", "a", "c"])
  })

  it("não muda a lista que recebeu", () => {
    const lista = [conta({ seguidores: 1 }), conta({ seguidores: 9 })]
    const antes = lista.map((c) => c.id)
    ordenarContas(lista, "seguidores")
    expect(lista.map((c) => c.id)).toEqual(antes)
  })
})

describe("as contagens dos chips", () => {
  it("contam pela classe efetiva, e quem não tem nenhuma cai em sem decisão", () => {
    const lista = [
      conta({ decisao: "interesse" }),
      conta({ sugestao: "interesse" }),
      conta({ decisao: "relacao" }),
      conta({ decisao: "ignorar", sugestao: "relacao" }),
      conta(),
      conta(),
    ]
    expect(contarPorFiltro(lista)).toEqual({
      todas: 6,
      interesse: 2,
      relacao: 1,
      ignorar: 1,
      sem_decisao: 2,
    })
  })

  it("lista vazia, tudo zero", () => {
    expect(contarPorFiltro([])).toEqual({
      todas: 0,
      interesse: 0,
      relacao: 0,
      ignorar: 0,
      sem_decisao: 0,
    })
  })
})

describe("aceitar sugestões", () => {
  const lista = [
    conta({ sugestao: "interesse" }),
    conta({ sugestao: "relacao" }),
    conta({ sugestao: "relacao" }),
    conta({ sugestao: "relacao", decisao: "ignorar" }),
    conta({ decisao: "interesse" }),
    conta(),
  ]

  it("as pendentes são as com sugestão e sem decisão da pessoa", () => {
    expect(comSugestaoPendente(lista)).toHaveLength(3)
  })

  it("aceitar vira decisão só nelas, e o resto da lista continua o mesmo objeto", () => {
    const depois = aplicarSugestoes(lista)
    expect(depois.map((c) => c.decisao)).toEqual([
      "interesse",
      "relacao",
      "relacao",
      "ignorar",
      "interesse",
      null,
    ])
    expect(depois[3]).toBe(lista[3])
    expect(depois[4]).toBe(lista[4])
    expect(depois[5]).toBe(lista[5])
    expect(comSugestaoPendente(depois)).toHaveLength(0)
  })
})

describe("a decisão que entra antes de o servidor responder", () => {
  it("muda só a conta decidida e refaz a classe efetiva", () => {
    const a = conta({ sugestao: "relacao" })
    const b = conta({ sugestao: "interesse" })
    const depois = aplicarDecisao([a, b], a.id, "ignorar")
    expect(depois[0]).toMatchObject({ decisao: "ignorar", classe: "ignorar" })
    expect(depois[1]).toBe(b)
  })

  it("tirar a decisão devolve a conta para a sugestão", () => {
    const a = conta({ sugestao: "relacao", decisao: "ignorar" })
    expect(comDecisao(a, null)).toMatchObject({
      decisao: null,
      classe: "relacao",
    })
    const sem = conta({ decisao: "interesse" })
    expect(comDecisao(sem, null)).toMatchObject({ decisao: null, classe: null })
  })

  it("clicar no botão marcado desmarca, e em outro troca", () => {
    expect(decisaoDoClique(null, "interesse")).toBe("interesse")
    expect(decisaoDoClique("interesse", "interesse")).toBeNull()
    expect(decisaoDoClique("interesse", "relacao")).toBe("relacao")
  })
})

describe("onde a lista é filtrada: no cliente ou no servidor", () => {
  it("até o limite do servidor, a tela carrega tudo e filtra sozinha", () => {
    expect(LIMITE_DE_CONTAS).toBe(1000)
    expect(modoDaLista(454, null)).toBe("cliente")
    expect(modoDaLista(1000, null)).toBe("cliente")
    expect(modoDaLista(454, 454)).toBe("cliente")
    expect(modoDaLista(1000, 1000)).toBe("cliente")
  })

  it("com mais contas do que o limite, o servidor filtra, busca e ordena (o resumo já diz isso antes de a lista chegar)", () => {
    expect(modoDaLista(1001, null)).toBe("servidor")
    expect(modoDaLista(2500, null)).toBe("servidor")
  })

  it("a resposta manda mais que o resumo: se o total passou do que veio, também vai ao servidor", () => {
    expect(modoDaLista(900, 1000)).toBe("cliente")
    expect(modoDaLista(1500, 1000)).toBe("servidor")
    // resumo velho (dizia 800), resposta nova (veio 1000 de 1200)
    expect(modoDaLista(1200, 1000)).toBe("servidor")
  })

  it("a busca no servidor espera 300 ms", () => {
    expect(ATRASO_DA_BUSCA_MS).toBe(300)
  })

  it("o pedido ao servidor leva ordem, classe e limite, e a busca só quando há texto", () => {
    expect(consultaDasContas()).toBe(
      "ordem=seguidores&classe=todas&limite=1000"
    )
    expect(
      consultaDasContas({
        ordem: "recentes",
        classe: "sem_decisao",
        q: "  maria é  ",
      })
    ).toBe("ordem=recentes&classe=sem_decisao&limite=1000&q=maria+%C3%A9")
    expect(consultaDasContas({ q: "   " })).toBe(
      "ordem=seguidores&classe=todas&limite=1000"
    )
  })
})

describe("os números dos chips e do botão Aceitar sugestões", () => {
  const resumo: Pick<
    EstadoGosto["resumo"],
    | "contas"
    | "interesse"
    | "relacao"
    | "ignorar"
    | "semDecisao"
    | "comSugestao"
  > = {
    contas: 2500,
    interesse: 700,
    relacao: 500,
    ignorar: 100,
    semDecisao: 1200,
    comSugestao: 640,
  }

  it("na lista toda carregada saem da própria lista, certos na hora", () => {
    const lista = [
      conta({ decisao: "interesse" }),
      conta({ sugestao: "relacao" }),
      conta({ sugestao: "interesse" }),
      conta(),
    ]
    expect(numerosDaLista("cliente", lista, resumo)).toEqual({
      chips: { todas: 4, interesse: 2, relacao: 1, ignorar: 0, sem_decisao: 1 },
      aceitaveis: 2,
    })
  })

  it("na lista grande, a lista carregada não é o todo: vêm do resumo do estado", () => {
    const carregadas = [conta({ decisao: "interesse" })]
    expect(numerosDaLista("servidor", carregadas, resumo)).toEqual({
      chips: {
        todas: 2500,
        interesse: 700,
        relacao: 500,
        ignorar: 100,
        sem_decisao: 1200,
      },
      aceitaveis: 640,
    })
  })
})

describe("o foco quando a conta decidida some da lista", () => {
  const antes = ["a", "b", "c", "d"]

  it("vai para a próxima linha que continua na lista", () => {
    expect(idDoProximoFoco(antes, ["a", "c", "d"], "b")).toBe("c")
  })

  it("pula as seguintes que também saíram", () => {
    expect(idDoProximoFoco(antes, ["a", "d"], "b")).toBe("d")
  })

  it("era a última: vai para a anterior", () => {
    expect(idDoProximoFoco(antes, ["a", "b", "c"], "d")).toBe("c")
  })

  it("sobrou só uma anterior distante", () => {
    expect(idDoProximoFoco(antes, ["a"], "d")).toBe("a")
  })

  it("a conta continua à vista, ou não estava na lista, ou não sobrou nenhuma: não há para onde levar o foco", () => {
    expect(idDoProximoFoco(antes, antes, "b")).toBeNull()
    expect(idDoProximoFoco(antes, ["a"], "z")).toBeNull()
    expect(idDoProximoFoco(["a"], [], "a")).toBeNull()
  })
})

describe("a conta do painel aberto", () => {
  it("usa a versão da lista de agora, com a decisão que a pessoa acabou de dar", () => {
    const aberta = conta({ id: "x", decisao: null })
    const naLista = comDecisao(aberta, "interesse")
    expect(contaDoPainel([[conta(), naLista]], aberta)).toBe(naLista)
  })

  it("a primeira lista que tem a conta vence, e uma lista ausente é pulada", () => {
    const aberta = conta({ id: "x" })
    const daPrimeira = comDecisao(aberta, "relacao")
    const daSegunda = comDecisao(aberta, "ignorar")
    expect(contaDoPainel([undefined, [daPrimeira], [daSegunda]], aberta)).toBe(daPrimeira)
  })

  it("quando nenhuma lista a traz mais (o filtro a tirou), vale a última versão vista", () => {
    const aberta = conta({ id: "x" })
    expect(contaDoPainel([[conta(), conta()], undefined], aberta)).toBe(aberta)
    expect(contaDoPainel([], aberta)).toBe(aberta)
  })
})
