import { idiomaAtual } from "@/lib/i18n"
import {
  MAX_PALAVRAS as MAX_PALAVRAS_DA_BUSCA,
  palavrasDeBusca,
} from "@/modulos/pesquisa/components/novo-pedido-validacao"
import {
  anunciosNaBuscaValidos,
  anunciosPorConcorrenteValidos,
  concorrentesValidos,
  OPCOES_PADRAO,
} from "./estimativa"
import type { ModoDoFunil, NovoFunil, OpcoesDoFunil } from "./types"

/** Lógica pura do formulário Novo funil. Sem React, para testar fácil. */

/** A palavra de busca precisa de ao menos 2 letras e cabe em 32 palavras: a mesma regra da busca no Google. */
export const MIN_LETRAS = 2
export const MAX_LETRAS = 200
export const MAX_PALAVRAS = 32

/** Quantas palavras (separadas por vírgula) o modo Anúncios aceita: as mesmas 3 da Pesquisa. */
export const MAX_TERMOS = MAX_PALAVRAS_DA_BUSCA

/** O que está errado na palavra, ou nada. "curta" cobre o campo vazio. `termos`: mais de 3 palavras separadas por vírgula (modo Anúncios). */
export type ErroDaPalavra = "curta" | "longa" | "palavras" | "termos"

/** As palavras do modo Anúncios, como a Pesquisa as lê: separadas por vírgula, sem as de uma letra só, com espaços arrumados. */
export const termosDoPedido = (bruto: string): string[] =>
  palavrasDeBusca(bruto)

/** O texto do modo Anúncios pronto para ir ao servidor: as palavras separadas por vírgula e espaço. */
const juntarTermos = (termos: readonly string[]): string => termos.join(", ")

/**
 * Espaços repetidos viram um só e as pontas saem. No modo Anúncios, as palavras vão separadas por vírgula.
 * Devolve a palavra pronta para ir ao servidor, ou nulo se não vale.
 */
export function limparPalavra(
  bruto: string,
  modo: ModoDoFunil = "google"
): string | null {
  if (erroDaPalavra(bruto, modo) !== null) return null
  return modo === "anuncios"
    ? juntarTermos(termosDoPedido(bruto))
    : bruto.replace(/\s+/g, " ").trim()
}

export function erroDaPalavra(
  bruto: string,
  modo: ModoDoFunil = "google"
): ErroDaPalavra | null {
  if (modo === "anuncios") {
    const termos = termosDoPedido(bruto)
    if (termos.length === 0) return "curta"
    if (termos.length > MAX_TERMOS) return "termos"
    if (juntarTermos(termos).length > MAX_LETRAS) return "longa"
    return null
  }
  const palavra = bruto.replace(/\s+/g, " ").trim()
  if (palavra.length < MIN_LETRAS) return "curta"
  if (palavra.length > MAX_LETRAS) return "longa"
  if (palavra.split(" ").length > MAX_PALAVRAS) return "palavras"
  return null
}

/** O que a pessoa digitou e escolheu. Tudo é texto ou escolha da tela; a conferência acontece na hora de pedir. */
export interface RascunhoDoFunil extends Required<OpcoesDoFunil> {
  palavra: string
  pais: string
}

/** País que já vem escolhido, pelo idioma do app. A pessoa troca quando quiser. */
const PAIS_DO_IDIOMA: Record<string, string> = { pt: "br", en: "us", es: "es" }

/**
 * O que vem do endereço (`?termo=...`) vira o texto do campo: espaços arrumados e no máximo 200 letras, o que o campo aceita. Sem
 * nada (ou em branco), o campo começa vazio.
 */
export const termoDaConsulta = (bruto: string | null | undefined): string =>
  (bruto ?? "").replace(/\s+/g, " ").trim().slice(0, MAX_LETRAS)

/** O endereço do formulário de funil novo, com a palavra já escrita quando há uma. */
export function caminhoDoNovoFunil(termo: string): string {
  const limpo = termoDaConsulta(termo)
  return limpo === ""
    ? "/funil/novo"
    : `/funil/novo?${new URLSearchParams({ termo: limpo }).toString()}`
}

/** O rascunho de um pedido novo: as escolhas padrão (começa pelos anúncios) e, se vier, a palavra já escrita. */
export function rascunhoInicial(termo = ""): RascunhoDoFunil {
  return {
    ...OPCOES_PADRAO,
    palavra: termoDaConsulta(termo),
    pais: PAIS_DO_IDIOMA[idiomaAtual()] ?? "br",
  }
}

/**
 * As escolhas que mudam o custo, já conferidas, de cada modo. O modo Anúncios não usa "anúncios por concorrente" (a Fase 1 é sempre a
 * busca de anúncios): vai o padrão, para o que sobrou de uma escolha do modo Google nunca mudar a conta nem o pedido.
 */
function opcoesDoModo(r: Required<OpcoesDoFunil>): OpcoesDoFunil {
  const comuns = {
    concorrentes: concorrentesValidos(r.concorrentes),
    lerPaginas: r.lerPaginas,
    sintese: r.sintese,
  }
  if (r.modo === "anuncios")
    return {
      ...comuns,
      modo: "anuncios",
      anuncios: OPCOES_PADRAO.anuncios,
      anunciosPorConcorrente: OPCOES_PADRAO.anunciosPorConcorrente,
      anunciosNaBusca: anunciosNaBuscaValidos(r.anunciosNaBusca),
      cruzarComGoogle: r.cruzarComGoogle,
    }
  return {
    ...comuns,
    modo: "google",
    anuncios: r.anuncios,
    anunciosPorConcorrente: anunciosPorConcorrenteValidos(
      r.anunciosPorConcorrente
    ),
  }
}

/** O pedido que vai ao servidor, ou nulo se a palavra não vale. Números fora das listas voltam ao padrão. A tela sempre manda o `modo`. */
export function corpoDoFunil(r: RascunhoDoFunil): NovoFunil | null {
  const termo = limparPalavra(r.palavra, r.modo)
  if (termo === null) return null
  return { termo, pais: r.pais, ...opcoesDoModo(r), modo: r.modo }
}

/** O que a estimativa recebe: só as escolhas que mudam o custo. A palavra e o país não entram na conta, então não vão na consulta. */
export type ParametrosDaEstimativa = OpcoesDoFunil

export function parametrosDaEstimativa(
  r: RascunhoDoFunil
): ParametrosDaEstimativa {
  return opcoesDoModo(r)
}

/**
 * As opções de um funil que já existe, no formato da estimativa. Funil antigo não tem os campos novos: o que falta vale o padrão do
 * modo Google (e `modo` ausente é Google).
 */
export function parametrosDoFunil(
  opcoes: Partial<OpcoesDoFunil>
): ParametrosDaEstimativa {
  return opcoesDoModo({
    ...OPCOES_PADRAO,
    ...opcoes,
    modo: opcoes.modo ?? "google",
  })
}

/** A consulta da estimativa, como o servidor a lê. As escolhas do modo Anúncios só vão no modo Anúncios. */
export function consultaDaEstimativa(p: ParametrosDaEstimativa): string {
  const modo = p.modo ?? "google"
  const consulta: Record<string, string> = {
    concorrentes: String(p.concorrentes),
    anuncios: String(p.anuncios),
    anunciosPorConcorrente: String(p.anunciosPorConcorrente),
    lerPaginas: String(p.lerPaginas),
    sintese: String(p.sintese),
    modo,
  }
  if (modo === "anuncios") {
    consulta.anunciosNaBusca = String(
      p.anunciosNaBusca ?? OPCOES_PADRAO.anunciosNaBusca
    )
    consulta.cruzarComGoogle = String(
      p.cruzarComGoogle ?? OPCOES_PADRAO.cruzarComGoogle
    )
  }
  return new URLSearchParams(consulta).toString()
}
