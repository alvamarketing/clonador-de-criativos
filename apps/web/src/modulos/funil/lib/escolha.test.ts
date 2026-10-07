import { describe, expect, it } from "vitest"
import {
  alternarMarca,
  cliqueAlternaCartao,
  consultaDaFase2,
  continuarLigado,
  idsParaConfirmar,
  limiteDaEscolha,
  marcacaoValida,
  marcadosIniciais,
  quantosMarcados,
  SELETOR_SEM_MARCAR,
  situacaoDaEscolha,
  situacaoDaFase2,
  type EntradaDaFase2,
} from "./escolha"

const candidato = (id: string, posicao: number, escolhido = false) => ({
  id,
  posicao,
  escolhido,
})

const CINCO = [
  candidato("a", 1, true),
  candidato("b", 2, true),
  candidato("c", 3, true),
  candidato("d", 4, false),
  candidato("e", 5, false),
]

describe("o limite da escolha", () => {
  it("é o número de concorrentes que a pessoa pediu", () => {
    expect(limiteDaEscolha({ concorrentes: 3 })).toBe(3)
    expect(limiteDaEscolha({ concorrentes: 20 })).toBe(20)
  })

  it("funil sem o número vale o padrão, 5", () => {
    expect(limiteDaEscolha({})).toBe(5)
  })
})

describe("o que já vem marcado", () => {
  it("são os que o servidor marcou, os primeiros do ranking", () => {
    expect([...marcadosIniciais(CINCO)]).toEqual(["a", "b", "c"])
  })

  it("sem nenhum marcado pelo servidor, começa vazio", () => {
    expect(marcadosIniciais([candidato("a", 1), candidato("b", 2)]).size).toBe(
      0
    )
    expect(marcadosIniciais([]).size).toBe(0)
  })
})

describe("marcar e desmarcar", () => {
  it("marca quem estava desmarcado e desmarca quem estava marcado", () => {
    const base = marcadosIniciais(CINCO)
    expect(alternarMarca(base, "d").has("d")).toBe(true)
    expect(alternarMarca(base, "a").has("a")).toBe(false)
  })

  it("devolve um conjunto novo: o anterior não muda", () => {
    const base = marcadosIniciais(CINCO)
    const depois = alternarMarca(base, "e")
    expect(base.has("e")).toBe(false)
    expect(depois).not.toBe(base)
    expect(depois.size).toBe(4)
  })

  it("marcar e desmarcar de novo volta ao que era", () => {
    const base = marcadosIniciais(CINCO)
    expect([...alternarMarca(alternarMarca(base, "d"), "d")]).toEqual([...base])
  })
})

describe("o botão Continuar", () => {
  it("fica ligado de 1 até o limite, inclusive no limite", () => {
    expect(situacaoDaEscolha(1, 5)).toEqual({
      marcados: 1,
      limite: 5,
      pode: true,
      motivo: null,
    })
    expect(situacaoDaEscolha(5, 5).pode).toBe(true)
    expect(situacaoDaEscolha(3, 5).motivo).toBeNull()
  })

  it("fica desligado com nenhum marcado", () => {
    expect(situacaoDaEscolha(0, 5)).toEqual({
      marcados: 0,
      limite: 5,
      pode: false,
      motivo: "nenhum",
    })
  })

  it("fica desligado acima do limite, com o motivo", () => {
    expect(situacaoDaEscolha(6, 5)).toEqual({
      marcados: 6,
      limite: 5,
      pode: false,
      motivo: "acima",
    })
    expect(situacaoDaEscolha(21, 20).pode).toBe(false)
  })

  it("o limite vale para cada tamanho de funil: 3, 5, 8 e 20", () => {
    for (const limite of [3, 5, 8, 20]) {
      expect(situacaoDaEscolha(limite, limite).pode).toBe(true)
      expect(situacaoDaEscolha(limite + 1, limite).pode).toBe(false)
    }
  })

  it("número negativo (não deveria haver) conta como nenhum", () => {
    expect(situacaoDaEscolha(-1, 5).motivo).toBe("nenhum")
  })
})

describe("o que vai ao servidor", () => {
  it("são os ids marcados, na ordem do ranking, não na ordem dos cliques", () => {
    const marcados = new Set(["e", "a", "c"])
    expect(idsParaConfirmar(CINCO, marcados)).toEqual(["a", "c", "e"])
  })

  it("lista fora de ordem também sai pela posição no ranking", () => {
    const embaralhada = [CINCO[3]!, CINCO[0]!, CINCO[2]!, CINCO[1]!]
    expect(
      idsParaConfirmar(embaralhada, new Set(["a", "b", "c", "d"]))
    ).toEqual(["a", "b", "c", "d"])
  })

  it("marca de quem não é candidato da lista não vai (o servidor responderia 400)", () => {
    expect(idsParaConfirmar(CINCO, new Set(["a", "zzz"]))).toEqual(["a"])
  })

  it("não muda a lista que recebeu", () => {
    const lista = [CINCO[2]!, CINCO[0]!]
    idsParaConfirmar(lista, new Set(["a", "c"]))
    expect(lista.map((c) => c.id)).toEqual(["c", "a"])
  })

  it("o número do botão conta só os marcados que ainda são candidatos", () => {
    expect(quantosMarcados(CINCO, new Set(["a", "b", "zzz"]))).toBe(2)
    expect(quantosMarcados(CINCO, marcadosIniciais(CINCO))).toBe(3)
    expect(quantosMarcados([], new Set(["a"]))).toBe(0)
  })
})

describe("a consulta do custo da Fase 2", () => {
  it("leva os ids dos marcados, separados por vírgula, na ordem em que vieram (a do ranking)", () => {
    expect(consultaDaFase2(["a", "c", "e"])).toBe("candidatos=a,c,e")
    expect(consultaDaFase2(["x"])).toBe("candidatos=x")
  })

  it("id com caractere especial é escapado, e a vírgula que separa não", () => {
    expect(consultaDaFase2(["a b", "c&d"])).toBe("candidatos=a%20b,c%26d")
  })

  it("a marcação só vai ao servidor quando vale: ao menos um e no máximo o limite", () => {
    expect(marcacaoValida(0, 5)).toBe(false)
    expect(marcacaoValida(1, 5)).toBe(true)
    expect(marcacaoValida(5, 5)).toBe(true)
    expect(marcacaoValida(6, 5)).toBe(false)
  })
})

describe("em que pé está o custo da Fase 2", () => {
  const base = (extra: Partial<EntradaDaFase2> = {}): EntradaDaFase2 => ({
    marcacaoValida: true,
    chaveAtual: "a,b",
    chaveConsultada: "a,b",
    consulta: { temDados: true, ehAntiga: false, erro: false },
    ...extra,
  })

  it("com os marcados de agora e o custo deles na mão, está pronta", () => {
    expect(situacaoDaFase2(base())).toBe("pronta")
  })

  it("marcação que não vale (ninguém marcado, ou marcados demais) fica ociosa: não há o que calcular", () => {
    expect(situacaoDaFase2(base({ marcacaoValida: false }))).toBe("ociosa")
  })

  it("logo depois do clique, enquanto a consulta espera o último clique, está calculando", () => {
    expect(
      situacaoDaFase2(base({ chaveAtual: "a,b,c", chaveConsultada: "a,b" }))
    ).toBe("calculando")
  })

  it("com o custo ainda de uma marcação anterior (esmaecido), está calculando", () => {
    expect(
      situacaoDaFase2(
        base({ consulta: { temDados: true, ehAntiga: true, erro: false } })
      )
    ).toBe("calculando")
  })

  it("a primeira consulta, sem nenhum dado ainda, está calculando", () => {
    expect(
      situacaoDaFase2(
        base({ consulta: { temDados: false, ehAntiga: false, erro: false } })
      )
    ).toBe("calculando")
  })

  it("erro na consulta dos marcados de agora é erro", () => {
    expect(
      situacaoDaFase2(
        base({ consulta: { temDados: false, ehAntiga: false, erro: true } })
      )
    ).toBe("erro")
  })

  it("erro de uma marcação anterior não vale para a de agora: a pessoa mexeu, e a consulta nova ainda vai sair", () => {
    expect(
      situacaoDaFase2(
        base({
          chaveAtual: "a",
          chaveConsultada: "a,b",
          consulta: { temDados: false, ehAntiga: false, erro: true },
        })
      )
    ).toBe("calculando")
  })

  it("o erro some da conta quando a marcação deixa de valer", () => {
    expect(
      situacaoDaFase2(
        base({
          marcacaoValida: false,
          consulta: { temDados: false, ehAntiga: false, erro: true },
        })
      )
    ).toBe("ociosa")
  })
})

describe("o botão Continuar só liga com o custo da Fase 2 à vista", () => {
  const valida = situacaoDaEscolha(3, 5)

  it("liga com a marcação válida e o custo pronto", () => {
    expect(continuarLigado(valida, "pronta")).toBe(true)
  })

  it("fica desligado enquanto o custo é calculado, e quando o cálculo deu erro", () => {
    expect(continuarLigado(valida, "calculando")).toBe(false)
    expect(continuarLigado(valida, "erro")).toBe(false)
    expect(continuarLigado(valida, "ociosa")).toBe(false)
  })

  it("fica desligado com a marcação inválida, mesmo com um custo pronto de antes", () => {
    expect(continuarLigado(situacaoDaEscolha(0, 5), "pronta")).toBe(false)
    expect(continuarLigado(situacaoDaEscolha(6, 5), "pronta")).toBe(false)
  })
})

describe("o clique no cartão do candidato", () => {
  const livre = {
    sobreInterativo: false,
    haTextoSelecionado: false,
    desabilitado: false,
  }

  it("marca ou desmarca quando cai fora do que já tem ação própria", () => {
    expect(cliqueAlternaCartao(livre)).toBe(true)
  })

  it("não alterna quando o clique é no nome (link), na caixa ou num botão: cada um faz o que faz", () => {
    expect(cliqueAlternaCartao({ ...livre, sobreInterativo: true })).toBe(false)
  })

  it("não alterna enquanto o servidor responde", () => {
    expect(cliqueAlternaCartao({ ...livre, desabilitado: true })).toBe(false)
  })

  it("não alterna para quem estava selecionando texto do cartão", () => {
    expect(cliqueAlternaCartao({ ...livre, haTextoSelecionado: true })).toBe(
      false
    )
  })
})

describe("a escolha das ofertas no modo Pessoa", () => {
  it("o limite é o número de ofertas pedido: 3, 5, 8 ou 20", () => {
    for (const n of [3, 5, 8, 20])
      expect(limiteDaEscolha({ modo: "pessoa", concorrentes: n })).toBe(n)
  })

  it("já vêm marcadas as primeiras do ranking, as que o servidor marcou", () => {
    const ofertas = Array.from({ length: 8 }, (_, i) =>
      candidato(`o${i + 1}`, i + 1, i < 5)
    )
    expect([...marcadosIniciais(ofertas)]).toEqual([
      "o1",
      "o2",
      "o3",
      "o4",
      "o5",
    ])
  })

  it("marcar mais que o limite desliga o Continuar, e o custo da Fase 2 só é pedido com a marcação válida", () => {
    const limite = limiteDaEscolha({ modo: "pessoa", concorrentes: 3 })
    expect(situacaoDaEscolha(3, limite).pode).toBe(true)
    expect(situacaoDaEscolha(4, limite)).toMatchObject({
      pode: false,
      motivo: "acima",
    })
    expect(marcacaoValida(4, limite)).toBe(false)
    expect(marcacaoValida(0, limite)).toBe(false)
    expect(marcacaoValida(3, limite)).toBe(true)
  })

  it("o botão Continuar só liga com o custo da Fase 2 dos marcados de agora à vista", () => {
    const valida = situacaoDaEscolha(3, 5)
    expect(continuarLigado(valida, "pronta")).toBe(true)
    for (const fase2 of ["calculando", "erro", "ociosa"] as const)
      expect(continuarLigado(valida, fase2)).toBe(false)
  })

  it("o custo da Fase 2 é pedido pela rota existente: os ids dos marcados, na ordem do ranking", () => {
    const ofertas = [candidato("a", 1), candidato("b", 2), candidato("c", 3)]
    const marcados = new Set(["c", "a"])
    expect(consultaDaFase2(idsParaConfirmar(ofertas, marcados))).toBe(
      "candidatos=a,c"
    )
  })

  it("o clique no cartão alterna, menos sobre link, botão, caixa, rótulo e a amostra de anúncios", () => {
    const base = {
      sobreInterativo: false,
      haTextoSelecionado: false,
      desabilitado: false,
    }
    expect(cliqueAlternaCartao(base)).toBe(true)
    expect(cliqueAlternaCartao({ ...base, sobreInterativo: true })).toBe(false)
    expect(SELETOR_SEM_MARCAR.split(",").map((x) => x.trim())).toEqual(
      expect.arrayContaining([
        "a",
        "button",
        "input",
        "label",
        "summary",
        "[data-sem-marcar]",
      ])
    )
  })
})
