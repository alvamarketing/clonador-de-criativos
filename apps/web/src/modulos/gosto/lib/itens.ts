import { localeAtual, t } from "@/lib/i18n"
import type { Contagens, ItensDaConta, TipoInteracao } from "./types"

/**
 * Regras puras do painel "Ver os conteúdos" de uma conta: a ordem dos rótulos, o corte da legenda, as hashtags à vista e as frases do que o
 * app não guarda. Sem React nem rede. O servidor entrega os itens já na ordem certa; aqui moram só as decisões de texto.
 */

/** A ordem em que os tipos aparecem nos chips: a mesma da lista, com o que a pessoa guardou ou escreveu primeiro. */
export const ORDEM_DOS_TIPOS: readonly TipoInteracao[] = [
  "salvo",
  "comentario",
  "curtida",
  "video_assistido",
  "post_visto",
  "visto",
  "story_curtido",
]

/** Os chips de contagem do cabeçalho do painel: só os tipos que a conta tem, na ordem acima. */
export const chipsDaConta = (
  porTipo: Contagens
): { tipo: TipoInteracao; n: number }[] =>
  ORDEM_DOS_TIPOS.flatMap((tipo) => {
    const n = porTipo[tipo] ?? 0
    return n > 0 ? [{ tipo, n }] : []
  })

/** A legenda mostrada de uma vez: "ver mais" abre o resto. */
export const LEGENDA_CURTA_MAX = 280

/** Quantos caracteres antes do corte ainda valem para recuar até o fim de uma palavra. */
const FOLGA_DO_CORTE = 40

/**
 * Os primeiros `max` caracteres da legenda, sem cortar uma palavra ao meio (recua até o último espaço, se ele estiver perto do corte) e com
 * reticências no fim. Conta por caractere, não por byte: um emoji vale um. Legenda que cabe volta inteira, só sem os espaços das pontas.
 */
export function cortarLegenda(
  legenda: string,
  max = LEGENDA_CURTA_MAX
): { curta: string; cortada: boolean } {
  const texto = legenda.trim()
  const letras = Array.from(texto)
  if (letras.length <= max) return { curta: texto, cortada: false }
  let corte = letras.slice(0, max)
  const ultimoEspaco = corte.findLastIndex((c) => /\s/.test(c))
  if (ultimoEspaco >= max - FOLGA_DO_CORTE && ultimoEspaco > 0)
    corte = corte.slice(0, ultimoEspaco)
  return { curta: `${corte.join("").trimEnd()}…`, cortada: true }
}

/** Até quantas hashtags cada item mostra. */
export const HASHTAGS_NO_ITEM = 6

/** As hashtags à vista (sem o # e sem repetição, as primeiras `max`) e quantas ficaram de fora. */
export function hashtagsDoItem(
  hashtags: readonly string[],
  max = HASHTAGS_NO_ITEM
): { visiveis: string[]; restantes: number } {
  const unicas = [
    ...new Set(
      hashtags.map((h) => h.trim().replace(/^#+/, "")).filter((h) => h !== "")
    ),
  ]
  return {
    visiveis: unicas.slice(0, max),
    restantes: Math.max(0, unicas.length - max),
  }
}

/** Quantos stories curtidos e comentários a conta tem: o que o app conta e não guarda. */
export const semConteudoDe = (
  porTipo: Contagens
): { stories: number; comentarios: number } => ({
  stories: porTipo.story_curtido ?? 0,
  comentarios: porTipo.comentario ?? 0,
})

/**
 * "79 stories curtidos e 3 comentários: o app não guarda o conteúdo deles. Stories somem em 24 horas." Nulo quando a conta não tem nenhum dos dois.
 * O "e" vem do idioma da tela. Vale o `semConteudo` do servidor para decidir se a frase existe, e a contagem por tipo para escrevê-la.
 */
export function avisoDoQueNaoSeGuarda(
  r: Pick<ItensDaConta, "porTipo" | "semConteudo">
): string | null {
  if (r.semConteudo <= 0) return null
  const { stories, comentarios } = semConteudoDe(r.porTipo)
  const partes = [
    ...(stories > 0 ? [t("gosto.itens.storiesCurtidos", { count: stories })] : []),
    ...(comentarios > 0
      ? [t("gosto.contagem.comentario", { count: comentarios })]
      : []),
  ]
  if (partes.length === 0) return null
  const quais = new Intl.ListFormat(localeAtual(), {
    style: "long",
    type: "conjunction",
  }).format(partes)
  const frase = t("gosto.itens.semConteudo", {
    count: stories + comentarios,
    quais,
  })
  return stories > 0 ? `${frase} ${t("gosto.itens.storiesSomem")}` : frase
}

/**
 * Por que a lista veio vazia: a conta só tem stories curtidos, só comentários, os dois, ou nada guardado (uma conta que a pessoa decidiu
 * e que ficou sem itens depois de uma nova importação).
 */
export type MotivoDoVazio =
  | "so_stories"
  | "so_comentarios"
  | "stories_e_comentarios"
  | "nada"

export function motivoDoVazio(porTipo: Contagens): MotivoDoVazio {
  const { stories, comentarios } = semConteudoDe(porTipo)
  if (stories > 0 && comentarios > 0) return "stories_e_comentarios"
  if (stories > 0) return "so_stories"
  if (comentarios > 0) return "so_comentarios"
  return "nada"
}

/** "Mostrando 200 de 340": só quando a conta tem mais itens do que a lista traz. */
export const passouDoLimite = (itens: number, total: number): boolean =>
  total > itens
