import { totalDeInteracoes } from "./pontos"
import type { gostoContas } from "./schema"
import { classeEfetiva } from "./sugestao"
import type { Ligacao } from "./ligacao"
import type { ContaGosto } from "./tipos"

/** As contas na forma que a tela lê, e como se filtram e se ordenam. Funções puras: o banco fica em dados.ts. */

export type LinhaDeConta = typeof gostoContas.$inferSelect

/** O que o banco soma, por conta, dos itens já classificados. */
export interface AgregadoDeClassificacao {
  classificados: number
  pessoais: number
  /** Dos classificados, os de natureza `incerto`: não entram na porcentagem de conteúdo pessoal. */
  incertos: number
}

export function paraContaGosto(c: LinhaDeConta, agregado: AgregadoDeClassificacao | undefined, ligacao?: Ligacao): ContaGosto {
  const classificados = agregado?.classificados ?? 0
  // A porcentagem é entre os itens com natureza definida: `incerto` não conta nem a favor nem contra.
  const comNatureza = classificados - (agregado?.incertos ?? 0)
  return {
    id: c.id,
    usuario: c.usuario,
    nome: c.nome,
    seguidores: c.seguidores,
    seguidoresStatus: c.seguidoresStatus,
    empresa: c.empresa,
    verificada: c.verificada,
    contagens: c.contagens,
    interacoes: totalDeInteracoes(c.contagens),
    pontos: Number(c.pontos),
    ultimaInteracao: c.ultimaInteracao ? c.ultimaInteracao.toISOString() : null,
    classificados,
    pessoalPct: comNatureza >= 1 ? Math.round((100 * (agregado?.pessoais ?? 0)) / comNatureza) : null,
    sugestao: c.sugestao,
    motivos: c.sugestaoMotivos,
    decisao: c.decisao,
    classe: classeEfetiva(c.decisao, c.sugestao),
    acompanhadoId: ligacao?.acompanhadoId ?? null,
    etiquetaId: ligacao?.etiquetaId ?? null,
  }
}

export const ORDENS = ["seguidores", "pontos", "interacoes", "recentes"] as const
export type Ordem = (typeof ORDENS)[number]

export const FILTROS_DE_CLASSE = ["todas", "interesse", "relacao", "ignorar", "sem_decisao"] as const
export type FiltroDeClasse = (typeof FILTROS_DE_CLASSE)[number]

/** Para comparar texto: sem acento e em minúsculo. */
const simples = (s: string): string => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()

/** O filtro vale para a classe EFETIVA. `sem_decisao` é a conta que não tem nem decisão nem sugestão. */
export function filtrarContas(contas: ContaGosto[], filtro: { classe: FiltroDeClasse; q?: string }): ContaGosto[] {
  const busca = simples((filtro.q ?? "").trim().replace(/^@/, ""))
  return contas.filter((c) => {
    if (filtro.classe === "sem_decisao" ? c.classe !== null : filtro.classe !== "todas" && c.classe !== filtro.classe) return false
    return busca === "" || simples(c.usuario).includes(busca) || simples(c.nome ?? "").includes(busca)
  })
}

/** Desempate sempre por pontos e depois pelo @, para a ordem nunca pular de lugar entre duas chamadas. */
export function ordenarContas(contas: ContaGosto[], ordem: Ordem): ContaGosto[] {
  const desempate = (a: ContaGosto, b: ContaGosto) => b.pontos - a.pontos || a.usuario.localeCompare(b.usuario)
  const porOrdem: Record<Ordem, (a: ContaGosto, b: ContaGosto) => number> = {
    // Seguidor desconhecido vai para o fim, venha de uma conta não lida ou de uma não encontrada.
    seguidores: (a, b) => (a.seguidores === null ? 1 : 0) - (b.seguidores === null ? 1 : 0) || (b.seguidores ?? 0) - (a.seguidores ?? 0),
    pontos: (a, b) => b.pontos - a.pontos,
    interacoes: (a, b) => b.interacoes - a.interacoes,
    recentes: (a, b) => (b.ultimaInteracao ?? "").localeCompare(a.ultimaInteracao ?? ""),
  }
  return [...contas].sort((a, b) => porOrdem[ordem](a, b) || desempate(a, b))
}
