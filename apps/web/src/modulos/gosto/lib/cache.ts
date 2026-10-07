import { aplicarDecisao, aplicarSugestoes } from "./contas"
import type { Classe, RespostaDasContas } from "./types"

/** Regras puras do cache de consultas: o que entra na lista antes de o servidor responder e a ordem de limpar o que foi apagado. */

/** A resposta de contas com a decisão já aplicada. Sem resposta em cache, continua sem resposta. */
export const comDecisaoNaResposta = (
  r: RespostaDasContas | undefined,
  id: string,
  decisao: Classe | null
): RespostaDasContas | undefined =>
  r && { ...r, contas: aplicarDecisao(r.contas, id, decisao) }

/** A resposta de contas com todas as sugestões pendentes aceitas. */
export const comSugestoesNaResposta = (
  r: RespostaDasContas | undefined
): RespostaDasContas | undefined =>
  r && { ...r, contas: aplicarSugestoes(r.contas) }

/**
 * Depois de apagar: primeiro o estado novo chega (a tela volta ao cartão de importação e as abas saem de cena), e só então o que estava em
 * cache é descartado. Fazer na ordem contrária deixaria as abas, ainda na tela, pedirem de novo o que acabou de sair.
 */
export async function limparAoApagar(
  operacoes: {
    atualizarEstado: () => Promise<unknown>
    remover: (chave: readonly unknown[]) => void
  },
  chavesParaRemover: readonly (readonly unknown[])[]
): Promise<void> {
  await operacoes.atualizarEstado()
  for (const chave of chavesParaRemover) operacoes.remover(chave)
}
