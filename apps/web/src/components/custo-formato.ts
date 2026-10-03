import { PROVEDORES_ESCONDIDOS } from "@/lib/escondidos"
import { fmtUsd } from "@/lib/analise"
import type { CustosResposta } from "@/lib/types"

/** Dólar com precisão para frações de centavo: US$ 0,0004 (o fmtUsd arredondaria isso para US$ 0,00). */
export function fmtUsdFino(n: number): string {
  if (n === 0 || n >= 0.1) return fmtUsd(n)
  return `US$ ${n.toFixed(4).replace(".", ",")}`
}

/** Valor do limite em dólar, sempre com dois decimais e separador de milhar: US$ 1,00 ou US$ 1.000,00. */
export const fmtLimite = (n: number) =>
  `US$ ${n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

export const fmtCreditos = (n: number) =>
  `${Number.isInteger(n) ? n : n.toFixed(1).replace(".", ",")} ${n === 1 ? "crédito" : "créditos"}`

/** Dólar e créditos juntos, para o serviço que cobra em créditos e deixa o dólar em zero. */
export function valorDe(usd: number, creditos: number | null) {
  const partes: string[] = []
  if (usd > 0) partes.push(fmtUsdFino(usd))
  if (creditos && creditos > 0) partes.push(fmtCreditos(creditos))
  return partes.length > 0 ? partes.join(" + ") : fmtUsdFino(0)
}

export const plural = (n: number, um: string, varios: string) =>
  `${n} ${n === 1 ? um : varios}`

/** Dia e hora no relógio do navegador. */
export const fmtHora = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  })

const PROVEDORES: Record<string, { longo: string; curto: string }> = {
  apify: { longo: "Coleta (Apify)", curto: "Apify" },
  openrouter: {
    longo: "Leitura, textos e imagens (OpenRouter)",
    curto: "OpenRouter",
  },
  jev: { longo: "Classificação (Jev)", curto: "Jev" },
  izi: { longo: "Geração no Easy App (izi)", curto: "izi" },
}

const OPERACOES: Record<string, string> = {
  ler_video: "Leitura de vídeo",
  ler_imagens: "Leitura de imagem ou carrossel",
  plano_clone: "Textos do clone",
  gerar_imagem: "Geração de imagem",
  classificar: "Classificação",
  coletar: "Coleta de publicações ou anúncios",
}

/** Nome em português do provedor. Um provedor que o app ainda não conhece aparece como veio. */
export const nomeProvedor = (
  provedor: string,
  forma: "longo" | "curto" = "longo"
) => PROVEDORES[provedor]?.[forma] ?? provedor

export const nomeOperacao = (operacao: string) =>
  OPERACOES[operacao] ?? operacao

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
