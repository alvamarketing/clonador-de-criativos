/**
 * Regras da estrela de favorito das etiquetas. Funções puras, sem banco.
 * O desenho está em docs/superpowers/specs/2026-10-05-favoritos-design.md.
 */

/** Como o nome de uma etiqueta se compara: sem diferença de maiúscula ou acento, e "Nome 2" antes de "Nome 10". */
export const comparadorDeNomes = new Intl.Collator("pt-BR", { sensitivity: "base", numeric: true })

/** O que a estrela de uma etiqueta guarda: o valor e se foi a pessoa quem escolheu (então o app nunca mais o muda sozinho). */
export interface EstadoDaEstrela {
  favorita: boolean
  favoritaManual: boolean
}

/**
 * A estrela do destino depois de juntar a origem dentro dele. O destino fica favorito se a origem ou o destino eram, a não ser que o
 * destino tenha escolha da pessoa (então vale a dele). A escolha da pessoa vale no resultado se qualquer um dos dois a tinha.
 */
export function estrelaAposJuntar(destino: EstadoDaEstrela, origem: EstadoDaEstrela): EstadoDaEstrela {
  return {
    favorita: destino.favoritaManual ? destino.favorita : destino.favorita || origem.favorita,
    favoritaManual: destino.favoritaManual || origem.favoritaManual,
  }
}

/** Favoritas primeiro: negativo quando `a` vem antes de `b`. */
const favoritasPrimeiro = (a: { favorita: boolean }, b: { favorita: boolean }) => Number(b.favorita) - Number(a.favorita)

/** Uma etiqueta da página "Pessoas e negócios": `total` é a soma de tudo o que ela reúne. */
export interface ItemDaLista {
  id: string
  nome: string
  favorita: boolean
  total: number
}

/**
 * A ordem da lista de etiquetas: favoritas primeiro e, em cada grupo, as mais cheias, depois por nome. O id desempata, para a ordem
 * ser a mesma a cada chamada.
 */
export const ordemDaLista = (a: ItemDaLista, b: ItemDaLista): number =>
  favoritasPrimeiro(a, b) || b.total - a.total || comparadorDeNomes.compare(a.nome, b.nome) || (a.id < b.id ? -1 : 1)

/** Uma etiqueta candidata ao selo de um cartão. */
export interface CandidatoAoSelo {
  id: string
  nome: string
  favorita: boolean
  /** Quantas vezes a etiqueta aparece no item. */
  peso: number
  /** A etiqueta do próprio pedido por site (o domínio pesquisado). */
  primeira?: boolean
}

/**
 * A ordem dos selos de um cartão: favoritas primeiro e, em cada grupo, a do próprio pedido por site, depois as mais frequentes no item,
 * depois por nome. O id desempata.
 */
export const ordemDosSelos = (a: CandidatoAoSelo, b: CandidatoAoSelo): number =>
  favoritasPrimeiro(a, b) ||
  Number(b.primeira ?? false) - Number(a.primeira ?? false) ||
  b.peso - a.peso ||
  comparadorDeNomes.compare(a.nome, b.nome) ||
  (a.id < b.id ? -1 : 1)
