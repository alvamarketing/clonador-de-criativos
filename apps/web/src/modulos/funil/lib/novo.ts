import { idiomaAtual } from "@/lib/i18n"
import {
  MAX_PALAVRAS as MAX_PALAVRAS_DA_BUSCA,
  palavrasDeBusca,
} from "@/modulos/pesquisa/components/novo-pedido-validacao"
import {
  anunciosNaBuscaPadraoDoModo,
  anunciosNaBuscaValidos,
  anunciosPorConcorrenteValidos,
  concorrentesValidos,
  OPCOES_PADRAO,
  type OpcoesCompletas,
} from "./estimativa"
import { anuncianteLimpo } from "./pessoa"
import type {
  AnuncianteEscolhido,
  ModoDoFunil,
  NovoFunil,
  OpcoesDoFunil,
} from "./types"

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

/**
 * O que a pessoa digitou e escolheu. Tudo é texto ou escolha da tela; a conferência acontece na hora de pedir. `palavra` vale nos modos
 * Anúncios e Google; no modo Pessoa o que conta é `anunciante`, a página escolhida (nula até a pessoa escolher uma).
 */
export interface RascunhoDoFunil extends OpcoesCompletas {
  palavra: string
  pais: string
  anunciante: AnuncianteEscolhido | null
}

/** País que já vem escolhido, pelo idioma do app. A pessoa troca quando quiser. */
const PAIS_DO_IDIOMA: Record<string, string> = { pt: "br", en: "us", es: "es" }

/**
 * O que vem do endereço (`?termo=...`) vira o texto do campo: espaços arrumados e no máximo 200 letras, o que o campo aceita. Sem
 * nada (ou em branco), o campo começa vazio.
 */
export const termoDaConsulta = (bruto: string | null | undefined): string =>
  (bruto ?? "").replace(/\s+/g, " ").trim().slice(0, MAX_LETRAS)

/** O modo que o endereço pede (`?modo=...`), ou nulo quando não diz um modo que a tela conhece. */
export function modoDaConsulta(
  bruto: string | null | undefined
): ModoDoFunil | null {
  return bruto === "pessoa" || bruto === "anuncios" || bruto === "google"
    ? bruto
    : null
}

/**
 * O endereço do formulário de funil novo, com a palavra já escrita quando há uma e, se vier, o modo em que o funil foi pedido (um funil
 * que falhou volta ao formulário do mesmo modo). Sem modo, o formulário abre no padrão da tela.
 */
export function caminhoDoNovoFunil(termo: string, modo?: ModoDoFunil): string {
  const limpo = termoDaConsulta(termo)
  const consulta = new URLSearchParams()
  if (limpo !== "") consulta.set("termo", limpo)
  if (modo) consulta.set("modo", modo)
  const texto = consulta.toString()
  return texto === "" ? "/funil/novo" : `/funil/novo?${texto}`
}

/**
 * O rascunho de um pedido novo: as escolhas padrão (começa pela pessoa ou empresa) e, se vierem, a palavra já escrita e o modo. A
 * quantidade de anúncios a buscar já vem no padrão do modo.
 */
export function rascunhoInicial(
  termo = "",
  modo: ModoDoFunil = OPCOES_PADRAO.modo
): RascunhoDoFunil {
  return {
    ...OPCOES_PADRAO,
    modo,
    anunciosNaBusca: anunciosNaBuscaPadraoDoModo(modo),
    palavra: termoDaConsulta(termo),
    pais: PAIS_DO_IDIOMA[idiomaAtual()] ?? "br",
    anunciante: null,
  }
}

/**
 * Troca o modo do rascunho. A quantidade de anúncios a buscar tem lista própria em cada modo (50, 100, 200 por palavra; 30, 50, 100 da
 * página). Se ela ainda é o padrão do modo de antes (a pessoa não mexeu), vira o padrão do modo novo; se a pessoa a escolheu, fica quando
 * vale no modo novo e, quando não vale, volta ao padrão dele.
 */
export function trocarDeModo(
  r: RascunhoDoFunil,
  modo: ModoDoFunil
): RascunhoDoFunil {
  const busca = modo === "pessoa" ? "pessoa" : "anuncios"
  const naoMexeu = r.anunciosNaBusca === anunciosNaBuscaPadraoDoModo(r.modo)
  return {
    ...r,
    modo,
    anunciosNaBusca: naoMexeu
      ? anunciosNaBuscaPadraoDoModo(modo)
      : anunciosNaBuscaValidos(r.anunciosNaBusca, busca),
  }
}

/**
 * As escolhas que mudam o custo, já conferidas, de cada modo. Os modos Anúncios e Pessoa não usam "anúncios por concorrente" (a Fase 1
 * é sempre a busca de anúncios): vai o padrão, para o que sobrou de uma escolha do modo Google nunca mudar a conta nem o pedido. A
 * página escolhida não muda o custo e fica de fora.
 */
function opcoesDoModo(
  r: OpcoesCompletas & { anunciante?: unknown }
): ParametrosDaEstimativa {
  const comuns = {
    concorrentes: concorrentesValidos(r.concorrentes),
    lerPaginas: r.lerPaginas,
    sintese: r.sintese,
  }
  if (r.modo === "pessoa" || r.modo === "anuncios")
    return {
      ...comuns,
      modo: r.modo,
      anuncios: OPCOES_PADRAO.anuncios,
      anunciosPorConcorrente: OPCOES_PADRAO.anunciosPorConcorrente,
      anunciosNaBusca: anunciosNaBuscaValidos(r.anunciosNaBusca, r.modo),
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

/**
 * O pedido que vai ao servidor, ou nulo se a palavra (ou, no modo Pessoa, a página) não vale. Números fora das listas voltam ao padrão. A
 * tela sempre manda o `modo`. No modo Pessoa, `termo` leva o nome da página, o mesmo de `anunciante.nome`.
 */
export function corpoDoFunil(r: RascunhoDoFunil): NovoFunil | null {
  if (r.modo === "pessoa") {
    const anunciante = anuncianteLimpo(r.anunciante)
    if (anunciante === null) return null
    return {
      termo: anunciante.nome,
      pais: r.pais,
      ...opcoesDoModo(r),
      modo: "pessoa",
      anunciante,
    }
  }
  const termo = limparPalavra(r.palavra, r.modo)
  if (termo === null) return null
  return { termo, pais: r.pais, ...opcoesDoModo(r), modo: r.modo }
}

/** O que a estimativa recebe: só as escolhas que mudam o custo. A palavra, o país e a página escolhida não entram na conta, então não vão na consulta. */
export type ParametrosDaEstimativa = Omit<OpcoesDoFunil, "anunciante">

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
  const modo = opcoes.modo ?? "google"
  return opcoesDoModo({
    ...OPCOES_PADRAO,
    // Funil do modo Anúncios criado sem o número vale o padrão dele (100), não o da pessoa ou empresa (50).
    anunciosNaBusca: anunciosNaBuscaPadraoDoModo(modo),
    // Funil por pessoa criado antes da consulta ao Google existir não a tem: só vale ligada quando o funil guardou isso.
    ...(modo === "pessoa" ? { cruzarComGoogle: false } : {}),
    ...opcoes,
    modo,
  })
}

/** A consulta da estimativa, como o servidor a lê. As escolhas de buscar anúncios só vão nos modos Anúncios e Pessoa. */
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
  if (modo === "anuncios" || modo === "pessoa") {
    consulta.anunciosNaBusca = String(
      p.anunciosNaBusca ?? anunciosNaBuscaPadraoDoModo(modo)
    )
    consulta.cruzarComGoogle = String(
      p.cruzarComGoogle ?? OPCOES_PADRAO.cruzarComGoogle
    )
  }
  return new URLSearchParams(consulta).toString()
}
