import { zValidator } from "@hono/zod-validator"
import { eq } from "drizzle-orm"
import { Hono } from "hono"
import { z } from "zod"
import { orcamentoUsdDia } from "../../../ajustes"
import { config } from "../../../config"
import { and } from "drizzle-orm"
import { db } from "../../../db"
import { t } from "../../../i18n"
import { doProjeto, projetoAtual } from "../../../projeto-atual"
import { acompanhados, perfis } from "../schema"
import { gastoDoDia } from "../../../custos"
import { PLATAFORMAS, redeDe, type Plataforma } from "../redes"
import { tetoDaColeta } from "../atualizacao"
import { enfileirar } from "../../../queue"
import { statusSegredos } from "../../../segredos"

/** Estimativa de analisar uma conta nova: coleta das publicações e leitura por IA, no preço de cada rede. */
export function estimarAnalise(limite: number, plataforma: Plataforma = "instagram") {
  return redeDe(plataforma).estimar(limite, false)
}

const limite = z.number().int().min(1).max(50)

export const analises = new Hono()

const plataformaDoPedido = z.enum(PLATAFORMAS as [Plataforma, ...Plataforma[]])

analises.get("/estimativa", zValidator("query", z.object({ limite: z.coerce.number().pipe(limite), plataforma: plataformaDoPedido.default("instagram") })), async (c) => {
  const { limite: n, plataforma } = c.req.valid("query")
  const chaves = Object.fromEntries((await statusSegredos()).map((s) => [s.provedor, s.configurada]))
  return c.json({
    ...estimarAnalise(n, plataforma),
    hojeUsd: await gastoDoDia(),
    orcamentoUsdDia: await orcamentoUsdDia(),
    chaves,
  })
})

const corpo = z.object({ usuario: z.string().max(300), limite: limite.default(20), plataforma: plataformaDoPedido.default("instagram") })

analises.post(
  "/",
  zValidator("json", corpo, (r, c) => (r.success ? undefined : c.json({ erro: t("pesquisa.analises.corpoInvalido") }, 400))),
  async (c) => {
    const { usuario: bruto, limite: n, plataforma } = c.req.valid("json")
    const usuario = redeDe(plataforma).limparUsuario(bruto)
    if (!usuario) return c.json({ erro: t("pesquisa.redes.usuarioInvalido", { rede: t(`pesquisa.redes.nome.${plataforma}`) }) }, 400)

    const chaves = Object.fromEntries((await statusSegredos()).map((s) => [s.provedor, s.configurada]))
    if (!chaves.apify) return c.json({ erro: t("pesquisa.chaves.faltaApify") }, 409)
    const estimativa = estimarAnalise(n, plataforma)
    if (estimativa.leituraUsd > 0 && !chaves.openrouter) return c.json({ erro: t("pesquisa.analises.faltaOpenrouter") }, 409)
    const hoje = await gastoDoDia()
    const limiteDoDia = await orcamentoUsdDia()
    if (hoje + estimativa.totalUsd > limiteDoDia) {
      return c.json(
        {
          erro: t("pesquisa.analises.limiteDoDia", {
            limite: limiteDoDia.toFixed(2),
            hoje: hoje.toFixed(2),
            custo: estimativa.totalUsd.toFixed(2),
          }),
        },
        409,
      )
    }

    // Conta nova nasce junto com o acompanhado dela. Conta que já existe só é analisada de novo.
    // A busca é só dentro do projeto: a mesma conta em outro projeto é outra linha, que esta análise nunca toca nem move.
    let [perfil] = await db
      .select()
      .from(perfis)
      .where(and(doProjeto(perfis.espacoId), eq(perfis.plataforma, plataforma), eq(perfis.usuario, usuario)))
    if (!perfil) {
      const [novo] = await db.insert(acompanhados).values({ espacoId: projetoAtual(), nome: usuario }).returning()
      ;[perfil] = await db
        .insert(perfis)
        .values({ espacoId: projetoAtual(), acompanhadoId: novo!.id, plataforma, usuario, nome: usuario })
        .returning()
    } else if (!perfil.acompanhadoId) {
      const [novo] = await db.insert(acompanhados).values({ espacoId: projetoAtual(), nome: perfil.nome ?? usuario }).returning()
      await db.update(perfis).set({ acompanhadoId: novo!.id }).where(eq(perfis.id, perfil.id))
      perfil = { ...perfil, acompanhadoId: novo!.id }
    }
    const tarefa = await enfileirar("coletar_perfil", {
      perfilId: perfil!.id,
      usuario,
      plataforma,
      limite: n,
      // O Apify para sozinho neste valor, mesmo que a coleta tente gastar mais.
      tetoUsd: tetoDaColeta(plataforma, n, false),
      desde: null,
    })
    return c.json(
      {
        perfilId: perfil!.id,
        acompanhadoId: perfil!.acompanhadoId,
        tarefaId: tarefa.id,
        estimativa,
        avisos: chaves.jev ? [] : [t("pesquisa.analises.semJev")],
      },
      202,
    )
  },
)
