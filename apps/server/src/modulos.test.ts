import { describe, expect, it } from "vitest"
import { ErroDeModulo, ordenarPorDependencia } from "./modulos"

const m = (id: string, depende: string[] = []) => ({ id, depende })

describe("ordenarPorDependencia", () => {
  it("põe cada módulo depois dos que ele precisa, qualquer que seja a ordem de entrada", () => {
    expect(ordenarPorDependencia([m("funil", ["pesquisa"]), m("criacao", ["pesquisa"]), m("pesquisa")]).map((x) => x.id)).toEqual(["pesquisa", "criacao", "funil"])
  })

  it("dependência que não está instalada vira erro dizendo o que instalar", () => {
    expect(() => ordenarPorDependencia([m("criacao", ["pesquisa"])])).toThrow(/precisa do módulo "pesquisa".*Instale "pesquisa" primeiro/)
    expect(() => ordenarPorDependencia([m("criacao", ["pesquisa"])])).toThrow(ErroDeModulo)
  })

  it("dependência circular é recusada", () => {
    expect(() => ordenarPorDependencia([m("a", ["b"]), m("b", ["a"])])).toThrow(/ciclo/)
  })

  it("módulo sozinho e lista vazia funcionam", () => {
    expect(ordenarPorDependencia([m("pesquisa")]).map((x) => x.id)).toEqual(["pesquisa"])
    expect(ordenarPorDependencia([])).toEqual([])
  })
})
