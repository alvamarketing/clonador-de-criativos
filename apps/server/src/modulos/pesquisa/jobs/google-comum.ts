import { orcamentoUsdDia } from "../../../ajustes"
import { gastoDoDia } from "../../../custos"
import { db } from "../../../db"
import { custos } from "../../../db/schema"
import { t } from "../../../i18n"
import { projetoAtual } from "../../../projeto-atual"
import { ErroTemporario } from "../../../queue"

/** Antes de gastar, confere o limite do dia. Estourando, a tarefa espera 1 hora sem gastar tentativa. */
export async function conferirOrcamento(estimativaUsd: number) {
  const gasto = await gastoDoDia()
  const limite = await orcamentoUsdDia()
  if (gasto + estimativaUsd > limite) {
    throw new ErroTemporario(t("nucleo.fila.orcamentoAtingido", { gasto: gasto.toFixed(3), limite: limite.toFixed(3) }), 3600, false)
  }
}

/** Registra o gasto de uma chamada em Custos. */
export async function registrarCusto(dados: {
  provedor: "apify" | "openrouter" | "jev"
  modelo: string
  operacao: string
  usd: number
  tokensEntrada?: number
  tokensSaida?: number
}) {
  await db.insert(custos).values({
    espacoId: projetoAtual(),
    provedor: dados.provedor,
    modelo: dados.modelo,
    operacao: dados.operacao,
    tokensEntrada: dados.tokensEntrada ?? null,
    tokensSaida: dados.tokensSaida ?? null,
    usd: dados.usd.toFixed(6),
  })
}
