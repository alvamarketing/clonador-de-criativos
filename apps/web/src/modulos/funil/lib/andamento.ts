import type { EstadoDaEtapa, EstadoDoFunil, EtapaDoFunil } from "./types"

/** Regras puras do andamento: quando o funil terminou, o que a pessoa pode fazer e como resumir em que pé ele está. */

/** Estados dos quais o funil não sai sozinho. A tela para de olhar o servidor a cada 4 segundos. */
const ESTADOS_FINAIS: readonly EstadoDoFunil[] = [
  "pronto",
  "falhou",
  "cancelado",
]

export const estadoFinal = (estado: EstadoDoFunil): boolean =>
  ESTADOS_FINAIS.includes(estado)

/** O funil ainda anda, ou espera a próxima volta da fila. */
export const emAndamento = (estado: EstadoDoFunil): boolean =>
  !estadoFinal(estado)

/** Quanto tempo a tela espera entre uma olhada e outra enquanto o funil anda. */
export const INTERVALO_DO_ANDAMENTO_MS = 4000

/** Cancelar só vale enquanto o funil anda: o servidor recusa o cancelamento de um funil que falhou, está pronto ou já foi cancelado. */
export const podeCancelar = (estado: EstadoDoFunil): boolean =>
  emAndamento(estado)

/**
 * Continuar vale depois de uma falha (o funil volta à etapa que falhou) e também num funil que anda mas travou. O servidor decide:
 * quando não pode, recusa com o motivo, e a tela o mostra. Funil pronto ou cancelado não tem o que continuar.
 */
export const podeContinuar = (estado: EstadoDoFunil): boolean =>
  estado === "falhou" || emAndamento(estado)

/**
 * O funil do histórico que ainda anda, ou nada. O servidor só deixa começar um funil novo quando o do projeto terminou ou foi
 * cancelado: a tela avisa antes, apontando para este. Com mais de um (não deveria haver), vale o primeiro da lista.
 */
export function funilEmAndamento<T extends { estado: EstadoDoFunil }>(
  lista: readonly T[] | undefined
): T | null {
  return lista?.find((f) => emAndamento(f.estado)) ?? null
}

/** A ordem em que o funil passa pelos estados que andam. Estado fora da lista (final) não entra. */
const ORDEM_DOS_ESTADOS: readonly EstadoDoFunil[] = [
  "criado",
  "buscando",
  "varrendo",
  "lendo",
  "anuncios",
  "sintetizando",
]

/**
 * Quanto do caminho o funil já fez, de 0 a 100, só pelo estado. Serve ao cartão do histórico, que não traz a lista de etapas.
 * Etapa opcional que o funil pulou não muda a conta: o número só marca a posição entre os passos possíveis.
 */
export function andamentoDoEstado(estado: EstadoDoFunil): number {
  if (estado === "pronto") return 100
  const i = ORDEM_DOS_ESTADOS.indexOf(estado)
  return i < 0 ? 0 : Math.round((i / ORDEM_DOS_ESTADOS.length) * 100)
}

export interface ResumoDasEtapas {
  /** Etapas já feitas, e as puladas por escolha: nenhuma das duas falta fazer. */
  feitas: number
  total: number
  /** A etapa que anda agora, ou a que falhou. */
  atual: EtapaDoFunil | null
}

const SEM_PENDENCIA: readonly EstadoDaEtapa[] = ["pronta", "pulada"]

export function resumoDasEtapas(
  etapas: readonly EtapaDoFunil[]
): ResumoDasEtapas {
  return {
    feitas: etapas.filter((e) => SEM_PENDENCIA.includes(e.estado)).length,
    total: etapas.length,
    atual:
      etapas.find((e) => e.estado === "andando") ??
      etapas.find((e) => e.estado === "falhou") ??
      null,
  }
}
