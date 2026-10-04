import { randomUUID } from "node:crypto"
import { createWriteStream } from "node:fs"
import { mkdir, rename, rm } from "node:fs/promises"
import { dirname, isAbsolute, relative, resolve } from "node:path"
import { Readable } from "node:stream"
import { pipeline } from "node:stream/promises"
import { config } from "./config"
import { t } from "./i18n"

/** Resolve um caminho relativo dentro da pasta de armazenamento e recusa qualquer saída dela. */
export function caminhoSeguro(relativoAoArmazenamento: string) {
  const completo = resolve(config.pastaArmazenamento, relativoAoArmazenamento)
  const rel = relative(config.pastaArmazenamento, completo)
  if (rel.startsWith("..") || isAbsolute(rel)) throw new Error(t("nucleo.midia.foraDaPasta"))
  return completo
}

const DOMINIOS = [
  "cdninstagram.com",
  "fbcdn.net",
  "apifyusercontent.com",
  // TikTok, YouTube e as fotos de perfil do Google
  "tiktokcdn.com",
  "tiktokcdn-us.com",
  "tiktokcdn-eu.com",
  "ytimg.com",
  "ggpht.com",
  "googleusercontent.com",
]

/** Só baixamos de endereços seguros das redes que o app coleta e do Apify. O endereço vem de fora e não é confiável. */
export function hostPermitido(endereco: string): boolean {
  try {
    const u = new URL(endereco)
    return (
      u.protocol === "https:" &&
      !u.username &&
      !u.password &&
      DOMINIOS.some((d) => u.hostname === d || u.hostname.endsWith(`.${d}`))
    )
  } catch {
    return false
  }
}

export class ErroMidia extends Error {
  /** O link morreu (o Instagram expira os endereços). Só uma nova coleta resolve. */
  readonly expirou: boolean
  constructor(mensagem: string, expirou = false) {
    super(mensagem)
    this.expirou = expirou
  }
}

const REDIRECIONAMENTOS = new Set([301, 302, 303, 307, 308])

/** Baixa para o disco. Cada redirecionamento é conferido de novo, e o tamanho tem teto. */
export async function baixarSeguro(
  endereco: string,
  destino: string,
  maxBytes: number,
  buscar: typeof fetch = fetch,
): Promise<number> {
  let atual = endereco
  for (let salto = 0; salto < 4; salto++) {
    if (!hostPermitido(atual)) throw new ErroMidia(t("nucleo.midia.enderecoNaoInstagram"))
    const resposta = await buscar(atual, {
      redirect: "manual",
      headers: { "User-Agent": "Mozilla/5.0" },
      signal: AbortSignal.timeout(180_000),
    })
    if (REDIRECIONAMENTOS.has(resposta.status)) {
      const destinoSalto = resposta.headers.get("location")
      if (!destinoSalto) throw new ErroMidia(t("nucleo.midia.redirecionamentoSemDestino"))
      atual = new URL(destinoSalto, atual).toString()
      continue
    }
    if (!resposta.ok || !resposta.body) {
      const expirou = [403, 404, 410].includes(resposta.status)
      throw new ErroMidia(
        expirou ? t("nucleo.midia.linkExpirou") : t("nucleo.midia.downloadHttp", { status: resposta.status }),
        expirou,
      )
    }
    await mkdir(dirname(destino), { recursive: true })
    let total = 0
    const leitor = Readable.fromWeb(resposta.body as Parameters<typeof Readable.fromWeb>[0])
    leitor.on("data", (pedaco: Buffer) => {
      total += pedaco.length
      if (total > maxBytes) leitor.destroy(new ErroMidia(t("nucleo.midia.passaDeMb", { mb: Math.round(maxBytes / 1048576) })))
    })
    // Grava num arquivo temporário e só no fim troca pelo nome certo: dois downloads do mesmo arquivo ao mesmo tempo (a mesma conta
    // em dois projetos) nunca deixam um arquivo pela metade.
    const temporario = `${destino}.${randomUUID()}.tmp`
    try {
      await pipeline(leitor, createWriteStream(temporario))
      await rename(temporario, destino)
    } catch (e) {
      await rm(temporario, { force: true })
      throw e
    }
    return total
  }
  throw new ErroMidia(t("nucleo.midia.redirecionamentosDemais"))
}
