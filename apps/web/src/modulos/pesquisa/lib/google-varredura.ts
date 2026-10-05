import { PAGINAS_POR_LEITURA_MAX, estaVarrendo, podeMarcarParaLer, type BuscaDetalhe, type EstimativaVarredura, type PaginaDaBusca, type PrecoDaPagina, type TipoDePagina } from "./google"

/**
 * Regras puras da varredura barata e dos filtros da aba Páginas. A varredura abre as páginas e acha, por código,
 * checkout, WhatsApp e preço; a tela só decide o que mostrar com isso.
 */

/** Tipos que a varredura pula: não vendem nada que valha abrir. Página sem tipo (ainda não classificada) entra. */
const FORA_DA_VARREDURA: readonly TipoDePagina[] = ["rede_social", "fora_do_assunto", "marketplace"]

export const entraNaVarredura = (p: Pick<PaginaDaBusca, "tipo">) => p.tipo === null || !FORA_DA_VARREDURA.includes(p.tipo)

/**
 * Páginas que uma varredura nova pegaria: as relevantes que ninguém abriu e as que falharam sem texto guardado.
 * Falhou com texto (falhou na descrição, não na abertura) fica de fora: varrer de novo cobraria por um texto que já está no banco.
 * Varrida, lida ou em andamento também ficam de fora (a mesma regra do servidor).
 */
export const paginasParaVarrer = (paginas: PaginaDaBusca[]) =>
  paginas.filter((p) => entraNaVarredura(p) && (p.statusLeitura === "nao_lida" || (p.statusLeitura === "falhou" && !p.temTexto)))

type EstadoDaBusca = Pick<BuscaDetalhe, "paginas" | "progresso">

/**
 * Dá para pedir uma varredura agora? Só com a busca parada (nada sendo buscado, classificado, varrido, lido ou resumido)
 * e com página relevante ainda por abrir. Esperar a classificação evita pagar por página que ia ser pulada.
 */
export function podeOferecerVarredura(d: EstadoDaBusca): boolean {
  const p = d.progresso
  if (p.buscando || p.classificando || p.lendo > 0 || p.gerandoSintese) return false
  if (d.paginas.some(estaVarrendo)) return false
  return paginasParaVarrer(d.paginas).length > 0
}

/**
 * O botão de varrer aparece quando dá para varrer e, já com o custo calculado, o servidor confirma que há página a abrir.
 * Enquanto o custo não chegou, aparece (desligado, com "calculando"), para a faixa não pular de tamanho.
 */
export const mostrarBotaoDeVarrer = (d: EstadoDaBusca, estimativa?: Pick<EstimativaVarredura, "paginas">) =>
  podeOferecerVarredura(d) && (estimativa === undefined || estimativa.paginas > 0)

export type FiltroDePagina = "todas" | "checkout" | "whatsapp" | "preco"
export const FILTROS_DE_PAGINA: readonly FiltroDePagina[] = ["todas", "checkout", "whatsapp", "preco"]

export const temCheckout = (p: Pick<PaginaDaBusca, "links">) => (p.links.checkout?.length ?? 0) > 0
export const temWhatsapp = (p: Pick<PaginaDaBusca, "links">) => (p.links.whatsapp?.length ?? 0) > 0

const comValor = (x: PrecoDaPagina) => x.valorCentavos !== null && x.valorCentavos > 0
export const temPreco = (p: Pick<PaginaDaBusca, "precos">) => p.precos.some(comValor)

/** A varredura ou a leitura já abriu esta página? Só então os filtros e os selos têm o que dizer. */
export const foiOlhada = (p: Pick<PaginaDaBusca, "statusLeitura" | "varridaEm">) =>
  p.varridaEm !== null || p.statusLeitura === "varrida" || p.statusLeitura === "lida"

export const mostrarFiltros = (paginas: PaginaDaBusca[]) => paginas.some(foiOlhada)

const TESTES: Record<Exclude<FiltroDePagina, "todas">, (p: PaginaDaBusca) => boolean> = {
  checkout: temCheckout,
  whatsapp: temWhatsapp,
  preco: temPreco,
}

export const filtrarPaginas = (paginas: PaginaDaBusca[], filtro: FiltroDePagina) => (filtro === "todas" ? paginas : paginas.filter(TESTES[filtro]))

export function contagemPorFiltro(paginas: PaginaDaBusca[]): Record<FiltroDePagina, number> {
  return {
    todas: paginas.length,
    checkout: paginas.filter(temCheckout).length,
    whatsapp: paginas.filter(temWhatsapp).length,
    preco: paginas.filter(temPreco).length,
  }
}

/** Plataforma do primeiro checkout achado ("Hotmart", "Kiwify"...). Vazio quando a página não tem, ou o servidor não soube o nome. */
export const plataformaDoCheckout = (p: Pick<PaginaDaBusca, "links">): string => p.links.checkout?.find((c) => c.plataforma.trim())?.plataforma.trim() ?? ""

/** Reais, no jeito que a página escreve: "R$ 97" quando é valor redondo, "R$ 9,70" e "R$ 1.497" nos outros. */
export function formatarReais(centavos: number): string {
  const redondo = centavos % 100 === 0
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: redondo ? 0 : 2, maximumFractionDigits: 2 }).format(centavos / 100)
}

/**
 * O menor preço que a página mostra, já escrito. Parcela não é preço da compra ("12x de R$ 9,70"), então só entra se a página
 * não mostra outro valor; nesse caso sai o texto da parcela como está na página. Sem valor nenhum: nada.
 */
export function menorPreco(precos: PrecoDaPagina[]): string | null {
  const valor = (x: PrecoDaPagina) => x.valorCentavos ?? Infinity
  const menor = (lista: PrecoDaPagina[]) => lista.reduce<PrecoDaPagina | null>((m, x) => (m === null || valor(x) < valor(m) ? x : m), null)
  const cheio = menor(precos.filter((x) => comValor(x) && x.tipo !== "parcela"))
  if (cheio) return formatarReais(valor(cheio))
  return menor(precos.filter((x) => comValor(x) && x.tipo === "parcela"))?.texto.trim() || null
}

/**
 * Ids das páginas com checkout que ainda dá para marcar para a leitura funda, na ordem do Google, até o máximo de uma leitura.
 * `total` diz quantas havia antes do corte.
 */
export function idsComCheckout(paginas: PaginaDaBusca[], max = PAGINAS_POR_LEITURA_MAX) {
  const todas = paginas.filter((p) => podeMarcarParaLer(p) && temCheckout(p)).sort((a, b) => a.posicao - b.posicao)
  return { ids: todas.slice(0, max).map((p) => p.id), total: todas.length }
}
