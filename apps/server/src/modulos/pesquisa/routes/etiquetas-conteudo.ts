import { zValidator } from "@hono/zod-validator"
import { and, asc, desc, eq, isNotNull, sql } from "drizzle-orm"
import { Hono } from "hono"
import { z } from "zod"
import { db } from "../../../db"
import { t } from "../../../i18n"
import { doProjeto } from "../../../projeto-atual"
import { diasNoAr } from "../anuncios"
import { obterEtiqueta } from "../etiquetas"
import { buscasGoogle, paginasGoogle, perfis, publicacoes } from "../schema"
import { anunciosPorDominio } from "./google"

const idParam = z.object({ id: z.string().uuid() })

/** Quantos cartões cada bloco da página de uma pessoa ou negócio mostra. O resto fica na lista completa, filtrada por esta etiqueta. */
export const LIMITE_DE_ANUNCIOS = 12
export const LIMITE_DE_PAGINAS = 12
/** Páginas lidas por etiqueta antes de juntar as repetidas (a mesma página em várias buscas). */
const LEITURA_DE_PAGINAS = 80

const DIA_EM_MS = 86_400_000

export const rotasEtiquetasConteudo = new Hono()

/**
 * Os anúncios da pessoa ou do negócio: os que ficam mais tempo no ar primeiro (ativos antes dos encerrados). Mesmo formato do que o
 * pedido de anúncios devolve, para a tela usar o mesmo cartão. Etiqueta de outro projeto é "não encontrada", como se não existisse.
 */
rotasEtiquetasConteudo.get("/etiquetas/:id/anuncios", zValidator("param", idParam), async (c) => {
  const { id } = c.req.valid("param")
  if (!(await obterEtiqueta(id))) return c.json({ erro: t("pesquisa.etiquetas.naoEncontrada") }, 404)

  const doAnunciante = and(
    doProjeto(publicacoes.espacoId),
    doProjeto(perfis.espacoId),
    eq(perfis.etiquetaId, id),
    eq(perfis.plataforma, "meta_ads"),
    isNotNull(publicacoes.anuncio),
  )
  const ativo = sql`(${publicacoes.anuncio}->>'ativo' = 'true')`
  const inicio = sql`(${publicacoes.anuncio}->>'inicio')`

  const [resumo] = await db
    .select({ total: sql<number>`count(*)::int`, ativos: sql<number>`count(*) filter (where ${ativo})::int`, maisAntigo: sql<string | null>`min(${inicio})` })
    .from(publicacoes)
    .innerJoin(perfis, eq(perfis.id, publicacoes.perfilId))
    .where(doAnunciante)

  const itens = await db
    .select({ pub: publicacoes, perfilId: perfis.id, anunciante: perfis.nome })
    .from(publicacoes)
    .innerJoin(perfis, eq(perfis.id, publicacoes.perfilId))
    .where(doAnunciante)
    .orderBy(desc(ativo), sql`${inicio} asc nulls last`, asc(publicacoes.id))
    .limit(LIMITE_DE_ANUNCIOS)

  const agora = new Date()
  return c.json({
    total: resumo?.total ?? 0,
    ativos: resumo?.ativos ?? 0,
    diasDoMaisAntigo: resumo?.maisAntigo ? Math.max(0, Math.floor((agora.getTime() - new Date(resumo.maisAntigo).getTime()) / DIA_EM_MS)) : null,
    // Sem nota: ela compara os anúncios de um mesmo pedido, e aqui eles vêm de pedidos diferentes.
    anuncios: itens.map((i) => ({ ...i.pub, perfilId: i.perfilId, anunciante: i.anunciante, diasNoAr: i.pub.anuncio ? diasNoAr(i.pub.anuncio, agora) : null, notaAnuncio: null })),
  })
})

/**
 * As páginas e sites da pessoa ou do negócio (o domínio dele nos resultados do Google), com o que a varredura achou. A mesma página
 * achada em várias buscas entra uma vez só, pela busca mais nova. As lidas e as escolhidas vêm primeiro.
 */
rotasEtiquetasConteudo.get("/etiquetas/:id/paginas", zValidator("param", idParam), async (c) => {
  const { id } = c.req.valid("param")
  if (!(await obterEtiqueta(id))) return c.json({ erro: t("pesquisa.etiquetas.naoEncontrada") }, 404)

  const daEtiqueta = and(doProjeto(buscasGoogle.espacoId), eq(paginasGoogle.etiquetaId, id))
  const linhas = await db
    .select({
      id: paginasGoogle.id,
      buscaId: paginasGoogle.buscaId,
      buscaTermo: buscasGoogle.termo,
      posicao: paginasGoogle.posicao,
      url: paginasGoogle.url,
      dominio: paginasGoogle.dominio,
      titulo: paginasGoogle.titulo,
      trecho: paginasGoogle.trecho,
      tipo: paginasGoogle.tipo,
      tipoConfianca: paginasGoogle.tipoConfianca,
      escolhida: paginasGoogle.escolhida,
      statusLeitura: paginasGoogle.statusLeitura,
      erro: paginasGoogle.erro,
      links: paginasGoogle.links,
      precos: paginasGoogle.precos,
      sinalDeCompra: paginasGoogle.sinalDeCompra,
      varridaEm: paginasGoogle.varridaEm,
      temTexto: sql<boolean>`(${paginasGoogle.texto} is not null)`,
      temCaptura: sql<boolean>`(${paginasGoogle.capturaCaminho} is not null)`,
      leitura: paginasGoogle.leitura,
      rotulos: paginasGoogle.rotulos,
    })
    .from(paginasGoogle)
    .innerJoin(buscasGoogle, eq(buscasGoogle.id, paginasGoogle.buscaId))
    .where(daEtiqueta)
    .orderBy(desc(buscasGoogle.criadoEm), asc(paginasGoogle.posicao))
    .limit(LEITURA_DE_PAGINAS)

  const vistas = new Set<string>()
  const unicas = linhas.filter((l) => (vistas.has(l.url) ? false : (vistas.add(l.url), true)))
  const ordem = (p: (typeof unicas)[number]) => (p.statusLeitura === "lida" ? 0 : 1) + (p.escolhida ? 0 : 2)
  const escolhidas = [...unicas].sort((a, b) => ordem(a) - ordem(b)).slice(0, LIMITE_DE_PAGINAS)

  const [contagem] = await db
    .select({ total: sql<number>`count(distinct ${paginasGoogle.url})::int` })
    .from(paginasGoogle)
    .innerJoin(buscasGoogle, eq(buscasGoogle.id, paginasGoogle.buscaId))
    .where(daEtiqueta)
  const cruzamento = await anunciosPorDominio([...new Set(escolhidas.map((p) => p.dominio))])
  return c.json({
    total: contagem?.total ?? 0,
    paginas: escolhidas.map((p) => ({ ...p, anunciosNoApp: cruzamento.get(p.dominio) ?? { total: 0, ativos: 0 } })),
  })
})
