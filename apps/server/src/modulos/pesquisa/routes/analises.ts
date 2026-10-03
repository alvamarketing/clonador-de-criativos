import { zValidator } from "@hono/zod-validator"
import { eq } from "drizzle-orm"
import { Hono } from "hono"
import { z } from "zod"
import { orcamentoUsdDia } from "../../../ajustes"
import { config } from "../../../config"
import { limparUsuario } from "../coleta"
import { db, ESPACO_PADRAO } from "../../../db"
import { t } from "../../../i18n"
import { perfis } from "../schema"
import { gastoDoDia } from "../../../custos"
import { estimarColetaUsd } from "../providers/apify-instagram"
import { enfileirar } from "../../../queue"
import { statusSegredos } from "../../../segredos"

/** Medido: um Reel de 30 s custa cerca de US$ 0,010 na leitura e US$ 0,0004 no Jev. */
const USD_LEITURA_POR_VIDEO = 0.011
/** Medido em 2 de outubro de 2026: 4 posts de imagem e carrossel (até 10 lâminas) custaram US$ 0,022 na leitura e no Jev. */
const USD_LEITURA_POR_IMAGEM = 0.0055
/** Hipótese para estimar: metade das publicações costuma ser vídeo. */
const FRACAO_DE_VIDEOS = 0.5

export function estimarAnalise(limite: number) {
  const coletaUsd = estimarColetaUsd(limite)
  const porPublicacao = FRACAO_DE_VIDEOS * USD_LEITURA_POR_VIDEO + (1 - FRACAO_DE_VIDEOS) * USD_LEITURA_POR_IMAGEM
  const leituraUsd = Math.round(limite * porPublicacao * 10_000) / 10_000
  return { coletaUsd, leituraUsd, totalUsd: Math.round((coletaUsd + leituraUsd) * 10_000) / 10_000 }
}

const limite = z.number().int().min(1).max(50)

export const analises = new Hono()

analises.get("/estimativa", zValidator("query", z.object({ limite: z.coerce.number().pipe(limite) })), async (c) => {
  const { limite: n } = c.req.valid("query")
  const chaves = Object.fromEntries((await statusSegredos()).map((s) => [s.provedor, s.configurada]))
  return c.json({
    ...estimarAnalise(n),
    hojeUsd: await gastoDoDia(),
    orcamentoUsdDia: await orcamentoUsdDia(),
    chaves,
  })
})

const corpo = z.object({ usuario: z.string().max(200), limite: limite.default(20) })

analises.post(
  "/",
  zValidator("json", corpo, (r, c) => (r.success ? undefined : c.json({ erro: t("pesquisa.analises.corpoInvalido") }, 400))),
  async (c) => {
    const { usuario: bruto, limite: n } = c.req.valid("json")
    const usuario = limparUsuario(bruto)
    if (!usuario) return c.json({ erro: t("pesquisa.analises.perfilInvalido") }, 400)

    const chaves = Object.fromEntries((await statusSegredos()).map((s) => [s.provedor, s.configurada]))
    if (!chaves.apify) return c.json({ erro: t("pesquisa.chaves.faltaApify") }, 409)
    if (!chaves.openrouter) return c.json({ erro: t("pesquisa.analises.faltaOpenrouter") }, 409)

    const estimativa = estimarAnalise(n)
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

    await db.insert(perfis).values({ espacoId: ESPACO_PADRAO, usuario, nome: usuario }).onConflictDoNothing()
    const [perfil] = await db.select().from(perfis).where(eq(perfis.usuario, usuario))
    const tarefa = await enfileirar("coletar_perfil", {
      perfilId: perfil!.id,
      usuario,
      limite: n,
      // O Apify para sozinho neste valor, mesmo que a coleta tente gastar mais.
      tetoUsd: Math.max(0.05, Math.round(estimativa.coletaUsd * 3 * 1000) / 1000),
    })
    return c.json(
      {
        perfilId: perfil!.id,
        tarefaId: tarefa.id,
        estimativa,
        avisos: chaves.jev ? [] : [t("pesquisa.analises.semJev")],
      },
      202,
    )
  },
)
