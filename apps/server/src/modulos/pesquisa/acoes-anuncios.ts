import { and, desc, eq, inArray, sql } from "drizzle-orm"
import { tarefas } from "../../db/schema"
import { db } from "../../db"
import { t } from "../../i18n"
import { doProjeto } from "../../projeto-atual"
import { baixarItens, esperarColeta } from "../../providers/apify"
import { conferirLimite, emTransacao, enfileirarEm, falha, type Contexto, type ResultadoDeAcao } from "./acoes-comum"
import { estimarLeituraDeAnuncios, normalizarAnuncios } from "./anuncios"
import { pedidoAnuncios, pedidos, publicacoes } from "./schema"

/** Onde baixar a mídia de um anúncio. Os endereços vêm da coleta e expiram em alguns dias. */
interface EnderecosDaMidia {
  capaUrl: string | null
  videoUrl: string | null
  laminasUrls: string[]
}

/**
 * Os endereços de mídia que a coleta do pedido recebeu da Meta, de volta, sem pagar nada: o Apify guarda o resultado da execução, e o
 * app só o lê de novo. Nulo quando não há como saber (a execução sumiu do Apify ou os dados já não estão lá).
 */
async function enderecosDaMidia(pedidoId: string, externoIds: Set<string>): Promise<Map<string, EnderecosDaMidia> | null> {
  const [tarefa] = await db
    .select({ runId: sql<string | null>`${tarefas.carga}->>'runId'` })
    .from(tarefas)
    .where(and(eq(tarefas.tipo, "coletar_anuncios"), doProjeto(tarefas.espacoId), sql`${tarefas.carga}->>'pedidoId' = ${pedidoId}`))
    .orderBy(desc(tarefas.criadoEm))
    .limit(1)
  if (!tarefa?.runId) return null
  try {
    const execucao = await esperarColeta(tarefa.runId, 60)
    if (!execucao.defaultDatasetId) return null
    const itens = await baixarItens(execucao.defaultDatasetId, 1000)
    const saida = new Map<string, EnderecosDaMidia>()
    for (const a of normalizarAnuncios(itens)) {
      if (externoIds.has(a.externoId)) saida.set(a.externoId, { capaUrl: a.capaUrl, videoUrl: a.videoUrl, laminasUrls: a.laminasUrls })
    }
    return saida.size > 0 ? saida : null
  } catch {
    return null
  }
}

/**
 * Manda estudar anúncios que já estão guardados e ainda não foram lidos (`sem_leitor`, como os que o Funil coleta): baixa a mídia, lê a
 * imagem ou o vídeo por IA e classifica, tudo pelas mesmas tarefas da página Anúncios (`baixar_midia`, `ler_publicacao` e
 * `classificar_publicacao`). Cada anúncio é reivindicado no próprio UPDATE de `sem_leitor` para `pendente`, na mesma transação que enfileira,
 * então chamar de novo (ou duas ao mesmo tempo) nunca paga duas leituras do mesmo anúncio.
 */
export async function iniciarLeituraDeAnuncios(pedidoId: string, publicacaoIds: string[], contexto: Contexto = {}): Promise<ResultadoDeAcao<{ iniciados: number }>> {
  const [pedido] = await db.select({ status: pedidos.status }).from(pedidos).where(and(eq(pedidos.id, pedidoId), doProjeto(pedidos.espacoId)))
  if (!pedido) return falha(404, "nao_encontrada", t("pesquisa.pedidos.naoEncontrado"))
  if (pedido.status !== "coletado") return falha(409, "pedido_nao_coletado", t("pesquisa.leituraAnuncios.pedidoNaoColetado"))
  if (publicacaoIds.length === 0) return { ok: true, iniciados: 0 }

  const linhas = await db
    .select({ id: publicacoes.id, perfilId: publicacoes.perfilId, externoId: publicacoes.externoId, formato: publicacoes.formato })
    .from(pedidoAnuncios)
    .innerJoin(publicacoes, eq(publicacoes.id, pedidoAnuncios.publicacaoId))
    .where(and(eq(pedidoAnuncios.pedidoId, pedidoId), inArray(publicacoes.id, publicacaoIds), eq(publicacoes.statusLeitura, "sem_leitor")))
  if (linhas.length === 0) return { ok: true, iniciados: 0 }

  const estimativa = estimarLeituraDeAnuncios(linhas.map((l) => l.formato))
  const passou = await conferirLimite(estimativa)
  if (passou) {
    return falha(409, "limite_do_dia", t("pesquisa.pedidos.limiteDoDia", { limite: passou.limite.toFixed(2), hoje: passou.hoje.toFixed(2), custo: estimativa.toFixed(2) }))
  }

  const midia = await enderecosDaMidia(pedidoId, new Set(linhas.map((l) => l.externoId)))
  if (!midia) return falha(409, "sem_enderecos_de_midia", t("pesquisa.leituraAnuncios.semEnderecos"))

  const iniciados = await emTransacao(contexto, async (ex) => {
    const reservados = await ex
      .update(publicacoes)
      .set({ statusLeitura: "pendente" })
      .where(and(inArray(publicacoes.id, linhas.map((l) => l.id)), eq(publicacoes.statusLeitura, "sem_leitor")))
      .returning({ id: publicacoes.id })
    const meus = new Set(reservados.map((r) => r.id))
    let n = 0
    for (const l of linhas) {
      if (!meus.has(l.id)) continue
      const m = midia.get(l.externoId)
      if (!m) {
        // A coleta não trouxe o endereço deste anúncio: não há como baixar a mídia, e ele não pode ficar esperando para sempre.
        await ex.update(publicacoes).set({ statusLeitura: "falhou" }).where(eq(publicacoes.id, l.id))
        continue
      }
      await enfileirarEm(ex, "baixar_midia", { perfilId: l.perfilId, publicacaoId: l.id, capaUrl: m.capaUrl, videoUrl: m.videoUrl, laminasUrls: m.laminasUrls })
      n++
    }
    return n
  })
  return { ok: true, iniciados }
}
