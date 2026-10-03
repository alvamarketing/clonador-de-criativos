import { idiomaAtual, localeAtual, t } from "./i18n"

/** Número curto: 1,2 mil e 1,5 mi em português, 1.2K e 1.5M em inglês. */
export const fmtNum = (n: number) =>
  n >= 1_000
    ? new Intl.NumberFormat(localeAtual(), { notation: "compact", maximumFractionDigits: 1 }).format(n)
    : String(Math.round(n))

export const fmtData = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleDateString(localeAtual(), {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : t("nucleo.comum.semData")

/** Dólar com `decimais` casas, no jeito do idioma: US$ 0,034 em português e espanhol, $0.034 em inglês. */
export const moedaUsd = (n: number, decimais: number) =>
  `${idiomaAtual() === "en" ? "$" : "US$ "}${new Intl.NumberFormat(localeAtual(), {
    minimumFractionDigits: decimais,
    maximumFractionDigits: decimais,
  }).format(n)}`

/** Abaixo de 1 dólar mostra até 3 casas, porque imagem e leitura custam centavos: US$ 0,034 e não "0,03". */
export const fmtUsd = (n: number) =>
  moedaUsd(n, n < 1 && !n.toFixed(3).endsWith("0") ? 3 : 2)

/** Custo na unidade do gerador: dólares no OpenRouter, créditos no izi. */
export const fmtCusto = (valor: number, unidade: "usd" | "creditos") =>
  unidade === "usd"
    ? fmtUsd(valor)
    : `${new Intl.NumberFormat(localeAtual(), { maximumFractionDigits: 1 }).format(valor)} cr`
