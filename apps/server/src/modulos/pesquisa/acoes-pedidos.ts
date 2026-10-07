import { t } from "../../i18n"
import { projetoAtual } from "../../projeto-atual"
import { servico } from "../../servicos"
import { chavesConfiguradas, conferirLimite, emTransacao, enfileirarEm, falha, type Contexto, type ResultadoDeAcao } from "./acoes-comum"
import { ehNumeroDePagina, estimarPedidoUsd, limparDominio, palavrasDoPedido } from "./anuncios"
import { ehPaisBusca } from "./google"
import { pedidos, type TipoPedido } from "./schema"

export interface DadosDoPedido {
  /**
   * Sem id, o pedido nasce com um novo. Quem precisa retomar sem pagar de novo (o Funil) manda o id que reservou: com o mesmo id, uma
   * segunda chamada não cria outro pedido nem enfileira outra coleta.
   */
  id?: string
  tipo: TipoPedido
  /** Palavras separadas por vírgula (no máximo 3), o endereço do site do concorrente, ou o número da página da Meta (só dígitos, de 5 a 25). */
  termo: string
  limite: number
  incluirVideos: boolean
  apenasAtivos: boolean
  /** País da busca na Ad Library, em minúsculas e entre os da busca no Google. Sem ele, vale Brasil. */
  pais?: string
  marcaId?: string
  /**
   * Só guarda o que a Meta devolve (quantidade, tempo no ar, formato, destino): a coleta pula a baixa da mídia e a leitura por IA de
   * cada anúncio, que custariam de US$ 0,0055 a 0,011 por anúncio. Sem a leitura, a chave do OpenRouter também não é exigida.
   */
  semLeitura?: boolean
}

/**
 * Cria o pedido de anúncios na Meta Ad Library e enfileira a coleta. A rota `POST /pedidos` e o módulo Funil chamam esta função.
 * Confere o que a rota sempre conferiu: palavra, site ou página, país, chaves, marca e limite do dia.
 */
export async function criarPedidoDeAnuncios(dados: DadosDoPedido, contexto: Contexto = {}): Promise<ResultadoDeAcao<{ id: string }>> {
  let termo: string
  if (dados.tipo === "site") {
    const dominio = limparDominio(dados.termo)
    if (!dominio) return falha(400, "site_invalido", t("pesquisa.pedidos.siteInvalido"))
    termo = dominio
  } else if (dados.tipo === "pagina") {
    const numero = dados.termo.trim()
    if (!ehNumeroDePagina(numero)) return falha(400, "pagina_invalida", t("pesquisa.pedidos.paginaInvalida"))
    termo = numero
  } else {
    const palavras = palavrasDoPedido(dados.termo)
    if (palavras.length === 0) return falha(400, "sem_palavra", t("pesquisa.pedidos.semPalavra"))
    termo = palavras.join(", ")
  }

  if (dados.pais !== undefined && !ehPaisBusca(dados.pais)) return falha(400, "pais_invalido", t("pesquisa.google.paisInvalido"))

  const chaves = await chavesConfiguradas()
  if (!chaves.apify) return falha(409, "falta_apify", t("pesquisa.chaves.faltaApify"))
  if (!dados.semLeitura && !chaves.openrouter) return falha(409, "falta_openrouter", t("pesquisa.pedidos.faltaOpenrouter"))
  if (dados.marcaId) {
    // A marca é do módulo Criação. Sem ele instalado, o pedido não guarda marca.
    const existe = servico("marcas.existe")
    if (!existe) return falha(409, "marca_precisa_criacao", t("pesquisa.pedidos.marcaPrecisaCriacao"))
    if (!(await existe(dados.marcaId))) return falha(404, "marca_nao_encontrada", t("pesquisa.pedidos.marcaNaoEncontrada"))
  }

  const estimativa = estimarPedidoUsd(dados.tipo, dados.limite, dados.incluirVideos, dados.semLeitura ?? false)
  const passou = await conferirLimite(estimativa.totalUsd)
  if (passou) {
    return falha(
      409,
      "limite_do_dia",
      t("pesquisa.pedidos.limiteDoDia", { limite: passou.limite.toFixed(2), hoje: passou.hoje.toFixed(2), custo: estimativa.totalUsd.toFixed(2) }),
    )
  }

  const id = await emTransacao(contexto, async (ex) => {
    const [pedido] = await ex
      .insert(pedidos)
      .values({
        id: dados.id,
        espacoId: projetoAtual(),
        tipo: dados.tipo,
        termo,
        limite: dados.limite,
        incluirVideos: dados.incluirVideos,
        apenasAtivos: dados.apenasAtivos,
        // Sem país, fica nulo (vale Brasil): o pedido de antes do país existir e o de agora ficam iguais.
        pais: dados.pais ?? null,
        marcaId: dados.marcaId ?? null,
        semLeitura: dados.semLeitura ?? false,
        estimativaUsd: estimativa.totalUsd.toFixed(4),
      })
      .onConflictDoNothing()
      .returning({ id: pedidos.id })
    // Com id reservado, o pedido pode já existir (uma retomada): então a coleta já está na fila ou já rodou, e não se enfileira outra.
    if (!pedido) return dados.id!
    // O Apify para sozinho neste valor, mesmo que a busca tente gastar mais.
    await enfileirarEm(ex, "coletar_anuncios", { pedidoId: pedido.id, tetoUsd: Math.max(0.05, Math.round(estimativa.coletaUsd * 1.5 * 1000) / 1000) })
    return pedido.id
  })
  return { ok: true, id }
}
