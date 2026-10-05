import { servidor } from "@/lib/api"
import type { Etiqueta, TipoDeEtiqueta } from "./types"

/**
 * O que se pode mudar numa etiqueta. Mudar o nome, o tipo ou a estrela à mão faz o app nunca mais mexer nisso.
 * Marcar a estrela de uma etiqueta oculta a mostra de novo: a resposta já vem com `oculta` falso.
 */
export interface AjusteDeEtiqueta {
  nome?: string
  tipo?: TipoDeEtiqueta
  oculta?: boolean
  favorita?: boolean
}

/** Pessoas e negócios. O servidor sincroniza as etiquetas antes de listar. */
export const apiEtiquetas = {
  /** As favoritas primeiro e, depois, as mais cheias. `ocultas` inclui as que a pessoa escondeu. */
  listar: (ocultas = false) =>
    servidor<Etiqueta[]>(`/etiquetas${ocultas ? "?ocultas=1" : ""}`),

  obter: (id: string) => servidor<Etiqueta>(`/etiquetas/${id}`),

  editar: (id: string, ajuste: AjusteDeEtiqueta) =>
    servidor<Etiqueta>(`/etiquetas/${id}`, {
      method: "PATCH",
      body: JSON.stringify(ajuste),
    }),

  /** Junta `id` DENTRO de `comId`: tudo passa para o destino e a de origem deixa de existir. Devolve o destino. */
  juntar: (id: string, comId: string) =>
    servidor<Etiqueta>(`/etiquetas/${id}/juntar`, {
      method: "POST",
      body: JSON.stringify({ comId }),
    }),
}
