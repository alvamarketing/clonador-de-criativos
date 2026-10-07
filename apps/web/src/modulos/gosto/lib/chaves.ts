import { projetoAtualId } from "@/lib/projeto"
import type { FiltroDeClasse, OrdemDasContas } from "./contas"
import type { EscopoSeguidores } from "./types"

/**
 * As chaves de consulta do módulo. Todas começam por "gosto" (que não está entre as globais do projeto, então some ao trocar de projeto
 * neste navegador) e levam o id do projeto logo depois: se outra aba trocar o projeto, esta aba não mostra o cache do projeto anterior.
 * São funções, não constantes, porque o projeto atual é lido na hora de usar.
 */
const base = () => ["gosto", projetoAtualId()] as const

export const chavesDoGosto = {
  raiz: () => base(),
  estado: () => [...base(), "estado"] as const,
  /** Prefixo de todas as consultas de contas (a lista inteira e as filtradas pelo servidor). */
  contas: () => [...base(), "contas"] as const,
  contasTodas: () => [...base(), "contas", "todas"] as const,
  contasDoServidor: (
    filtro: FiltroDeClasse,
    busca: string,
    ordem: OrdemDasContas
  ) => [...base(), "contas", "servidor", filtro, busca, ordem] as const,
  /** Prefixo das análises (uma por valor do interruptor). */
  analise: () => [...base(), "analise"] as const,
  analiseDe: (incluirSemDecisao: boolean) =>
    [...base(), "analise", incluirSemDecisao] as const,
  estimativas: () => [...base(), "estimativa"] as const,
  estimativaSeguidores: (escopo: EscopoSeguidores) =>
    [...base(), "estimativa", "seguidores", escopo] as const,
  estimativaClassificacao: () =>
    [...base(), "estimativa", "classificacao"] as const,
  /** Prefixo dos conteúdos de cada conta. Fora de "contas" de propósito: a decisão otimista reescreve toda lista de contas em cache e não pode tocar nestas. */
  itens: () => [...base(), "itens"] as const,
  itensDaConta: (contaId: string) => [...base(), "itens", contaId] as const,
  /** O bloco na página de uma pessoa ou negócio. Também fora de "contas", pelo mesmo motivo. */
  itensDaEtiqueta: (etiquetaId: string) => [...base(), "itens", "etiqueta", etiquetaId] as const,
  decidir: () => [...base(), "decidir"] as const,
  acompanhar: () => [...base(), "acompanhar"] as const,
}
