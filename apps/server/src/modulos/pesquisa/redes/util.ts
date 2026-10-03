/** Funções pequenas que as redes dividem. O conteúdo vem de fora: tudo aqui trata o que chega como dado desconfiável. */

export const numero = (v: unknown): number | null => {
  if (typeof v === "number" && Number.isFinite(v) && v >= 0) return v
  if (typeof v === "string" && /^\d+(\.\d+)?$/.test(v.trim())) return Number(v)
  return null
}

export const texto = (v: unknown): string => (typeof v === "string" ? v : "")

export const endereco = (v: unknown): string | null => (typeof v === "string" && v.startsWith("https://") ? v : null)

export const caminho = (o: unknown, ...chaves: string[]): unknown => {
  let atual: unknown = o
  for (const c of chaves) {
    if (typeof atual !== "object" || atual === null) return undefined
    atual = (atual as Record<string, unknown>)[c]
  }
  return atual
}

export function dataDe(v: unknown): Date | null {
  if (typeof v === "number" && Number.isFinite(v)) {
    const d = new Date(v < 1e11 ? v * 1000 : v)
    return Number.isNaN(d.getTime()) ? null : d
  }
  if (typeof v === "string") {
    const d = new Date(v)
    return Number.isNaN(d.getTime()) ? null : d
  }
  return null
}

const UNIDADES_MS: Record<string, number> = {
  second: 1000,
  minute: 60_000,
  hour: 3_600_000,
  day: 86_400_000,
  week: 7 * 86_400_000,
  month: 30 * 86_400_000,
  year: 365 * 86_400_000,
}

/** "6 days ago" ou "Streamed 2 weeks ago" viram uma data aproximada (mês = 30 dias, ano = 365). Texto que não é isso devolve null. */
export function dataRelativa(valor: string, agora = new Date()): Date | null {
  const m = /(\d+)\s+(second|minute|hour|day|week|month|year)s?\s+ago/i.exec(valor)
  if (!m) return null
  return new Date(agora.getTime() - Number(m[1]) * UNIDADES_MS[m[2]!.toLowerCase()]!)
}

/** "5:13" e "1:02:03" viram segundos. */
export function duracaoEmSegundos(valor: unknown): number | null {
  if (typeof valor === "number" && Number.isFinite(valor) && valor >= 0) return Math.round(valor)
  if (typeof valor !== "string" || !/^\d+(:\d{1,2}){1,2}$/.test(valor.trim())) return null
  return valor.trim().split(":").reduce((soma, p) => soma * 60 + Number(p), 0)
}

/** "1.2K subscribers", "3,4 mi", "1,234" e "852" viram número. */
export function contagemTexto(valor: unknown): number | null {
  const direto = numero(valor)
  if (direto !== null) return direto
  if (typeof valor !== "string") return null
  const m = /^\s*([\d.,]+)\s*(k|m|b|mil|mi)?(?![a-z])/i.exec(valor)
  if (!m) return null
  const numeroBruto = m[1]!
  const sufixo = (m[2] ?? "").toLowerCase()
  // Com sufixo (1.2K, 3,4 mi) o ponto ou a vírgula é decimal. Sem sufixo, 1,234 ou 1.234 é milhar.
  const base = sufixo
    ? Number(numeroBruto.replace(",", "."))
    : /^\d{1,3}([.,]\d{3})+$/.test(numeroBruto)
      ? Number(numeroBruto.replace(/[.,]/g, ""))
      : Number(numeroBruto.replace(",", "."))
  if (!Number.isFinite(base)) return null
  const mult = ({ k: 1e3, mil: 1e3, m: 1e6, mi: 1e6, b: 1e9 } as Record<string, number>)[sufixo] ?? 1
  return Math.round(base * mult)
}

/** YYYY-MM-DD em UTC, o formato que os atores aceitam nos filtros de data. */
export const dataParaFiltro = (d: Date) => d.toISOString().slice(0, 10)

export const arredondar = (n: number) => Math.round(n * 10_000) / 10_000
