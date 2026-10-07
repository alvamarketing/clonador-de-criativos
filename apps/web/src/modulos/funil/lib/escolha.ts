import { OPCOES_PADRAO } from "./estimativa"
import type { CandidatoDoFunil, OpcoesDoFunil } from "./types"

/**
 * A pausa do modo Anúncios: o funil mostra o ranking e espera a pessoa marcar quem entra no mapa. Regras puras da marcação e do botão
 * Continuar. O servidor confere tudo de novo (409 e 400), mas a tela já não deixa pedir o que ele recusaria.
 */

/** Quantos a pessoa pode marcar: o número de concorrentes que ela pediu. Funil sem o número (não deveria haver) vale o padrão. */
export const limiteDaEscolha = (opcoes: Partial<OpcoesDoFunil>): number =>
  opcoes.concorrentes ?? OPCOES_PADRAO.concorrentes

/** Os que já vêm marcados: os que o servidor marcou como `escolhido`, os primeiros do ranking. */
export const marcadosIniciais = (
  candidatos: readonly Pick<CandidatoDoFunil, "id" | "escolhido">[]
): Set<string> =>
  new Set(candidatos.filter((c) => c.escolhido).map((c) => c.id))

/** Marca quem estava desmarcado e desmarca quem estava marcado. Devolve um conjunto novo. */
export function alternarMarca(
  marcados: ReadonlySet<string>,
  id: string
): Set<string> {
  const novo = new Set(marcados)
  if (!novo.delete(id)) novo.add(id)
  return novo
}

/** Por que o botão Continuar está desligado: nenhum marcado, ou marcados demais. */
export type MotivoDaEscolha = "nenhum" | "acima"

export interface SituacaoDaEscolha {
  marcados: number
  limite: number
  /** Pode continuar: ao menos um marcado e no máximo o limite. */
  pode: boolean
  motivo: MotivoDaEscolha | null
}

export function situacaoDaEscolha(
  marcados: number,
  limite: number
): SituacaoDaEscolha {
  const motivo: MotivoDaEscolha | null =
    marcados <= 0 ? "nenhum" : marcados > limite ? "acima" : null
  return { marcados, limite, pode: motivo === null, motivo }
}

/**
 * Os ids que vão ao servidor, na ordem do ranking. Marca que não é de nenhum candidato da lista (a lista mudou) fica de fora:
 * o servidor responderia 400.
 */
export function idsParaConfirmar(
  candidatos: readonly Pick<CandidatoDoFunil, "id" | "posicao">[],
  marcados: ReadonlySet<string>
): string[] {
  return [...candidatos]
    .sort((a, b) => a.posicao - b.posicao)
    .filter((c) => marcados.has(c.id))
    .map((c) => c.id)
}

/** Quantos dos marcados ainda são candidatos da lista. É o número do botão "Continuar com N". */
export const quantosMarcados = (
  candidatos: readonly Pick<CandidatoDoFunil, "id">[],
  marcados: ReadonlySet<string>
): number => candidatos.filter((c) => marcados.has(c.id)).length

/** A marcação pode ir ao servidor (e ter o custo da Fase 2 calculado): ao menos um e no máximo o limite. */
export const marcacaoValida = (marcados: number, limite: number): boolean =>
  situacaoDaEscolha(marcados, limite).pode

/** O texto da consulta do custo da Fase 2: os ids dos marcados, na ordem do ranking, separados por vírgula. */
export const consultaDaFase2 = (ids: readonly string[]): string =>
  `candidatos=${ids.map(encodeURIComponent).join(",")}`

/**
 * Em que pé está o custo da Fase 2 para os marcados de agora:
 * - `ociosa`: a marcação não vale (ninguém marcado, ou marcados demais), não há o que calcular;
 * - `calculando`: a marcação mudou e o custo ainda é o da anterior, ou a consulta está a caminho;
 * - `erro`: a consulta dos marcados de agora falhou;
 * - `pronta`: o custo é dos marcados de agora.
 */
export type SituacaoDaFase2 = "ociosa" | "calculando" | "erro" | "pronta"

export interface EntradaDaFase2 {
  marcacaoValida: boolean
  /** Os marcados de agora e os da última consulta feita (a consulta espera um instante depois do último clique). */
  chaveAtual: string
  chaveConsultada: string
  consulta: {
    /** Chegou algum valor, de agora ou de uma marcação anterior. */
    temDados: boolean
    /** O valor que chegou é de uma marcação anterior: aparece esmaecido até o novo chegar. */
    ehAntiga: boolean
    erro: boolean
  }
}

export function situacaoDaFase2(e: EntradaDaFase2): SituacaoDaFase2 {
  if (!e.marcacaoValida) return "ociosa"
  if (e.chaveAtual !== e.chaveConsultada) return "calculando"
  if (e.consulta.erro) return "erro"
  if (!e.consulta.temDados || e.consulta.ehAntiga) return "calculando"
  return "pronta"
}

/**
 * O botão Continuar só liga com a marcação válida e o custo da Fase 2 desses mesmos marcados à vista: ninguém autoriza gasto sem ver
 * quanto é. Com o custo calculando ou com erro, fica desligado.
 */
export const continuarLigado = (
  escolha: SituacaoDaEscolha,
  fase2: SituacaoDaFase2
): boolean => escolha.pode && fase2 === "pronta"

/**
 * O que, dentro do cartão, tem ação própria e por isso não marca nem desmarca o candidato: link, botão, caixa, rótulo e a amostra de
 * anúncios da oferta (que se abre e se lê sem mexer na marcação). O elemento da amostra leva `data-sem-marcar`.
 */
export const SELETOR_SEM_MARCAR =
  "a, button, input, label, summary, [data-sem-marcar]"

/**
 * O clique no cartão marca ou desmarca o candidato, para o toque não depender de acertar a caixa. Fica de fora o que já tem ação própria
 * (o nome, que é link, a caixa, botões), o cartão travado (enquanto o servidor responde) e o clique de quem estava selecionando texto.
 */
export const cliqueAlternaCartao = (c: {
  sobreInterativo: boolean
  haTextoSelecionado: boolean
  desabilitado: boolean
}): boolean => !c.desabilitado && !c.sobreInterativo && !c.haTextoSelecionado
