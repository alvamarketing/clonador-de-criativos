import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"

/** A versão tem o formato 1.2.3 (três números separados por ponto)? */
export const ehVersaoValida = (v: unknown): v is string => typeof v === "string" && /^\d+\.\d+\.\d+$/.test(v)

/** Compara versões "1.2.3". Devolve negativo, zero ou positivo. */
export function compararVersoes(a: string, b: string): number {
  const pa = a.split(".").map(Number)
  const pb = b.split(".").map(Number)
  for (let i = 0; i < 3; i++) if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pa[i] ?? 0) - (pb[i] ?? 0)
  return 0
}

/** A versão do núcleo (o app sem os módulos) instalada numa pasta de projeto: a do package.json da raiz. Nulo se não achar. */
export function versaoDoNucleo(raiz: string): string | null {
  const caminho = join(raiz, "package.json")
  if (!existsSync(caminho)) return null
  try {
    const v = (JSON.parse(readFileSync(caminho, "utf8")) as { version?: unknown }).version
    return ehVersaoValida(v) ? v : null
  } catch {
    return null
  }
}

/** O que está torto no campo `dependeVersoes` de um manifesto. Quem chama traduz isto na mensagem do seu lugar (servidor ou comando). */
export type ProblemaDeDependeVersoes =
  /** O campo não é um objeto (módulo: versão mínima). */
  | { tipo: "formato" }
  /** Pede versão mínima de um módulo que o manifesto não declara em `depende`. */
  | { tipo: "semDepende"; dep: string }
  /** A versão mínima não tem o formato 1.2.3. */
  | { tipo: "versao"; dep: string; versao: string }

/**
 * Confere o campo opcional `dependeVersoes` (versão mínima de cada módulo de que este depende): precisa ser um objeto,
 * cada chave precisa estar em `depende` e cada valor precisa ser uma versão 1.2.3. Devolve o primeiro problema, ou nulo se está certo (ou ausente).
 */
export function conferirDependeVersoes(valor: unknown, depende: readonly string[]): ProblemaDeDependeVersoes | null {
  if (valor === undefined) return null
  if (typeof valor !== "object" || valor === null || Array.isArray(valor)) return { tipo: "formato" }
  for (const [dep, versao] of Object.entries(valor)) {
    if (!depende.includes(dep)) return { tipo: "semDepende", dep }
    if (!ehVersaoValida(versao)) return { tipo: "versao", dep, versao: String(versao) }
  }
  return null
}

/** Um módulo de que se depende que está numa versão menor que a exigida. `instalada` é nula quando ele nem está instalado. */
export interface DependenciaAbaixoDoMinimo {
  dep: string
  minimo: string
  instalada: string | null
}

/** Dos módulos em `dependeVersoes`, quais estão abaixo da versão mínima. `versaoDe` diz a versão de cada um (nulo: não está instalado). */
export function dependenciasAbaixoDoMinimo(dependeVersoes: Record<string, string> | undefined, versaoDe: (id: string) => string | null): DependenciaAbaixoDoMinimo[] {
  const abaixo: DependenciaAbaixoDoMinimo[] = []
  for (const [dep, minimo] of Object.entries(dependeVersoes ?? {})) {
    const instalada = versaoDe(dep)
    if (instalada === null || compararVersoes(instalada, minimo) < 0) abaixo.push({ dep, minimo, instalada })
  }
  return abaixo
}
