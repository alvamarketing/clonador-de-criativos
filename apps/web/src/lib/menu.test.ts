import { describe, expect, it } from "vitest"
import { cobertura, itemMarcado, type CaminhosDoItem } from "./menu"

/** O menu da Pesquisa e do núcleo, só com os caminhos. */
const NOVO: CaminhosDoItem = { para: "/" }
const ANUNCIOS: CaminhosDoItem = { para: "/anuncios", tambem: "/concorrentes/" }
const GOOGLE: CaminhosDoItem = {
  para: "/google",
  tambem: "/concorrentes/google",
}
const REDES: CaminhosDoItem = {
  para: "/redes",
  tambem: ["/organico", "/perfil"],
}
const ETIQUETAS: CaminhosDoItem = { para: "/etiquetas" }
const MENU = [NOVO, ANUNCIOS, GOOGLE, REDES, ETIQUETAS]

const marcados = (pathname: string) =>
  MENU.filter((i) => itemMarcado(i, MENU, pathname)).map((i) => i.para)

describe("item marcado no menu", () => {
  it("o início só marca em /", () => {
    expect(marcados("/")).toEqual(["/"])
    expect(marcados("/anuncios")).toEqual(["/anuncios"])
  })

  it("a lista e os itens dela marcam o mesmo item", () => {
    expect(marcados("/anuncios")).toEqual(["/anuncios"])
    expect(marcados("/anuncios/123")).toEqual(["/anuncios"])
    expect(marcados("/google")).toEqual(["/google"])
    expect(marcados("/redes")).toEqual(["/redes"])
    expect(marcados("/etiquetas/9")).toEqual(["/etiquetas"])
  })

  it("o pedido por site (/concorrentes/:id) marca Anúncios", () => {
    expect(marcados("/concorrentes/22")).toEqual(["/anuncios"])
  })

  it("a busca no Google (/concorrentes/google/:id) marca só Google, e não Anúncios", () => {
    expect(marcados("/concorrentes/google/33")).toEqual(["/google"])
  })

  it("o perfil acompanhado e a conta marcam Redes sociais", () => {
    expect(marcados("/organico/44")).toEqual(["/redes"])
    expect(marcados("/perfil/55")).toEqual(["/redes"])
  })

  it("endereço que nenhum item cobre não marca nada", () => {
    expect(marcados("/qualquer-coisa")).toEqual([])
  })

  it("a cobertura é o tamanho do maior caminho que casa", () => {
    expect(cobertura(ANUNCIOS, "/concorrentes/google/33")).toBe(
      "/concorrentes/".length
    )
    expect(cobertura(GOOGLE, "/concorrentes/google/33")).toBe(
      "/concorrentes/google".length
    )
    expect(cobertura(REDES, "/redes/x")).toBe("/redes".length)
    expect(cobertura(REDES, "/etiquetas")).toBe(0)
  })
})
