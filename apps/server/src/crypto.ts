import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto"
import { dirname, resolve } from "node:path"
import { config } from "./config"
import { t } from "./i18n"

const ALGORITMO = "aes-256-gcm"
let memoria: Buffer | undefined

/**
 * Chave que protege as chaves de API guardadas no banco.
 * Vem de CHAVE_MESTRA (32 bytes em base64). Sem ela, o servidor cria uma no primeiro uso
 * e guarda em storage/.chave-mestra, legível só por você. Faça backup desse arquivo junto com o banco:
 * sem ele, as chaves salvas não podem ser lidas e precisam ser coladas de novo.
 */
export function chaveMestra(): Buffer {
  if (memoria) return memoria
  if (process.env.CHAVE_MESTRA) {
    const k = Buffer.from(process.env.CHAVE_MESTRA, "base64")
    if (k.length !== 32) throw new Error(t("nucleo.crypto.chaveMestraTamanho"))
    return (memoria = k)
  }
  const arquivo = resolve(config.pastaArmazenamento, ".chave-mestra")
  if (existsSync(arquivo)) {
    return (memoria = Buffer.from(readFileSync(arquivo, "utf8").trim(), "base64"))
  }
  mkdirSync(dirname(arquivo), { recursive: true })
  const nova = randomBytes(32)
  writeFileSync(arquivo, nova.toString("base64"), { mode: 0o600 })
  chmodSync(arquivo, 0o600)
  return (memoria = nova)
}

export function cifrar(texto: string, chave: Buffer = chaveMestra()): string {
  const iv = randomBytes(12)
  const cifra = createCipheriv(ALGORITMO, chave, iv)
  const dados = Buffer.concat([cifra.update(texto, "utf8"), cifra.final()])
  return ["v1", iv.toString("base64"), cifra.getAuthTag().toString("base64"), dados.toString("base64")].join(":")
}

export function decifrar(valor: string, chave: Buffer = chaveMestra()): string {
  const [versao, iv, tag, dados] = valor.split(":")
  if (versao !== "v1" || !iv || !tag || !dados) throw new Error(t("nucleo.crypto.formatoDesconhecido"))
  const decifra = createDecipheriv(ALGORITMO, chave, Buffer.from(iv, "base64"))
  decifra.setAuthTag(Buffer.from(tag, "base64"))
  return Buffer.concat([decifra.update(Buffer.from(dados, "base64")), decifra.final()]).toString("utf8")
}
