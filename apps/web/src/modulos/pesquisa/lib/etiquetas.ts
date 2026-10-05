import type {
  ContagensDeEtiqueta,
  Etiqueta,
  EtiquetaResumo,
  TipoDeEtiqueta,
} from "./types"

/** Lógica pura das etiquetas (pessoas e negócios): filtros, selos e o parâmetro da URL. Sem React, para testar fácil. */

/** De qual tela é a barra de etiquetas. Cada tela conta só os itens dela. "pedidos" é a tela Anúncios: pedidos por palavra e por site juntos. */
export type ListaDeEtiquetas =
  | "pedidos"
  | "anuncios"
  | "concorrentes"
  | "buscas"
  | "organico"
  | "criativos"

export type FiltroDeTipo = "todos" | TipoDeEtiqueta

/** Com mais etiquetas que isto a barra ganha um campo de busca. */
export const LIMITE_PARA_BUSCA = 10
/** Quantos chips a barra mostra antes de pedir "mostrar todas". */
export const CHIPS_VISIVEIS = 20
/** Quantos selos um cartão mostra. O resto vira "+N". */
export const SELOS_VISIVEIS = 3

// ── URL ────────────────────────────────────────────────────────────────────────────────────────────────────────────

export const PARAM_ETIQUETA = "etiqueta"

const FORMATO_DE_ID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** O servidor identifica etiqueta por uuid. Qualquer outra coisa na URL não pode existir. */
export const ehIdDeEtiqueta = (valor: string): boolean =>
  FORMATO_DE_ID.test(valor)

/** A etiqueta escolhida na URL (?etiqueta=...), ou nada. */
export function lerEtiquetaDaUrl(params: URLSearchParams): string | undefined {
  const valor = params.get(PARAM_ETIQUETA)?.trim()
  return valor ? valor : undefined
}

/** Uma cópia dos parâmetros com a etiqueta trocada (ou tirada, com nulo). Os outros parâmetros ficam como estão. */
export function escreverEtiquetaNaUrl(
  params: URLSearchParams,
  id: string | null | undefined
): URLSearchParams {
  const novo = new URLSearchParams(params)
  if (id) novo.set(PARAM_ETIQUETA, id)
  else novo.delete(PARAM_ETIQUETA)
  return novo
}

/** Clicar na etiqueta que já está escolhida desmarca. Devolve o que a URL deve guardar. */
export const alternarEtiqueta = (
  atual: string | undefined,
  clicada: string
): string | null => (atual === clicada ? null : clicada)

/** O endereço de uma lista, levando junto a etiqueta escolhida (?etiqueta=...) quando há. Os outros parâmetros não vão. */
export const enderecoComEtiqueta = (
  caminho: string,
  params: URLSearchParams
): string => {
  const etiqueta = lerEtiquetaDaUrl(params)
  return etiqueta
    ? `${caminho}?${escreverEtiquetaNaUrl(new URLSearchParams(), etiqueta)}`
    : caminho
}

/** O parâmetro que vai ao servidor: só um uuid. Lixo na URL não vira filtro (a barra avisa que a etiqueta não existe). */
export const etiquetaParaServidor = (
  etiqueta: string | undefined
): string | undefined =>
  etiqueta && ehIdDeEtiqueta(etiqueta) ? etiqueta : undefined

/** "?a=1&b=2" a partir dos parâmetros que têm valor, ou "" quando não há nenhum. */
export function textoDeConsulta(
  params: Record<string, string | undefined>
): string {
  const q = new URLSearchParams()
  for (const [chave, valor] of Object.entries(params))
    if (valor) q.set(chave, valor)
  const texto = q.toString()
  return texto ? `?${texto}` : ""
}

/** A chave de uma consulta de lista. Sem filtro ela é a de sempre, então o cache das outras telas continua valendo. */
export const chaveComEtiqueta = (
  base: readonly unknown[],
  etiqueta: string | undefined
): readonly unknown[] => (etiqueta ? [...base, etiqueta] : base)

// ── Barra de chips ─────────────────────────────────────────────────────────────────────────────────────────────────

/** Texto comparável: minúsculas e sem acento, para "negocio" achar "Negócio". */
export const normalizar = (texto: string): string =>
  texto.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim()

/** Quais contagens da etiqueta entram em cada lista. */
const CONTAGENS_DA_LISTA: Record<
  ListaDeEtiquetas,
  readonly (keyof ContagensDeEtiqueta)[]
> = {
  pedidos: ["anuncios", "concorrentes"],
  anuncios: ["anuncios"],
  concorrentes: ["concorrentes"],
  buscas: ["buscas"],
  organico: ["organico"],
  criativos: ["criativos"],
}

export const contagemNaLista = (
  e: Pick<Etiqueta, "contagens">,
  lista: ListaDeEtiquetas
): number =>
  CONTAGENS_DA_LISTA[lista].reduce((soma, tela) => soma + e.contagens[tela], 0)

/** As etiquetas que têm itens nesta lista. As ocultas não entram. */
export const candidatasDaLista = (
  todas: Etiqueta[],
  lista: ListaDeEtiquetas
): Etiqueta[] => todas.filter((e) => !e.oculta && contagemNaLista(e, lista) > 0)

/** O seletor "Todos | Pessoas | Negócios" só faz sentido quando há as duas espécies. */
export const temPessoasENegocios = (
  etiquetas: Pick<EtiquetaResumo, "tipo">[]
): boolean =>
  etiquetas.some((e) => e.tipo === "pessoa") &&
  etiquetas.some((e) => e.tipo === "negocio")

/** Filtra por tipo e por parte do nome. Etiqueta sem tipo só aparece em "todos". */
export function filtrarPorTipoEBusca<
  T extends Pick<EtiquetaResumo, "nome" | "tipo">,
>(etiquetas: T[], tipo: FiltroDeTipo, busca: string): T[] {
  const termo = normalizar(busca)
  return etiquetas.filter(
    (e) =>
      (tipo === "todos" || e.tipo === tipo) &&
      (!termo || normalizar(e.nome).includes(termo))
  )
}

/** 1 para favorita, 0 para as outras: o peso que põe as favoritas à frente. */
const pesoDaFavorita = (e: Pick<EtiquetaResumo, "favorita">): number =>
  e.favorita ? 1 : 0

/** As favoritas primeiro e, em cada grupo, as mais cheias da lista; no empate, por nome. */
export function ordenarChips(
  etiquetas: Etiqueta[],
  lista: ListaDeEtiquetas,
  locale = "pt-BR"
): Etiqueta[] {
  return [...etiquetas].sort(
    (a, b) =>
      pesoDaFavorita(b) - pesoDaFavorita(a) ||
      contagemNaLista(b, lista) - contagemNaLista(a, lista) ||
      a.nome.localeCompare(b.nome, locale)
  )
}

/**
 * Os chips da barra. A etiqueta escolhida entra sempre, mesmo sem itens nesta lista ou fora do tipo e da busca:
 * nada some em silêncio, e é ela que a pessoa clica para desmarcar.
 */
export function montarChips({
  candidatas,
  lista,
  tipo,
  busca,
  selecionada,
  locale,
}: {
  candidatas: Etiqueta[]
  lista: ListaDeEtiquetas
  tipo: FiltroDeTipo
  busca: string
  selecionada?: Etiqueta
  locale?: string
}): Etiqueta[] {
  const achadas = filtrarPorTipoEBusca(candidatas, tipo, busca)
  const todas =
    selecionada && !achadas.some((e) => e.id === selecionada.id)
      ? [...achadas, selecionada]
      : achadas
  return ordenarChips(todas, lista, locale)
}

/** Corta a fila de chips em `max`, sem nunca esconder a etiqueta escolhida. */
export function limitarChips<T extends { id: string }>(
  chips: T[],
  max: number,
  selecionadaId?: string
): { visiveis: T[]; escondidas: number } {
  if (chips.length <= max) return { visiveis: chips, escondidas: 0 }
  const primeiros = chips.slice(0, max)
  const escolhida = selecionadaId
    ? chips.find((c) => c.id === selecionadaId)
    : undefined
  const visiveis =
    escolhida && !primeiros.includes(escolhida)
      ? [...primeiros.slice(0, max - 1), escolhida]
      : primeiros
  return { visiveis, escondidas: chips.length - visiveis.length }
}

/**
 * A lista tem pelo menos um favorito? Então a barra mostra os favoritos e guarda os demais atrás do botão "Outros".
 * A etiqueta escolhida também conta: ela aparece sempre.
 */
export const listaTemFavoritos = (
  candidatas: Pick<EtiquetaResumo, "favorita">[],
  selecionada?: Pick<EtiquetaResumo, "favorita">
): boolean =>
  candidatas.some((e) => e.favorita) || Boolean(selecionada?.favorita)

/**
 * Quais chips a barra mostra e quantos ficam atrás do "Outros (N)". `chips` já vem filtrado e ordenado (favoritos primeiro).
 * Sem favorito na lista, mostra tudo e não há "Outros". Com favorito e "Outros" fechado, mostra os favoritos e a escolhida;
 * aberto, mostra tudo. N conta as etiquetas que não são favoritas nem a escolhida, igual aberto ou fechado.
 */
export function repartirChips<
  T extends Pick<EtiquetaResumo, "id" | "favorita">,
>(
  chips: T[],
  {
    temFavoritos,
    aberto,
    selecionadaId,
  }: { temFavoritos: boolean; aberto: boolean; selecionadaId?: string }
): { visiveis: T[]; outros: number } {
  if (!temFavoritos) return { visiveis: chips, outros: 0 }
  const aparece = (c: T) => c.favorita || c.id === selecionadaId
  return {
    visiveis: aberto ? chips : chips.filter(aparece),
    outros: chips.filter((c) => !aparece(c)).length,
  }
}

// ── Selos nos cartões ──────────────────────────────────────────────────────────────────────────────────────────────

/**
 * Quais selos o cartão mostra e quantos ficam no "+N" (os que sobraram aqui mais os que o servidor deixou de fora).
 * As favoritas vêm à frente, e as demais seguem na ordem que o servidor deu.
 */
export function selosDoCartao(
  etiquetas: EtiquetaResumo[] = [],
  mais = 0,
  max = SELOS_VISIVEIS
): { visiveis: EtiquetaResumo[]; restantes: number } {
  const ordenadas = [...etiquetas].sort(
    (a, b) => pesoDaFavorita(b) - pesoDaFavorita(a)
  )
  const visiveis = ordenadas.slice(0, max)
  return {
    visiveis,
    restantes: ordenadas.length - visiveis.length + Math.max(0, mais),
  }
}

// ── Lista de etiquetas (página Pessoas e negócios) ─────────────────────────────────────────────────────────────────

/** Os itens que uma etiqueta tem em cada tela, na ordem em que o cartão mostra. Só os que têm algum. */
export const TELAS_DA_ETIQUETA = [
  "organico",
  "anuncios",
  "concorrentes",
  "buscas",
  "paginas",
  "criativos",
] as const

export type TelaDaEtiqueta = (typeof TELAS_DA_ETIQUETA)[number]

export function contagensComItens(
  e: Pick<Etiqueta, "contagens">
): { tela: TelaDaEtiqueta; n: number }[] {
  return TELAS_DA_ETIQUETA.map((tela) => ({
    tela,
    n: e.contagens[tela],
  })).filter((c) => c.n > 0)
}

// ── Favoritos e os dois grupos da página Pessoas e negócios ────────────────────────────────────────────────────────

/** A etiqueta como fica depois de a estrela mudar: favoritar mostra a que estava oculta; tirar a estrela não a oculta de novo. */
export const comFavorita = <T extends Pick<Etiqueta, "favorita" | "oculta">>(
  e: T,
  favorita: boolean
): T => ({ ...e, favorita, oculta: favorita ? false : e.oculta })

/** "favoritos" são as que a pessoa acompanha; "outros", as que só apareceram nas pesquisas. */
export type GrupoDeEtiquetas = "favoritos" | "outros"

export const PARAM_GRUPO = "grupo"

const GRUPOS: readonly GrupoDeEtiquetas[] = ["favoritos", "outros"]

/** O grupo escolhido na URL (?grupo=favoritos ou ?grupo=outros), ou nada. Qualquer outro valor não vale. */
export function lerGrupoDaUrl(
  params: URLSearchParams
): GrupoDeEtiquetas | undefined {
  const valor = params.get(PARAM_GRUPO)?.trim()
  return GRUPOS.find((g) => g === valor)
}

/** Uma cópia dos parâmetros com o grupo trocado (ou tirado, com nulo). Os outros parâmetros ficam como estão. */
export function escreverGrupoNaUrl(
  params: URLSearchParams,
  grupo: GrupoDeEtiquetas | null | undefined
): URLSearchParams {
  const novo = new URLSearchParams(params)
  if (grupo) novo.set(PARAM_GRUPO, grupo)
  else novo.delete(PARAM_GRUPO)
  return novo
}

/** Separa favoritos dos outros, sem mudar a ordem de cada lado. */
export function dividirEmGrupos<T extends Pick<EtiquetaResumo, "favorita">>(
  etiquetas: T[]
): Record<GrupoDeEtiquetas, T[]> {
  return {
    favoritos: etiquetas.filter((e) => e.favorita),
    outros: etiquetas.filter((e) => !e.favorita),
  }
}

/** A página abre em Favoritos; sem favorito nenhum, abre em "Apareceram nas pesquisas". */
export const grupoPadrao = (
  etiquetas: Pick<EtiquetaResumo, "favorita">[]
): GrupoDeEtiquetas =>
  etiquetas.some((e) => e.favorita) ? "favoritos" : "outros"

/** O que a página mostra no lugar dos cartões. "lista" quando há cartões. */
export type SituacaoDoGrupo =
  | "lista"
  | "semFavoritos"
  | "todosSaoFavoritos"
  | "semEtiquetas"
  | "semResultado"

/**
 * Por que a lista de um grupo está vazia, para a página dizer a coisa certa.
 * `doGrupo` conta o grupo inteiro (sem tipo nem busca), `visiveis` o que sobrou depois dos filtros e `total` todas as etiquetas.
 */
export function situacaoDoGrupo({
  grupo,
  doGrupo,
  visiveis,
  total,
}: {
  grupo: GrupoDeEtiquetas
  doGrupo: number
  visiveis: number
  total: number
}): SituacaoDoGrupo {
  if (visiveis > 0) return "lista"
  if (doGrupo > 0) return "semResultado"
  if (grupo === "favoritos") return "semFavoritos"
  return total > 0 ? "todosSaoFavoritos" : "semEtiquetas"
}
