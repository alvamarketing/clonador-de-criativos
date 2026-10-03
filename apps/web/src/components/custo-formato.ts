import { PROVEDORES_ESCONDIDOS } from "@/lib/escondidos"
import { fmtUsd, moedaUsd } from "@/lib/analise"
import { localeAtual, t } from "@/lib/i18n"
import type { CustosResposta } from "@/lib/types"

/** Dólar com precisão para frações de centavo: US$ 0,0004 (o fmtUsd arredondaria isso para US$ 0,00). */
export function fmtUsdFino(n: number): string {
  if (n === 0 || n >= 0.1) return fmtUsd(n)
  return moedaUsd(n, 4)
}

/** Valor do limite em dólar, sempre com dois decimais e separador de milhar: US$ 1,00 ou US$ 1.000,00. */
export const fmtLimite = (n: number) => moedaUsd(n, 2)

export const fmtCreditos = (n: number) => t("nucleo.custo.creditos", { count: Math.round(n * 10) / 10 })

/** Dólar e créditos juntos, para o serviço que cobra em créditos e deixa o dólar em zero. */
export function valorDe(usd: number, creditos: number | null) {
  const partes: string[] = []
  if (usd > 0) partes.push(fmtUsdFino(usd))
  if (creditos && creditos > 0) partes.push(fmtCreditos(creditos))
  return partes.length > 0 ? partes.join(" + ") : fmtUsdFino(0)
}

/** Só em português: os módulos ainda usam. Texto novo usa chaves _one/_other com t(chave, { count }). */
export const plural = (n: number, um: string, varios: string) =>
  `${n} ${n === 1 ? um : varios}`

/** Dia e hora no relógio do navegador. */
export const fmtHora = (iso: string) =>
  new Date(iso).toLocaleString(localeAtual(), {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  })

/** Nome longo de cada serviço: guarda a chave de tradução e traduz na hora de desenhar. */
const NOMES_LONGOS: Record<string, string> = {
  apify: "nucleo.custo.provedor.apify",
  openrouter: "nucleo.custo.provedor.openrouter",
  jev: "nucleo.custo.provedor.jev",
  izi: "nucleo.custo.provedor.izi",
}

/** Nome curto é nome próprio, então não se traduz. */
const NOMES_CURTOS: Record<string, string> = {
  apify: "Apify",
  openrouter: "OpenRouter",
  jev: "Jev",
  izi: "izi",
}

const OPERACOES: Record<string, string> = {
  ler_video: "nucleo.custo.operacao.ler_video",
  ler_imagens: "nucleo.custo.operacao.ler_imagens",
  plano_clone: "nucleo.custo.operacao.plano_clone",
  gerar_imagem: "nucleo.custo.operacao.gerar_imagem",
  classificar: "nucleo.custo.operacao.classificar",
  coletar: "nucleo.custo.operacao.coletar",
}

/** Nome do provedor no idioma da tela. Um provedor que o app ainda não conhece aparece como veio. */
export const nomeProvedor = (
  provedor: string,
  forma: "longo" | "curto" = "longo"
) => {
  if (forma === "curto") return NOMES_CURTOS[provedor] ?? provedor
  const chave = NOMES_LONGOS[provedor]
  return chave ? t(chave) : provedor
}

export const nomeOperacao = (operacao: string) => {
  const chave = OPERACOES[operacao]
  return chave ? t(chave) : operacao
}

/** Tira de todas as listas o serviço que a tela esconde por enquanto (ver lib/escondidos). */
export function semEscondidos(dados: CustosResposta): CustosResposta {
  const visivel = ({ provedor }: { provedor: string }) =>
    !PROVEDORES_ESCONDIDOS.includes(provedor)
  return {
    ...dados,
    porProvedor: dados.porProvedor.filter(visivel),
    porOperacao: dados.porOperacao.filter(visivel),
    recentes: dados.recentes.filter(visivel),
  }
}
