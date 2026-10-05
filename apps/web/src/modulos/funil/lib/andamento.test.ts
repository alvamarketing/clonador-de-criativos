import { describe, expect, it } from "vitest"
import {
  INTERVALO_DO_ANDAMENTO_MS,
  funilEmAndamento,
  andamentoDoEstado,
  emAndamento,
  estadoFinal,
  podeCancelar,
  podeContinuar,
  resumoDasEtapas,
} from "./andamento"
import type { EstadoDaEtapa, EstadoDoFunil, EtapaDoFunil } from "./types"

const TODOS: EstadoDoFunil[] = [
  "criado",
  "buscando",
  "varrendo",
  "lendo",
  "anuncios",
  "sintetizando",
  "pronto",
  "falhou",
  "cancelado",
]
const ANDANDO: EstadoDoFunil[] = [
  "criado",
  "buscando",
  "varrendo",
  "lendo",
  "anuncios",
  "sintetizando",
]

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

  it("enquanto anda, a tela olha de novo a cada 4 segundos", () => {
    expect(INTERVALO_DO_ANDAMENTO_MS).toBe(4000)
  })
})

describe("o que a pessoa pode fazer", () => {
  it("cancela só o que anda: o servidor recusa cancelar o que falhou, está pronto ou já foi cancelado", () => {
    expect(TODOS.filter(podeCancelar)).toEqual(ANDANDO)
  })

  it("continua o que falhou e o que anda mas pode ter travado (o servidor decide); não o que está pronto nem o cancelado", () => {
    expect(TODOS.filter(podeContinuar)).toEqual([...ANDANDO, "falhou"])
  })
})

describe("o andamento resumido pelo estado", () => {
  it("começa em zero, só cresce a cada estado que anda e termina em 100 no pronto", () => {
    const valores = ANDANDO.map(andamentoDoEstado)
    expect(valores[0]).toBe(0)
    expect(valores).toEqual([...valores].sort((a, b) => a - b))
    expect(new Set(valores).size).toBe(valores.length)
    expect(Math.max(...valores)).toBeLessThan(100)
    expect(andamentoDoEstado("pronto")).toBe(100)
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
