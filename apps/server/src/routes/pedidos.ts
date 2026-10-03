import { zValidator } from "@hono/zod-validator"
import { desc, eq, sql } from "drizzle-orm"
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
import { diasNoAr, estimarPedidoUsd, limparDominio, palavrasDoPedido } from "../anuncios"
import { orcamentoUsdDia } from "../ajustes"
import { config } from "../config"
import { db, ESPACO_PADRAO } from "../db"
import { marcas, pedidoAnuncios, pedidos, perfis, publicacoes } from "../db/schema"
import { gastoDoDia } from "../jobs/ler-publicacao"
import { enfileirar } from "../queue"
import { statusSegredos } from "../segredos"

const idParam = z.object({ id: z.string().uuid() })
const tipoPedido = z.enum(["palavra", "site"])
const limite = z.number().int().min(5).max(100)

const corpoPedido = z.object({
  tipo: tipoPedido,
  termo: z.string().trim().min(2).max(200),
  limite: limite.default(30),
  incluirVideos: z.boolean().default(true),
  apenasAtivos: z.boolean().default(true),
  marcaId: z.string().uuid().optional(),
})

export const rotasPedidos = new Hono()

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
    r.success ? undefined : c.json({ erro: "Escolha o tipo, escreva a palavra ou o site e uma quantidade de 5 a 100." }, 400),
  ),
  async (c) => {
    const dados = c.req.valid("json")
    let termo: string
    if (dados.tipo === "site") {
      const dominio = limparDominio(dados.termo)
      if (!dominio) return c.json({ erro: "Escreva o endereço do site, como loja.com.br." }, 400)
      termo = dominio
    } else {
      const palavras = palavrasDoPedido(dados.termo)
      if (palavras.length === 0) return c.json({ erro: "Escreva ao menos uma palavra de busca." }, 400)
      termo = palavras.join(", ")
    }

    const chaves = await chavesConfiguradas()
    if (!chaves.apify) return c.json({ erro: "Falta a chave do Apify. Cole em Configurações." }, 409)
    if (!chaves.openrouter) return c.json({ erro: "Falta a chave do OpenRouter, que lê os anúncios. Cole em Configurações." }, 409)
    if (dados.marcaId) {
      const [marca] = await db.select({ id: marcas.id }).from(marcas).where(eq(marcas.id, dados.marcaId))
      if (!marca) return c.json({ erro: "Marca não encontrada." }, 404)
    }

    const estimativa = estimarPedidoUsd(dados.tipo, dados.limite, dados.incluirVideos)
    const hoje = await gastoDoDia()
    const limiteDoDia = await orcamentoUsdDia()
    if (hoje + estimativa.totalUsd > limiteDoDia) {
      return c.json(
        {
          erro: `O limite de gasto do dia (US$ ${limiteDoDia.toFixed(2)}) não comporta este pedido: já foram US$ ${hoje.toFixed(2)} hoje e ele custa cerca de US$ ${estimativa.totalUsd.toFixed(2)}. Aumente o limite em Custos ou peça menos anúncios.`,
        },
        409,
      )
    }

    const [pedido] = await db
      .insert(pedidos)
      .values({
        espacoId: ESPACO_PADRAO,
        tipo: dados.tipo,
        termo,
        limite: dados.limite,
        incluirVideos: dados.incluirVideos,
        apenasAtivos: dados.apenasAtivos,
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

rotasPedidos.get("/pedidos", zValidator("query", z.object({ tipo: tipoPedido.optional() })), async (c) => {
  const { tipo } = c.req.valid("query")
  const linhas = await db
    .select({
      pedido: pedidos,
      marcaNome: marcas.nome,
      total: sql<number>`count(${pedidoAnuncios.publicacaoId})::int`,
      lidas: sql<number>`count(*) filter (where ${publicacoes.statusLeitura} = 'lida')::int`,
      falhas: sql<number>`count(*) filter (where ${publicacoes.statusLeitura} = 'falhou')::int`,
      ativos: sql<number>`count(*) filter (where ${publicacoes.anuncio}->>'ativo' = 'true')::int`,
      anunciantes: sql<number>`count(distinct ${publicacoes.perfilId})::int`,
    })
    .from(pedidos)
    .leftJoin(marcas, eq(marcas.id, pedidos.marcaId))
    .leftJoin(pedidoAnuncios, eq(pedidoAnuncios.pedidoId, pedidos.id))
    .leftJoin(publicacoes, eq(publicacoes.id, pedidoAnuncios.publicacaoId))
    .where(tipo ? eq(pedidos.tipo, tipo) : undefined)
    .groupBy(pedidos.id, marcas.nome)
    .orderBy(desc(pedidos.criadoEm))
  return c.json(
    linhas.map(({ pedido, ...resto }) => ({
      ...pedido,
      estimativaUsd: pedido.estimativaUsd === null ? null : Number(pedido.estimativaUsd),
      ...resto,
    })),
  )
})

rotasPedidos.get("/pedidos/:id", zValidator("param", idParam), async (c) => {
  const { id } = c.req.valid("param")
  const [linha] = await db
    .select({ pedido: pedidos, marcaNome: marcas.nome })
    .from(pedidos)
    .leftJoin(marcas, eq(marcas.id, pedidos.marcaId))
    .where(eq(pedidos.id, id))
  if (!linha) return c.json({ erro: "pedido não encontrado" }, 404)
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
      estimativaUsd: pedido.estimativaUsd === null ? null : Number(pedido.estimativaUsd),
      marcaNome: linha.marcaNome,
    },
    anuncios,
    progresso: {
      coletando: pedido.status === "coletando",
      emAndamento: emLeitura + semClassificar,
      lidas: itens.filter((i) => i.pub.statusLeitura === "lida").length,
      falhas: itens.filter((i) => i.pub.statusLeitura === "falhou").length,
      erroColeta: pedido.status === "falhou" ? (pedido.erro ?? "A busca falhou.") : null,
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
  await db.delete(pedidos).where(eq(pedidos.id, id))
  return c.json({ ok: true })
})
