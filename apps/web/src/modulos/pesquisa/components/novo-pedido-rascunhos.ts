import { idiomaAtual } from "@/lib/i18n"
import type { Rede } from "@/modulos/pesquisa/lib/redes"
import { FAIXA } from "./novo-pedido-validacao"

/**
 * O que a pessoa digitou em cada combinação da página Novo pedido. A página guarda os três rascunhos:
 * trocar de combinação e voltar não apaga nada. Tudo é texto ou escolha da tela; a conferência acontece na hora de pedir.
 */

/** Anúncios por palavra e por site. As opções, o país e a marca valem para os dois. */
export interface RascunhoAnuncios {
  palavras: string
  site: string
  quantidadePalavra: string
  quantidadeSite: string
  /** Código do país, em minúsculas. */
  pais: string
  marcaId: string | undefined
  incluirVideos: boolean
  apenasAtivos: boolean
}

export const RASCUNHO_ANUNCIOS: RascunhoAnuncios = {
  palavras: "",
  site: "",
  quantidadePalavra: String(FAIXA.palavra.padrao),
  quantidadeSite: String(FAIXA.site.padrao),
  // Anúncios sempre buscou só o Brasil: é o país que já vem escolhido.
  pais: "br",
  marcaId: undefined,
  incluirVideos: true,
  apenasAtivos: true,
}

/** Busca por palavra no Google. */
export interface RascunhoGoogle {
  termo: string
  pais: string
  resultados: string
  comAnuncios: boolean
  /** Só vale no Brasil (os sufixos .gov.br, .edu.br e .jus.br são de lá); já vem ligado, como o servidor também faria. */
  tiraRuido: boolean
  marcaId: string | undefined
}

/** País que já vem escolhido no Google, pelo idioma do app. A pessoa troca quando quiser. */
const PAIS_DO_IDIOMA: Record<string, string> = { pt: "br", en: "us", es: "es" }

export function rascunhoGoogleInicial(): RascunhoGoogle {
  return {
    termo: "",
    pais: PAIS_DO_IDIOMA[idiomaAtual()] ?? "br",
    resultados: "30",
    comAnuncios: true,
    tiraRuido: true,
    marcaId: undefined,
  }
}

/** Análise de um perfil de rede social. */
export interface RascunhoRedes {
  usuario: string
  plataforma: Rede
  quantidade: string
}

export const RASCUNHO_REDES: RascunhoRedes = {
  usuario: "",
  plataforma: "instagram",
  quantidade: String(FAIXA.perfil.padrao),
}

/** O que um formulário recebe para ler e mudar o próprio rascunho. */
export interface ComRascunho<R> {
  valor: R
  aoMudar: (parcial: Partial<R>) => void
}
