import { readFile, stat } from "node:fs/promises"
import { t } from "../../../i18n"
import { tipoDaImagem } from "../../../imagem"
import { pedirJson, type Conteudo } from "../../../providers/openrouter"
import { ErroTemporario } from "../../../queue"
import { instrucaoDeLeitura } from "../../../idioma"
import { interpretarLeitura, PROMPT_LEITURA, PROMPT_LEITURA_IMAGEM, type Leitura } from "./leitura"

export interface ResultadoLeitura {
  leitura: Leitura
  modelo: string
  tokensEntrada: number
  tokensSaida: number
  usd: number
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
    throw new Error(t("pesquisa.leitor.videoGrande", { mb, limite: MAX_BYTES_VIDEO / 1024 / 1024 }))
  }
  const bytes = await readFile(caminho)
  return lerConteudo([
    { type: "video_url", video_url: { url: `data:video/mp4;base64,${bytes.toString("base64")}` } },
    { type: "text", text: `${PROMPT_LEITURA}\n\n${instrucaoDeLeitura()}` },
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
    if (!tipo) throw new Error(t("pesquisa.leitor.arquivoInvalido", { n: i + 1 }))
    total += size
    lidas++
    conteudo.push({ type: "text", text: caminhos.length > 1 ? `Lâmina ${lidas}:` : "Imagem:" })
    conteudo.push({ type: "image_url", image_url: { url: `data:${tipo};base64,${bytes.toString("base64")}` } })
  }
  if (lidas === 0) throw new Error(t("pesquisa.leitor.semImagem"))
  conteudo.push({ type: "text", text: `${PROMPT_LEITURA_IMAGEM}\n\n${instrucaoDeLeitura()}` })
  return { ...(await lerConteudo(conteudo)), lidas }
}

