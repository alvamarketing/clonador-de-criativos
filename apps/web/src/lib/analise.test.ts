import { afterEach, describe, expect, it } from "vitest"
import { fmtNum as fmtNumBruto, fmtUsd, moedaUsd } from "./analise"
import { definirIdioma } from "./i18n"

afterEach(() => definirIdioma("pt"))

// O navegador usa espaço sem quebra entre o número e "mil" (de propósito, para não quebrar a linha ali).
const fmtNum = (n: number) => fmtNumBruto(n).replace(/\u00a0/g, " ")

describe("formatadores", () => {
  it("em português: 1,2 mil, US$ 0,034, US$ 1.000,00", () => {
    expect(fmtNum(999.4)).toBe("999")
    expect(fmtNum(1234)).toBe("1,2 mil")
    expect(fmtNum(1_500_000)).toBe("1,5 mi")
    expect(fmtUsd(0.034)).toBe("US$ 0,034")
    expect(fmtUsd(0.03)).toBe("US$ 0,03")
    expect(fmtUsd(0.5)).toBe("US$ 0,50")
    expect(fmtUsd(12)).toBe("US$ 12,00")
    expect(moedaUsd(1000, 2)).toBe("US$ 1.000,00")
  })

  it("em inglês: 1.2K, $0.034, $1,000.00", () => {
    definirIdioma("en")
    expect(fmtNum(1234)).toBe("1.2K")
    expect(fmtNum(1_500_000)).toBe("1.5M")
    expect(fmtUsd(0.034)).toBe("$0.034")
    expect(fmtUsd(0.03)).toBe("$0.03")
    expect(moedaUsd(1000, 2)).toBe("$1,000.00")
  })

  it("em espanhol: mantém US$ e usa vírgula decimal", () => {
    definirIdioma("es")
    expect(fmtUsd(0.034)).toBe("US$ 0,034")
    expect(fmtNum(1234)).toBe("1,2 mil")
  })
})
