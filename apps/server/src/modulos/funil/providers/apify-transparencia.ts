import { chamar, type ExecucaoApify } from "../../../providers/apify"
import { ANUNCIOS_POR_DOMINIO, ATOR_TRANSPARENCIA, REGIAO_DA_TRANSPARENCIA } from "../transparencia"

/**
 * Começa a consulta ao Transparency Center do Google por domínio. O Apify cobra por anúncio devolvido e para sozinho em `tetoUsd`.
 * `includeDetails` fica desligado de propósito: ligar cobra mais US$ 0,003 por anúncio e só acrescenta variações e países.
 */
export async function iniciarTransparencia(opcoes: { dominios: string[]; tetoUsd: number }): Promise<ExecucaoApify> {
  const teto = Math.max(0.01, opcoes.tetoUsd)
  const r = await chamar<{ data: ExecucaoApify }>(`/v2/acts/${ATOR_TRANSPARENCIA}/runs?maxTotalChargeUsd=${teto}`, {
    method: "POST",
    body: JSON.stringify({
      domains: opcoes.dominios,
      resultType: "ads",
      region: REGIAO_DA_TRANSPARENCIA,
      maxAdsPerSearch: ANUNCIOS_POR_DOMINIO,
      includeDetails: false,
    }),
  })
  return r.data
}
