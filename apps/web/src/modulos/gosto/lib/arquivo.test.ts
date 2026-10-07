import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { limparMensagens, registrarMensagens } from "@/lib/i18n"
import en from "../i18n/en"
import es from "../i18n/es"
import pt from "../i18n/pt"
import {
  arrastoDeArquivos,
  erroDoArquivo,
  TAMANHO_MAXIMO_BYTES,
} from "./arquivo"

beforeEach(() => registrarMensagens({ pt, en, es }))
afterEach(() => limparMensagens())

const MB = 1024 * 1024

describe("o arquivo escolhido", () => {
  it("o limite é o do servidor: 150 MB", () => {
    expect(TAMANHO_MAXIMO_BYTES).toBe(150 * MB)
  })

  it("um .zip de tamanho normal segue, em maiúscula ou minúscula", () => {
    expect(
      erroDoArquivo({ name: "instagram-tai.zip", size: 12 * MB })
    ).toBeNull()
    expect(erroDoArquivo({ name: "INSTAGRAM.ZIP", size: 12 * MB })).toBeNull()
    expect(erroDoArquivo({ name: "exato.zip", size: 150 * MB })).toBeNull()
  })

  it("o que não é .zip volta com a explicação", () => {
    expect(erroDoArquivo({ name: "atividade.json", size: 1000 })).toMatch(
      /não é um \.zip/
    )
    expect(erroDoArquivo({ name: "zip", size: 1000 })).toMatch(/não é um \.zip/)
  })

  it("arquivo vazio volta com a explicação", () => {
    expect(erroDoArquivo({ name: "a.zip", size: 0 })).toMatch(/vazio/)
  })

  it("arquivo acima do limite diz o tamanho, o limite e como exportar só o que importa", () => {
    const erro = erroDoArquivo({ name: "a.zip", size: 212.4 * MB })
    expect(erro).toContain("212,4 MB")
    expect(erro).toContain("150 MB")
    expect(erro).toContain("Suas atividades no Instagram")
  })
})

describe("arrastar para a página", () => {
  it("só o arrasto que leva arquivos é impedido de abrir no navegador", () => {
    expect(arrastoDeArquivos(["Files"])).toBe(true)
    expect(arrastoDeArquivos(["text/plain", "Files"])).toBe(true)
    expect(arrastoDeArquivos(["text/plain"])).toBe(false)
    expect(arrastoDeArquivos([])).toBe(false)
    expect(arrastoDeArquivos(undefined)).toBe(false)
  })
})
