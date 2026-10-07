import type { Contagens, TipoInteracao } from "./tipos"
import { TIPOS_DE_INTERACAO } from "./tipos"

/** Quanto cada interação pesa: guardar e comentar dizem mais do que ver. Chute inicial, para ajustar com dados reais. */
export const PESOS: Record<TipoInteracao, number> = {
  salvo: 3,
  comentario: 2.5,
  curtida: 2,
  story_curtido: 1.5,
  visto: 1,
  post_visto: 0.5,
  video_assistido: 0.5,
}

/** Os pontos de uma conta: a soma dos pesos de cada interação, em duas casas. */
export function calcularPontos(contagens: Contagens): number {
  let soma = 0
  for (const tipo of TIPOS_DE_INTERACAO) soma += (contagens[tipo] ?? 0) * PESOS[tipo]
  return Math.round(soma * 100) / 100
}

/** Quantas interações a conta tem, de todos os tipos. */
export const totalDeInteracoes = (contagens: Contagens): number => TIPOS_DE_INTERACAO.reduce((soma, tipo) => soma + (contagens[tipo] ?? 0), 0)
