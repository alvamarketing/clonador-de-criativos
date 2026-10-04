import { existsSync } from "node:fs"
import { resolve } from "node:path"

// Lê o .env da raiz do projeto, se existir. Variáveis já definidas no ambiente vencem.
for (const caminho of [resolve(process.cwd(), ".env"), resolve(process.cwd(), "../../.env")]) {
  if (existsSync(caminho)) {
    process.loadEnvFile(caminho)
    break
  }
}

const env = process.env

function baseOpenRouter(valor: string) {
  if (!/^https:\/\//i.test(valor) && !/^http:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/i.test(valor)) {
    throw new Error("OPENROUTER_BASE_URL precisa começar com https://")
  }
  return valor.replace(/\/+$/, "")
}

export const config = {
  porta: Number(env.PORT ?? 3310),
  // Sem login na primeira versão: por padrão só a própria máquina alcança o servidor.
  host: env.HOST ?? "127.0.0.1",
  bancoUrl: env.DATABASE_URL ?? "postgres://clonador:clonador@localhost:5433/clonador",
  pastaArmazenamento: resolve(env.STORAGE_DIR ?? resolve(process.cwd(), "../../storage")),
  openrouter: {
    // O endereço só muda por variável de ambiente: a chave viaja para ele.
    base: baseOpenRouter(env.OPENROUTER_BASE_URL ?? "https://openrouter.ai/api/v1"),
    /** Modelo que lê vídeo e imagem e escreve os textos do clone. */
    modeloLeitura: env.OPENROUTER_MODELO_LEITURA ?? "google/gemini-3.5-flash-lite",
    /** Modelo mais forte, só para juntar várias leituras numa conclusão (padrões das páginas dos concorrentes). */
    modeloSintese: env.OPENROUTER_MODELO_SINTESE ?? "anthropic/claude-sonnet-5.5",
  },
  /** Teto de gasto por dia, somando todos os provedores. Ao atingir, a fila pausa. */
  orcamentoUsdDia: Number(env.ORCAMENTO_USD_DIA ?? 1),
  operarios: Number(env.OPERARIOS ?? 2),
}
