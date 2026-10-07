import { t } from "@/lib/i18n"
import { chavesDoGosto } from "./chaves"
import type {
  ContaGosto,
  PedidoDeAcompanhar,
  RespostaDeAcompanhar,
} from "./types"

/**
 * Regras puras de "Acompanhar": mandar contas do Meu gosto para Redes sociais e Pessoas e negócios. Não coleta nada e não gasta: o servidor
 * só cria o acompanhado e o perfil. Aqui moram o que a tela decide sem rede (qual controle a linha mostra, quais linhas estão enviando,
 * as frases do resultado e as consultas que mudam).
 */

/** Os nomes que a Pesquisa dá às duas telas para onde as contas vão. O texto os usa do dicionário dela, para nunca dizer um nome que ela não diz. */
export const destinosDoAcompanhar = (): { pessoas: string; redes: string } => ({
  pessoas: t("pesquisa.menu.etiquetas"),
  redes: t("pesquisa.menu.redes"),
})

/** A dica do botão de acompanhar (e a legenda dele): o que ele faz e que não coleta nem gasta. */
export const dicaDoAcompanhar = (): string =>
  `${t("gosto.acompanhar.nome")}: ${t("gosto.acompanhar.explica", destinosDoAcompanhar())}`

/** O servidor leva no máximo isto por chamada: as contas de Interesse que passam disso esperam uma nova rodada. */
export const LIMITE_POR_RODADA = 500

/** Para onde vai quem acabou de acompanhar: as etiquetas favoritas, onde cada acompanhado nasce. */
export const LINK_DOS_FAVORITOS = "/etiquetas?grupo=favoritos"

/** A página de uma etiqueta em Pessoas e negócios. */
export const linkDaEtiqueta = (etiquetaId: string): string =>
  `/etiquetas/${encodeURIComponent(etiquetaId)}`

/**
 * O que a linha mostra da ligação com a Pesquisa: `nao` é o botão de acompanhar; `com_etiqueta` é o selo que leva à etiqueta;
 * `sem_etiqueta` é o selo sem link (a conta já está em Redes sociais, mas a etiqueta ainda não nasceu ou não pôde nascer).
 */
export type SituacaoDeAcompanhar = "nao" | "com_etiqueta" | "sem_etiqueta"

export const situacaoDeAcompanhar = (
  c: Pick<ContaGosto, "acompanhadoId" | "etiquetaId">
): SituacaoDeAcompanhar =>
  c.etiquetaId ? "com_etiqueta" : c.acompanhadoId ? "sem_etiqueta" : "nao"

export const jaAcompanhada = (
  c: Pick<ContaGosto, "acompanhadoId" | "etiquetaId">
): boolean => situacaoDeAcompanhar(c) !== "nao"

/** Quantas contas uma chamada leva agora e quantas ficam para a próxima, de `n` contas de Interesse ainda não acompanhadas. */
export const rodadaDe = (n: number): { agora: number; depois: number } => ({
  agora: Math.max(0, Math.min(n, LIMITE_POR_RODADA)),
  depois: Math.max(0, n - LIMITE_POR_RODADA),
})

/** O que está a caminho: as contas pedidas uma a uma e se há um pedido de todas as de Interesse. */
export interface EmEnvio {
  ids: ReadonlySet<string>
  interesse: boolean
}

export function emEnvio(pedidos: readonly PedidoDeAcompanhar[]): EmEnvio {
  const ids = new Set<string>()
  let interesse = false
  for (const p of pedidos) {
    if ("ids" in p) for (const id of p.ids) ids.add(id)
    else interesse = true
  }
  return { ids, interesse }
}

/** A linha está enviando? Quando o pedido é o de Interesse, estão enviando as contas de Interesse que ainda não são acompanhadas. */
export const linhaEmEnvio = (conta: ContaGosto, envio: EmEnvio): boolean =>
  !jaAcompanhada(conta) &&
  (envio.ids.has(conta.id) || (envio.interesse && conta.classe === "interesse"))

/** As frases depois de enviar: a principal e, se couber, o que já estava lá e o que ficou para outra rodada. */
export function frasesDoResultado(r: RespostaDeAcompanhar): {
  principal: string
  extras: string[]
} {
  const { redes } = destinosDoAcompanhar()
  const extras: string[] = []
  if (r.criados > 0 && r.jaAcompanhados > 0)
    extras.push(
      t("gosto.acompanhar.jaEstavam", { count: r.jaAcompanhados, redes })
    )
  if (r.restantes > 0)
    extras.push(t("gosto.acompanhar.restantes", { count: r.restantes }))
  return {
    principal:
      r.criados > 0
        ? t("gosto.acompanhar.enviadas", { count: r.criados })
        : t("gosto.acompanhar.nadaNovo", { redes }),
    extras,
  }
}

/**
 * As consultas da Pesquisa que mudam quando nasce um acompanhado: Redes sociais (`perfis`) e Pessoas e negócios (`etiquetas`, `etiqueta`).
 * São as chaves de pesquisa/lib/queries.ts. A lista de Redes sociais e a de Pessoas e negócios guardam o que já viram por um minuto, e
 * sem isto a pessoa clicaria em "Ver em Pessoas e negócios" e não veria quem acabou de mandar.
 */
export const CHAVES_DA_PESQUISA = [
  ["perfis"],
  ["etiquetas"],
  ["etiqueta"],
] as const

/** Tudo o que se busca de novo depois de acompanhar: as contas (o selo), o estado (os números) e as telas da Pesquisa. */
export const chavesParaInvalidarAoAcompanhar = (): (readonly unknown[])[] => [
  chavesDoGosto.contas(),
  chavesDoGosto.estado(),
  ...CHAVES_DA_PESQUISA,
]
