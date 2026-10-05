import { zValidator } from "@hono/zod-validator"
import { and, desc, eq, sql } from "drizzle-orm"
import { Hono } from "hono"
import { z } from "zod"
import {
  agruparPorDestino,
  anunciantesDoPedido,
  notaDeAnuncio,
  resumirAnuncios,
  textosMaisUsados,
  type AnuncioParaAnalise,
} from "../anuncios-analise"
import { diasNoAr, estimarPedidoUsd, limparDominio, paisDoPedido, palavrasDoPedido } from "../anuncios"
import { ehPaisBusca } from "../google"
import { pedidoDaEtiqueta, SEM_SELOS, selosDePedidos } from "../etiquetas"
import { orcamentoUsdDia } from "../../../ajustes"
import { config } from "../../../config"
import { db } from "../../../db"
import { t } from "../../../i18n"
import { doProjeto, projetoAtual } from "../../../projeto-atual"
import { servico } from "../../../servicos"
import { pedidoAnuncios, pedidos, perfis, publicacoes } from "../schema"
import { gastoDoDia } from "../../../custos"
import { enfileirar } from "../../../queue"
import { statusSegredos } from "../../../segredos"

const idParam = z.object({ id: z.string().uuid() })
const tipoPedido = z.enum(["palavra", "site"])
const limite = z.number().int().min(5).max(100)

const corpoPedido = z.object({
  tipo: tipoPedido,
  termo: z.string().trim().min(2).max(200),
  limite: limite.default(30),
  incluirVideos: z.boolean().default(true),
  apenasAtivos: z.boolean().default(true),
  /** País da busca na Ad Library, entre os da busca no Google (em qualquer caixa; vale a minúscula). Sem ele, Brasil. */
  pais: z.string().trim().toLowerCase().optional(),
  marcaId: z.string().uuid().optional(),
})

export const rotasPedidos = new Hono()

/** Nome das marcas, pelo serviço do módulo Criação. Sem ele, ficam sem nome (o pedido só guarda o id). */
export async function nomesDeMarcas(ids: (string | null)[]): Promise<Record<string, string>> {
  const limpos = [...new Set(ids.filter((i): i is string => Boolean(i)))]
  const resolver = servico("marcas.nomes")
  return limpos.length > 0 && resolver ? resolver(limpos) : {}
}

async function nomeDaMarca(id: string | null): Promise<string | null> {
  return id ? ((await nomesDeMarcas([id]))[id] ?? null) : null
}

async function chavesConfiguradas() {
  return Object.fromEntries((await statusSegredos()).map((s) => [s.provedor, s.configurada])) as Record<string, boolean>
}

rotasPedidos.get(
  "/pedidos/estimativa",
  zValidator(
    "query",
    z.object({
      tipo: tipoPedido,
      limite: z.coerce.number().pipe(limite),
      incluirVideos: z.enum(["true", "false"]).default("true"),
    }),
  ),
  async (c) => {
    const q = c.req.valid("query")
    return c.json({
      ...estimarPedidoUsd(q.tipo, q.limite, q.incluirVideos === "true"),
      hojeUsd: await gastoDoDia(),
      orcamentoUsdDia: await orcamentoUsdDia(),
      chaves: await chavesConfiguradas(),
    })
  },
)

rotasPedidos.post(
  "/pedidos",
  zValidator("json", corpoPedido, (r, c) =>
    r.success ? undefined : c.json({ erro: t("pesquisa.pedidos.corpoInvalido") }, 400),
  ),
  async (c) => {
    const dados = c.req.valid("json")
    let termo: string
    if (dados.tipo === "site") {
      const dominio = limparDominio(dados.termo)
      if (!dominio) return c.json({ erro: t("pesquisa.pedidos.siteInvalido") }, 400)
      termo = dominio
    } else {
      const palavras = palavrasDoPedido(dados.termo)
      if (palavras.length === 0) return c.json({ erro: t("pesquisa.pedidos.semPalavra") }, 400)
      termo = palavras.join(", ")
    }

    if (dados.pais !== undefined && !ehPaisBusca(dados.pais)) return c.json({ erro: t("pesquisa.google.paisInvalido") }, 400)

    const chaves = await chavesConfiguradas()
    if (!chaves.apify) return c.json({ erro: t("pesquisa.chaves.faltaApify") }, 409)
    if (!chaves.openrouter) return c.json({ erro: t("pesquisa.pedidos.faltaOpenrouter") }, 409)
    if (dados.marcaId) {
      // A marca é do módulo Criação. Sem ele instalado, o pedido não guarda marca.
      const existe = servico("marcas.existe")
      if (!existe) return c.json({ erro: t("pesquisa.pedidos.marcaPrecisaCriacao") }, 409)
      if (!(await existe(dados.marcaId))) return c.json({ erro: t("pesquisa.pedidos.marcaNaoEncontrada") }, 404)
    }

    const estimativa = estimarPedidoUsd(dados.tipo, dados.limite, dados.incluirVideos)
    const hoje = await gastoDoDia()
    const limiteDoDia = await orcamentoUsdDia()
    if (hoje + estimativa.totalUsd > limiteDoDia) {
      return c.json(
        {
          erro: t("pesquisa.pedidos.limiteDoDia", {
            limite: limiteDoDia.toFixed(2),
            hoje: hoje.toFixed(2),
            custo: estimativa.totalUsd.toFixed(2),
          }),
        },
        409,
      )
    }

    const [pedido] = await db
      .insert(pedidos)
      .values({
        espacoId: projetoAtual(),
        tipo: dados.tipo,
        termo,
        limite: dados.limite,
        incluirVideos: dados.incluirVideos,
        apenasAtivos: dados.apenasAtivos,
        // Sem país, fica nulo (vale Brasil): o pedido de antes do país existir e o de agora ficam iguais.
        pais: dados.pais ?? null,
        marcaId: dados.marcaId ?? null,
        estimativaUsd: estimativa.totalUsd.toFixed(4),
      })
      .returning()
    // O Apify para sozinho neste valor, mesmo que a busca tente gastar mais.
    await enfileirar("coletar_anuncios", {
      pedidoId: pedido!.id,
      tetoUsd: Math.max(0.05, Math.round(estimativa.coletaUsd * 1.5 * 1000) / 1000),
    })
    return c.json({ id: pedido!.id }, 202)
  },
)

rotasPedidos.get("/pedidos", zValidator("query", z.object({ tipo: tipoPedido.optional(), etiqueta: z.string().uuid().optional() })), async (c) => {
  const { tipo, etiqueta } = c.req.valid("query")
  const linhas = await db
    .select({
      pedido: pedidos,
      total: sql<number>`count(${pedidoAnuncios.publicacaoId})::int`,
      lidas: sql<number>`count(*) filter (where ${publicacoes.statusLeitura} = 'lida')::int`,
      falhas: sql<number>`count(*) filter (where ${publicacoes.statusLeitura} = 'falhou')::int`,
      ativos: sql<number>`count(*) filter (where ${publicacoes.anuncio}->>'ativo' = 'true')::int`,
      anunciantes: sql<number>`count(distinct ${publicacoes.perfilId})::int`,
    })
    .from(pedidos)
    .leftJoin(pedidoAnuncios, eq(pedidoAnuncios.pedidoId, pedidos.id))
    .leftJoin(publicacoes, eq(publicacoes.id, pedidoAnuncios.publicacaoId))
    .where(and(doProjeto(pedidos.espacoId), tipo ? eq(pedidos.tipo, tipo) : undefined, etiqueta ? pedidoDaEtiqueta(etiqueta) : undefined))
    .groupBy(pedidos.id)
    .orderBy(desc(pedidos.criadoEm))
  const nomes = await nomesDeMarcas(linhas.map((l) => l.pedido.marcaId))
  const selos = await selosDePedidos(linhas.map((l) => l.pedido.id))
  return c.json(
    linhas.map(({ pedido, ...resto }) => ({
      ...pedido,
      // A tela nunca lida com país nulo: nulo vale Brasil.
      pais: paisDoPedido(pedido.pais),
      estimativaUsd: pedido.estimativaUsd === null ? null : Number(pedido.estimativaUsd),
      marcaNome: pedido.marcaId ? (nomes[pedido.marcaId] ?? null) : null,
      ...resto,
      ...(selos.get(pedido.id) ?? SEM_SELOS),
    })),
  )
})

rotasPedidos.get("/pedidos/:id", zValidator("param", idParam), async (c) => {
  const { id } = c.req.valid("param")
  const [linha] = await db
    .select({ pedido: pedidos })
    .from(pedidos)
    .where(and(eq(pedidos.id, id), doProjeto(pedidos.espacoId)))
  if (!linha) return c.json({ erro: t("pesquisa.pedidos.naoEncontrado") }, 404)
  const { pedido } = linha

  const itens = await db
    .select({ pub: publicacoes, perfilId: perfis.id, anunciante: perfis.nome })
    .from(pedidoAnuncios)
    .innerJoin(publicacoes, eq(publicacoes.id, pedidoAnuncios.publicacaoId))
    .innerJoin(perfis, eq(perfis.id, publicacoes.perfilId))
    .where(eq(pedidoAnuncios.pedidoId, id))
    .orderBy(pedidoAnuncios.posicao)

  const agora = new Date()
  const confiancasDe = (classificacao: Record<string, unknown> | null) =>
    Object.values(((classificacao as { labels?: Record<string, { confianca?: number }> } | null)?.labels ?? {}))
      .map((l) => l.confianca)
      .filter((x): x is number => typeof x === "number")
  const paraAnalise: AnuncioParaAnalise[] = itens
    .filter((i) => i.pub.anuncio)
    .map((i) => ({ id: i.pub.id, formato: i.pub.formato, dados: i.pub.anuncio!, confiancas: confiancasDe(i.pub.classificacao) }))
  const todosOsDias = paraAnalise.map((a) => diasNoAr(a.dados, agora))

  const anuncios = itens.map((i) => {
    const dias = i.pub.anuncio ? diasNoAr(i.pub.anuncio, agora) : null
    return {
      ...i.pub,
      perfilId: i.perfilId,
      anunciante: i.anunciante,
      diasNoAr: dias,
      // Só dá nota depois da leitura: antes disso a nota seria só o tempo no ar.
      notaAnuncio: i.pub.statusLeitura === "lida" ? notaDeAnuncio(dias, todosOsDias, confiancasDe(i.pub.classificacao)) : null,
    }
  })

  const jevConfigurado = Boolean((await chavesConfiguradas()).jev)
  const emLeitura = itens.filter((i) => ["pendente", "lendo"].includes(i.pub.statusLeitura)).length
  const semClassificar = jevConfigurado ? itens.filter((i) => i.pub.statusLeitura === "lida" && !i.pub.classificacao).length : 0
  const sugeridos = anuncios
    .filter((a) => a.notaAnuncio !== null)
    .sort((x, y) => (y.notaAnuncio ?? 0) - (x.notaAnuncio ?? 0))
    .slice(0, 5)
    .map((a) => a.id)

  return c.json({
    pedido: {
      ...pedido,
      pais: paisDoPedido(pedido.pais),
      estimativaUsd: pedido.estimativaUsd === null ? null : Number(pedido.estimativaUsd),
      marcaNome: await nomeDaMarca(pedido.marcaId),
    },
    anuncios,
    progresso: {
      coletando: pedido.status === "coletando",
      emAndamento: emLeitura + semClassificar,
      lidas: itens.filter((i) => i.pub.statusLeitura === "lida").length,
      falhas: itens.filter((i) => i.pub.statusLeitura === "falhou").length,
      erroColeta: pedido.status === "falhou" ? (pedido.erro ?? t("pesquisa.pedidos.buscaFalhou")) : null,
    },
    resumo: resumirAnuncios(paraAnalise, agora),
    destinos: agruparPorDestino(paraAnalise, agora),
    titulosRepetidos: textosMaisUsados(paraAnalise, "titulo", { agora }),
    textosRepetidos: textosMaisUsados(paraAnalise, "texto", { agora }),
    anunciantes: anunciantesDoPedido(paraAnalise),
    sugeridos,
  })
})

/** Remove o pedido da lista. Os anúncios já lidos ficam guardados: ler de novo custaria de novo. */
rotasPedidos.delete("/pedidos/:id", zValidator("param", idParam), async (c) => {
  const { id } = c.req.valid("param")
  // Pedido de outro projeto é "não encontrado", igual a um id que não existe: nunca revela que existe lá.
  const apagados = await db.delete(pedidos).where(and(eq(pedidos.id, id), doProjeto(pedidos.espacoId))).returning({ id: pedidos.id })
  if (apagados.length === 0) return c.json({ erro: t("pesquisa.pedidos.naoEncontrado") }, 404)
  return c.json({ ok: true })
})
