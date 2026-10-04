import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"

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
    return typeof v === "string" && /^\d+\.\d+\.\d+$/.test(v) ? v : null
  } catch {
    return null
  }
}
