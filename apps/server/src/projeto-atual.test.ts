import { describe, expect, it } from "vitest"
import { projetoAtual, rodarNoProjeto, SemProjetoNoContexto, temProjetoAtual } from "./projeto-atual"

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms))

describe("projeto atual (contexto)", () => {
  it("fora de um projeto dá erro em vez de adivinhar um", () => {
    expect(temProjetoAtual()).toBe(false)
    expect(() => projetoAtual()).toThrow(SemProjetoNoContexto)
  })

  it("dentro do projeto, vale também depois de await e dentro de funções chamadas", async () => {
    const lerDepois = async () => {
      await esperar(5)
      return projetoAtual()
    }
    const lido = await rodarNoProjeto("projeto-a", async () => {
      await esperar(5)
      return [projetoAtual(), await lerDepois()]
    })
    expect(lido).toEqual(["projeto-a", "projeto-a"])
    expect(temProjetoAtual()).toBe(false)
  })

  it("dois trabalhos ao mesmo tempo, em projetos diferentes, nunca trocam de projeto", async () => {
    const trabalho = (id: string, espera: number) =>
      rodarNoProjeto(id, async () => {
        const antes = projetoAtual()
        await esperar(espera)
        return [antes, projetoAtual()]
      })
    const [a, b] = await Promise.all([trabalho("projeto-a", 30), trabalho("projeto-b", 5)])
    expect(a).toEqual(["projeto-a", "projeto-a"])
    expect(b).toEqual(["projeto-b", "projeto-b"])
  })

  it("um projeto dentro de outro vale só até o fim dele", () => {
    rodarNoProjeto("externo", () => {
      expect(rodarNoProjeto("interno", () => projetoAtual())).toBe("interno")
      expect(projetoAtual()).toBe("externo")
    })
  })
})
