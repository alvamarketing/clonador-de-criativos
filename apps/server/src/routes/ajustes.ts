import { zValidator } from "@hono/zod-validator"
import { Hono } from "hono"
import { z } from "zod"
import { definirOrcamentoUsdDia, ORCAMENTO_MAXIMO, ORCAMENTO_MINIMO, orcamentoUsdDia, origemDoOrcamento } from "../ajustes"
import { gastoDoDia } from "../jobs/ler-publicacao"

export const rotasAjustes = new Hono()

rotasAjustes.get("/ajustes", async (c) =>
  c.json({
    orcamentoUsdDia: await orcamentoUsdDia(),
    origem: await origemDoOrcamento(),
    hojeUsd: await gastoDoDia(),
    minimo: ORCAMENTO_MINIMO,
    maximo: ORCAMENTO_MAXIMO,
  }),
)

rotasAjustes.put(
  "/ajustes",
  zValidator(
    "json",
    z.object({ orcamentoUsdDia: z.number().min(ORCAMENTO_MINIMO).max(ORCAMENTO_MAXIMO) }),
    (r, c) => (r.success ? undefined : c.json({ erro: `O limite diário vai de US$ ${ORCAMENTO_MINIMO.toLocaleString("pt-BR", { minimumFractionDigits: 2 })} a US$ ${ORCAMENTO_MAXIMO.toLocaleString("pt-BR")}.` }, 400)),
  ),
  async (c) => {
    const { orcamentoUsdDia: valor } = c.req.valid("json")
    await definirOrcamentoUsdDia(valor)
    return c.json({ orcamentoUsdDia: await orcamentoUsdDia(), origem: "app" as const })
  },
)
