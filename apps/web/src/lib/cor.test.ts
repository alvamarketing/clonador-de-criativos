import { describe, expect, it } from "vitest"
import {
  aplicarDestaque,
  AZUL_PADRAO,
  contraste,
  corSobre,
  DESTAQUES,
  ehHex,
  faviconDoDestaque,
  luminancia,
  normalizarHex,
} from "./cor"

describe("cor", () => {
  it("aceita só #rrggbb e normaliza o que a pessoa digita", () => {
    expect(ehHex("#286eea")).toBe(true)
    expect(ehHex("#286EEA")).toBe(true)
    for (const ruim of ["286eea", "#fff", "#12345", "#gggggg", "azul", ""]) expect(ehHex(ruim), ruim).toBe(false)
    expect(normalizarHex("  E5484D ")).toBe("#e5484d")
    expect(normalizarHex("#E5484D")).toBe("#e5484d")
    expect(normalizarHex("e54")).toBeNull()
  })

  it("calcula luminância e contraste como a norma de acessibilidade", () => {
    expect(luminancia("#000000")).toBe(0)
    expect(luminancia("#ffffff")).toBeCloseTo(1, 5)
    expect(contraste("#000000", "#ffffff")).toBeCloseTo(21, 1)
    expect(contraste("#777777", "#777777")).toBeCloseTo(1, 5)
  })

  it("escolhe texto claro ou escuro, e o texto escolhido sempre se lê (contraste de pelo menos 4,5) sobre cada destaque", () => {
    expect(corSobre("#05070b")).toBe("#ffffff")
    expect(corSobre("#f2a516")).toBe("#0c1322")
    for (const d of DESTAQUES) {
      expect(contraste(d.hex, corSobre(d.hex)), d.id).toBeGreaterThanOrEqual(4.5)
    }
    // cores extremas escolhidas à mão também ficam legíveis
    for (const hex of ["#ffff00", "#00ff00", "#000000", "#ffffff", "#ff00ff", "#808080"]) {
      expect(contraste(hex, corSobre(hex)), hex).toBeGreaterThanOrEqual(4.5)
    }
  })

  it("a lista de destaques tem o azul do produto primeiro, sem repetição", () => {
    expect(DESTAQUES[0]!.hex).toBe(AZUL_PADRAO)
    expect(new Set(DESTAQUES.map((d) => d.hex)).size).toBe(DESTAQUES.length)
    expect(new Set(DESTAQUES.map((d) => d.id)).size).toBe(DESTAQUES.length)
    for (const d of DESTAQUES) expect(ehHex(d.hex)).toBe(true)
  })

  it("aplica o destaque no documento e tira de volta, sem aceitar valor inválido", () => {
    const props = new Map<string, string>()
    const raiz = {
      style: {
        setProperty: (k: string, v: string) => props.set(k, v),
        removeProperty: (k: string) => props.delete(k),
      },
    } as unknown as HTMLElement
    aplicarDestaque(raiz, "#e5484d")
    expect(props.get("--brand")).toBe("#e5484d")
    expect(props.get("--on-brand")).toBe(corSobre("#e5484d"))
    aplicarDestaque(raiz, "vermelho")
    expect(props.size).toBe(0)
    aplicarDestaque(raiz, "#e5484d")
    aplicarDestaque(raiz, null)
    expect(props.size).toBe(0)
  })

  it("o ícone da aba leva a cor escolhida", () => {
    const url = faviconDoDestaque("#e5484d")
    expect(url.startsWith("data:image/svg+xml,")).toBe(true)
    expect(decodeURIComponent(url)).toContain("#e5484d")
  })
})
