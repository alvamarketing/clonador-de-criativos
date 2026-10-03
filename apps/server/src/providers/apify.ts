import { ErroTemporario } from "../queue"
import { obterSegredo } from "../segredos"

const BASE = "https://api.apify.com"
/** Instagram Post Scraper do Apify: traz vídeo, imagem e carrossel. */
const ATOR = "apify~instagram-post-scraper"

/** Facebook Ads Library Scraper do Apify: lê a Meta Ad Library a partir de endereços de busca. */
const ATOR_ANUNCIOS = "apify~facebook-ads-scraper"

/**
 * Preço por publicação com dados detalhados, no plano gratuito do Apify: US$ 0,0017 pelo post
 * mais US$ 0,001 pelos detalhes. Medido em 2 de outubro de 2026 (1 post custou US$ 0,0027).
 */
export const USD_POR_PUBLICACAO = 0.0027

export function estimarColetaUsd(limite: number) {
  return Math.round((limite * USD_POR_PUBLICACAO + 0.001) * 10_000) / 10_000
}

async function chamar<T>(caminho: string, init: RequestInit = {}): Promise<T> {
  const token = await obterSegredo("apify")
  if (!token) throw new Error("A chave do Apify não está configurada")
  let resposta: Response
  try {
    resposta = await fetch(`${BASE}${caminho}`, {
      ...init,
      headers: { ...init.headers, Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      signal: AbortSignal.timeout(120_000),
    })
  } catch {
    throw new ErroTemporario("sem conexão com o Apify")
  }
  if (resposta.status === 429 || resposta.status >= 500) {
    throw new ErroTemporario(`Apify indisponível no momento (HTTP ${resposta.status})`)
  }
  if (resposta.status === 401 || resposta.status === 403) {
    throw new Error("O Apify recusou a chave. Cole um token válido em Configurações.")
  }
  if (resposta.status === 402) {
    throw new Error("A conta do Apify ficou sem crédito. Confira o plano no Apify.")
  }
  if (!resposta.ok) throw new Error(`Apify respondeu HTTP ${resposta.status}: ${(await resposta.text()).slice(0, 200)}`)
  return (await resposta.json()) as T
}

export interface ExecucaoApify {
  id: string
  status: string
  defaultDatasetId: string
  usageTotalUsd?: number
}

const FINAIS = new Set(["SUCCEEDED", "FAILED", "ABORTED", "TIMED-OUT"])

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

/** Espera a coleta acabar. Passou do tempo, devolve o estado atual e quem chamou decide. */
export async function esperarColeta(id: string, limiteSeg = 600): Promise<ExecucaoApify> {
  const inicio = Date.now()
  let execucao = (await chamar<{ data: ExecucaoApify }>(`/v2/actor-runs/${id}`)).data
  while (!FINAIS.has(execucao.status)) {
    if ((Date.now() - inicio) / 1000 > limiteSeg) {
      throw new ErroTemporario("a coleta no Apify está demorando mais que o normal; vou olhar de novo", 30, false)
    }
    await new Promise((r) => setTimeout(r, 3000))
    execucao = (await chamar<{ data: ExecucaoApify }>(`/v2/actor-runs/${id}`)).data
  }
  // No instante em que o status vira final, o Apify ainda não fechou a conta. Espera um pouco e lê de novo.
  await new Promise((r) => setTimeout(r, 4000))
  return (await chamar<{ data: ExecucaoApify }>(`/v2/actor-runs/${id}`)).data
}

export async function baixarItens(datasetId: string, limite: number): Promise<unknown[]> {
  const itens: unknown[] = []
  for (let inicio = 0; inicio < limite; inicio += 250) {
    const tamanho = Math.min(250, limite - inicio)
    const pagina = await chamar<unknown[]>(
      `/v2/datasets/${datasetId}/items?clean=true&format=json&offset=${inicio}&limit=${tamanho}`,
    )
    itens.push(...pagina)
    if (pagina.length < tamanho) break
  }
  return itens
}
