import { describe, expect, it } from "vitest"
import type { Anuncio } from "@/modulos/pesquisa/lib/types"
import {
  anunciosDaOferta,
  anunciosEstudados,
  idDoAnuncioNaBiblioteca,
} from "./oferta"
import type { AnuncioDaAmostra } from "./types"

const amostra = (
  id: string,
  estudo?: AnuncioDaAmostra["estudo"]
): AnuncioDaAmostra => ({
  id,
  url: `https://www.facebook.com/ads/library/?id=${id}`,
  formato: "video",
  diasNoAr: 10,
  titulo: "",
  texto: "",
  cta: "",
  ...(estudo ? { estudo } : {}),
})
const anuncio = (id: string, bibliotecaUrl: string | null) =>
  ({ id: `pub-${id}`, bibliotecaUrl }) as unknown as Anuncio
const estudo = (status: NonNullable<AnuncioDaAmostra["estudo"]>["status"]) => ({
  status,
  resumo: "",
  gancho: "",
  fala: "",
  textoNaTela: "",
  descricaoVisual: "",
  cta: "",
  rotulos: [],
})

describe("idDoAnuncioNaBiblioteca", () => {
  it("tira o identificador do endereço, com ou sem outros parâmetros", () => {
    expect(
      idDoAnuncioNaBiblioteca(
        "https://www.facebook.com/ads/library/?id=123456789012345"
      )
    ).toBe("123456789012345")
    expect(
      idDoAnuncioNaBiblioteca(
        "https://www.facebook.com/ads/library/?active_status=all&id=123456789012345&country=BR"
      )
    ).toBe("123456789012345")
  })
  it("não inventa um identificador onde não há", () => {
    expect(idDoAnuncioNaBiblioteca(null)).toBeNull()
    expect(idDoAnuncioNaBiblioteca("https://exemplo.com/?id=abc")).toBeNull()
    expect(idDoAnuncioNaBiblioteca("https://exemplo.com/?id=12")).toBeNull()
  })
})

describe("anunciosDaOferta", () => {
  it("devolve os anúncios do pedido que estão na amostra, na ordem da amostra, e ignora o que o pedido não traz", () => {
    const pedido = [
      anuncio("2", "https://x/?id=2222222222"),
      anuncio("1", "https://x/?id=1111111111"),
      anuncio("9", "https://x/?id=9999999999"),
      anuncio("sem", null),
    ]
    const achados = anunciosDaOferta(pedido, [
      amostra("1111111111"),
      amostra("2222222222"),
      amostra("3333333333"),
    ])
    expect(achados.map((a) => a.id)).toEqual(["pub-1", "pub-2"])
  })
})

describe("anunciosEstudados", () => {
  it("conta só os lidos por IA", () => {
    expect(
      anunciosEstudados([
        amostra("1", estudo("lida")),
        amostra("2", estudo("falhou")),
        amostra("3", estudo("pendente")),
        amostra("4"),
      ])
    ).toBe(1)
    expect(anunciosEstudados(undefined)).toBe(0)
  })
})
