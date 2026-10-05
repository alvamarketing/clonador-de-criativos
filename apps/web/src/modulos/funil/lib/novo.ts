import { idiomaAtual } from "@/lib/i18n"
import {
  anunciosPorConcorrenteValidos,
  concorrentesValidos,
  OPCOES_PADRAO,
} from "./estimativa"
import type { NovoFunil, OpcoesDoFunil } from "./types"

/** Lógica pura do formulário Novo funil. Sem React, para testar fácil. */

/** A palavra de busca precisa de ao menos 2 letras e cabe em 32 palavras: a mesma regra da busca no Google. */
export const MIN_LETRAS = 2
export const MAX_LETRAS = 200
export const MAX_PALAVRAS = 32

/** O que está errado na palavra, ou nada. "curto" cobre o campo vazio. */
export type ErroDaPalavra = "curta" | "longa" | "palavras"

/** Espaços repetidos viram um só e as pontas saem. Devolve a palavra pronta para ir ao servidor, ou nulo se não vale. */
export function limparPalavra(bruto: string): string | null {
  return erroDaPalavra(bruto) === null
    ? bruto.replace(/\s+/g, " ").trim()
    : null
}

export function erroDaPalavra(bruto: string): ErroDaPalavra | null {
  const palavra = bruto.replace(/\s+/g, " ").trim()
  if (palavra.length < MIN_LETRAS) return "curta"
  if (palavra.length > MAX_LETRAS) return "longa"
  if (palavra.split(" ").length > MAX_PALAVRAS) return "palavras"
  return null
}

/** O que a pessoa digitou e escolheu. Tudo é texto ou escolha da tela; a conferência acontece na hora de pedir. */
export interface RascunhoDoFunil extends OpcoesDoFunil {
  palavra: string
  pais: string
}

/** País que já vem escolhido, pelo idioma do app. A pessoa troca quando quiser. */
const PAIS_DO_IDIOMA: Record<string, string> = { pt: "br", en: "us", es: "es" }

export function rascunhoInicial(): RascunhoDoFunil {
  return {
    ...OPCOES_PADRAO,
    palavra: "",
    pais: PAIS_DO_IDIOMA[idiomaAtual()] ?? "br",
  }
}

/** O pedido que vai ao servidor, ou nulo se a palavra não vale. Números fora das listas voltam ao padrão. */
export function corpoDoFunil(r: RascunhoDoFunil): NovoFunil | null {
  const termo = limparPalavra(r.palavra)
  if (termo === null) return null
  return {
    termo,
    pais: r.pais,
    concorrentes: concorrentesValidos(r.concorrentes),
    anuncios: r.anuncios,
    anunciosPorConcorrente: anunciosPorConcorrenteValidos(
      r.anunciosPorConcorrente
    ),
    lerPaginas: r.lerPaginas,
    sintese: r.sintese,
  }
}

/** O que a estimativa recebe: só as escolhas que mudam o custo. A palavra e o país não entram na conta, então não vão na consulta. */
export type ParametrosDaEstimativa = OpcoesDoFunil

export function parametrosDaEstimativa(
  r: RascunhoDoFunil
): ParametrosDaEstimativa {
  return {
    concorrentes: concorrentesValidos(r.concorrentes),
    anuncios: r.anuncios,
    anunciosPorConcorrente: anunciosPorConcorrenteValidos(
      r.anunciosPorConcorrente
    ),
    lerPaginas: r.lerPaginas,
    sintese: r.sintese,
  }
}

/** A consulta da estimativa, como o servidor a lê. */
export function consultaDaEstimativa(p: ParametrosDaEstimativa): string {
  return new URLSearchParams({
    concorrentes: String(p.concorrentes),
    anuncios: String(p.anuncios),
    anunciosPorConcorrente: String(p.anunciosPorConcorrente),
    lerPaginas: String(p.lerPaginas),
    sintese: String(p.sintese),
  }).toString()
}
