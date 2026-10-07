import { eq } from "drizzle-orm"
import { anunciosBuscados, estimarPedidoUsd, levaAoSite, normalizarAnuncios, paisDoPedido, urlsDaBusca } from "../anuncios"
import { orcamentoUsdDia } from "../../../ajustes"
import { config } from "../../../config"
import { db } from "../../../db"
import { t } from "../../../i18n"
import { custos, tarefas } from "../../../db/schema"
import { sincronizarSemFalhar } from "../etiquetas"
import { pedidoAnuncios, pedidos, perfis, publicacoes } from "../schema"
import { baixarItens, esperarColeta } from "../../../providers/apify"
import { iniciarColetaAnuncios } from "../providers/apify-anuncios"
import { projetoAtual } from "../../../projeto-atual"
import { enfileirar, ErroTemporario, type Tarefa } from "../../../queue"
import { coletaJaCobrada } from "./custos-coleta"
import { gastoDoDia } from "../../../custos"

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
        .set({ status: "falhou", erro: e instanceof Error ? e.message : t("pesquisa.pedidos.buscaFalhou"), atualizadoEm: new Date() })
        .where(eq(pedidos.id, carga.pedidoId))
    }
    throw e
  }
  // Os anunciantes novos ganham etiqueta. Falha aqui nunca derruba a coleta.
  await sincronizarSemFalhar()
}

async function executarColeta(tarefa: Tarefa) {
  const carga = tarefa.carga as unknown as Carga
  const [pedido] = await db.select().from(pedidos).where(eq(pedidos.id, carga.pedidoId))
  if (!pedido) throw new Error(t("pesquisa.pedidos.naoEncontrado"))

  const urls = urlsDaBusca(pedido.tipo, pedido.termo, {
    apenasAtivos: pedido.apenasAtivos,
    incluirVideos: pedido.incluirVideos,
    pais: paisDoPedido(pedido.pais),
  })
  if (urls.length === 0) await falhar(pedido.id, t("pesquisa.coleta.semBusca"))
  const buscados = anunciosBuscados(pedido.tipo, pedido.limite)
  const limitePorUrl = Math.ceil(buscados / urls.length)

  let runId = carga.runId
  if (!runId) {
    const gasto = await gastoDoDia()
    const limiteDoDia = await orcamentoUsdDia()
    const estimativa = estimarPedidoUsd(pedido.tipo, pedido.limite, pedido.incluirVideos).coletaUsd
    if (gasto + estimativa > limiteDoDia) {
      throw new ErroTemporario(
        t("nucleo.fila.orcamentoAtingido", { gasto: gasto.toFixed(3), limite: limiteDoDia.toFixed(3) }),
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
      espacoId: projetoAtual(),
      provedor: "apify",
      modelo: "facebook-ads-scraper",
      operacao: `coletar:${runId}`,
      // Se o Apify ainda não fechou a conta, registra a estimativa (mais alta) em vez de zero.
      usd: (fim.usageTotalUsd || estimarPedidoUsd(pedido.tipo, pedido.limite, pedido.incluirVideos).coletaUsd).toFixed(6),
    })
  }

  let anuncios = normalizarAnuncios(linhas)
  const lidosDoApify = anuncios.length
  // Busca por site traz anúncios que só citam o domínio: fica quem leva ao site. A busca por página traz só os da página: nada a filtrar.
  if (pedido.tipo === "site") anuncios = anuncios.filter((a) => levaAoSite(a.dados, pedido.termo))
  if (!pedido.incluirVideos) anuncios = anuncios.filter((a) => a.formato !== "video")
  anuncios = anuncios.slice(0, pedido.limite)

  if (anuncios.length === 0) {
    if (fim.status === "FAILED") await falhar(pedido.id, t("pesquisa.coleta.buscaFalhouNoApify"))
    if (lidosDoApify === 0) {
      await falhar(
        pedido.id,
        pedido.tipo === "site" ? t("pesquisa.coleta.semAnunciosSite") : pedido.tipo === "pagina" ? t("pesquisa.coleta.semAnunciosPagina") : t("pesquisa.coleta.semAnunciosPalavras"),
      )
    }
    await falhar(
      pedido.id,
      pedido.tipo === "site"
        ? t("pesquisa.coleta.nenhumLevaAoSite", { count: lidosDoApify, site: pedido.termo })
        : t("pesquisa.coleta.semMidiaParaLer"),
    )
  }

  for (const [posicao, a] of anuncios.entries()) {
    const [perfil] = await db
      .insert(perfis)
      .values({ espacoId: projetoAtual(), plataforma: "meta_ads", usuario: a.dados.pageId, nome: a.dados.pageName, coletadoEm: new Date() })
      .onConflictDoUpdate({
        target: [perfis.espacoId, perfis.plataforma, perfis.usuario],
        set: { nome: a.dados.pageName, coletadoEm: new Date() },
      })
      .returning()
    const [pub] = await db
      .insert(publicacoes)
      .values({
        espacoId: projetoAtual(),
        perfilId: perfil!.id,
        externoId: a.externoId,
        formato: a.formato,
        url: a.url,
        publicadoEm: a.publicadoEm,
        legenda: a.legenda,
        slides: a.slides,
        anuncio: a.dados,
        // Pedido sem leitura: o anúncio fica só com o que a Meta devolveu, e a tela não o conta como "em leitura".
        statusLeitura: pedido.semLeitura ? "sem_leitor" : "pendente",
      })
      .onConflictDoUpdate({
        target: [publicacoes.perfilId, publicacoes.externoId],
        // Rodando de novo, só atualiza o que muda no anúncio (datas, se ainda está no ar). A leitura já feita fica.
        set: { anuncio: a.dados, legenda: a.legenda },
      })
      .returning()
    await db.insert(pedidoAnuncios).values({ pedidoId: pedido.id, publicacaoId: pub!.id, posicao }).onConflictDoNothing()

    // Pedido sem leitura (o do Funil): nem a mídia nem a leitura por IA entram na fila. Só a quantidade, o tempo no ar, o formato e o
    // destino do anúncio interessam, e ler cada um custaria de US$ 0,0055 a 0,011.
    if (pedido.semLeitura) continue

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
