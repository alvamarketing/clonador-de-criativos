import { describe, expect, it } from "vitest"
import {
  INTERVALO_DO_ANDAMENTO_MS,
  aguardandoEscolha,
  andaSozinho,
  andamentoDoEstado,
  contadorDoAndamento,
  emAndamento,
  estadoFinal,
  estadoVisivelDaEtapa,
  falhouSemAnuncios,
  funilEmAndamento,
  modoDoFunil,
  podeCancelar,
  podeContinuar,
  podeContinuarFunil,
  resumoDasEtapas,
} from "./andamento"
import type { EstadoDaEtapa, EstadoDoFunil, EtapaDoFunil } from "./types"

/** Os estados do modo Google, na ordem em que o funil passa por eles. */
const ANDANDO_GOOGLE: EstadoDoFunil[] = [
  "criado",
  "buscando",
  "varrendo",
  "lendo",
  "anuncios",
  "sintetizando",
]
/** Os estados do modo Anúncios, na ordem em que o funil passa por eles. */
const ANDANDO_ANUNCIOS: EstadoDoFunil[] = [
  "criado",
  "colhendo",
  "escolhendo",
  "aguardando",
  "varrendo",
  "lendo",
  "cruzando",
  "sintetizando",
]
const FINAIS: EstadoDoFunil[] = ["pronto", "falhou", "cancelado"]
const ANDANDO: EstadoDoFunil[] = [
  "criado",
  "colhendo",
  "escolhendo",
  "aguardando",
  "buscando",
  "varrendo",
  "lendo",
  "anuncios",
  "cruzando",
  "sintetizando",
]
const TODOS: EstadoDoFunil[] = [...ANDANDO, ...FINAIS]

const etapa = (id: string, estado: EstadoDaEtapa): EtapaDoFunil => ({
  id,
  rotulo: id,
  estado,
  detalhe: "",
})

describe("quando o funil terminou", () => {
  it("pronto, falhou e cancelado são finais, e a tela para de olhar o servidor", () => {
    expect(TODOS.filter(estadoFinal)).toEqual(["pronto", "falhou", "cancelado"])
    expect(TODOS.filter(emAndamento)).toEqual(ANDANDO)
  })

  it("o funil que espera a escolha conta como em andamento (segura o um funil por projeto), mas nada anda sozinho", () => {
    expect(emAndamento("aguardando")).toBe(true)
    expect(aguardandoEscolha("aguardando")).toBe(true)
    expect(TODOS.filter(aguardandoEscolha)).toEqual(["aguardando"])
    expect(andaSozinho("aguardando")).toBe(false)
    expect(TODOS.filter(andaSozinho)).toEqual(
      ANDANDO.filter((e) => e !== "aguardando")
    )
  })

  it("enquanto anda, a tela olha de novo a cada 4 segundos", () => {
    expect(INTERVALO_DO_ANDAMENTO_MS).toBe(4000)
  })
})

describe("o que a pessoa pode fazer", () => {
  it("cancela só o que anda: o servidor recusa cancelar o que falhou, está pronto ou já foi cancelado", () => {
    expect(TODOS.filter(podeCancelar)).toEqual(ANDANDO)
  })

  it("continua o que falhou e o que anda mas pode ter travado (o servidor decide); não o que está pronto nem o cancelado", () => {
    expect(TODOS.filter(podeContinuar)).toEqual([
      ...ANDANDO.filter((e) => e !== "aguardando"),
      "falhou",
    ])
  })

  it("na pausa da escolha o Continuar genérico não existe: o servidor responde 409, e quem continua é o botão da escolha", () => {
    expect(podeContinuar("aguardando")).toBe(false)
    expect(podeCancelar("aguardando")).toBe(true)
  })
})

describe("o andamento resumido pelo estado", () => {
  it("começa em zero, só cresce a cada estado que anda e termina em 100 no pronto, nos dois modos", () => {
    const porModo = [
      { estados: ANDANDO_GOOGLE, modo: "google" as const },
      { estados: ANDANDO_ANUNCIOS, modo: "anuncios" as const },
    ]
    for (const { estados, modo } of porModo) {
      const valores = estados.map((e) => andamentoDoEstado(e, modo))
      expect(valores[0]).toBe(0)
      expect(valores).toEqual([...valores].sort((a, b) => a - b))
      expect(new Set(valores).size).toBe(valores.length)
      expect(Math.max(...valores)).toBeLessThan(100)
      expect(andamentoDoEstado("pronto", modo)).toBe(100)
    }
  })

  it("sem dizer o modo, vale o Google", () => {
    expect(andamentoDoEstado("anuncios")).toBe(
      andamentoDoEstado("anuncios", "google")
    )
  })

  it("o mesmo estado pesa diferente em cada modo: a leitura vem depois da pausa no modo Anúncios", () => {
    expect(andamentoDoEstado("lendo", "anuncios")).toBeGreaterThan(
      andamentoDoEstado("lendo", "google")
    )
  })

  it("estado de um modo que o outro não tem fica em zero", () => {
    expect(andamentoDoEstado("aguardando", "google")).toBe(0)
    expect(andamentoDoEstado("buscando", "anuncios")).toBe(0)
  })

  it("falhou e cancelado não têm andamento a mostrar", () => {
    expect(andamentoDoEstado("falhou")).toBe(0)
    expect(andamentoDoEstado("cancelado")).toBe(0)
  })
})

describe("o resumo das etapas", () => {
  it("conta como feitas as prontas e as puladas, e acha a que anda agora", () => {
    const r = resumoDasEtapas([
      etapa("busca", "pronta"),
      etapa("varredura", "pronta"),
      etapa("leitura", "andando"),
      etapa("anuncios", "pendente"),
      etapa("sintese", "pulada"),
    ])
    expect(r.feitas).toBe(3)
    expect(r.total).toBe(5)
    expect(r.atual?.id).toBe("leitura")
  })

  it("sem etapa andando, a que falhou é a atual", () => {
    expect(
      resumoDasEtapas([
        etapa("busca", "pronta"),
        etapa("varredura", "falhou"),
        etapa("leitura", "pendente"),
      ]).atual?.id
    ).toBe("varredura")
  })

  it("funil pronto não tem etapa atual, e funil sem etapas ainda não tem nada", () => {
    expect(
      resumoDasEtapas([etapa("busca", "pronta"), etapa("sintese", "pulada")])
    ).toMatchObject({ feitas: 2, total: 2, atual: null })
    expect(resumoDasEtapas([])).toEqual({ feitas: 0, total: 0, atual: null })
  })
})

describe("o funil que ainda anda no histórico", () => {
  const funil = (id: string, estado: EstadoDoFunil) => ({ id, estado })

  it("acha o primeiro que anda, em qualquer etapa", () => {
    for (const estado of ANDANDO) {
      expect(
        funilEmAndamento([funil("a", "pronto"), funil("b", estado)])?.id
      ).toBe("b")
    }
  })

  it("lista só com funis terminados, vazia ou ainda não carregada não tem nenhum", () => {
    expect(
      funilEmAndamento([
        funil("a", "pronto"),
        funil("b", "falhou"),
        funil("c", "cancelado"),
      ])
    ).toBeNull()
    expect(funilEmAndamento([])).toBeNull()
    expect(funilEmAndamento(undefined)).toBeNull()
  })

  it("com mais de um andando, vale o primeiro da lista (o mais novo)", () => {
    expect(
      funilEmAndamento([funil("novo", "lendo"), funil("velho", "buscando")])?.id
    ).toBe("novo")
  })
})

describe("o modo do funil", () => {
  it("funil antigo, sem o campo, vale Google", () => {
    expect(modoDoFunil({})).toBe("google")
    expect(modoDoFunil(null)).toBe("google")
    expect(modoDoFunil(undefined)).toBe("google")
    expect(modoDoFunil({ modo: "anuncios" })).toBe("anuncios")
    expect(modoDoFunil({ modo: "google" })).toBe("google")
  })
})

describe("o que o alto da faixa de andamento diz", () => {
  it("na pausa da escolha pede a escolha, em vez de uma conta de etapas que pareceria parada", () => {
    expect(contadorDoAndamento("aguardando", { feitas: 2, total: 8 })).toEqual({
      tipo: "escolher",
    })
    expect(contadorDoAndamento("aguardando", { feitas: 0, total: 8 })).toEqual({
      tipo: "escolher",
    })
  })

  it("sem nenhuma etapa feita não mostra 0 de N: a etapa que anda já diz onde o funil está", () => {
    expect(contadorDoAndamento("colhendo", { feitas: 0, total: 8 })).toBeNull()
    expect(contadorDoAndamento("criado", { feitas: 0, total: 6 })).toBeNull()
    expect(contadorDoAndamento("criado", { feitas: 0, total: 0 })).toBeNull()
  })

  it("com etapas feitas, mostra quantas de quantas", () => {
    expect(contadorDoAndamento("varrendo", { feitas: 3, total: 8 })).toEqual({
      tipo: "feitas",
      feitas: 3,
      total: 8,
    })
    expect(contadorDoAndamento("pronto", { feitas: 8, total: 8 })).toEqual({
      tipo: "feitas",
      feitas: 8,
      total: 8,
    })
  })
})

describe("a etapa que o servidor marca como andando na pausa", () => {
  it("na pausa da escolha, a etapa andando vira espera: sem relógio girando", () => {
    expect(
      estadoVisivelDaEtapa(
        { id: "aguardando", estado: "andando" },
        "aguardando"
      )
    ).toBe("espera")
    expect(
      estadoVisivelDaEtapa({ id: "qualquer", estado: "andando" }, "aguardando")
    ).toBe("espera")
  })

  it("a etapa aguardando ainda na fila também vale como espera", () => {
    expect(
      estadoVisivelDaEtapa(
        { id: "aguardando", estado: "pendente" },
        "aguardando"
      )
    ).toBe("espera")
  })

  it("as outras etapas da pausa seguem como estão", () => {
    expect(
      estadoVisivelDaEtapa({ id: "colhendo", estado: "pronta" }, "aguardando")
    ).toBe("pronta")
    expect(
      estadoVisivelDaEtapa({ id: "varrendo", estado: "pendente" }, "aguardando")
    ).toBe("pendente")
    expect(
      estadoVisivelDaEtapa({ id: "cruzando", estado: "pulada" }, "aguardando")
    ).toBe("pulada")
  })

  it("fora da pausa nada muda: andando continua andando", () => {
    expect(
      estadoVisivelDaEtapa({ id: "varrendo", estado: "andando" }, "varrendo")
    ).toBe("andando")
    expect(
      estadoVisivelDaEtapa({ id: "aguardando", estado: "pendente" }, "varrendo")
    ).toBe("pendente")
  })
})

describe("o funil que falhou sem anúncios", () => {
  it("falhou na busca dos anúncios (colhendo): a pessoa só pode tentar outras palavras", () => {
    expect(falhouSemAnuncios({ estado: "falhou", etapa: "colhendo" })).toBe(
      true
    )
  })

  it("falha em outra etapa não é falta de anúncio: Continuar segue valendo", () => {
    for (const etapa of ["varrendo", "lendo", "cruzando", "sintetizando", null])
      expect(
        falhouSemAnuncios({ estado: "falhou", etapa }),
        String(etapa)
      ).toBe(false)
  })

  it("só o funil que falhou conta: em colhendo andando, ou cancelado, não", () => {
    for (const estado of [
      "colhendo",
      "cancelado",
      "pronto",
      "aguardando",
    ] as const)
      expect(falhouSemAnuncios({ estado, etapa: "colhendo" }), estado).toBe(
        false
      )
  })

  it("o Continuar some do que falhou sem anúncios, e fica para o resto do que já valia", () => {
    expect(podeContinuarFunil({ estado: "falhou", etapa: "colhendo" })).toBe(
      false
    )
    expect(podeContinuarFunil({ estado: "falhou", etapa: "varrendo" })).toBe(
      true
    )
    expect(podeContinuarFunil({ estado: "falhou", etapa: null })).toBe(true)
    expect(podeContinuarFunil({ estado: "lendo", etapa: "lendo" })).toBe(true)
    expect(podeContinuarFunil({ estado: "aguardando", etapa: null })).toBe(
      false
    )
    expect(podeContinuarFunil({ estado: "pronto", etapa: null })).toBe(false)
    expect(podeContinuarFunil({ estado: "cancelado", etapa: null })).toBe(false)
  })

  it("o Continuar de antes não muda para os estados que não são esse caso", () => {
    for (const estado of ["criado", "colhendo", "varrendo", "falhou"] as const)
      expect(podeContinuarFunil({ estado, etapa: "varrendo" }), estado).toBe(
        podeContinuar(estado)
      )
  })
})

describe("o modo Pessoa", () => {
  it("passa pelos mesmos estados do modo Anúncios, com a pausa da escolha no meio", () => {
    const valores = ANDANDO_ANUNCIOS.map((e) => andamentoDoEstado(e, "pessoa"))
    expect(valores).toEqual(
      ANDANDO_ANUNCIOS.map((e) => andamentoDoEstado(e, "anuncios"))
    )
    expect(valores[0]).toBe(0)
    expect(valores).toEqual([...valores].sort((a, b) => a - b))
    expect(new Set(valores).size).toBe(valores.length)
    expect(andamentoDoEstado("pronto", "pessoa")).toBe(100)
    expect(andamentoDoEstado("buscando", "pessoa")).toBe(0)
  })

  it("a pausa segura o um funil por projeto e nada anda sozinho, como no modo Anúncios", () => {
    expect(emAndamento("aguardando")).toBe(true)
    expect(andaSozinho("aguardando")).toBe(false)
    expect(aguardandoEscolha("aguardando")).toBe(true)
    expect(contadorDoAndamento("aguardando", { feitas: 2, total: 6 })).toEqual({
      tipo: "escolher",
    })
  })

  it("falhou sem anúncio ativo na página (colhendo): esconde o Continuar e pede outra página; falha em outra etapa continua valendo", () => {
    expect(falhouSemAnuncios({ estado: "falhou", etapa: "colhendo" })).toBe(
      true
    )
    expect(podeContinuarFunil({ estado: "falhou", etapa: "colhendo" })).toBe(
      false
    )
    expect(podeContinuarFunil({ estado: "falhou", etapa: "cruzando" })).toBe(
      true
    )
  })
})

describe("o modo do funil nas três portas", () => {
  it("funil sem modo vale Google; os outros dois ficam como foram guardados", () => {
    expect(modoDoFunil({})).toBe("google")
    expect(modoDoFunil({ modo: "pessoa" })).toBe("pessoa")
    expect(modoDoFunil({ modo: "anuncios" })).toBe("anuncios")
  })
})
