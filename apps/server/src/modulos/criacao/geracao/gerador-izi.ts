import { readFile } from "node:fs/promises"
import { t } from "../../../i18n"
import { caminhoSeguro } from "../../../midia"
import { tipoDaImagem } from "../../../imagem"
import { clienteIziConfigurado, ErroIzi, estadoDaExecucao, idDaExecucao, type ClienteIzi } from "../../../providers/izi"
import { ErroTemporario } from "../../../queue"
import { obterSegredo } from "../../../segredos"
import type { EntradaGeracao, Gerador, NivelInfo, ResultadoGeracao } from "./geradores"

const MODELO_PRO = "google/nano-banana-pro/edit"
const MAX_SAIDA = 25 * 1024 * 1024

/** Créditos por imagem de 1K, cotados no izi em 2 de outubro de 2026. O valor real é recotado na hora de gerar. */
const niveis = (): NivelInfo[] => [
  {
    id: "pro",
    rotulo: t("criacao.nivel.pro.rotulo"),
    descricao: t("criacao.nivel.izi.pro.descricao"),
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
  if (!mime) throw new ErroIzi(t("criacao.izi.arquivoNaoImagem", { nome }))
  const preparo = await c.ferramenta("izi_preparar_upload_imagem", { nome_arquivo: nome.slice(0, 200), content_type: mime })
  const assetId = achar(preparo, ["asset_id"])
  const enderecoEnvio = achar(preparo, ["upload_url"])
  if (!assetId || !enderecoEnvio || !enderecoEnvio.startsWith("https://")) {
    throw new ErroIzi(t("criacao.izi.semEnderecoDeEnvio", { resposta: JSON.stringify(preparo).slice(0, 200) }))
  }
  let envio: Response
  try {
    envio = await buscar(enderecoEnvio, { method: "PUT", headers: { "Content-Type": mime }, body: new Uint8Array(bytes), signal: AbortSignal.timeout(120_000) })
  } catch {
    throw new ErroTemporario(t("criacao.izi.falhaEnvio"))
  }
  if (!envio.ok) throw new ErroIzi(t("criacao.izi.envioRecusado", { status: String(envio.status) }))
  const final = await c.ferramenta("izi_finalizar_upload_imagem", { asset_id: assetId })
  const url = achar(final, ["image_url", "url"])
  if (!url || !url.startsWith("https://")) throw new ErroIzi(t("criacao.izi.envioNaoConfirmado", { resposta: JSON.stringify(final).slice(0, 200) }))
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
      throw new ErroIzi(t("criacao.izi.precisaImagemDaMarca"))
    }
    const urls: string[] = []
    for (const ref of e.referencias) urls.push(await enviarImagem(c, await ler(ref.caminho), `${ref.rotulo}.img`, buscar))
    const pedido = pedidoDoLab(e, urls)
    const cotacao = await c.ferramenta<{ credits?: number }>(pedido.cotar, pedido.base)
    creditosCotados = Number(cotacao.credits)
    if (!Number.isFinite(creditosCotados) || creditosCotados <= 0) {
      throw new ErroIzi(t("criacao.izi.semCusto", { resposta: JSON.stringify(cotacao).slice(0, 200) }))
    }
    // Nada é gerado se o preço de agora passou do que a pessoa autorizou.
    if (creditosCotados > e.tetoPorImagem + 1e-9) {
      throw new ErroIzi(t("criacao.izi.cotacaoAcimaDoTeto", { count: creditosCotados, cotado: String(creditosCotados), teto: String(e.tetoPorImagem) }))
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
        throw new ErroIzi(t("criacao.izi.respostaIncerta"))
      }
      throw erro
    }
    execId = idDaExecucao(enviado) ?? undefined
    if (!execId) throw new ErroIzi(t("criacao.izi.semIdentificador", { resposta: JSON.stringify(enviado).slice(0, 200) }))
    await e.aoEnviar?.(execId)
  }

  const inicio = Date.now()
  const limite = opcoes.limiteMs ?? 8 * 60_000
  for (;;) {
    const status = estadoDaExecucao(await c.ferramenta("izi_status", { id: execId }))
    if (status.estado === "pronto") {
      const url = status.saidas[0]
      if (!url) throw new ErroIzi(t("criacao.izi.semImagem"))
      const baixada = await baixarSaida(url, buscar)
      return { bytes: baixada.bytes, mime: baixada.mime, modelo: MODELO_PRO, custo: status.creditos ?? creditosCotados }
    }
    if (status.estado === "falhou") throw new ErroIzi(status.erro ? t("criacao.izi.falhouComMotivo", { erro: status.erro }) : t("criacao.izi.falhou"))
    if (status.estado === "cancelado") throw new ErroIzi(t("criacao.izi.cancelado"))
    if (status.estado === "aguardando_aprovacao") {
      throw new ErroIzi(t("criacao.izi.pausado"))
    }
    if (Date.now() - inicio > limite) {
      throw new ErroTemporario(t("criacao.izi.aindaGerando"), 30, false)
    }
    await dormir(opcoes.esperaMs ?? 4000)
  }
}

async function baixarSaida(url: string, buscar: typeof fetch): Promise<{ bytes: Buffer; mime: string }> {
  if (!url.startsWith("https://")) throw new ErroIzi(t("criacao.izi.enderecoInseguro"))
  let r: Response
  try {
    r = await buscar(url, { signal: AbortSignal.timeout(120_000) })
  } catch {
    throw new ErroTemporario(t("criacao.izi.falhaDownload"))
  }
  if (!r.ok) throw new ErroTemporario(t("criacao.izi.downloadRespondeu", { status: String(r.status) }))
  const bytes = Buffer.from(await r.arrayBuffer())
  if (bytes.length > MAX_SAIDA) throw new ErroIzi(t("criacao.izi.imagemGrande"))
  return { bytes, mime: tipoDaImagem(bytes) ?? "image/jpeg" }
}

export const geradorIzi: Gerador = {
  id: "izi",
  nome: "izi (Easy App)",
  unidade: "creditos",
  get niveis() {
    return niveis()
  },
  nivelPadrao: "pro",

  async situacao() {
    return (await obterSegredo("izi"))
      ? { configurado: true }
      : { configurado: false, motivo: t("criacao.gerador.faltaChaveIzi") }
  },

  async gerar(e) {
    return executarIzi(await clienteIziConfigurado(), e)
  },
}
