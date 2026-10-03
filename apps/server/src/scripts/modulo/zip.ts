import { crc32, deflateRawSync, inflateRawSync } from "node:zlib"
import { t } from "./mensagens"

export interface EntradaZip {
  /** Caminho dentro do zip, sempre com "/" e sem "/" no começo. */
  nome: string
  dados: Buffer
}

// Data e hora fixas (1 de janeiro de 1980): o mesmo conteúdo gera sempre o mesmo zip, byte a byte.
const DATA_DOS = 0x0021
const HORA_DOS = 0

/** Monta um .zip comprimindo cada arquivo quando isso diminui o tamanho. */
export function montarZip(entradas: EntradaZip[]): Buffer {
  const locais: Buffer[] = []
  const centrais: Buffer[] = []
  let deslocamento = 0
  for (const { nome, dados } of entradas) {
    const nomeBytes = Buffer.from(nome, "utf8")
    const crc = crc32(dados) >>> 0
    const comprimido = deflateRawSync(dados, { level: 9 })
    const usar = comprimido.length < dados.length
    const corpo = usar ? comprimido : dados
    const metodo = usar ? 8 : 0

    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(20, 4)
    local.writeUInt16LE(0x0800, 6) // nome em UTF-8
    local.writeUInt16LE(metodo, 8)
    local.writeUInt16LE(HORA_DOS, 10)
    local.writeUInt16LE(DATA_DOS, 12)
    local.writeUInt32LE(crc, 14)
    local.writeUInt32LE(corpo.length, 18)
    local.writeUInt32LE(dados.length, 22)
    local.writeUInt16LE(nomeBytes.length, 26)
    locais.push(local, nomeBytes, corpo)

    const central = Buffer.alloc(46)
    central.writeUInt32LE(0x02014b50, 0)
    central.writeUInt16LE(20, 4)
    central.writeUInt16LE(20, 6)
    central.writeUInt16LE(0x0800, 8)
    central.writeUInt16LE(metodo, 10)
    central.writeUInt16LE(HORA_DOS, 12)
    central.writeUInt16LE(DATA_DOS, 14)
    central.writeUInt32LE(crc, 16)
    central.writeUInt32LE(corpo.length, 20)
    central.writeUInt32LE(dados.length, 24)
    central.writeUInt16LE(nomeBytes.length, 28)
    central.writeUInt32LE(deslocamento, 42)
    centrais.push(central, nomeBytes)
    deslocamento += 30 + nomeBytes.length + corpo.length
  }
  const tamanhoCentral = centrais.reduce((soma, b) => soma + b.length, 0)
  const fim = Buffer.alloc(22)
  fim.writeUInt32LE(0x06054b50, 0)
  fim.writeUInt16LE(entradas.length, 8)
  fim.writeUInt16LE(entradas.length, 10)
  fim.writeUInt32LE(tamanhoCentral, 12)
  fim.writeUInt32LE(deslocamento, 16)
  return Buffer.concat([...locais, ...centrais, fim])
}

export class ErroDeZip extends Error {}

/** Um caminho de dentro do zip que sairia da pasta de destino (por exemplo "../x" ou "/etc/x") é recusado. */
export function caminhoSeguro(nome: string): boolean {
  if (nome === "" || nome.startsWith("/") || /^[a-zA-Z]:/.test(nome) || nome.includes("\\") || nome.includes("\0")) return false
  return nome.split("/").every((parte) => parte !== ".." && parte !== "")
}

/** Lê um .zip (sem zip64) e confere o CRC de cada arquivo. Pastas vazias não entram. */
export function lerZip(zip: Buffer): EntradaZip[] {
  let fim = -1
  for (let i = zip.length - 22; i >= Math.max(0, zip.length - 22 - 0xffff); i--) {
    if (zip.readUInt32LE(i) === 0x06054b50) {
      fim = i
      break
    }
  }
  if (fim < 0) throw new ErroDeZip(t("cli.zip.naoEhZip"))
  const total = zip.readUInt16LE(fim + 10)
  let cursor = zip.readUInt32LE(fim + 16)
  const saida: EntradaZip[] = []
  for (let n = 0; n < total; n++) {
    if (zip.readUInt32LE(cursor) !== 0x02014b50) throw new ErroDeZip(t("cli.zip.indice"))
    const metodo = zip.readUInt16LE(cursor + 10)
    const crc = zip.readUInt32LE(cursor + 16)
    const tamanhoComprimido = zip.readUInt32LE(cursor + 20)
    const tamanho = zip.readUInt32LE(cursor + 24)
    const tamanhoNome = zip.readUInt16LE(cursor + 28)
    const tamanhoExtra = zip.readUInt16LE(cursor + 30)
    const tamanhoComentario = zip.readUInt16LE(cursor + 32)
    const deslocamentoLocal = zip.readUInt32LE(cursor + 42)
    const nome = zip.subarray(cursor + 46, cursor + 46 + tamanhoNome).toString("utf8")
    cursor += 46 + tamanhoNome + tamanhoExtra + tamanhoComentario
    if (nome.endsWith("/")) continue
    if (zip.readUInt32LE(deslocamentoLocal) !== 0x04034b50) throw new ErroDeZip(t("cli.zip.arquivoCorrompido", { nome }))
    const inicio = deslocamentoLocal + 30 + zip.readUInt16LE(deslocamentoLocal + 26) + zip.readUInt16LE(deslocamentoLocal + 28)
    const bruto = zip.subarray(inicio, inicio + tamanhoComprimido)
    let dados: Buffer
    if (metodo === 0) dados = Buffer.from(bruto)
    else if (metodo === 8) dados = inflateRawSync(bruto)
    else throw new ErroDeZip(t("cli.zip.compressao", { nome }))
    if (dados.length !== tamanho || (crc32(dados) >>> 0) !== crc) throw new ErroDeZip(t("cli.zip.crc", { nome }))
    saida.push({ nome, dados })
  }
  return saida
}
