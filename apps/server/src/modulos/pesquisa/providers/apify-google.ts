import { chamar, type ExecucaoApify } from "../../../providers/apify"
import { idiomaDaPaginaDoGoogle, type PaisBusca } from "../google"

/** Google Search Results Scraper: devolve uma linha por página de resultados, com os resultados orgânicos e os anúncios pagos. */
const ATOR_GOOGLE = "apify~google-search-scraper"
/** Website Content Crawler: abre cada endereço e devolve o texto da página. */
const ATOR_PAGINAS = "apify~website-content-crawler"

/**
 * O Apify recusa (HTTP 400, "max-total-charge-usd-below-minimum") qualquer execução deste ator com teto abaixo de US$ 0,50.
 * É só o teto: o que se paga é cada página de resultados que ele de fato devolve.
 */
export const TETO_MINIMO_DA_BUSCA_USD = 0.5

/**
 * Começa a busca no Google. O Apify cobra por página de resultados e para sozinho ao chegar em `tetoUsd`.
 * Os anúncios pagos são um extra cobrado à parte, por isso só entram quando a pessoa marca.
 * `termo` é a consulta como vai ao Google, já com os `-site:` quando for o caso (`consultaParaOGoogle`), e não o que a pessoa digitou.
 */
export async function iniciarBuscaGoogle(opcoes: { termo: string; pais: PaisBusca; paginas: number; comAnuncios: boolean; tetoUsd: number }) {
  const teto = Math.max(TETO_MINIMO_DA_BUSCA_USD, opcoes.tetoUsd)
  const r = await chamar<{ data: ExecucaoApify }>(`/v2/acts/${ATOR_GOOGLE}/runs?maxTotalChargeUsd=${teto}`, {
    method: "POST",
    body: JSON.stringify({
      queries: opcoes.termo,
      maxPagesPerQuery: opcoes.paginas,
      countryCode: opcoes.pais,
      languageCode: idiomaDaPaginaDoGoogle(opcoes.pais),
      focusOnPaidAds: opcoes.comAnuncios,
      mobileResults: false,
      saveHtml: false,
      saveHtmlToKeyValueStore: false,
    }),
  })
  return r.data
}

/**
 * Começa a leitura das páginas escolhidas, todas numa execução só. Não segue links: cada endereço é lido sozinho.
 * Páginas montadas por script esperam o conteúdo aparecer (modo adaptativo).
 */
export async function iniciarLeituraDePaginas(opcoes: { urls: string[]; tetoUsd: number }) {
  const teto = Math.max(0.05, opcoes.tetoUsd)
  const r = await chamar<{ data: ExecucaoApify }>(`/v2/acts/${ATOR_PAGINAS}/runs?maxTotalChargeUsd=${teto}`, {
    method: "POST",
    body: JSON.stringify({
      startUrls: opcoes.urls.map((url) => ({ url })),
      maxCrawlDepth: 0,
      maxCrawlPages: opcoes.urls.length,
      maxResults: opcoes.urls.length,
      crawlerType: "playwright:adaptive",
      saveMarkdown: true,
      saveHtml: false,
      saveScreenshots: false,
      removeCookieWarnings: true,
      requestTimeoutSecs: 60,
      maxRequestRetries: 2,
    }),
  })
  return r.data
}
