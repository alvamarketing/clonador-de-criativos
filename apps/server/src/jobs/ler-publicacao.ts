import { eq, sql } from "drizzle-orm"
import { orcamentoUsdDia } from "../ajustes"
import { config } from "../config"
import { db, ESPACO_PADRAO } from "../db"
import { custos, publicacoes } from "../db/schema"
import { caminhoSeguro } from "../midia"
import { lerImagens, lerVideo, type ResultadoLeitura } from "../providers/openrouter"
import { enfileirar, ErroTemporario, type Tarefa } from "../queue"
import { obterSegredo } from "../segredos"

export async function gastoDoDia() {
  const [linha] = await db
    .select({ total: sql<string>`coalesce(sum(${custos.usd}), 0)` })
    .from(custos)
    .where(sql`${custos.criadoEm} >= date_trunc('day', now() at time zone 'utc') at time zone 'utc'`)
  return Number(linha?.total ?? 0)
}

/** Arquivos que a leitura precisa, ou lista vazia se ainda não foram baixados. */
function arquivosParaLer(pub: typeof publicacoes.$inferSelect): string[] {
  if (pub.formato === "video") return pub.midiaCaminho ? [pub.midiaCaminho] : []
  if (pub.formato === "carrossel" && pub.laminasCaminhos.length > 0) return pub.laminasCaminhos
  return pub.capaCaminho ? [pub.capaCaminho] : []
}

export async function lerPublicacao(tarefa: Tarefa) {
  const { publicacaoId, forcar } = tarefa.carga as { publicacaoId?: string; forcar?: boolean }
  if (!publicacaoId) throw new Error("tarefa sem publicacaoId")
  const [pub] = await db.select().from(publicacoes).where(eq(publicacoes.id, publicacaoId))
  if (!pub) throw new Error("publicação não encontrada")
  // Duas coletas seguidas podem pedir a mesma leitura. Quem já foi lida não é paga de novo, a não ser que a pessoa peça.
  if (pub.statusLeitura === "lida" && pub.leitura && !forcar) return
  const arquivos = arquivosParaLer(pub)
  if (arquivos.length === 0) throw new Error("a publicação ainda não tem mídia baixada")
  if (!(await obterSegredo("openrouter"))) throw new Error("A chave do OpenRouter não está configurada")

  const gasto = await gastoDoDia()
  const limiteDoDia = await orcamentoUsdDia()
  if (gasto >= limiteDoDia) {
    // Espera 1 hora sem gastar tentativa: o orçamento do dia só volta amanhã ou com ajuste do limite.
    throw new ErroTemporario(
      `orçamento do dia atingido (US$ ${gasto.toFixed(3)} de US$ ${limiteDoDia.toFixed(3)})`,
      3600,
      false,
    )
  }

  await db.update(publicacoes).set({ statusLeitura: "lendo" }).where(eq(publicacoes.id, pub.id))
  try {
    const caminhos = arquivos.map(caminhoSeguro)
    const r: ResultadoLeitura =
      pub.formato === "video" ? await lerVideo(caminhos[0]!) : await lerImagens(caminhos)
    await db.transaction(async (tx) => {
      await tx
        .update(publicacoes)
        .set({ statusLeitura: "lida", leitura: r.leitura as unknown as Record<string, unknown> })
        .where(eq(publicacoes.id, pub.id))
      await tx.insert(custos).values({
        espacoId: ESPACO_PADRAO,
        provedor: "openrouter",
        modelo: r.modelo,
        operacao: pub.formato === "video" ? "ler_video" : "ler_imagens",
        tokensEntrada: r.tokensEntrada,
        tokensSaida: r.tokensSaida,
        usd: r.usd.toFixed(6),
        publicacaoId: pub.id,
      })
    })
  } catch (e) {
    const temporario = e instanceof ErroTemporario
    await db
      .update(publicacoes)
      .set({ statusLeitura: temporario ? "pendente" : "falhou" })
      .where(eq(publicacoes.id, pub.id))
    throw e
  }
  // Com o Jev configurado, a classificação segue sozinha.
  if (await obterSegredo("jev")) await enfileirar("classificar_publicacao", { perfilId: pub.perfilId, publicacaoId: pub.id })
}
