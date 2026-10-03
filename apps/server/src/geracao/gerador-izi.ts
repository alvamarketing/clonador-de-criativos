import { readFile } from "node:fs/promises"
import { caminhoSeguro } from "../midia"
import { tipoDaImagem } from "../imagem"
import { clienteIziConfigurado, ErroIzi, estadoDaExecucao, idDaExecucao, type ClienteIzi } from "../providers/izi"
import { ErroTemporario } from "../queue"
import { obterSegredo } from "../segredos"
import type { EntradaGeracao, Gerador, NivelInfo, ResultadoGeracao } from "./geradores"

const MODELO_PRO = "google/nano-banana-pro/edit"
const MAX_SAIDA = 25 * 1024 * 1024

/** Créditos por imagem de 1K, cotados no izi em 2 de outubro de 2026. O valor real é recotado na hora de gerar. */
const niveis: NivelInfo[] = [
  {
    id: "pro",
    rotulo: "Pro",
    descricao: "Nano Banana Pro (Gemini 3 Pro Image) pelo Lab do izi. O mais fiel em texto. Cria a peça a partir da marca, sem copiar a referência.",
    modelo: MODELO_PRO,
    custoPorImagem: 14,
    sugerido: true,
  },
]

interface Opcoes {
  buscar?: typeof fetch
  /** Pausa entre consultas de andamento. */
  esperaMs?: number
  /** Quanto esperar, no total, antes de devolver a tarefa à fila para olhar de novo. */
  limiteMs?: number
  lerArquivo?: (caminhoRelativo: string) => Promise<Buffer>
}

function achar(resposta: unknown, chaves: string[]): string | null {
  if (!resposta || typeof resposta !== "object") return null
  for (const [k, v] of Object.entries(resposta as Record<string, unknown>)) {
    if (chaves.includes(k) && typeof v === "string") return v
  }
  for (const v of Object.values(resposta as Record<string, unknown>)) {
    const r = achar(v, chaves)
    if (r) return r
  }
  return null
}

/** Sobe uma imagem ao izi em duas etapas e devolve o endereço temporário que o izi entrega ao gerador. */
async function enviarImagem(c: ClienteIzi, bytes: Buffer, nome: string, buscar: typeof fetch): Promise<string> {
  const mime = tipoDaImagem(bytes)
  if (!mime) throw new ErroIzi(`O arquivo "${nome}" não é uma imagem reconhecida.`)
  const preparo = await c.ferramenta("izi_preparar_upload_imagem", { nome_arquivo: nome.slice(0, 200), content_type: mime })
  const assetId = achar(preparo, ["asset_id"])
  const enderecoEnvio = achar(preparo, ["upload_url"])
  if (!assetId || !enderecoEnvio || !enderecoEnvio.startsWith("https://")) {
    throw new ErroIzi(`O izi não devolveu o endereço de envio. Resposta: ${JSON.stringify(preparo).slice(0, 200)}`)
  }
  let envio: Response
  try {
    envio = await buscar(enderecoEnvio, { method: "PUT", headers: { "Content-Type": mime }, body: new Uint8Array(bytes), signal: AbortSignal.timeout(120_000) })
  } catch {
    throw new ErroTemporario("falha ao enviar a imagem ao izi")
  }
  if (!envio.ok) throw new ErroIzi(`O izi recusou o envio da imagem (HTTP ${envio.status}).`)
  const final = await c.ferramenta("izi_finalizar_upload_imagem", { asset_id: assetId })
  const url = achar(final, ["image_url", "url"])
  if (!url || !url.startsWith("https://")) throw new ErroIzi(`O izi não confirmou o envio da imagem. Resposta: ${JSON.stringify(final).slice(0, 200)}`)
  return url
}

function pedidoDoLab(e: EntradaGeracao, urls: string[]) {
  return {
    cotar: "izi_lab_cotar",
    gerar: "izi_lab_gerar",
    base: {
      model_id: MODELO_PRO,
      inputs: { prompt: e.prompt, images: urls, aspect_ratio: e.proporcao, resolution: "1k", output_format: "png" },
    },
  }
}

const dormir = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** O caminho completo no izi: subir, cotar, conferir o teto, gerar, acompanhar e baixar. */
export async function executarIzi(c: ClienteIzi, e: EntradaGeracao, opcoes: Opcoes = {}): Promise<ResultadoGeracao> {
  const buscar = opcoes.buscar ?? fetch
  const ler = opcoes.lerArquivo ?? ((rel: string) => readFile(caminhoSeguro(rel)))
  let execId = e.retomarDe
  let creditosCotados = 0

  if (!execId) {
    // O modelo de edição do izi exige ao menos uma imagem. Como a referência não é enviada, ela vem da marca.
    if (e.referencias.length === 0) {
      throw new ErroIzi("O izi precisa de ao menos uma imagem da marca (logo ou foto) neste nível. Envie uma em Marcas e materiais.")
    }
    const urls: string[] = []
    for (const ref of e.referencias) urls.push(await enviarImagem(c, await ler(ref.caminho), `${ref.rotulo}.img`, buscar))
    const pedido = pedidoDoLab(e, urls)
    const cotacao = await c.ferramenta<{ credits?: number }>(pedido.cotar, pedido.base)
    creditosCotados = Number(cotacao.credits)
    if (!Number.isFinite(creditosCotados) || creditosCotados <= 0) {
      throw new ErroIzi(`O izi não informou o custo. Resposta: ${JSON.stringify(cotacao).slice(0, 200)}`)
    }
    // Nada é gerado se o preço de agora passou do que a pessoa autorizou.
    if (creditosCotados > e.tetoPorImagem + 1e-9) {
      throw new ErroIzi(`O izi cotou ${creditosCotados} créditos por imagem, acima dos ${e.tetoPorImagem} autorizados. Nada foi gasto.`)
    }
    let enviado: unknown
    try {
      enviado = await c.ferramenta(pedido.gerar, {
        ...pedido.base,
        max_credits: creditosCotados,
        confirmar: true,
        idempotency_key: e.chaveDeIdempotencia,
      })
    } catch (erro) {
      // Resposta incerta (queda de conexão, erro 5xx): o pedido pode ter sido aceito e cobrado. Não reenviamos sozinhos.
      if (erro instanceof ErroTemporario) {
        throw new ErroIzi(
          "Não tenho certeza se o izi recebeu o pedido. Confira o histórico no izi antes de gerar de novo, para não pagar duas vezes.",
        )
      }
      throw erro
    }
    execId = idDaExecucao(enviado) ?? undefined
    if (!execId) throw new ErroIzi(`O izi aceitou o pedido mas não devolveu o identificador. Resposta: ${JSON.stringify(enviado).slice(0, 200)}`)
    await e.aoEnviar?.(execId)
  }

  const inicio = Date.now()
  const limite = opcoes.limiteMs ?? 8 * 60_000
  for (;;) {
    const status = estadoDaExecucao(await c.ferramenta("izi_status", { id: execId }))
    if (status.estado === "pronto") {
      const url = status.saidas[0]
      if (!url) throw new ErroIzi("O izi terminou mas não devolveu a imagem.")
      const baixada = await baixarSaida(url, buscar)
      return { bytes: baixada.bytes, mime: baixada.mime, modelo: MODELO_PRO, custo: status.creditos ?? creditosCotados }
    }
    if (status.estado === "falhou") throw new ErroIzi(`O izi não conseguiu gerar${status.erro ? `: ${status.erro}` : "."}`)
    if (status.estado === "cancelado") throw new ErroIzi("A geração foi cancelada no izi.")
    if (status.estado === "aguardando_aprovacao") {
      throw new ErroIzi("O izi pausou a geração por causa do limite da chave. Aumente o limite no izi e gere de novo.")
    }
    if (Date.now() - inicio > limite) {
      throw new ErroTemporario("o izi ainda está gerando; vou olhar de novo", 30, false)
    }
    await dormir(opcoes.esperaMs ?? 4000)
  }
}

async function baixarSaida(url: string, buscar: typeof fetch): Promise<{ bytes: Buffer; mime: string }> {
  if (!url.startsWith("https://")) throw new ErroIzi("O izi devolveu um endereço de imagem inseguro.")
  let r: Response
  try {
    r = await buscar(url, { signal: AbortSignal.timeout(120_000) })
  } catch {
    throw new ErroTemporario("falha ao baixar a imagem gerada")
  }
  if (!r.ok) throw new ErroTemporario(`o download da imagem gerada respondeu HTTP ${r.status}`)
  const bytes = Buffer.from(await r.arrayBuffer())
  if (bytes.length > MAX_SAIDA) throw new ErroIzi("A imagem gerada passa de 25 MB.")
  return { bytes, mime: tipoDaImagem(bytes) ?? "image/jpeg" }
}

export const geradorIzi: Gerador = {
  id: "izi",
  nome: "izi (Easy App)",
  unidade: "creditos",
  niveis,
  nivelPadrao: "pro",

  async situacao() {
    return (await obterSegredo("izi"))
      ? { configurado: true }
      : { configurado: false, motivo: "Falta a chave do izi, em Configurações." }
  },

  async gerar(e) {
    return executarIzi(await clienteIziConfigurado(), e)
  },
}
