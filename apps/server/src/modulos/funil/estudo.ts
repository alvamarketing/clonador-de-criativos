import { and, eq, inArray } from "drizzle-orm"
import { db } from "../../db"
import { doProjeto } from "../../projeto-atual"
import { estimarLeituraDeAnuncios } from "../pesquisa/anuncios"
import { pedidoAnuncios, publicacoes, type StatusLeitura } from "../pesquisa/schema"
import { funilCandidatos, funilConcorrentes, type AnuncioDaAmostra, type EstudoDoAnuncio, type OpcoesDoFunil } from "./schema"

/**
 * O estudo dos anúncios do modo `pessoa`: os anúncios de cada oferta passam pela MESMA análise da página Anúncios (baixar a mídia, ler a
 * imagem ou o vídeo por IA, classificar). Aqui só se escolhe quais anúncios entram e se conta em que ponto estão; a análise em si é das
 * tarefas da Pesquisa.
 */

export const ANUNCIOS_POR_OFERTA_OPCOES = [3, 6, 10] as const
export const ANUNCIOS_POR_OFERTA_PADRAO = 6

export const anunciosPorOferta = (opcoes: Pick<OpcoesDoFunil, "anunciosPorOferta">) => opcoes.anunciosPorOferta ?? ANUNCIOS_POR_OFERTA_PADRAO

export interface AnuncioDoEstudo {
  id: string
  externoId: string
  formato: string
  status: StatusLeitura
  /** A oferta (concorrente do funil) a que ele pertence. */
  concorrenteId: string
}

/**
 * Os anúncios que o funil estuda: até `anunciosPorOferta` por oferta escolhida, os mais antigos primeiro (um por criativo), tirados da
 * amostra que o ranking guardou. Só há anúncio no modo `pessoa`, depois da pausa.
 */
export async function anunciosParaEstudar(funil: { id: string; pedidoId: string | null; opcoes: OpcoesDoFunil }): Promise<AnuncioDoEstudo[]> {
  if (!funil.pedidoId) return []
  const limite = anunciosPorOferta(funil.opcoes)
  const ofertas = await db
    .select({ concorrenteId: funilConcorrentes.id, metricas: funilCandidatos.metricas })
    .from(funilConcorrentes)
    .innerJoin(funilCandidatos, eq(funilCandidatos.id, funilConcorrentes.candidatoId))
    .where(eq(funilConcorrentes.funilId, funil.id))
  const daOferta = new Map<string, string>()
  for (const o of ofertas) for (const a of (o.metricas.amostra ?? []).slice(0, limite)) daOferta.set(a.id, o.concorrenteId)
  if (daOferta.size === 0) return []
  const linhas = await db
    .select({ id: publicacoes.id, externoId: publicacoes.externoId, formato: publicacoes.formato, status: publicacoes.statusLeitura })
    .from(pedidoAnuncios)
    .innerJoin(publicacoes, eq(publicacoes.id, pedidoAnuncios.publicacaoId))
    .where(and(eq(pedidoAnuncios.pedidoId, funil.pedidoId), doProjeto(publicacoes.espacoId), inArray(publicacoes.externoId, [...daOferta.keys()])))
  return linhas.map((l) => ({ id: l.id, externoId: l.externoId, formato: l.formato, status: l.status, concorrenteId: daOferta.get(l.externoId)! }))
}

export interface ResumoDoEstudo {
  total: number
  /** Já estudados (lidos por IA). */
  lidos: number
  /** Não deu para estudar (mídia que não baixou ou leitura que falhou). */
  falharam: number
  /** Em andamento na fila. */
  andando: number
  /** Ainda não mandados estudar. */
  aEstudar: number
  /** O que falta custa, em estimativa: só o que ainda não foi mandado. */
  custoUsd: number
}

export function resumoDoEstudo(alvo: AnuncioDoEstudo[]): ResumoDoEstudo {
  const aEstudar = alvo.filter((a) => a.status === "sem_leitor")
  return {
    total: alvo.length,
    lidos: alvo.filter((a) => a.status === "lida").length,
    falharam: alvo.filter((a) => a.status === "falhou").length,
    andando: alvo.filter((a) => a.status === "pendente" || a.status === "lendo").length,
    aEstudar: aEstudar.length,
    custoUsd: estimarLeituraDeAnuncios(aEstudar.map((a) => a.formato)),
  }
}

const corta = (v: unknown, n: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, n) : "")
const juntaTrechos = (v: unknown, n: number) =>
  Array.isArray(v) ? corta(v.map((x) => (x && typeof x === "object" ? corta((x as { texto?: unknown }).texto, n) : "")).filter(Boolean).join(" | "), n) : ""

/** O estudo (a leitura por IA e os rótulos) dos anúncios do pedido, lido do próprio anúncio: o mesmo que a página Anúncios mostra. */
export async function estudosDosAnuncios(pedidoId: string, externoIds: string[]): Promise<Map<string, EstudoDoAnuncio>> {
  const saida = new Map<string, EstudoDoAnuncio>()
  if (externoIds.length === 0) return saida
  const linhas = await db
    .select({ externoId: publicacoes.externoId, status: publicacoes.statusLeitura, leitura: publicacoes.leitura, rotulos: publicacoes.rotulos })
    .from(pedidoAnuncios)
    .innerJoin(publicacoes, eq(publicacoes.id, pedidoAnuncios.publicacaoId))
    .where(and(eq(pedidoAnuncios.pedidoId, pedidoId), doProjeto(publicacoes.espacoId), inArray(publicacoes.externoId, externoIds)))
  for (const l of linhas) {
    const r = (l.leitura ?? {}) as Record<string, unknown>
    saida.set(l.externoId, {
      status: l.status,
      resumo: corta(r.resumo, 300),
      gancho: corta(r.gancho, 200),
      fala: juntaTrechos(r.fala, 400),
      textoNaTela: juntaTrechos(r.textoNaTela, 400),
      descricaoVisual: corta(r.descricaoVisual, 400),
      cta: corta(r.cta, 120),
      rotulos: (Array.isArray(l.rotulos) ? l.rotulos : []).filter((x): x is string => typeof x === "string").slice(0, 12),
    })
  }
  return saida
}

/** Põe o estudo em cada anúncio da amostra (muda os objetos que recebe). */
export async function anexarEstudos(pedidoId: string, amostras: AnuncioDaAmostra[]): Promise<void> {
  const estudos = await estudosDosAnuncios(pedidoId, amostras.map((a) => a.id))
  for (const a of amostras) {
    const e = estudos.get(a.id)
    if (e) a.estudo = e
  }
}
