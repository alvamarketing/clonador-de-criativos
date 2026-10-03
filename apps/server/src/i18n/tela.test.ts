import { existsSync, readdirSync, readFileSync, statSync } from "node:fs"
import { dirname, join, relative, sep } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"

/**
 * Guarda das traduções da TELA. Fica aqui porque o servidor tem o Node e a tela não.
 * Confere os dicionários do núcleo (src/i18n) e de cada módulo (src/modulos/<id>/i18n) e todo uso de chave no código da tela:
 * chave usada que não existe, texto que falta em inglês ou espanhol, {valor} que sumiu, e chave que ninguém usa.
 */

const AQUI = dirname(fileURLToPath(import.meta.url))
const RAIZ = join(AQUI, "..", "..", "..", "..")
const WEB = join(RAIZ, "apps", "web", "src")
const IDIOMAS = ["pt", "en", "es"] as const
type Idioma = (typeof IDIOMAS)[number]
type Dicionario = Record<string, string>

const EXTRAS_DE_PLURAL = /_(zero|two|few|many)$/
const marcadores = (texto: string) => [...texto.matchAll(/\{(\w+)\}/g)].map((m) => m[1]!).sort()
const tagsDeMarcacao = (texto: string) => [...texto.matchAll(/<\/?(\w+)\/?>/g)].map((m) => m[0]).sort()

interface Conjunto {
  dono: string
  prefixo: string
  dicionarios: Record<Idioma, Dicionario>
}

function listar(pasta: string, passa: (nome: string) => boolean): string[] {
  const saida: string[] = []
  for (const nome of readdirSync(pasta)) {
    const caminho = join(pasta, nome)
    if (nome === "node_modules") continue
    if (statSync(caminho).isDirectory()) saida.push(...listar(caminho, passa))
    else if (passa(caminho)) saida.push(caminho)
  }
  return saida
}

async function carregar(): Promise<Conjunto[]> {
  const pastas = [{ dono: "núcleo", prefixo: "nucleo.", pasta: join(WEB, "i18n") }]
  const modulos = join(WEB, "modulos")
  if (existsSync(modulos)) {
    for (const id of readdirSync(modulos)) pastas.push({ dono: id, prefixo: `${id}.`, pasta: join(modulos, id, "i18n") })
  }
  const lista: Conjunto[] = []
  for (const p of pastas) {
    if (!existsSync(p.pasta)) continue
    const d = {} as Record<Idioma, Dicionario>
    for (const idioma of IDIOMAS) {
      const arquivo = join(p.pasta, `${idioma}.ts`)
      d[idioma] = existsSync(arquivo) ? ((await import(/* @vite-ignore */ pathToFileURL(arquivo).href)) as { default: Dicionario }).default : {}
    }
    lista.push({ dono: p.dono, prefixo: p.prefixo, dicionarios: d })
  }
  return lista
}

const codigoDaTela = () =>
  listar(WEB, (c) => /\.(ts|tsx)$/.test(c) && !/\.test\.tsx?$/.test(c) && !c.includes(`${sep}i18n${sep}`) && !c.includes(`${sep}components${sep}ui${sep}`))

describe("traduções da tela", () => {
  it("o núcleo e cada módulo da tela têm dicionário nos três idiomas, com chaves do próprio prefixo", async () => {
    const todos = await carregar()
    expect(todos.some((c) => c.dono === "núcleo")).toBe(true)
    for (const c of todos) {
      for (const idioma of IDIOMAS) {
        expect(existsSync(join(c.dono === "núcleo" ? join(WEB, "i18n") : join(WEB, "modulos", c.dono, "i18n"), `${idioma}.ts`)), `${c.dono}/${idioma}.ts`).toBe(true)
        for (const chave of Object.keys(c.dicionarios[idioma])) expect(chave.startsWith(c.prefixo), `${c.dono}/${idioma}: ${chave}`).toBe(true)
      }
    }
  })

  it("en e es têm todas as chaves do pt, com os mesmos {valores} e as mesmas marcações <tag>, e nenhum texto vazio", async () => {
    for (const c of await carregar()) {
      const falta: string[] = []
      const diferentes: string[] = []
      const vazios: string[] = []
      for (const [chave, texto] of Object.entries(c.dicionarios.pt)) {
        if (!texto.trim()) vazios.push(`pt:${chave}`)
        for (const idioma of ["en", "es"] as const) {
          const outro = c.dicionarios[idioma][chave]
          if (outro === undefined) falta.push(`${idioma}:${chave}`)
          else {
            if (!outro.trim()) vazios.push(`${idioma}:${chave}`)
            if (marcadores(outro).join() !== marcadores(texto).join()) diferentes.push(`${idioma}:${chave} ({valores})`)
            if (tagsDeMarcacao(outro).join() !== tagsDeMarcacao(texto).join()) diferentes.push(`${idioma}:${chave} (<marcação>)`)
          }
        }
      }
      expect(falta, `${c.dono}: faltam traduções`).toEqual([])
      expect(diferentes, `${c.dono}: diferem do português`).toEqual([])
      expect(vazios, `${c.dono}: textos vazios`).toEqual([])
      for (const idioma of ["en", "es"] as const) {
        const sobrando = Object.keys(c.dicionarios[idioma]).filter((k) => !(k in c.dicionarios.pt) && !EXTRAS_DE_PLURAL.test(k))
        expect(sobrando, `${c.dono}/${idioma}: chaves que não existem em português`).toEqual([])
      }
    }
  })

  it("nenhum texto da tela usa travessão (— ou –)", async () => {
    const achados: string[] = []
    for (const c of await carregar()) {
      for (const idioma of IDIOMAS) for (const [chave, texto] of Object.entries(c.dicionarios[idioma])) if (/[—–]/.test(texto)) achados.push(`${c.dono}/${idioma}: ${chave}`)
    }
    expect(achados).toEqual([])
  })

  it("toda chave escrita no código existe, e toda chave do dicionário é usada por alguém", async () => {
    const todos = await carregar()
    const prefixos = todos.map((c) => c.prefixo.slice(0, -1))
    const existentes = new Set(todos.flatMap((c) => Object.keys(c.dicionarios.pt)))
    // chave de plural "x_one"/"x_other" é pedida como "x"
    const base = (k: string) => k.replace(/_(one|other|zero)$/, "")
    const pedidas = new Set([...existentes].map(base))
    const literal = new RegExp(`["'\`]((?:${prefixos.join("|")})\\.[A-Za-z0-9_.]*[A-Za-z0-9_])["'\`]`, "g")
    const prefixoDinamico = new RegExp(`["'\`]((?:${prefixos.join("|")})\\.[A-Za-z0-9_.]*)(?:\\$\\{|["']\\s*\\+)`, "g")

    const usadas = new Set<string>()
    const prefixosUsados: string[] = []
    const faltando: string[] = []
    for (const arquivo of codigoDaTela()) {
      const texto = readFileSync(arquivo, "utf8")
      for (const m of texto.matchAll(literal)) {
        usadas.add(m[1]!)
        if (!pedidas.has(m[1]!) && !existentes.has(m[1]!)) faltando.push(`${relative(WEB, arquivo)}: ${m[1]}`)
      }
      for (const m of texto.matchAll(prefixoDinamico)) prefixosUsados.push(m[1]!)
    }
    expect(faltando, "chaves usadas no código que não existem no dicionário em português").toEqual([])

    const semUso = [...existentes].filter((k) => {
      const b = base(k)
      return !usadas.has(b) && !usadas.has(k) && !prefixosUsados.some((p) => k.startsWith(p))
    })
    expect(semUso, "chaves do dicionário que nenhum código usa (apague, ou use)").toEqual([])
  })
})
