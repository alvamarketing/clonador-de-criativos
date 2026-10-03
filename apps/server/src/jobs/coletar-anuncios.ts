import { eq } from "drizzle-orm"
import { anunciosBuscados, estimarPedidoUsd, levaAoSite, normalizarAnuncios, urlsDaBusca } from "../anuncios"
import { orcamentoUsdDia } from "../ajustes"
import { config } from "../config"
import { db, ESPACO_PADRAO } from "../db"
import { custos, pedidoAnuncios, pedidos, perfis, publicacoes, tarefas } from "../db/schema"
import { baixarItens, esperarColeta, iniciarColetaAnuncios } from "../providers/apify"
import { enfileirar, ErroTemporario, type Tarefa } from "../queue"
import { coletaJaCobrada } from "./custos-coleta"
import { gastoDoDia } from "./ler-publicacao"

interface Carga {
  pedidoId: string
  tetoUsd: number
  /** Guardado assim que a busca começa: se o servidor cair, a tarefa retoma a mesma busca em vez de pagar outra. */
  runId?: string
}

async function falhar(pedidoId: string, erro: string): Promise<never> {
  await db.update(pedidos).set({ status: "falhou", erro, atualizadoEm: new Date() }).where(eq(pedidos.id, pedidoId))
  throw new Error(erro)
}

/** Busca os anúncios na Ad Library pelo Apify, guarda cada um como publicação e manda baixar a mídia. A leitura segue na fila. */
export async function coletarAnuncios(tarefa: Tarefa) {
  try {
    await executarColeta(tarefa)
  } catch (e) {
    // Falha que não vai se resolver sozinha (chave recusada, sem crédito): o pedido mostra o motivo em vez de ficar coletando.
    if (!(e instanceof ErroTemporario)) {
      const carga = tarefa.carga as unknown as Carga
      await db
        .update(pedidos)
        .set({ status: "falhou", erro: e instanceof Error ? e.message : "A busca falhou.", atualizadoEm: new Date() })
        .where(eq(pedidos.id, carga.pedidoId))
    }
    throw e
  }
}

async function executarColeta(tarefa: Tarefa) {
  const carga = tarefa.carga as unknown as Carga
  const [pedido] = await db.select().from(pedidos).where(eq(pedidos.id, carga.pedidoId))
  if (!pedido) throw new Error("pedido não encontrado")

  const urls = urlsDaBusca(pedido.tipo, pedido.termo, { apenasAtivos: pedido.apenasAtivos, incluirVideos: pedido.incluirVideos })
  if (urls.length === 0) await falhar(pedido.id, "O pedido não tem palavra nem site válidos.")
  const buscados = anunciosBuscados(pedido.tipo, pedido.limite)
  const limitePorUrl = Math.ceil(buscados / urls.length)

  let runId = carga.runId
  if (!runId) {
    const gasto = await gastoDoDia()
    const limiteDoDia = await orcamentoUsdDia()
    const estimativa = estimarPedidoUsd(pedido.tipo, pedido.limite, pedido.incluirVideos).coletaUsd
    if (gasto + estimativa > limiteDoDia) {
      throw new ErroTemporario(
        `orçamento do dia atingido (US$ ${gasto.toFixed(3)} de US$ ${limiteDoDia.toFixed(3)})`,
        3600,
        false,
      )
    }
    const execucao = await iniciarColetaAnuncios({ urls, limitePorUrl, tetoUsd: carga.tetoUsd })
    runId = execucao.id
    await db
      .update(tarefas)
      .set({ carga: { ...carga, runId } })
      .where(eq(tarefas.id, tarefa.id))
  }

  const fim = await esperarColeta(runId)
  const linhas = fim.status === "FAILED" ? [] : await baixarItens(fim.defaultDatasetId, limitePorUrl * urls.length)

  if (!(await coletaJaCobrada(runId))) {
    await db.insert(custos).values({
      espacoId: ESPACO_PADRAO,
      provedor: "apify",
      modelo: "facebook-ads-scraper",
      operacao: `coletar:${runId}`,
      // Se o Apify ainda não fechou a conta, registra a estimativa (mais alta) em vez de zero.
      usd: (fim.usageTotalUsd || estimarPedidoUsd(pedido.tipo, pedido.limite, pedido.incluirVideos).coletaUsd).toFixed(6),
    })
  }

  let anuncios = normalizarAnuncios(linhas)
  const lidosDoApify = anuncios.length
  // Busca por site traz anúncios que só citam o domínio: fica quem leva ao site.
  if (pedido.tipo === "site") anuncios = anuncios.filter((a) => levaAoSite(a.dados, pedido.termo))
  if (!pedido.incluirVideos) anuncios = anuncios.filter((a) => a.formato !== "video")
  anuncios = anuncios.slice(0, pedido.limite)

  if (anuncios.length === 0) {
    if (fim.status === "FAILED") await falhar(pedido.id, "A busca falhou no Apify.")
    if (lidosDoApify === 0) {
      await falhar(
        pedido.id,
        pedido.tipo === "site"
          ? "A Ad Library não devolveu anúncios para esse site. Confira o endereço ou tire o filtro de só ativos."
          : "A Ad Library não devolveu anúncios para essas palavras. Tente outras palavras ou tire o filtro de só ativos.",
      )
    }
    await falhar(
      pedido.id,
      pedido.tipo === "site"
        ? `Vieram ${lidosDoApify} anúncios, mas nenhum leva a ${pedido.termo}. Tente de novo com mais anúncios.`
        : "Os anúncios que vieram não têm imagem nem vídeo para ler.",
    )
  }

  for (const [posicao, a] of anuncios.entries()) {
    const [perfil] = await db
      .insert(perfis)
      .values({ espacoId: ESPACO_PADRAO, plataforma: "meta_ads", usuario: a.dados.pageId, nome: a.dados.pageName, coletadoEm: new Date() })
      .onConflictDoUpdate({
        target: [perfis.espacoId, perfis.plataforma, perfis.usuario],
        set: { nome: a.dados.pageName, coletadoEm: new Date() },
      })
      .returning()
    const [pub] = await db
      .insert(publicacoes)
      .values({
        espacoId: ESPACO_PADRAO,
        perfilId: perfil!.id,
        externoId: a.externoId,
        formato: a.formato,
        url: a.url,
        publicadoEm: a.publicadoEm,
        legenda: a.legenda,
        slides: a.slides,
        anuncio: a.dados,
        statusLeitura: "pendente",
      })
      .onConflictDoUpdate({
        target: [publicacoes.perfilId, publicacoes.externoId],
        // Rodando de novo, só atualiza o que muda no anúncio (datas, se ainda está no ar). A leitura já feita fica.
        set: { anuncio: a.dados, legenda: a.legenda },
      })
      .returning()
    await db.insert(pedidoAnuncios).values({ pedidoId: pedido.id, publicacaoId: pub!.id, posicao }).onConflictDoNothing()

    const falta =
      !pub!.capaCaminho ||
      (a.formato === "video" && !pub!.midiaCaminho) ||
      (a.formato === "carrossel" && a.laminasUrls.length > 0 && pub!.laminasCaminhos.length === 0)
    if (falta) {
      // Os endereços da mídia expiram, então a baixada entra na fila agora, com os endereços na própria tarefa.
      await enfileirar("baixar_midia", {
        perfilId: perfil!.id,
        publicacaoId: pub!.id,
        capaUrl: a.capaUrl,
        videoUrl: a.videoUrl,
        laminasUrls: a.laminasUrls,
      })
    } else if (pub!.statusLeitura === "pendente" || pub!.statusLeitura === "falhou") {
      await enfileirar("ler_publicacao", { perfilId: perfil!.id, publicacaoId: pub!.id })
    }
  }

  await db.update(pedidos).set({ status: "coletado", erro: null, atualizadoEm: new Date() }).where(eq(pedidos.id, pedido.id))
}
