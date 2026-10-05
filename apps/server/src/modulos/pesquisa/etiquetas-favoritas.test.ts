import { describe, expect, it } from "vitest"
import { estrelaAposJuntar, ordemDaLista, ordemDosSelos, type CandidatoAoSelo, type ItemDaLista } from "./etiquetas-favoritas"

const estrela = (favorita: boolean, favoritaManual = false) => ({ favorita, favoritaManual })

describe("estrelaAposJuntar", () => {
  it("o destino fica favorito se a origem ou o destino eram, sem escolha da pessoa em nenhum", () => {
    expect(estrelaAposJuntar(estrela(false), estrela(true))).toEqual(estrela(true))
    expect(estrelaAposJuntar(estrela(true), estrela(false))).toEqual(estrela(true))
    expect(estrelaAposJuntar(estrela(true), estrela(true))).toEqual(estrela(true))
    expect(estrelaAposJuntar(estrela(false), estrela(false))).toEqual(estrela(false))
  })

  it("quando o destino tem escolha da pessoa, vale a dele, favorito ou não", () => {
    expect(estrelaAposJuntar(estrela(false, true), estrela(true))).toEqual(estrela(false, true))
    expect(estrelaAposJuntar(estrela(false, true), estrela(true, true))).toEqual(estrela(false, true))
    expect(estrelaAposJuntar(estrela(true, true), estrela(false))).toEqual(estrela(true, true))
    expect(estrelaAposJuntar(estrela(true, true), estrela(false, true))).toEqual(estrela(true, true))
  })

  it("a escolha da pessoa na origem passa para o destino: ele fica com a escolha e a estrela segue a regra geral", () => {
    // origem favoritada à mão, destino sem escolha: favorito, e a escolha agora é da pessoa
    expect(estrelaAposJuntar(estrela(false), estrela(true, true))).toEqual(estrela(true, true))
    // origem desfavoritada à mão, destino sem escolha e sem estrela: continua sem estrela, e a escolha é da pessoa
    expect(estrelaAposJuntar(estrela(false), estrela(false, true))).toEqual(estrela(false, true))
    // origem desfavoritada à mão, destino favorito sem escolha: o destino era favorito, então segue favorito (e a escolha é da pessoa)
    expect(estrelaAposJuntar(estrela(true), estrela(false, true))).toEqual(estrela(true, true))
  })

  it("não muda os objetos que recebe", () => {
    const destino = estrela(false)
    const origem = estrela(true, true)
    estrelaAposJuntar(destino, origem)
    expect(destino).toEqual(estrela(false))
    expect(origem).toEqual(estrela(true, true))
  })
})

describe("ordemDaLista", () => {
  const item = (id: string, nome: string, favorita: boolean, total: number): ItemDaLista => ({ id, nome, favorita, total })
  const ordenar = (lista: ItemDaLista[]) => [...lista].sort(ordemDaLista).map((i) => i.id)

  it("favoritas primeiro, mesmo as menos cheias; em cada grupo, as mais cheias e depois por nome", () => {
    const lista = [
      item("a", "Alfa", false, 9),
      item("b", "Beta", true, 1),
      item("c", "Carla", true, 5),
      item("d", "Diogo", false, 9),
      item("e", "Elisa", false, 2),
      item("f", "Ana", true, 5),
    ]
    expect(ordenar(lista)).toEqual(["f", "c", "b", "a", "d", "e"])
  })

  it("nome igual desempata pelo id, e a ordem não depende de como a lista chega", () => {
    const lista = [item("3", "Mesmo nome", true, 1), item("1", "Mesmo nome", true, 1), item("2", "Mesmo nome", true, 1), item("0", "Mesmo nome", false, 1)]
    expect(ordenar(lista)).toEqual(["1", "2", "3", "0"])
    expect(ordenar([...lista].reverse())).toEqual(["1", "2", "3", "0"])
  })

  it("compara o nome sem diferença de maiúscula ou acento e com número por valor", () => {
    const lista = [item("1", "zeta", true, 0), item("2", "Álvaro", true, 0), item("3", "Item 10", true, 0), item("4", "Item 2", true, 0)]
    expect(ordenar(lista)).toEqual(["2", "4", "3", "1"])
  })
})

describe("ordemDosSelos", () => {
  const selo = (id: string, nome: string, extras: Partial<CandidatoAoSelo> = {}): CandidatoAoSelo => ({ id, nome, favorita: false, peso: 1, ...extras })
  const ordenar = (lista: CandidatoAoSelo[]) => [...lista].sort(ordemDosSelos).map((s) => s.id)

  it("favoritas primeiro, mesmo as menos frequentes no item; depois as mais frequentes", () => {
    const lista = [selo("a", "Alfa", { peso: 9 }), selo("b", "Beta", { peso: 1, favorita: true }), selo("c", "Carla", { peso: 5 }), selo("d", "Diogo", { peso: 3, favorita: true })]
    expect(ordenar(lista)).toEqual(["d", "b", "a", "c"])
  })

  it("a etiqueta do próprio pedido por site vem antes das outras do mesmo grupo, mas depois de uma favorita", () => {
    const lista = [selo("a", "Alfa", { peso: 9 }), selo("b", "Beta", { peso: 1, primeira: true }), selo("c", "Carla", { peso: 1, favorita: true })]
    expect(ordenar(lista)).toEqual(["c", "b", "a"])
    // entre duas favoritas, a do pedido vem primeiro
    expect(ordenar([selo("x", "X", { peso: 9, favorita: true }), selo("y", "Y", { peso: 1, favorita: true, primeira: true })])).toEqual(["y", "x"])
  })

  it("peso igual desempata por nome e depois por id, sempre na mesma ordem", () => {
    const lista = [selo("2", "Mesmo", { peso: 4 }), selo("1", "Mesmo", { peso: 4 }), selo("3", "Antes", { peso: 4 })]
    expect(ordenar(lista)).toEqual(["3", "1", "2"])
    expect(ordenar([...lista].reverse())).toEqual(["3", "1", "2"])
  })
})
