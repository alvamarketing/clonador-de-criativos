import { chamar, type ExecucaoApify } from "../../../providers/apify"

/** Facebook Ads Library Scraper do Apify: lê a Meta Ad Library a partir de endereços de busca. */
const ATOR_ANUNCIOS = "apify~facebook-ads-scraper"

/**
 * Começa a busca na Ad Library. `limitePorUrl` vale para cada endereço de busca. O Apify cobra por anúncio devolvido
 * e para sozinho quando chega em `tetoUsd`.
 */
export async function iniciarColetaAnuncios(opcoes: { urls: string[]; limitePorUrl: number; tetoUsd: number }) {
  const teto = Math.max(0.01, opcoes.tetoUsd)
  const r = await chamar<{ data: ExecucaoApify }>(`/v2/acts/${ATOR_ANUNCIOS}/runs?maxTotalChargeUsd=${teto}`, {
    method: "POST",
    body: JSON.stringify({
      startUrls: opcoes.urls.map((url) => ({ url })),
      resultsLimit: opcoes.limitePorUrl,
      isDetailsPerAd: false,
      onlyTotal: false,
      includeAboutPage: false,
    }),
  })
  return r.data
}
