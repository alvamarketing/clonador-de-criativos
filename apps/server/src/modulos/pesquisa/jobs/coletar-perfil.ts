import { eq, sql } from "drizzle-orm"
import { orcamentoUsdDia } from "../../../ajustes"
import { config } from "../../../config"
import { coletaJaCobrada } from "./custos-coleta"
import { db, ESPACO_PADRAO } from "../../../db"
import { custos, tarefas } from "../../../db/schema"
import { t } from "../../../i18n"
import { perfis, publicacoes } from "../schema"
import { normalizarLinhas } from "../coleta"
import { baixarItens, esperarColeta } from "../../../providers/apify"
import { estimarColetaUsd, iniciarColeta } from "../providers/apify-instagram"
import { enfileirar, ErroTemporario, type Tarefa } from "../../../queue"
import { gastoDoDia } from "../../../custos"

interface Carga {
  perfilId: string
  usuario: string
  limite: number
  tetoUsd: number
  /** Guardado assim que a coleta começa: se o servidor cair, a tarefa retoma a mesma coleta em vez de pagar outra. */
  runId?: string
}

export async function coletarPerfil(tarefa: Tarefa) {
  const carga = tarefa.carga as unknown as Carga
  const [perfil] = await db.select().from(perfis).where(eq(perfis.id, carga.perfilId))
  if (!perfil) throw new Error(t("pesquisa.perfis.naoEncontrado"))

  let runId = carga.runId
  if (!runId) {
    const gasto = await gastoDoDia()
    const limiteDoDia = await orcamentoUsdDia()
    const estimativa = estimarColetaUsd(carga.limite)
    if (gasto + estimativa > limiteDoDia) {
      throw new ErroTemporario(
        t("nucleo.fila.orcamentoAtingido", { gasto: gasto.toFixed(3), limite: limiteDoDia.toFixed(3) }),
        3600,
        false,
      )
    }
    const execucao = await iniciarColeta({ usuario: carga.usuario, limite: carga.limite, tetoUsd: carga.tetoUsd })
    runId = execucao.id
    await db
      .update(tarefas)
      .set({ carga: { ...carga, runId } })
      .where(eq(tarefas.id, tarefa.id))
  }

  const fim = await esperarColeta(runId)
  const linhas = fim.status === "FAILED" ? [] : await baixarItens(fim.defaultDatasetId, carga.limite)
  const coletadas = normalizarLinhas(linhas)
  if (coletadas.length === 0) {
    throw new Error(
      fim.status === "FAILED" ? t("pesquisa.coleta.falhouNoApify") : t("pesquisa.coleta.semPublicacoes"),
    )
  }

  if (!(await coletaJaCobrada(runId))) {
    await db.insert(custos).values({
      espacoId: ESPACO_PADRAO,
      provedor: "apify",
      modelo: "instagram-post-scraper",
      operacao: `coletar:${runId}`,
      // Se o Apify ainda não fechou a conta, registra a estimativa (mais alta) em vez de zero.
      usd: (fim.usageTotalUsd || estimarColetaUsd(carga.limite)).toFixed(6),
    })
  }

  await db
    .update(perfis)
    .set({ nome: coletadas.find((c) => c.nomeDoDono)?.nomeDoDono ?? perfil.nome, coletadoEm: new Date() })
    .where(eq(perfis.id, perfil.id))

  for (const c of coletadas) {
    const [pub] = await db
      .insert(publicacoes)
      .values({
        espacoId: ESPACO_PADRAO,
        perfilId: perfil.id,
        externoId: c.externoId,
        formato: c.formato,
        url: c.url,
        publicadoEm: c.publicadoEm,
        legenda: c.legenda,
        curtidas: c.curtidas,
        comentarios: c.comentarios,
        alcance: c.alcance,
        duracaoSeg: c.duracaoSeg,
        slides: c.slides,
        statusLeitura: "pendente",
      })
      .onConflictDoUpdate({
        target: [publicacoes.perfilId, publicacoes.externoId],
        set: {
          curtidas: c.curtidas,
          comentarios: c.comentarios,
          alcance: c.alcance,
          legenda: c.legenda,
          // Publicação de imagem ou carrossel coletada antes de existir leitura para esses formatos volta para a fila.
          statusLeitura: sql`case when ${publicacoes.statusLeitura} = 'sem_leitor' then 'pendente' else ${publicacoes.statusLeitura} end`,
        },
      })
      .returning()
    const falta =
      !pub!.capaCaminho ||
      (c.formato === "video" && !pub!.midiaCaminho) ||
      (c.formato === "carrossel" && c.laminasUrls.length > 0 && pub!.laminasCaminhos.length === 0)
    if (falta) {
      // Os endereços da mídia expiram, então a baixada entra na fila agora, com os endereços na própria tarefa.
      await enfileirar("baixar_midia", {
        perfilId: perfil.id,
        publicacaoId: pub!.id,
        capaUrl: c.capaUrl,
        videoUrl: c.videoUrl,
        laminasUrls: c.laminasUrls,
      })
    } else if (pub!.statusLeitura === "pendente" || pub!.statusLeitura === "falhou") {
      // A mídia já está aqui e a leitura ficou pendente: não precisa baixar de novo.
      await enfileirar("ler_publicacao", { perfilId: perfil.id, publicacaoId: pub!.id })
    }
  }
}

