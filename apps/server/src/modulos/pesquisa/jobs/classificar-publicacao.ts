import { and, eq, isNull } from "drizzle-orm"
import { db, ESPACO_PADRAO } from "../../../db"
import { custos } from "../../../db/schema"
import { t } from "../../../i18n"
import { publicacoes } from "../schema"
import { chamarJev, DIMENSOES, MODELO_JEV, PERGUNTAS_ORGANICO, perguntasDePapel, USD_POR_TOKEN_JEV } from "../../../providers/jev"
import type { Leitura } from "../providers/leitura"
import { montarEstadoJev } from "../estado-jev"
import { enfileirar, type Tarefa } from "../../../queue"
import { recalcularNotas } from "./notas"

const CONFIANCA_MINIMA = 0.6

/** O Jev recebe só o roteiro. Nunca recebe curtidas, visualizações nem a legenda: classifica sem saber se foi bem. */
export async function classificarPublicacao(tarefa: Tarefa) {
  const { publicacaoId } = tarefa.carga as { publicacaoId?: string }
  if (!publicacaoId) throw new Error(t("pesquisa.jobs.semPublicacaoId"))
  const [pub] = await db.select().from(publicacoes).where(eq(publicacoes.id, publicacaoId))
  if (!pub) throw new Error(t("pesquisa.publicacoes.naoEncontrada"))
  if (!pub.leitura) throw new Error(t("pesquisa.leitura.naoLida"))
  const leitura = pub.leitura as unknown as Leitura

  const { estado, trechos, fonte, abertura } = montarEstadoJev({
    formato: pub.formato,
    leitura,
    legenda: pub.legenda,
    duracaoSeg: pub.duracaoSeg,
  })

  const r = await chamarJev(estado, { ...PERGUNTAS_ORGANICO, ...perguntasDePapel(trechos) })

  const labels: Record<string, { valor: string; confianca: number }> = {}
  for (const dim of DIMENSOES) {
    const a = r.answers[dim]
    if (a?.type === "choice") labels[dim] = { valor: a.choice, confianca: Math.round(a.confidence * 1000) / 1000 }
  }
  const trechosComPapel = trechos.map((trecho) => {
    const a = r.answers[`papel_${trecho.id}`]
    return a?.type === "choice" ? { ...trecho, papel: a.choice, confianca: Math.round(a.confidence * 1000) / 1000 } : trecho
  })
  const rotulos = Object.entries(labels)
    .filter(([, l]) => l.confianca >= CONFIANCA_MINIMA && l.valor !== "incerto")
    .map(([dim, l]) => `${dim}: ${l.valor}`)

  await db.transaction(async (tx) => {
    await tx
      .update(publicacoes)
      .set({ classificacao: { modelo: r.model ?? MODELO_JEV, fonte, abertura, labels, trechos: trechosComPapel }, rotulos })
      .where(eq(publicacoes.id, pub.id))
    await tx.insert(custos).values({
      espacoId: ESPACO_PADRAO,
      provedor: "jev",
      modelo: r.model ?? MODELO_JEV,
      operacao: "classificar",
      tokensEntrada: r.usage.input_tokens,
      tokensSaida: 0,
      usd: (r.usage.input_tokens * USD_POR_TOKEN_JEV).toFixed(6),
      publicacaoId: pub.id,
    })
  })
  await recalcularNotas(pub.perfilId)
}

/** Para quando a chave do Jev é configurada depois de já existirem leituras. Devolve quantas entraram na fila. */
export async function enfileirarClassificacoesPendentes() {
  const pendentes = await db
    .select({ id: publicacoes.id, perfilId: publicacoes.perfilId })
    .from(publicacoes)
    .where(and(eq(publicacoes.statusLeitura, "lida"), isNull(publicacoes.classificacao)))
  for (const p of pendentes) await enfileirar("classificar_publicacao", { perfilId: p.perfilId, publicacaoId: p.id })
  return pendentes.length
}
