import { existsSync, readdirSync, readFileSync, statSync } from "node:fs"
import { dirname, join, normalize, relative, sep } from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"

/**
 * Guarda das fronteiras do produto. Cada módulo vira um zip separado, então o código precisa respeitar duas regras:
 * 1. O núcleo nunca importa um módulo (o módulo é que se encaixa nele).
 * 2. Um módulo só importa outro se o declarar em "depende" no manifesto (modulos/<id>.json).
 * Vale para o servidor e para a tela. Se este teste falha, o zip de algum módulo deixaria de instalar sozinho.
 */

const AQUI = dirname(fileURLToPath(import.meta.url))
const RAIZ = join(AQUI, "..", "..", "..")
const ARVORES = [
  { nome: "servidor", pasta: join(RAIZ, "apps", "server", "src"), alias: null as string | null },
  { nome: "tela", pasta: join(RAIZ, "apps", "web", "src"), alias: "@/" },
]

/** Arquivos do núcleo que podem citar módulos, cada um com o motivo. */
const EXCECOES_DO_NUCLEO: Record<string, string> = {
  "modulos.integracao.test.ts": "testa o carregador com os módulos de verdade",
  "scripts/esquemas-todos.ts": "ferramenta de desenvolvimento que junta os esquemas de todos os módulos",
  "isolamento.integracao.test.ts": "teste canário: semeia dados nas tabelas de todos os módulos para provar que um projeto não vê o outro",
}

const IMPORT = [
  /\bfrom\s+["']([^"']+)["']/g,
  /\bimport\(\s*["']([^"']+)["']\s*\)/g,
  /\bvi\.mock\(\s*["']([^"']+)["']/g,
  /^\s*import\s+["']([^"']+)["']/gm,
]

function arquivos(pasta: string): string[] {
  const saida: string[] = []
  for (const nome of readdirSync(pasta)) {
    const caminho = join(pasta, nome)
    if (nome === "node_modules") continue
    if (statSync(caminho).isDirectory()) saida.push(...arquivos(caminho))
    else if (/\.(ts|tsx)$/.test(nome)) saida.push(caminho)
  }
  return saida
}

/** Dono de um caminho dentro da árvore: o id do módulo ou "nucleo". */
function donoDe(pasta: string, caminho: string): string {
  const partes = relative(pasta, caminho).split(sep)
  return partes[0] === "modulos" && partes.length > 2 ? partes[1]! : "nucleo"
}

function manifestos(): Record<string, string[]> {
  const pasta = join(RAIZ, "modulos")
  const saida: Record<string, string[]> = {}
  for (const nome of readdirSync(pasta).filter((n) => n.endsWith(".json"))) {
    const m = JSON.parse(readFileSync(join(pasta, nome), "utf8")) as { id: string; depende?: string[] }
    saida[m.id] = m.depende ?? []
  }
  return saida
}

function importacoes(arvore: (typeof ARVORES)[number]) {
  const achados: { arquivo: string; de: string; para: string; spec: string }[] = []
  for (const arquivo of arquivos(arvore.pasta)) {
    const texto = readFileSync(arquivo, "utf8")
    for (const padrao of IMPORT) {
      for (const m of texto.matchAll(padrao)) {
        const spec = m[1]!
        let alvo: string | null = null
        if (spec.startsWith(".")) alvo = normalize(join(dirname(arquivo), spec))
        else if (arvore.alias && spec.startsWith(arvore.alias)) alvo = join(arvore.pasta, spec.slice(arvore.alias.length))
        if (!alvo || !alvo.startsWith(arvore.pasta)) continue
        achados.push({
          arquivo: relative(arvore.pasta, arquivo).split(sep).join("/"),
          de: donoDe(arvore.pasta, arquivo),
          para: donoDe(arvore.pasta, alvo),
          spec,
        })
      }
    }
  }
  return achados
}

describe("fronteiras entre núcleo e módulos", () => {
  const depende = manifestos()

  it("conhece os módulos pelo manifesto e cada um tem a sua pasta no servidor", () => {
    expect(Object.keys(depende)).toContain("pesquisa")
    for (const id of Object.keys(depende)) {
      expect(existsSync(join(RAIZ, "apps", "server", "src", "modulos", id)), `pasta do módulo ${id}`).toBe(true)
    }
  })

  it("só declara dependência de módulo que existe", () => {
    for (const [id, deps] of Object.entries(depende)) {
      for (const d of deps) expect(Object.keys(depende), `${id} depende de ${d}`).toContain(d)
    }
  })

  for (const arvore of ARVORES) {
    const achados = importacoes(arvore)

    it(`${arvore.nome}: encontra código para conferir`, () => {
      expect(achados.length).toBeGreaterThan(50)
    })

    it(`${arvore.nome}: o núcleo não importa módulo`, () => {
      const violacoes = achados
        .filter((a) => a.de === "nucleo" && a.para !== "nucleo")
        .filter((a) => !(a.arquivo in EXCECOES_DO_NUCLEO))
        .map((a) => `${a.arquivo} importa ${a.spec}`)
      expect(violacoes).toEqual([])
    })

    it(`${arvore.nome}: um módulo só importa o que declarou em "depende"`, () => {
      const violacoes = achados
        .filter((a) => a.de !== "nucleo" && a.para !== "nucleo" && a.de !== a.para)
        .filter((a) => !(depende[a.de] ?? []).includes(a.para))
        .map((a) => `${a.arquivo} (${a.de}) importa ${a.spec} (${a.para})`)
      expect(violacoes).toEqual([])
    })
  }
})
