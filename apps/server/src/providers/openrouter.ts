import { config } from "../config"
import { t } from "../i18n"
import { ErroTemporario } from "../queue"
import { obterSegredo } from "../segredos"

/** Dólares por 1 milhão de tokens (entrada, saída). Só vale quando a resposta não traz o custo real. */
export const PRECOS: Record<string, { entrada: number; saida: number }> = {
  "google/gemini-3.5-flash-lite": { entrada: 0.3, saida: 2.5 },
  "anthropic/claude-sonnet-5.5": { entrada: 2, saida: 10 },
}
const MODELO_PADRAO = "google/gemini-3.5-flash-lite"

export function calcularCusto(modelo: string, tokensEntrada: number, tokensSaida: number) {
  const preco = PRECOS[modelo]
  if (!preco) throw new Error(t("nucleo.openrouter.modeloSemPreco", { modelo }))
  return (tokensEntrada / 1e6) * preco.entrada + (tokensSaida / 1e6) * preco.saida
}

/** O OpenRouter informa o custo de cada chamada. Sem ele, estima pelo preço do modelo (ou do padrão, se for outro). */
function custoDe(uso: Uso | undefined, modelo: string) {
  if (typeof uso?.cost === "number") return uso.cost
  const base = PRECOS[modelo] ? modelo : MODELO_PADRAO
  return calcularCusto(base, uso?.prompt_tokens ?? 0, uso?.completion_tokens ?? 0)
}

const TEMPORARIOS = new Set([408, 429, 500, 502, 503, 504])

interface Uso {
  prompt_tokens?: number
  completion_tokens?: number
  cost?: number | null
}

interface RespostaChat {
  choices?: {
    finish_reason?: string | null
    error?: { code?: number | string; message?: string }
    message?: { content?: string | null; images?: { image_url?: { url?: string } }[] }
  }[]
  usage?: Uso
  error?: { code?: number | string; message?: string }
}

export type Conteudo = Record<string, unknown>

async function falhaHttp(resposta: Response): Promise<never> {
  const texto = await resposta.text()
  let detalhe = texto.slice(0, 300)
  try {
    const m = (JSON.parse(texto) as RespostaChat).error?.message
    if (m) detalhe = String(m).slice(0, 300)
  } catch {
    // corpo que não é JSON: fica o começo do texto
  }
  if (resposta.status === 401) throw new Error(t("nucleo.openrouter.naoAceitouChave"))
  if (resposta.status === 402) throw new Error(t("nucleo.openrouter.semCreditos"))
  if (TEMPORARIOS.has(resposta.status)) {
    throw new ErroTemporario(t("nucleo.provedor.indisponivel", { servico: "OpenRouter", status: resposta.status }))
  }
  throw new Error(t("nucleo.openrouter.respostaHttp", { status: resposta.status, detalhe }))
}

/** O OpenRouter às vezes devolve 200 com o erro do provedor dentro do corpo. */
function conferirCorpo(dados: RespostaChat) {
  const erro = dados.error ?? dados.choices?.[0]?.error
  if (!erro) return
  const codigo = Number(erro.code)
  const mensagem = String(erro.message ?? t("nucleo.openrouter.erroSemDetalhe")).slice(0, 300)
  if (TEMPORARIOS.has(codigo)) throw new ErroTemporario(t("nucleo.provedor.indisponivel", { servico: "OpenRouter", status: codigo }))
  if (codigo === 402) throw new Error(t("nucleo.openrouter.semCreditos"))
  throw new Error(t("nucleo.openrouter.recusouPedido", { motivo: mensagem }))
}

/** Uma conversa com o modelo. Todas as chamadas do app passam por aqui: chave, erros e custo ficam num lugar só. */
export async function conversar(corpo: Record<string, unknown>): Promise<RespostaChat> {
  const chave = await obterSegredo("openrouter")
  if (!chave) throw new Error(t("nucleo.provedor.semChave", { servico: "OpenRouter" }))
  let resposta: Response
  try {
    resposta = await fetch(`${config.openrouter.base}/chat/completions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${chave}`, "Content-Type": "application/json", "X-Title": "Clonador de Criativos" },
      body: JSON.stringify(corpo),
      signal: AbortSignal.timeout(300_000),
    })
  } catch {
    throw new ErroTemporario(t("nucleo.openrouter.semConexaoAgora"))
  }
  if (!resposta.ok) await falhaHttp(resposta)
  const dados = (await resposta.json()) as RespostaChat
  conferirCorpo(dados)
  return dados
}

function textoDe(dados: RespostaChat) {
  return dados.choices?.[0]?.message?.content ?? ""
}

/**
 * Pede ao modelo uma resposta em JSON. `reasoning` baixo por padrão: a leitura não precisa de raciocínio longo.
 * A síntese de várias páginas usa o modelo mais forte e mais raciocínio.
 */
export async function pedirJson(conteudo: Conteudo[], opcoes: { modelo?: string; esforco?: "low" | "medium" | "high" } = {}) {
  const modelo = opcoes.modelo ?? config.openrouter.modeloLeitura
  const dados = await conversar({
    model: modelo,
    messages: [{ role: "user", content: conteudo }],
    response_format: { type: "json_object" },
    reasoning: { effort: opcoes.esforco ?? "low" },
  })
  return {
    texto: textoDe(dados),
    modelo,
    tokensEntrada: dados.usage?.prompt_tokens ?? 0,
    tokensSaida: dados.usage?.completion_tokens ?? 0,
    usd: custoDe(dados.usage, modelo),
  }
}

export interface RespostaTexto {
  texto: string
  modelo: string
  tokensEntrada: number
  tokensSaida: number
  usd: number
}

/** Pede um JSON ao modelo de texto (o mesmo da leitura). Serve para o plano de textos do clone e para descrever páginas. */
export async function gerarJson(prompt: string): Promise<RespostaTexto> {
  return pedirJson([{ type: "text", text: prompt }])
}

/**
 * O mesmo pedido de `gerarJson`, com imagens junto do texto (cada uma em base64, como data URL). É o mesmo modelo de leitura, com
 * o mesmo custo e os mesmos erros: o que muda é só o que ele recebe. As imagens vão antes do texto, como na leitura de lâminas.
 */
export async function gerarJsonComImagens(prompt: string, imagens: { mime: string; base64: string }[]): Promise<RespostaTexto> {
  return pedirJson([
    ...imagens.map((i): Conteudo => ({ type: "image_url", image_url: { url: `data:${i.mime};base64,${i.base64}` } })),
    { type: "text", text: prompt },
  ])
}

/** Pede um JSON ao modelo forte, o que junta várias leituras numa conclusão. */
export async function gerarSintese(prompt: string): Promise<RespostaTexto> {
  return pedirJson([{ type: "text", text: prompt }], { modelo: config.openrouter.modeloSintese, esforco: "medium" })
}

export interface ImagemGerada {
  bytes: Buffer
  mime: string
  tokensEntrada: number
  /** Custo que o OpenRouter informou. Nulo quando a resposta não trouxe. */
  usd: number | null
}

const DATA_URL = /^data:(image\/[a-z0-9.+-]+);base64,(.+)$/is

/** Gera uma imagem a partir de partes (imagens de referência e texto) com um modelo de imagem. */
export async function gerarImagem(opcoes: { modelo: string; conteudo: Conteudo[]; proporcao: string }): Promise<ImagemGerada> {
  const dados = await conversar({
    model: opcoes.modelo,
    messages: [{ role: "user", content: opcoes.conteudo }],
    modalities: ["image", "text"],
    image_config: { aspect_ratio: opcoes.proporcao },
  })
  const escolha = dados.choices?.[0]
  const url = escolha?.message?.images?.[0]?.image_url?.url
  const achada = url ? DATA_URL.exec(url) : null
  if (achada) {
    return {
      bytes: Buffer.from(achada[2]!, "base64"),
      mime: achada[1]!.toLowerCase(),
      tokensEntrada: dados.usage?.prompt_tokens ?? 0,
      usd: typeof dados.usage?.cost === "number" ? dados.usage.cost : null,
    }
  }
  const motivo = escolha?.finish_reason && !["stop", "STOP"].includes(escolha.finish_reason) ? ` (${escolha.finish_reason})` : ""
  const conversa = (escolha?.message?.content ?? "").trim().slice(0, 200)
  if (conversa) throw new Error(t("nucleo.openrouter.semImagemResposta", { motivo, conversa }))
  throw new Error(t("nucleo.openrouter.semImagem", { motivo }))
}
