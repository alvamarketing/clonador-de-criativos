import { chamar, type ExecucaoApify } from "../../../providers/apify"

/** Instagram Post Scraper do Apify: traz vídeo, imagem e carrossel. */
const ATOR = "apify~instagram-post-scraper"

/**
 * Preço por publicação com dados detalhados, no plano gratuito do Apify: US$ 0,0017 pelo post
 * mais US$ 0,001 pelos detalhes. Medido em 2 de outubro de 2026 (1 post custou US$ 0,0027).
 */
export const USD_POR_PUBLICACAO = 0.0027

export function estimarColetaUsd(limite: number) {
  return Math.round((limite * USD_POR_PUBLICACAO + 0.001) * 10_000) / 10_000
}

/** Começa a coleta. `tetoUsd` é o limite de gasto: o Apify para sozinho quando chega nele. */
export async function iniciarColeta(opcoes: { usuario: string; limite: number; tetoUsd: number }) {
  const teto = Math.max(0.01, opcoes.tetoUsd)
  const r = await chamar<{ data: ExecucaoApify }>(`/v2/acts/${ATOR}/runs?maxTotalChargeUsd=${teto}`, {
    method: "POST",
    body: JSON.stringify({
      username: [opcoes.usuario],
      resultsLimit: opcoes.limite,
      skipPinnedPosts: false,
      dataDetailLevel: "detailedData",
    }),
  })
  return r.data
}
