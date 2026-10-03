export interface Nivel {
  modelo: string
  /** Dólares por imagem de 1K (preços do OpenRouter em 2 de outubro de 2026). */
  usdPorImagem: number
}

/** Níveis do gerador OpenRouter (modelos de imagem Nano Banana, do Google). */
export const NIVEIS_OPENROUTER: Record<"economico" | "padrao" | "pro", Nivel> = {
  economico: {
    modelo: "google/gemini-3.1-flash-lite-image",
    usdPorImagem: 0.0336,
  },
  padrao: {
    modelo: "google/gemini-3.1-flash-image",
    usdPorImagem: 0.067,
  },
  pro: {
    modelo: "google/gemini-3-pro-image",
    usdPorImagem: 0.134,
  },
}

export const PROPORCOES = ["4:5", "1:1", "9:16"] as const
export type Proporcao = (typeof PROPORCOES)[number]

/** Entrada: a referência e os materiais viram tokens de imagem. Margem para não subestimar. */
export const USD_ENTRADA_POR_IMAGEM = 0.003

/** Preço de entrada por milhão de tokens, por modelo, para somar à cobrança por imagem. */
const USD_ENTRADA_POR_MILHAO: Record<string, number> = {
  "google/gemini-3.1-flash-lite-image": 0.25,
  "google/gemini-3.1-flash-image": 0.5,
  "google/gemini-3-pro-image": 2,
}

/** Custo de uma imagem quando o OpenRouter não informa o valor: o preço do nível mais a entrada em tokens. */
export function custoDaImagem(modelo: string, usdPorImagem: number, tokensEntrada: number) {
  return usdPorImagem + (tokensEntrada / 1e6) * (USD_ENTRADA_POR_MILHAO[modelo] ?? 0)
}
