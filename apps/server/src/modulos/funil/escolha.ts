import { ehHostDeCheckout, ehRedeSocial } from "../pesquisa/google"
import { TIPOS_QUE_VENDEM, type TipoDePagina } from "../pesquisa/google-tipos"
import { marcaDoDominio } from "../pesquisa/etiquetas-chaves"
import { dominioRegistravel, pareceCheckoutOuEncurtado } from "./destino"

/** O que a escolha precisa saber de cada página que o Google listou. */
export interface PaginaParaEscolha {
  id: string
  /** A posição no Google (1 é a primeira). */
  posicao: number
  dominio: string
  /** O endereço da página, quando se sabe: com ele a escolha também recusa o que parece checkout ou link encurtado pelo caminho. Sem ele, só vale o domínio. */
  url?: string
  /** Em branco quando o Jev não classificou (sem a chave, ou com confiança baixa). */
  tipo: TipoDePagina | null
}

export interface ConcorrenteEscolhido {
  paginaId: string
  dominio: string
  posicao: number
}

/** Páginas desses tipos nunca são concorrentes: não vendem a mesma coisa, ou nem têm a ver com o assunto. */
const TIPOS_QUE_NUNCA_ENTRAM: readonly TipoDePagina[] = ["rede_social", "marketplace", "fora_do_assunto"]

/** Quem vende ou capta contato (`venda_direta` e `captura`) vem antes; o resto (blog, comparador, institucional, tipo em branco) só completa a lista. */
const faixaDoTipo = (tipo: TipoDePagina | null) => (tipo !== null && TIPOS_QUE_VENDEM.includes(tipo) ? 0 : 1)

/**
 * Escolhe até `n` concorrentes entre as páginas de uma busca, só por código e sem gastar nada:
 * - um concorrente por negócio: domínios do mesmo negócio (`loja.com.br` e `www.loja.com`, `curso.loja.com.br`) contam uma vez só;
 * - `rede_social`, `marketplace` e `fora_do_assunto` nunca entram, nem o host de uma plataforma de pagamento (a lista de checkouts da
 *   Pesquisa), e um domínio sem marca (plataforma de página, governo, nome curto demais) também não: não é um concorrente, é o lugar
 *   onde ele está;
 * - quem vende (`venda_direta`, `captura`) vem antes dos outros tipos, e dentro de cada faixa vale a posição no Google;
 * - a página de cada concorrente é a melhor dele por essa mesma ordem: uma página de venda mais abaixo na lista vence um blog do mesmo
 *   domínio que apareceu mais acima, porque é o funil de venda que o mapa quer mostrar.
 * A ordem do resultado é a ordem dos concorrentes no mapa.
 */
export function escolherConcorrentes(paginas: PaginaParaEscolha[], n: number): ConcorrenteEscolhido[] {
  if (n < 1) return []
  const candidatas = paginas
    .flatMap((p) => {
      if (p.tipo !== null && TIPOS_QUE_NUNCA_ENTRAM.includes(p.tipo)) return []
      const dominio = p.dominio.toLowerCase().replace(/^www\./, "")
      if (ehRedeSocial(dominio)) return []
      // Página de checkout nunca é concorrente (e o funil nunca a abre): o host de qualquer plataforma de pagamento fica de fora, ainda que
      // o domínio dele tenha "marca" para as etiquetas.
      if (ehHostDeCheckout(dominio)) return []
      // Um subdomínio `pay.`/`checkout.`, um caminho `/checkout` ou um link encurtado também não é a página de venda de ninguém.
      if (pareceCheckoutOuEncurtado(p.url ?? dominio) !== null) return []
      const marca = marcaDoDominio(dominio)
      return marca ? [{ pagina: p, dominio, chave: marca.chave, faixa: faixaDoTipo(p.tipo) }] : []
    })
    .sort((a, b) => a.faixa - b.faixa || a.pagina.posicao - b.pagina.posicao || a.pagina.id.localeCompare(b.pagina.id))

  const escolhidos: ConcorrenteEscolhido[] = []
  const vistos = new Set<string>()
  for (const c of candidatas) {
    if (vistos.has(c.chave)) continue
    vistos.add(c.chave)
    escolhidos.push({ paginaId: c.pagina.id, dominio: c.dominio, posicao: c.pagina.posicao })
    if (escolhidos.length === n) break
  }
  return escolhidos
}

/**
 * O domínio que o pedido de anúncios pesquisa: o registrável (`lp.cursohof.com.br` vira `cursohof.com.br`), porque os anúncios do negócio
 * levam a qualquer página dele, e a busca por site da Pesquisa casa o domínio e os subdomínios dele (`levaAoSite`). Quando não há domínio
 * registrável (host de construtor de páginas, em que o negócio é o subdomínio: `joao.lowify.com.br`), vale o próprio host.
 */
export function dominioDoPedidoDeAnuncios(host: string): string {
  return dominioRegistravel(host)
}
