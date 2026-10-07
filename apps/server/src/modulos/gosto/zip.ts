import { crc32, inflateRawSync } from "node:zlib"

/**
 * Leitor de .zip só com `node:zlib`, para a exportação do Instagram. Lê o diretório central (sem varrer o arquivo todo) e extrai só as
 * entradas que o chamador pede. O zip é dado de terceiros: tudo aqui é conferido antes de confiar (tamanhos, caminhos, CRC), e nada é
 * gravado em disco. ZIP64 e arquivos criptografados são recusados.
 */

const MB = 1024 * 1024

/** Os tetos. É um objeto para os testes poderem baixá-los: no app, ninguém mexe. */
export const LIMITES = {
  /** O .zip inteiro. */
  arquivoBytes: 150 * MB,
  /** Cada arquivo extraído (um JSON da exportação). */
  jsonBytes: 25 * MB,
  /** Tudo o que se extrai de um mesmo zip, somado. */
  totalBytes: 100 * MB,
}

/**
 * `nao_e_zip`: nem começa como um .zip. `ilegivel`: começa como zip mas está cortado ou corrompido. `zip64`: um formato que este leitor
 * não lê (mesmo num arquivo pequeno). `grande_demais`: passa de um teto de tamanho.
 */
export type CodigoDeErroDeZip = "nao_e_zip" | "zip64" | "grande_demais" | "caminho_suspeito" | "ilegivel"

export class ErroDeZip extends Error {
  constructor(
    readonly codigo: CodigoDeErroDeZip,
    mensagem: string,
  ) {
    super(mensagem)
  }
}

export interface EntradaDoZip {
  /** Caminho dentro do zip, sempre com "/". */
  caminho: string
  metodo: number
  tamanhoComprimido: number
  tamanho: number
  crc: number
  deslocamentoLocal: number
  criptografada: boolean
  /** Pasta (o nome termina em "/"). Não tem conteúdo. */
  pasta: boolean
}

const ASSINATURA_CENTRAL = 0x02014b50
const ASSINATURA_LOCAL = 0x04034b50
const ASSINATURA_FIM = 0x06054b50
const ASSINATURA_ZIP64_LOCALIZADOR = 0x07064b50
const SENTINELA_16 = 0xffff
const SENTINELA_32 = 0xffffffff

/** Um caminho que sairia da pasta do zip (`..`, absoluto, com letra de unidade ou com byte nulo) é suspeito. O "\" vira "/" (zips feitos no Windows). */
export function normalizarCaminho(bruto: string): string | null {
  if (bruto.includes("\0")) return null
  const caminho = bruto.replace(/\\/g, "/")
  if (caminho.startsWith("/") || /^[a-zA-Z]:/.test(caminho)) return null
  if (caminho.split("/").some((parte) => parte === "..")) return null
  return caminho
}

function acharFim(zip: Buffer): number {
  const inicio = Math.max(0, zip.length - 22 - 0xffff)
  for (let i = zip.length - 22; i >= inicio; i--) {
    if (zip.readUInt32LE(i) !== ASSINATURA_FIM) continue
    // O comentário do fim tem o tamanho dito no registro: uma assinatura solta dentro de outro comentário não vale.
    if (i + 22 + zip.readUInt16LE(i + 20) === zip.length) return i
  }
  return -1
}

/** Lista as entradas do diretório central. Recusa o zip inteiro se algo nele for suspeito ou grande demais para este leitor. */
export function listarEntradas(zip: Buffer): EntradaDoZip[] {
  if (zip.length > LIMITES.arquivoBytes) throw new ErroDeZip("grande_demais", "O arquivo passa do limite de tamanho.")
  // Todo zip começa com "PK". Sem isso não é zip; com isso mas sem o fim do diretório central, é um zip cortado ou corrompido.
  if (zip.length < 2 || zip.readUInt16LE(0) !== 0x4b50) throw new ErroDeZip("nao_e_zip", "O arquivo não é um .zip.")
  const fim = zip.length < 22 ? -1 : acharFim(zip)
  if (fim < 0) throw new ErroDeZip("ilegivel", "O .zip está cortado ou corrompido.")

  const discoDoFim = zip.readUInt16LE(fim + 4)
  const discoDoCentral = zip.readUInt16LE(fim + 6)
  const total = zip.readUInt16LE(fim + 10)
  const tamanhoCentral = zip.readUInt32LE(fim + 12)
  const deslocamentoCentral = zip.readUInt32LE(fim + 16)
  const temLocalizadorZip64 = fim >= 20 && zip.readUInt32LE(fim - 20) === ASSINATURA_ZIP64_LOCALIZADOR
  if (temLocalizadorZip64 || total === SENTINELA_16 || tamanhoCentral === SENTINELA_32 || deslocamentoCentral === SENTINELA_32) {
    throw new ErroDeZip("zip64", "ZIP64 não é aceito.")
  }
  if (discoDoFim !== 0 || discoDoCentral !== 0) throw new ErroDeZip("ilegivel", "Zip em várias partes não é aceito.")
  if (deslocamentoCentral + tamanhoCentral > fim) throw new ErroDeZip("ilegivel", "O diretório central do zip está fora do lugar.")

  const entradas: EntradaDoZip[] = []
  let posicao = deslocamentoCentral
  for (let n = 0; n < total; n++) {
    if (posicao + 46 > fim || zip.readUInt32LE(posicao) !== ASSINATURA_CENTRAL) throw new ErroDeZip("ilegivel", "O diretório central do zip está corrompido.")
    const flags = zip.readUInt16LE(posicao + 8)
    const tamanhoComprimido = zip.readUInt32LE(posicao + 20)
    const tamanho = zip.readUInt32LE(posicao + 24)
    const tamanhoDoNome = zip.readUInt16LE(posicao + 28)
    const tamanhoDoExtra = zip.readUInt16LE(posicao + 30)
    const tamanhoDoComentario = zip.readUInt16LE(posicao + 32)
    const deslocamentoLocal = zip.readUInt32LE(posicao + 42)
    if (tamanhoComprimido === SENTINELA_32 || tamanho === SENTINELA_32 || deslocamentoLocal === SENTINELA_32) throw new ErroDeZip("zip64", "ZIP64 não é aceito.")
    const fimDoRegistro = posicao + 46 + tamanhoDoNome + tamanhoDoExtra + tamanhoDoComentario
    if (fimDoRegistro > fim) throw new ErroDeZip("ilegivel", "O diretório central do zip está corrompido.")
    const caminho = normalizarCaminho(zip.toString("utf8", posicao + 46, posicao + 46 + tamanhoDoNome))
    if (caminho === null) throw new ErroDeZip("caminho_suspeito", "O zip tem um caminho suspeito.")
    entradas.push({
      caminho,
      metodo: zip.readUInt16LE(posicao + 10),
      tamanhoComprimido,
      tamanho,
      crc: zip.readUInt32LE(posicao + 16),
      deslocamentoLocal,
      criptografada: (flags & 1) !== 0,
      pasta: caminho.endsWith("/"),
    })
    posicao = fimDoRegistro
  }
  return entradas
}

/**
 * Extrai uma entrada. Passou de `limite` bytes (pelo tamanho dito ou, no deflate, pelo que realmente sai), é recusada: o tamanho
 * dito no zip pode mentir, então o `maxOutputLength` do inflate é o freio de verdade. Confere o tamanho e o CRC no fim.
 */
export function extrairEntrada(zip: Buffer, entrada: EntradaDoZip, limite: number = LIMITES.jsonBytes): Buffer {
  if (entrada.pasta) return Buffer.alloc(0)
  if (entrada.criptografada) throw new ErroDeZip("ilegivel", "Arquivo criptografado no zip.")
  if (entrada.tamanho > limite || entrada.tamanhoComprimido > limite) throw new ErroDeZip("grande_demais", "Um arquivo do zip passa do limite de tamanho.")
  const local = entrada.deslocamentoLocal
  if (local + 30 > zip.length || zip.readUInt32LE(local) !== ASSINATURA_LOCAL) throw new ErroDeZip("ilegivel", "O cabeçalho de um arquivo do zip está corrompido.")
  const inicio = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28)
  const fim = inicio + entrada.tamanhoComprimido
  if (fim > zip.length) throw new ErroDeZip("ilegivel", "Um arquivo do zip está cortado no meio.")
  const comprimido = zip.subarray(inicio, fim)

  let dados: Buffer
  if (entrada.metodo === 0) {
    if (entrada.tamanhoComprimido !== entrada.tamanho) throw new ErroDeZip("ilegivel", "Os tamanhos de um arquivo do zip não batem.")
    dados = comprimido
  } else if (entrada.metodo === 8) {
    try {
      dados = inflateRawSync(comprimido, { maxOutputLength: limite })
    } catch (e) {
      if ((e as { code?: string }).code === "ERR_BUFFER_TOO_LARGE") throw new ErroDeZip("grande_demais", "Um arquivo do zip passa do limite de tamanho.")
      throw new ErroDeZip("ilegivel", "Não consegui descomprimir um arquivo do zip.")
    }
  } else {
    throw new ErroDeZip("ilegivel", "O zip usa um método de compressão que não é aceito.")
  }
  if (dados.length !== entrada.tamanho || crc32(dados) >>> 0 !== entrada.crc) throw new ErroDeZip("ilegivel", "Um arquivo do zip está corrompido.")
  return dados
}

/** Extrai várias entradas, com o teto do total somado. */
export function extrairEntradas(zip: Buffer, entradas: EntradaDoZip[]): { entrada: EntradaDoZip; dados: Buffer }[] {
  let somado = 0
  return entradas.map((entrada) => {
    const dados = extrairEntrada(zip, entrada, Math.min(LIMITES.jsonBytes, LIMITES.totalBytes - somado))
    somado += dados.length
    return { entrada, dados }
  })
}
