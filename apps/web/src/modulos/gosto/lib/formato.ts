import { fmtNum, fmtUsd, moedaUsd } from "@/lib/analise"
import { localeAtual, t } from "@/lib/i18n"

/** Formatação do módulo Meu gosto: seguidores, datas, porcentagens, iniciais e o link da conta. Sem React, para testar fácil. */

/** "2,3 mi", "12 mil", "850". Sem número lido, "?". */
export const fmtSeguidores = (n: number | null): string =>
  n === null ? "?" : fmtNum(n)

/** "7 de outubro de 2025" em português. O `fuso` só serve aos testes: na tela vale o fuso de quem olha. */
export function dataPorExtenso(iso: string, fuso?: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleDateString(localeAtual(), {
    day: "numeric",
    month: "long",
    year: "numeric",
    ...(fuso ? { timeZone: fuso } : {}),
  })
}

/** "7 de out. de 2026": a data de uma interação na lista do painel. O `fuso` só serve aos testes. */
export function dataCurta(iso: string, fuso?: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleDateString(localeAtual(), {
    day: "numeric",
    month: "short",
    year: "numeric",
    ...(fuso ? { timeZone: fuso } : {}),
  })
}

/** "de 7 de outubro de 2025 a 6 de outubro de 2026". Sem as duas pontas, nada. */
export function textoDoPeriodo(
  inicio: string | null,
  fim: string | null,
  fuso?: string
): string {
  if (!inicio || !fim) return ""
  return t("gosto.periodo", {
    inicio: dataPorExtenso(inicio, fuso),
    fim: dataPorExtenso(fim, fuso),
  })
}

/** "set. de 2026" a partir de "2026-09". Mês fora do desenho volta como veio. */
export function nomeDoMes(mes: string): string {
  const m = /^(\d{4})-(\d{2})$/.exec(mes)
  if (!m) return mes
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, 1))
  return d.toLocaleDateString(localeAtual(), {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  })
}

/** Parte de um total, em número inteiro de 0 a 100. Total zero dá zero. */
export function pct(parte: number, total: number): number {
  return total > 0 ? Math.round((parte / total) * 100) : 0
}

/** Até duas iniciais do nome ("Maria Exemplo | Marketing" vira "ME"). Sem nome com letras, as duas primeiras do @. */
export function iniciais(nome: string | null, usuario: string): string {
  const palavras = (nome ?? "")
    .split(/\s+/)
    .map((p) => Array.from(p).find((c) => /\p{L}/u.test(c)) ?? "")
    .filter(Boolean)
  const base =
    palavras.length > 0
      ? palavras.slice(0, 2).join("")
      : Array.from(usuario.replace(/[^\p{L}\p{N}]/gu, ""))
          .slice(0, 2)
          .join("")
  return (base || "?").toLocaleUpperCase()
}

/** O endereço público da conta. O @ vem do servidor, mas o link só leva letras, números, ponto e sublinhado. */
export function linkDaConta(usuario: string): string {
  return `https://www.instagram.com/${encodeURIComponent(usuario.replace(/^@/, ""))}/`
}

/** Só http e https viram link: o endereço de um item vem do arquivo do Instagram. */
export function linkSeguro(endereco: string): string | null {
  try {
    const u = new URL(endereco)
    return u.protocol === "https:" || u.protocol === "http:"
      ? u.toString()
      : null
  } catch {
    return null
  }
}

/** O tamanho do arquivo em megabytes, com uma casa: "212,4". */
export const fmtMegas = (bytes: number): string =>
  new Intl.NumberFormat(localeAtual(), { maximumFractionDigits: 1 }).format(
    bytes / (1024 * 1024)
  )

/** Número inteiro no jeito do idioma da tela ("1.486" em português, "1,486" em inglês). Todo número que entra num texto passa por aqui. */
export const fmtInteiro = (n: number): string =>
  new Intl.NumberFormat(localeAtual()).format(n)

/**
 * Dólar no jeito do app, mas com 4 casas abaixo de US$ 0,01: classificar um item custa uma fração de centavo, e "US$ 0,00" não diria nada.
 * (O `fmtUsd` do núcleo não muda: acima de um centavo ele já serve.)
 */
export const fmtDolar = (n: number): string =>
  n > 0 && n < 0.01 ? moedaUsd(n, 4) : fmtUsd(n)

const ESPECIAIS_DO_MARKDOWN = /[\\`*_[\]|<>~]/g

/**
 * Texto que vem do Instagram (@usuario, nome, legenda, hashtag) escrito dentro do Markdown sem virar formatação:
 * sublinhado, asterisco, crase, colchete, barra vertical (tabela), sinais de maior e menor e til levam uma barra antes.
 */
export const escaparMarkdown = (texto: string): string =>
  texto.replace(ESPECIAIS_DO_MARKDOWN, "\\$&")
