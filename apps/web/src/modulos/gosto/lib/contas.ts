import type { Classe, ContaGosto, EstadoGosto } from "./types"

/** Regras puras da lista de contas: filtro, busca, ordem, contagens e as mudanças de decisão que a tela faz antes de o servidor responder. */

export type OrdemDasContas = "seguidores" | "pontos" | "interacoes" | "recentes"
export const ORDENS: readonly OrdemDasContas[] = [
  "seguidores",
  "pontos",
  "interacoes",
  "recentes",
]
export const ORDEM_PADRAO: OrdemDasContas = "seguidores"

export type FiltroDeClasse = "todas" | Classe | "sem_decisao"
export const FILTROS: readonly FiltroDeClasse[] = [
  "todas",
  "interesse",
  "relacao",
  "ignorar",
  "sem_decisao",
]

/** O servidor devolve no máximo isto por pedido. A tela pede tudo de uma vez e filtra aqui. */
export const LIMITE_DE_CONTAS = 1000

/** A classe que vale: a decisão da pessoa, ou a sugestão. A sugestão nunca decide sozinha, mas é o que a lista mostra até a pessoa decidir. */
export const classeEfetiva = (
  c: Pick<ContaGosto, "decisao" | "sugestao">
): Classe | null => c.decisao ?? c.sugestao

/** Minúsculas, sem acento e sem o @ do começo: "  @Maria.Évora " vira "maria.evora". */
export const normalizarBusca = (texto: string): string =>
  texto
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .trim()
    .replace(/^@+/, "")

/** A conta entra no filtro? "Sem decisão" é a conta que não tem nem decisão nem sugestão. */
function passaNoFiltro(c: ContaGosto, filtro: FiltroDeClasse): boolean {
  const classe = classeEfetiva(c)
  if (filtro === "todas") return true
  if (filtro === "sem_decisao") return classe === null
  return classe === filtro
}

export function filtrarContas(
  contas: readonly ContaGosto[],
  filtro: FiltroDeClasse,
  busca = ""
): ContaGosto[] {
  const termo = normalizarBusca(busca)
  return contas.filter((c) => {
    if (!passaNoFiltro(c, filtro)) return false
    if (!termo) return true
    return (
      normalizarBusca(c.usuario).includes(termo) ||
      normalizarBusca(c.nome ?? "").includes(termo)
    )
  })
}

const dataEmMs = (iso: string | null) => (iso ? Date.parse(iso) || 0 : 0)

/** Maior primeiro. Seguidores desconhecidos vão para o fim, e o empate se desfaz por pontos e depois pelo @. */
export function ordenarContas(
  contas: readonly ContaGosto[],
  ordem: OrdemDasContas
): ContaGosto[] {
  const porPontos = (a: ContaGosto, b: ContaGosto) =>
    b.pontos - a.pontos || a.usuario.localeCompare(b.usuario)
  const comparar: Record<
    OrdemDasContas,
    (a: ContaGosto, b: ContaGosto) => number
  > = {
    seguidores: (a, b) => {
      if (a.seguidores === null && b.seguidores === null) return porPontos(a, b)
      if (a.seguidores === null) return 1
      if (b.seguidores === null) return -1
      return b.seguidores - a.seguidores || porPontos(a, b)
    },
    pontos: porPontos,
    interacoes: (a, b) => b.interacoes - a.interacoes || porPontos(a, b),
    recentes: (a, b) =>
      dataEmMs(b.ultimaInteracao) - dataEmMs(a.ultimaInteracao) ||
      porPontos(a, b),
  }
  return [...contas].sort(comparar[ordem])
}

export type ContagemPorFiltro = Record<FiltroDeClasse, number>

/** Quantas contas cada chip mostra, pela classe efetiva. */
export function contarPorFiltro(
  contas: readonly ContaGosto[]
): ContagemPorFiltro {
  const n: ContagemPorFiltro = {
    todas: contas.length,
    interesse: 0,
    relacao: 0,
    ignorar: 0,
    sem_decisao: 0,
  }
  for (const c of contas) {
    const classe = classeEfetiva(c)
    if (classe === null) n.sem_decisao += 1
    else n[classe] += 1
  }
  return n
}

/** Contas que o botão "Aceitar sugestões" muda: sem decisão da pessoa e com sugestão. */
export const comSugestaoPendente = (
  contas: readonly ContaGosto[]
): ContaGosto[] =>
  contas.filter((c) => c.decisao === null && c.sugestao !== null)

/** A conta com a decisão nova, e a classe efetiva refeita. Decisão nula devolve a conta para a sugestão. */
export const comDecisao = (
  c: ContaGosto,
  decisao: Classe | null
): ContaGosto => ({ ...c, decisao, classe: decisao ?? c.sugestao })

/**
 * A conta do painel aberto: a versão que está numa das listas agora (com a decisão e a sugestão de agora) ou, se nenhuma a traz mais
 * (o servidor filtrou a lista e a decisão a tirou dela), a última que a tela viu.
 */
export const contaDoPainel = (
  listas: readonly (readonly ContaGosto[] | undefined)[],
  ultima: ContaGosto
): ContaGosto => {
  for (const lista of listas) {
    const achada = lista?.find((c) => c.id === ultima.id)
    if (achada) return achada
  }
  return ultima
}

/** A lista depois de a pessoa decidir uma conta. As outras contas continuam o mesmo objeto (a tela não redesenha as linhas que não mudaram). */
export const aplicarDecisao = (
  contas: readonly ContaGosto[],
  id: string,
  decisao: Classe | null
): ContaGosto[] => contas.map((c) => (c.id === id ? comDecisao(c, decisao) : c))

/** A lista depois de aceitar todas as sugestões pendentes. */
export const aplicarSugestoes = (contas: readonly ContaGosto[]): ContaGosto[] =>
  contas.map((c) =>
    c.decisao === null && c.sugestao !== null ? comDecisao(c, c.sugestao) : c
  )

/** A decisão que um clique no botão `alvo` produz: clicar no que já está marcado desmarca. */
export const decisaoDoClique = (
  atual: Classe | null,
  alvo: Classe
): Classe | null => (atual === alvo ? null : alvo)

/** Quanto a tela espera a pessoa parar de digitar antes de buscar no servidor (só na lista grande). */
export const ATRASO_DA_BUSCA_MS = 300

/**
 * Onde a lista é filtrada, buscada e ordenada. Até o limite do servidor, a tela carrega as contas todas e faz isso sozinha (instantâneo).
 * Com mais contas do que couberam numa resposta, filtrar só as carregadas mentiria: o pedido vai ao servidor com `classe`, `q` e `ordem`.
 * `carregadas` é nulo enquanto a lista ainda não chegou: vale o total que o resumo do estado já conhece.
 */
export type ModoDaLista = "cliente" | "servidor"

export const modoDaLista = (
  total: number,
  carregadas: number | null
): ModoDaLista =>
  total > (carregadas ?? LIMITE_DE_CONTAS) ? "servidor" : "cliente"

/** Os números que a tela mostra: os chips de filtro e o "Aceitar sugestões (N)". */
export interface NumerosDaLista {
  chips: ContagemPorFiltro
  /** Quantas contas o botão "Aceitar sugestões" muda. */
  aceitaveis: number
}

/**
 * Na lista toda carregada, os números saem da própria lista (certos na hora, também depois de uma decisão que ainda não voltou do servidor).
 * Na lista grande, a lista carregada não é o todo: os números vêm do resumo do estado, que o servidor conta sobre todas as contas.
 */
export function numerosDaLista(
  modo: ModoDaLista,
  contas: readonly ContaGosto[],
  resumo: Pick<
    EstadoGosto["resumo"],
    | "contas"
    | "interesse"
    | "relacao"
    | "ignorar"
    | "semDecisao"
    | "comSugestao"
  >
): NumerosDaLista {
  if (modo === "cliente")
    return {
      chips: contarPorFiltro(contas),
      aceitaveis: comSugestaoPendente(contas).length,
    }
  return {
    chips: {
      todas: resumo.contas,
      interesse: resumo.interesse,
      relacao: resumo.relacao,
      ignorar: resumo.ignorar,
      sem_decisao: resumo.semDecisao,
    },
    aceitaveis: resumo.comSugestao,
  }
}

/**
 * Para onde vai o foco quando a conta decidida some da lista (o filtro ativo não a mostra mais): a próxima que continua na lista, ou, se
 * era a última, a anterior. Nulo quando ela continua à vista ou não sobrou nenhuma.
 */
export function idDoProximoFoco(
  antes: readonly string[],
  depois: readonly string[],
  removido: string
): string | null {
  if (depois.includes(removido)) return null
  const i = antes.indexOf(removido)
  if (i < 0) return null
  const restam = new Set(depois)
  for (let j = i + 1; j < antes.length; j++)
    if (restam.has(antes[j]!)) return antes[j]!
  for (let j = i - 1; j >= 0; j--) if (restam.has(antes[j]!)) return antes[j]!
  return null
}

/** O que a tela pede ao servidor na lista de contas. */
export interface PedidoDeContas {
  ordem?: OrdemDasContas
  classe?: FiltroDeClasse
  q?: string
}

/** A parte da consulta do endereço: sempre com o limite; a busca só entra quando há texto (sem espaços nas pontas). */
export function consultaDasContas(pedido: PedidoDeContas = {}): string {
  const consulta = new URLSearchParams({
    ordem: pedido.ordem ?? ORDEM_PADRAO,
    classe: pedido.classe ?? "todas",
    limite: String(LIMITE_DE_CONTAS),
  })
  const q = pedido.q?.trim()
  if (q) consulta.set("q", q)
  return consulta.toString()
}
