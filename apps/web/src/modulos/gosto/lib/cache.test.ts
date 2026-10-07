import { describe, expect, it } from "vitest"
import {
  comDecisaoNaResposta,
  comSugestoesNaResposta,
  limparAoApagar,
} from "./cache"
import type { ContaGosto, RespostaDasContas } from "./types"

let n = 0
function conta(extra: Partial<ContaGosto> = {}): ContaGosto {
  n += 1
  const c: ContaGosto = {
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
    ultimaInteracao: null,
    classificados: 0,
    pessoalPct: null,
    sugestao: null,
    motivos: [],
    decisao: null,
    classe: null,
    acompanhadoId: null,
    etiquetaId: null,
    ...extra,
  }
  return { ...c, classe: c.decisao ?? c.sugestao }
}

const resposta = (contas: ContaGosto[], total = contas.length) => ({
  contas,
  total,
})

describe("a decisão que entra antes de o servidor responder, e a volta", () => {
  it("entra só na conta decidida e mantém o total da resposta", () => {
    const a = conta({ sugestao: "relacao" })
    const b = conta()
    const r = resposta([a, b], 1500)
    const depois = comDecisaoNaResposta(r, a.id, "ignorar")!
    expect(depois.total).toBe(1500)
    expect(depois.contas[0]).toMatchObject({
      decisao: "ignorar",
      classe: "ignorar",
    })
    expect(depois.contas[1]).toBe(b)
    // A resposta de antes não é mexida: o cache troca de objeto, não muda o velho.
    expect(r.contas[0]!.decisao).toBeNull()
  })

  it("a volta devolve a decisão que a conta tinha, e o resto da lista fica como está", () => {
    const a = conta({ decisao: "interesse" })
    const b = conta({ decisao: "relacao" })
    const decidida = comDecisaoNaResposta(resposta([a, b]), a.id, "ignorar")!
    // Outra decisão entra no meio tempo.
    const comOutra = comDecisaoNaResposta(decidida, b.id, "ignorar")!
    // O servidor recusa a primeira: só ela volta.
    const volta = comDecisaoNaResposta(comOutra, a.id, "interesse")!
    expect(volta.contas.map((c) => c.decisao)).toEqual(["interesse", "ignorar"])
  })

  it("tirar a decisão (volta a null) devolve a conta à sugestão", () => {
    const a = conta({ sugestao: "relacao", decisao: "ignorar" })
    const volta = comDecisaoNaResposta(resposta([a]), a.id, null)!
    expect(volta.contas[0]).toMatchObject({ decisao: null, classe: "relacao" })
  })

  it("sem resposta em cache, continua sem resposta (a lista ainda nem chegou)", () => {
    expect(comDecisaoNaResposta(undefined, "c1", "ignorar")).toBeUndefined()
    expect(comSugestoesNaResposta(undefined)).toBeUndefined()
  })

  it("aceitar as sugestões vale só para quem não tem decisão", () => {
    const a = conta({ sugestao: "interesse" })
    const b = conta({ sugestao: "relacao", decisao: "ignorar" })
    const c = conta()
    const r: RespostaDasContas = resposta([a, b, c])
    const depois = comSugestoesNaResposta(r)!
    expect(depois.contas.map((x) => x.decisao)).toEqual([
      "interesse",
      "ignorar",
      null,
    ])
    expect(depois.contas[1]).toBe(b)
    expect(depois.contas[2]).toBe(c)
  })
})

describe("apagar os dados", () => {
  it("primeiro o estado novo chega, e só depois o que estava em cache sai, na ordem das chaves", async () => {
    const eventos: string[] = []
    let liberarEstado: () => void = () => undefined
    const estadoChegou = new Promise<void>((ok) => {
      liberarEstado = ok
    })
    const limpou = limparAoApagar(
      {
        atualizarEstado: async () => {
          eventos.push("estado pedido")
          await estadoChegou
          eventos.push("estado chegou")
        },
        remover: (chave) => eventos.push(`remove ${chave.join("/")}`),
      },
      [
        ["gosto", "p1", "contas"],
        ["gosto", "p1", "analise"],
        ["gosto", "p1", "estimativa"],
      ]
    )
    await Promise.resolve()
    // Nada foi removido enquanto o estado não chegou.
    expect(eventos).toEqual(["estado pedido"])
    liberarEstado()
    await limpou
    expect(eventos).toEqual([
      "estado pedido",
      "estado chegou",
      "remove gosto/p1/contas",
      "remove gosto/p1/analise",
      "remove gosto/p1/estimativa",
    ])
  })

  it("se o estado não chega (erro), nada é removido e o erro sobe", async () => {
    const removidas: string[] = []
    await expect(
      limparAoApagar(
        {
          atualizarEstado: () => Promise.reject(new Error("fora do ar")),
          remover: (chave) => removidas.push(chave.join("/")),
        },
        [["gosto", "contas"]]
      )
    ).rejects.toThrow("fora do ar")
    expect(removidas).toEqual([])
  })
})
