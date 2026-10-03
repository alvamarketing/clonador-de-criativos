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

/** Instagram Profile Scraper: seguidores, foto e nome da conta. Cobra por perfil (preço publicado do plano gratuito). */
const ATOR_PERFIL = "apify~instagram-profile-scraper"
export const USD_POR_PERFIL = 0.0026

/** Começa a coleta. `tetoUsd` é o limite de gasto: o Apify para sozinho quando chega nele. `desde` pede só o que é mais novo que a data. */
export async function iniciarColeta(opcoes: { usuario: string; limite: number; tetoUsd: number; desde?: Date | null }) {
  const teto = Math.max(0.01, opcoes.tetoUsd)
  const r = await chamar<{ data: ExecucaoApify }>(`/v2/acts/${ATOR}/runs?maxTotalChargeUsd=${teto}`, {
    method: "POST",
    body: JSON.stringify({
      username: [opcoes.usuario],
      resultsLimit: opcoes.limite,
      skipPinnedPosts: false,
      dataDetailLevel: "detailedData",
      ...(opcoes.desde ? { onlyPostsNewerThan: opcoes.desde.toISOString().slice(0, 10) } : {}),
    }),
  })
  return r.data
}

export async function iniciarPerfil(usuario: string) {
  const r = await chamar<{ data: ExecucaoApify }>(`/v2/acts/${ATOR_PERFIL}/runs?maxTotalChargeUsd=0.05`, {
    method: "POST",
    body: JSON.stringify({ usernames: [usuario] }),
  })
  return r.data
}
