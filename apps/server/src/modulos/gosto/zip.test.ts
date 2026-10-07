import { deflateRawSync } from "node:zlib"
import { afterEach, describe, expect, it } from "vitest"
import { montarZipDeTeste, posicaoDoRegistroCentral } from "./fixture"
import { ErroDeZip, extrairEntrada, extrairEntradas, LIMITES, listarEntradas, normalizarCaminho } from "./zip"

const ORIGINAIS = { ...LIMITES }
afterEach(() => Object.assign(LIMITES, ORIGINAIS))

/** Roda `f` e devolve o código do ErroDeZip que ela lançou (ou falha o teste se não lançou). */
function codigoDoErro(f: () => unknown): string {
  try {
    f()
  } catch (e) {
    expect(e).toBeInstanceOf(ErroDeZip)
    return (e as ErroDeZip).codigo
  }
  throw new Error("era para lançar um ErroDeZip")
}

describe("leitor de zip", () => {
  it("os tetos: 150 MB o arquivo, 25 MB cada JSON extraído e 100 MB tudo somado", () => {
    expect(ORIGINAIS).toEqual({ arquivoBytes: 150 * 1024 * 1024, jsonBytes: 25 * 1024 * 1024, totalBytes: 100 * 1024 * 1024 })
  })

  it("lê o diretório central e extrai só as entradas pedidas, em deflate e sem compressão", () => {
    const zip = montarZipDeTeste([
      { nome: "a/likes/liked_posts.json", dados: JSON.stringify([{ a: 1 }]) },
      { nome: "a/saved/saved_posts.json", dados: "[]", metodo: "stored" },
      { nome: "a/ads/outro.json", dados: "x".repeat(1000) },
    ])
    const entradas = listarEntradas(zip)
    expect(entradas.map((e) => e.caminho)).toEqual(["a/likes/liked_posts.json", "a/saved/saved_posts.json", "a/ads/outro.json"])
    expect(entradas.map((e) => e.metodo)).toEqual([8, 0, 8])
    const pedidas = entradas.filter((e) => e.caminho.endsWith("_posts.json"))
    const extraidas = extrairEntradas(zip, pedidas)
    expect(extraidas.map((x) => x.dados.toString("utf8"))).toEqual(['[{"a":1}]', "[]"])
  })

  it("lê um zip com comentário no fim e com nomes em UTF-8", () => {
    const zip = montarZipDeTeste([{ nome: "pasta/acentuação.json", dados: "{}" }], { comentario: "feito para o teste" })
    expect(listarEntradas(zip).map((e) => e.caminho)).toEqual(["pasta/acentuação.json"])
  })

  it("um zip vazio é um zip, só sem entradas", () => {
    expect(listarEntradas(montarZipDeTeste([]))).toEqual([])
  })

  it("o que nem começa como zip é `nao_e_zip`; o que começa como zip mas está cortado ou sem fim é `ilegivel`", () => {
    expect(codigoDoErro(() => listarEntradas(Buffer.from("isto é um texto qualquer, não um zip")))).toBe("nao_e_zip")
    expect(codigoDoErro(() => listarEntradas(Buffer.alloc(0)))).toBe("nao_e_zip")
    expect(codigoDoErro(() => listarEntradas(Buffer.from("P")))).toBe("nao_e_zip")
    expect(codigoDoErro(() => listarEntradas(Buffer.concat([Buffer.from("PK"), Buffer.alloc(100)])))).toBe("ilegivel")
    expect(codigoDoErro(() => listarEntradas(Buffer.from("PK")))).toBe("ilegivel")
    const inteiro = montarZipDeTeste([{ nome: "a.json", dados: "x".repeat(2000) }, { nome: "b.json", dados: "{}" }])
    for (const corte of [30, 100, inteiro.length - 30, inteiro.length - 1]) expect(codigoDoErro(() => listarEntradas(inteiro.subarray(0, corte))), `cortado em ${corte}`).toBe("ilegivel")
  })

  it("recusa ZIP64 (pelos contadores e tamanhos que estouram o formato clássico, e pelo localizador)", () => {
    const base = montarZipDeTeste([{ nome: "a.json", dados: "{}" }])
    const fim = base.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]))

    const contadores = Buffer.from(base)
    contadores.writeUInt16LE(0xffff, fim + 10)
    expect(codigoDoErro(() => listarEntradas(contadores))).toBe("zip64")

    const deslocamento = Buffer.from(base)
    deslocamento.writeUInt32LE(0xffffffff, fim + 16)
    expect(codigoDoErro(() => listarEntradas(deslocamento))).toBe("zip64")

    const tamanhoNaEntrada = Buffer.from(base)
    tamanhoNaEntrada.writeUInt32LE(0xffffffff, posicaoDoRegistroCentral(base, 0) + 24)
    expect(codigoDoErro(() => listarEntradas(tamanhoNaEntrada))).toBe("zip64")

    const localizador = Buffer.alloc(20)
    localizador.writeUInt32LE(0x07064b50, 0)
    const comLocalizador = Buffer.concat([base.subarray(0, fim), localizador, base.subarray(fim)])
    expect(codigoDoErro(() => listarEntradas(comLocalizador))).toBe("zip64")
  })

  it("recusa o zip inteiro quando uma entrada tem caminho suspeito", () => {
    for (const nome of ["../fora.json", "pasta/../../fora.json", "/absoluto.json", "C:/windows.json", "..\\fora.json"]) {
      expect(codigoDoErro(() => listarEntradas(montarZipDeTeste([{ nome: "ok.json", dados: "{}" }, { nome, dados: "{}" }]))), nome).toBe("caminho_suspeito")
    }
    expect(normalizarCaminho("a\\b\\c.json")).toBe("a/b/c.json")
    expect(normalizarCaminho("nome\0.json")).toBeNull()
    expect(normalizarCaminho("a/../b.json")).toBeNull()
  })

  it("recusa o arquivo que passa do teto de tamanho, sem nem olhar dentro", () => {
    LIMITES.arquivoBytes = 100
    expect(codigoDoErro(() => listarEntradas(montarZipDeTeste([{ nome: "a.json", dados: "x".repeat(500), metodo: "stored" }])))).toBe("grande_demais")
  })

  it("recusa um JSON que passa do teto, pelo tamanho dito no zip", () => {
    const zip = montarZipDeTeste([{ nome: "a.json", dados: "x".repeat(5000) }])
    LIMITES.jsonBytes = 1000
    const [entrada] = listarEntradas(zip)
    expect(codigoDoErro(() => extrairEntrada(zip, entrada!))).toBe("grande_demais")
  })

  it("recusa o JSON que mente o tamanho: o maxOutputLength do inflate é o freio de verdade", () => {
    const zip = Buffer.from(montarZipDeTeste([{ nome: "bomba.json", dados: "0".repeat(200_000) }]))
    // o zip diz que o arquivo tem 10 bytes; ao descomprimir, saem 200 mil
    zip.writeUInt32LE(10, posicaoDoRegistroCentral(zip, 0) + 24)
    LIMITES.jsonBytes = 5000
    const [entrada] = listarEntradas(zip)
    expect(entrada!.tamanho).toBe(10)
    expect(codigoDoErro(() => extrairEntrada(zip, entrada!))).toBe("grande_demais")
  })

  it("o total extraído de um zip também tem teto", () => {
    const zip = montarZipDeTeste([
      { nome: "a.json", dados: "x".repeat(600), metodo: "stored" },
      { nome: "b.json", dados: "y".repeat(600), metodo: "stored" },
    ])
    LIMITES.totalBytes = 1000
    expect(codigoDoErro(() => extrairEntradas(zip, listarEntradas(zip)))).toBe("grande_demais")
  })

  it("confere o CRC: um byte trocado no conteúdo é arquivo corrompido", () => {
    const zip = Buffer.from(montarZipDeTeste([{ nome: "a.json", dados: '{"ok":true}', metodo: "stored" }]))
    const [entrada] = listarEntradas(zip)
    zip[30 + "a.json".length] = 0x58
    expect(codigoDoErro(() => extrairEntrada(zip, entrada!))).toBe("ilegivel")
  })

  it("recusa conteúdo que o deflate não consegue descomprimir, método desconhecido e arquivo criptografado", () => {
    const base = montarZipDeTeste([{ nome: "a.json", dados: "x".repeat(300) }])
    const [entrada] = listarEntradas(base)
    const lixo = Buffer.from(base)
    // o primeiro byte 0xff declara um bloco de tipo inválido
    lixo[30 + "a.json".length] = 0xff
    expect(codigoDoErro(() => extrairEntrada(lixo, entrada!))).toBe("ilegivel")

    const metodo = Buffer.from(base)
    metodo.writeUInt16LE(99, posicaoDoRegistroCentral(base, 0) + 10)
    expect(codigoDoErro(() => extrairEntrada(metodo, listarEntradas(metodo)[0]!))).toBe("ilegivel")

    const cifrado = Buffer.from(base)
    cifrado.writeUInt16LE(1, posicaoDoRegistroCentral(base, 0) + 8)
    expect(codigoDoErro(() => extrairEntrada(cifrado, listarEntradas(cifrado)[0]!))).toBe("ilegivel")
  })

  it("recusa um zip cortado no meio (sem o fim do diretório central) e um diretório central fora do lugar", () => {
    const zip = montarZipDeTeste([{ nome: "a.json", dados: "{}" }])
    expect(codigoDoErro(() => listarEntradas(zip.subarray(0, zip.length - 10)))).toBe("ilegivel")
    const fora = Buffer.from(zip)
    fora.writeUInt32LE(zip.length, zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06])) + 16)
    expect(codigoDoErro(() => listarEntradas(fora))).toBe("ilegivel")
  })

  it("um deflate que passa do limite por pouco é recusado, e um que cabe passa", () => {
    const dados = Buffer.from("a".repeat(2000))
    const zip = montarZipDeTeste([{ nome: "a.json", dados }])
    const [entrada] = listarEntradas(zip)
    expect(extrairEntrada(zip, entrada!, 2000).length).toBe(2000)
    expect(codigoDoErro(() => extrairEntrada(zip, entrada!, 1999))).toBe("grande_demais")
    expect(deflateRawSync(dados).length).toBeLessThan(2000)
  })
})
