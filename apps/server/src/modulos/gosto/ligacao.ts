import type { Classe, Sugestao } from "./tipos"
import { classeEfetiva } from "./sugestao"

/**
 * A ligação do Meu gosto com a Pesquisa. Uma conta é "acompanhada" quando o projeto tem um perfil do Instagram com o mesmo @ ligado a um
 * acompanhado (a conta de Redes sociais, que também é uma etiqueta em Pessoas e negócios). Funções puras: as consultas moram em dados.ts
 * e a escrita em acompanhar.ts. Nada aqui coleta nem gasta.
 */

/** O que a Pesquisa sabe de um perfil do Instagram do projeto. `acompanhadoId` nulo é um perfil solto, sem acompanhado. */
export interface PerfilDaPesquisa {
  id: string
  usuario: string
  acompanhadoId: string | null
  /** A etiqueta do acompanhado (Pessoas e negócios). Nula enquanto a sincronização não a criou. */
  etiquetaId: string | null
}

/** O que a conta do Meu gosto mostra da Pesquisa. */
export interface Ligacao {
  acompanhadoId: string
  etiquetaId: string | null
}

/** No máximo isto de contas por chamada de `{ classe }`: o resto fica para uma nova rodada. */
export const LIMITE_POR_CHAMADA = 500

/** O Meu gosto guarda o @ em minúsculo e a Pesquisa guarda como foi digitado: para comparar, vale o minúsculo. */
export const chaveDoUsuario = (usuario: string): string => usuario.trim().toLowerCase()

/** O nome com que a conta nasce em Redes sociais: o de exibição do Instagram, ou o @ quando ele não veio no arquivo. */
export const nomeParaAcompanhar = (conta: { usuario: string; nome: string | null }): string => conta.nome?.trim() || conta.usuario

/**
 * Os perfis que têm acompanhado, por @ em minúsculo. Sendo vários perfis do mesmo @ (o @ digitado de outro jeito), vale o primeiro que a
 * lista traz: quem chama entrega os mais antigos primeiro.
 */
export function ligacoesPorUsuario(perfis: readonly PerfilDaPesquisa[]): Map<string, Ligacao> {
  const mapa = new Map<string, Ligacao>()
  for (const p of perfis) {
    if (p.acompanhadoId === null) continue
    const chave = chaveDoUsuario(p.usuario)
    if (!mapa.has(chave)) mapa.set(chave, { acompanhadoId: p.acompanhadoId, etiquetaId: p.etiquetaId })
  }
  return mapa
}

/** Todos os perfis, por @ em minúsculo, preferindo o que já tem acompanhado (o perfil solto só vale quando não há outro). */
export function perfisPorUsuario(perfis: readonly PerfilDaPesquisa[]): Map<string, PerfilDaPesquisa> {
  const mapa = new Map<string, PerfilDaPesquisa>()
  for (const p of perfis) {
    const chave = chaveDoUsuario(p.usuario)
    const atual = mapa.get(chave)
    if (!atual || (atual.acompanhadoId === null && p.acompanhadoId !== null)) mapa.set(chave, p)
  }
  return mapa
}

export interface ContaParaContar {
  usuario: string
  decisao: Classe | null
  sugestao: Sugestao | null
}

/** Os dois números do resumo: quantas contas já são acompanhadas e quantas de classe efetiva Interesse ainda não são. */
export function contarAcompanhadas(contas: readonly ContaParaContar[], ligacoes: ReadonlyMap<string, Ligacao>): { acompanhadas: number; interesseSemAcompanhar: number } {
  let acompanhadas = 0
  let interesseSemAcompanhar = 0
  for (const c of contas) {
    if (ligacoes.has(chaveDoUsuario(c.usuario))) acompanhadas += 1
    else if (classeEfetiva(c.decisao, c.sugestao) === "interesse") interesseSemAcompanhar += 1
  }
  return { acompanhadas, interesseSemAcompanhar }
}

export interface ContaParaAcompanhar extends ContaParaContar {
  id: string
  nome: string | null
  pontos: number
}

/** As contas de Interesse que ainda não são acompanhadas, as de mais pontos primeiro, até o limite da chamada. `restantes` são as que ficaram para depois. */
export function escolherInteresse<C extends ContaParaAcompanhar>(contas: readonly C[], ligacoes: ReadonlyMap<string, Ligacao>, limite = LIMITE_POR_CHAMADA): { escolhidas: C[]; restantes: number } {
  const candidatas = contas
    .filter((c) => classeEfetiva(c.decisao, c.sugestao) === "interesse" && !ligacoes.has(chaveDoUsuario(c.usuario)))
    .sort((a, b) => b.pontos - a.pontos || a.usuario.localeCompare(b.usuario))
  return { escolhidas: candidatas.slice(0, limite), restantes: Math.max(0, candidatas.length - limite) }
}

/** O que fazer com uma conta: nada (já é acompanhada), ligar o perfil solto a um acompanhado novo, ou criar o acompanhado e o perfil. */
export interface Plano<C> {
  /** Já acompanhadas: perfil com acompanhado. */
  jaAcompanhadas: { conta: C; etiquetaId: string | null }[]
  /** O perfil existe sem acompanhado: nasce o acompanhado e o perfil se liga a ele. */
  ligar: { conta: C; perfilId: string }[]
  /** Não há perfil: nascem o acompanhado e o perfil. */
  criar: { conta: C }[]
}

/**
 * Decide, conta a conta, o que a chamada faz. Um @ repetido na lista conta uma vez só (a primeira vez que aparece).
 */
export function planejarAcompanhar<C extends { usuario: string }>(contas: readonly C[], perfis: ReadonlyMap<string, PerfilDaPesquisa>): Plano<C> {
  const plano: Plano<C> = { jaAcompanhadas: [], ligar: [], criar: [] }
  const vistos = new Set<string>()
  for (const conta of contas) {
    const chave = chaveDoUsuario(conta.usuario)
    if (vistos.has(chave)) continue
    vistos.add(chave)
    const perfil = perfis.get(chave)
    if (!perfil) plano.criar.push({ conta })
    else if (perfil.acompanhadoId === null) plano.ligar.push({ conta, perfilId: perfil.id })
    else plano.jaAcompanhadas.push({ conta, etiquetaId: perfil.etiquetaId })
  }
  return plano
}
