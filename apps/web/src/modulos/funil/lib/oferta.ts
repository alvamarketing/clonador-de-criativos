import type { Anuncio } from "@/modulos/pesquisa/lib/types"
import type { AnuncioDaAmostra } from "./types"

/** O identificador de um anúncio na Biblioteca de Anúncios, tirado do endereço dele (`...?id=123`). */
export function idDoAnuncioNaBiblioteca(
  url: string | null | undefined
): string | null {
  if (!url) return null
  const achou = /[?&]id=(\d{5,30})(?:&|$)/.exec(url)
  return achou ? achou[1]! : null
}

/** Os anúncios do pedido que estão na amostra da oferta, na ordem da amostra (os mais antigos primeiro). Os que o pedido não traz ficam de fora. */
export function anunciosDaOferta(
  anuncios: readonly Anuncio[],
  amostra: readonly AnuncioDaAmostra[]
): Anuncio[] {
  const porId = new Map<string, Anuncio>()
  for (const a of anuncios) {
    const id = idDoAnuncioNaBiblioteca(a.bibliotecaUrl)
    if (id) porId.set(id, a)
  }
  return amostra.flatMap((x) => {
    const a = porId.get(x.id)
    return a ? [a] : []
  })
}

/** Quantos anúncios da amostra já foram estudados (lidos por IA). */
export const anunciosEstudados = (
  amostra: readonly AnuncioDaAmostra[] | undefined
) => (amostra ?? []).filter((x) => x.estudo?.status === "lida").length
