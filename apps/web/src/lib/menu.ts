/** Qual item do menu lateral fica marcado em cada endereço. Lógica pura, sem React, para testar fácil. */

/** O que o menu precisa saber de um item para marcá-lo. */
export interface CaminhosDoItem {
  para: string
  /** Outros caminhos que também deixam o item marcado (por exemplo, páginas internas). Pode ser um ou vários. */
  tambem?: string | readonly string[]
}

/**
 * Quanto do endereço o item cobre: o tamanho do maior caminho dele que casa, ou 0 se nenhum casa.
 * O início ("/") só cobre o endereço "/". Os outros cobrem o próprio caminho e o que vem depois dele (`/anuncios/123`).
 */
export function cobertura(item: CaminhosDoItem, pathname: string): number {
  if (item.para === "/") return pathname === "/" ? 1 : 0
  const outros = item.tambem === undefined ? [] : [item.tambem].flat()
  const casam = [
    pathname === item.para || pathname.startsWith(`${item.para}/`)
      ? item.para
      : null,
    ...outros.map((o) => (pathname.startsWith(o) ? o : null)),
  ].filter((c): c is string => c !== null)
  return Math.max(0, ...casam.map((c) => c.length))
}

/**
 * O item que cobre mais do endereço ganha a marca. Assim /concorrentes/google/123 marca Google, e não Anúncios
 * (que também cobre /concorrentes/, onde abrem os pedidos por site). Num empate, os dois ficam marcados.
 */
export function itemMarcado(
  item: CaminhosDoItem,
  itens: readonly CaminhosDoItem[],
  pathname: string
): boolean {
  const c = cobertura(item, pathname)
  return c > 0 && c === Math.max(...itens.map((i) => cobertura(i, pathname)))
}
