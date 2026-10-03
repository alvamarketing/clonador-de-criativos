import { readFile, stat } from "node:fs/promises"
import { config } from "../config"
import { tipoDaImagem } from "../imagem"
import { ErroTemporario } from "../queue"
import { obterSegredo } from "../segredos"
import { interpretarLeitura, PROMPT_LEITURA, PROMPT_LEITURA_IMAGEM, type Leitura } from "./leitura"

/** Dólares por 1 milhão de tokens (entrada, saída). Só vale quando a resposta não traz o custo real. */
export const PRECOS: Record<string, { entrada: number; saida: number }> = {
  "google/gemini-3.5-flash-lite": { entrada: 0.3, saida: 2.5 },
}
const MODELO_PADRAO = "google/gemini-3.5-flash-lite"

export function calcularCusto(modelo: string, tokensEntrada: number, tokensSaida: number) {
  const preco = PRECOS[modelo]
  if (!preco) throw new Error(`modelo sem preço cadastrado: ${modelo}`)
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

type Conteudo = Record<string, unknown>

async function falhaHttp(resposta: Response): Promise<never> {
  const texto = await resposta.text()
  let detalhe = texto.slice(0, 300)
  try {
    const m = (JSON.parse(texto) as RespostaChat).error?.message
    if (m) detalhe = String(m).slice(0, 300)
  } catch {
    // corpo que não é JSON: fica o começo do texto
  }
  if (resposta.status === 401) throw new Error("O OpenRouter não aceitou a chave. Confira em Configurações.")
  if (resposta.status === 402) {
    throw new Error("O OpenRouter está sem créditos. Adicione saldo em openrouter.ai/credits ou escolha outra opção.")
  }
  if (TEMPORARIOS.has(resposta.status)) throw new ErroTemporario(`OpenRouter indisponível no momento (HTTP ${resposta.status})`)
  throw new Error(`O OpenRouter respondeu HTTP ${resposta.status}: ${detalhe}`)
}

/** O OpenRouter às vezes devolve 200 com o erro do provedor dentro do corpo. */
function conferirCorpo(dados: RespostaChat) {
  const erro = dados.error ?? dados.choices?.[0]?.error
  if (!erro) return
  const codigo = Number(erro.code)
  const mensagem = String(erro.message ?? "erro sem detalhe").slice(0, 300)
  if (TEMPORARIOS.has(codigo)) throw new ErroTemporario(`OpenRouter indisponível no momento (HTTP ${codigo})`)
  if (codigo === 402) throw new Error("O OpenRouter está sem créditos. Adicione saldo em openrouter.ai/credits ou escolha outra opção.")
  throw new Error(`O OpenRouter recusou o pedido: ${mensagem}`)
}

/** Uma conversa com o modelo. Todas as chamadas do app passam por aqui: chave, erros e custo ficam num lugar só. */
export async function conversar(corpo: Record<string, unknown>): Promise<RespostaChat> {
  const chave = await obterSegredo("openrouter")
  if (!chave) throw new Error("A chave do OpenRouter não está configurada")
  let resposta: Response
  try {
    resposta = await fetch(`${config.openrouter.base}/chat/completions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${chave}`, "Content-Type": "application/json", "X-Title": "Clonador de Criativos" },
      body: JSON.stringify(corpo),
      signal: AbortSignal.timeout(300_000),
    })
  } catch {
    throw new ErroTemporario("Não consegui falar com o OpenRouter agora")
  }
  if (!resposta.ok) await falhaHttp(resposta)
  const dados = (await resposta.json()) as RespostaChat
  conferirCorpo(dados)
  return dados
}

function textoDe(dados: RespostaChat) {
  return dados.choices?.[0]?.message?.content ?? ""
}

export interface ResultadoLeitura {
  leitura: Leitura
  modelo: string
  tokensEntrada: number
  tokensSaida: number
  usd: number
}

/** Pede ao modelo uma resposta em JSON. `reasoning` baixo: a leitura não precisa de raciocínio longo. */
async function pedirJson(conteudo: Conteudo[]) {
  const modelo = config.openrouter.modeloLeitura
  const dados = await conversar({
    model: modelo,
    messages: [{ role: "user", content: conteudo }],
    response_format: { type: "json_object" },
    reasoning: { effort: "low" },
  })
  return {
    texto: textoDe(dados),
    modelo,
    tokensEntrada: dados.usage?.prompt_tokens ?? 0,
    tokensSaida: dados.usage?.completion_tokens ?? 0,
    usd: custoDe(dados.usage, modelo),
  }
}

async function lerConteudo(conteudo: Conteudo[]): Promise<ResultadoLeitura> {
  const { texto, ...medidas } = await pedirJson(conteudo)
  const interpretada = interpretarLeitura(texto)
  if (!interpretada.ok) throw new ErroTemporario(interpretada.erro)
  return { leitura: interpretada.leitura, ...medidas }
}

/** O vídeo vai dentro do pedido, em base64 (cresce cerca de um terço). Acima disso o envio direto é recusado. */
export const MAX_BYTES_VIDEO = 14 * 1024 * 1024

/** Envia o vídeo inteiro e devolve fala, texto na tela, descrição visual e anatomia. */
export async function lerVideo(caminho: string): Promise<ResultadoLeitura> {
  const { size } = await stat(caminho)
  if (size > MAX_BYTES_VIDEO) {
    const mb = (size / 1024 / 1024).toFixed(1)
    throw new Error(`O vídeo tem ${mb} MB e passa do limite de ${MAX_BYTES_VIDEO / 1024 / 1024} MB para envio direto ao OpenRouter.`)
  }
  const bytes = await readFile(caminho)
  return lerConteudo([
    { type: "video_url", video_url: { url: `data:video/mp4;base64,${bytes.toString("base64")}` } },
    { type: "text", text: PROMPT_LEITURA },
  ])
}

/** Teto das imagens embutidas no mesmo pedido. */
const MAX_BYTES_IMAGENS = 12 * 1024 * 1024

/**
 * Lê uma imagem ou as lâminas de um carrossel, em ordem. As imagens vão dentro do próprio pedido.
 * Se somarem mais que o limite, as últimas lâminas ficam de fora.
 */
export async function lerImagens(caminhos: string[]): Promise<ResultadoLeitura & { lidas: number }> {
  const conteudo: Conteudo[] = []
  let lidas = 0
  let total = 0
  for (const [i, caminho] of caminhos.entries()) {
    const { size } = await stat(caminho)
    if (total + size > MAX_BYTES_IMAGENS) break
    const bytes = await readFile(caminho)
    const tipo = tipoDaImagem(bytes)
    if (!tipo) throw new Error(`o arquivo ${i + 1} não é uma imagem reconhecida`)
    total += size
    lidas++
    conteudo.push({ type: "text", text: caminhos.length > 1 ? `Lâmina ${lidas}:` : "Imagem:" })
    conteudo.push({ type: "image_url", image_url: { url: `data:${tipo};base64,${bytes.toString("base64")}` } })
  }
  if (lidas === 0) throw new Error("nenhuma imagem para ler")
  conteudo.push({ type: "text", text: PROMPT_LEITURA_IMAGEM })
  return { ...(await lerConteudo(conteudo)), lidas }
}

export interface RespostaTexto {
  texto: string
  modelo: string
  tokensEntrada: number
  tokensSaida: number
  usd: number
}

/** Pede um JSON ao modelo de texto (o mesmo da leitura). Serve para o plano de textos do clone. */
export async function gerarJson(prompt: string): Promise<RespostaTexto> {
  return pedirJson([{ type: "text", text: prompt }])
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
  throw new Error(`O modelo não devolveu imagem${motivo}.${conversa ? ` Ele respondeu: ${conversa}` : ""}`)
}
