import type {
  EstadoDaEtapa,
  EstadoDoFunil,
  EtapaDoFunil,
  ModoDoFunil,
  OpcoesDoFunil,
} from "./types"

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

/** O modo do funil. Funil de antes do modo Anúncios não o tem, e vale Google. */
export const modoDoFunil = (
  opcoes: Pick<Partial<OpcoesDoFunil>, "modo"> | null | undefined
): ModoDoFunil => opcoes?.modo ?? "google"

/**
 * O funil espera a pessoa escolher quem entra no mapa. Conta como em andamento (segura o "um funil por projeto"), mas nada anda sozinho:
 * a tela não mostra relógio girando nem fica perguntando ao servidor.
 */
export const aguardandoEscolha = (estado: EstadoDoFunil): boolean =>
  estado === "aguardando"

/** O funil anda por conta própria no servidor. É o que decide se a tela olha de novo a cada 4 segundos. */
export const andaSozinho = (estado: EstadoDoFunil): boolean =>
  emAndamento(estado) && !aguardandoEscolha(estado)

/** Quanto tempo a tela espera entre uma olhada e outra enquanto o funil anda. */
export const INTERVALO_DO_ANDAMENTO_MS = 4000

/** Cancelar só vale enquanto o funil anda: o servidor recusa o cancelamento de um funil que falhou, está pronto ou já foi cancelado. */
export const podeCancelar = (estado: EstadoDoFunil): boolean =>
  emAndamento(estado)

/**
 * Continuar vale depois de uma falha (o funil volta à etapa que falhou) e também num funil que anda mas travou. O servidor decide:
 * quando não pode, recusa com o motivo, e a tela o mostra. Funil pronto ou cancelado não tem o que continuar. Na pausa da escolha o
 * servidor responde 409: quem continua ali é o botão da escolha, que leva os marcados.
 */
export const podeContinuar = (estado: EstadoDoFunil): boolean =>
  estado === "falhou" || andaSozinho(estado)

/**
 * O funil do histórico que ainda anda, ou nada. O servidor só deixa começar um funil novo quando o do projeto terminou ou foi
 * cancelado: a tela avisa antes, apontando para este. Com mais de um (não deveria haver), vale o primeiro da lista.
 */
export function funilEmAndamento<T extends { estado: EstadoDoFunil }>(
  lista: readonly T[] | undefined
): T | null {
  return lista?.find((f) => emAndamento(f.estado)) ?? null
}

/**
 * O funil (do modo Anúncios ou Pessoa) que falhou na busca dos anúncios (`colhendo`): a Meta não devolveu anúncio ativo para essas
 * palavras, ou a página não tem anúncio ativo agora. Continuar não adianta, o servidor responde 409 com o mesmo conselho: o caminho é
 * tentar outras palavras (ou outra página), num funil novo.
 */
export const falhouSemAnuncios = (funil: {
  estado: EstadoDoFunil
  etapa: string | null
}): boolean => funil.estado === "falhou" && funil.etapa === "colhendo"

/** Continuar vale para o funil que o servidor aceitaria continuar: o que falhou sem anúncios fica de fora, a pessoa só pode tentar outras palavras. */
export const podeContinuarFunil = (funil: {
  estado: EstadoDoFunil
  etapa: string | null
}): boolean => podeContinuar(funil.estado) && !falhouSemAnuncios(funil)

/** Os estados dos modos Pessoa e Anúncios, na ordem em que o funil passa por eles (o Google não faz parte). */
const ESTADOS_COM_PAUSA: readonly EstadoDoFunil[] = [
  "criado",
  "colhendo",
  "escolhendo",
  "aguardando",
  "varrendo",
  "lendo",
  "cruzando",
  "sintetizando",
]

/** A ordem em que o funil passa pelos estados que andam, em cada modo. Estado fora da lista (final) não entra. */
const ORDEM_DOS_ESTADOS: Record<ModoDoFunil, readonly EstadoDoFunil[]> = {
  google: [
    "criado",
    "buscando",
    "varrendo",
    "lendo",
    "anuncios",
    "sintetizando",
  ],
  anuncios: ESTADOS_COM_PAUSA,
  pessoa: ESTADOS_COM_PAUSA,
}

/**
 * Quanto do caminho o funil já fez, de 0 a 100, só pelo estado. Serve ao cartão do histórico, que não traz a lista de etapas.
 * Etapa opcional que o funil pulou não muda a conta: o número só marca a posição entre os passos possíveis.
 */
export function andamentoDoEstado(
  estado: EstadoDoFunil,
  modo: ModoDoFunil = "google"
): number {
  if (estado === "pronto") return 100
  const ordem = ORDEM_DOS_ESTADOS[modo]
  const i = ordem.indexOf(estado)
  return i < 0 ? 0 : Math.round((i / ordem.length) * 100)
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

/**
 * O que o alto da faixa de andamento diz sobre quanto já foi feito. Na pausa da escolha não há conta a fazer: o que falta é a pessoa
 * escolher, e "2 de 8 etapas" pareceria um funil parado no meio. Sem nenhuma etapa feita também não se mostra "0 de N": a etapa
 * que anda agora já diz onde o funil está.
 */
export type ContadorDoAndamento =
  { tipo: "feitas"; feitas: number; total: number } | { tipo: "escolher" }

export function contadorDoAndamento(
  estado: EstadoDoFunil,
  resumo: Pick<ResumoDasEtapas, "feitas" | "total">
): ContadorDoAndamento | null {
  if (aguardandoEscolha(estado)) return { tipo: "escolher" }
  if (resumo.total === 0 || resumo.feitas === 0) return null
  return { tipo: "feitas", feitas: resumo.feitas, total: resumo.total }
}

/**
 * A etapa que o servidor marca como "andando" enquanto o funil espera a pessoa não anda de verdade: a tela a mostra como espera
 * (sem relógio girando) e nunca como trabalho em curso. A etapa `aguardando` ainda na fila também vale como espera.
 */
export function estadoVisivelDaEtapa(
  etapa: Pick<EtapaDoFunil, "id" | "estado">,
  estadoDoFunil: EstadoDoFunil
): EstadoDaEtapa | "espera" {
  if (!aguardandoEscolha(estadoDoFunil)) return etapa.estado
  const esperando =
    etapa.estado === "andando" ||
    (etapa.id === "aguardando" && etapa.estado === "pendente")
  return esperando ? "espera" : etapa.estado
}
