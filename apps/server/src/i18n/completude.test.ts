import { readdirSync, readFileSync, statSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"
import { carregarModulos } from "../modulos"
import { IDIOMAS, type Dicionario, type Idioma } from "./index"
import en from "./en"
import es from "./es"
import pt from "./pt"
import { en as cliEn, es as cliEs, pt as cliPt } from "../scripts/modulo/mensagens"

/**
 * Guarda das traduções. Um texto sem tradução, ou com um {valor} que sumiu, só aparece quando alguém usa o app em outro idioma.
 * Estes testes olham os dicionários do núcleo e de cada módulo e as chamadas t("...") de todo o código do servidor.
 */

const AQUI = dirname(fileURLToPath(import.meta.url))
const SRC = join(AQUI, "..")
const OUTROS: Idioma[] = ["en", "es"]
const EXTRAS_DE_PLURAL = /_(zero|two|few|many)$/

const marcadores = (texto: string) => [...texto.matchAll(/\{(\w+)\}/g)].map((m) => m[1]!).sort()

interface Conjunto {
  dono: string
  prefixo: string
  dicionarios: Record<Idioma, Dicionario>
}

async function conjuntos(): Promise<Conjunto[]> {
  const lista: Conjunto[] = [
    { dono: "núcleo", prefixo: "nucleo.", dicionarios: { pt, en, es } },
    // O comando "pnpm modulo" (instalar, verificar, empacotar) tem o próprio dicionário.
    { dono: "comando", prefixo: "cli.", dicionarios: { pt: cliPt, en: cliEn, es: cliEs } },
  ]
  for (const m of await carregarModulos()) {
    if (!m.mensagens) throw new Error(`O módulo "${m.id}" não traz mensagens (pasta i18n). Todo módulo traz, mesmo que pequeno.`)
    lista.push({ dono: m.id, prefixo: `${m.id}.`, dicionarios: { pt: m.mensagens.pt ?? {}, en: m.mensagens.en ?? {}, es: m.mensagens.es ?? {} } })
  }
  return lista
}

function arquivos(pasta: string): string[] {
  const saida: string[] = []
  for (const nome of readdirSync(pasta)) {
    const caminho = join(pasta, nome)
    if (statSync(caminho).isDirectory()) saida.push(...arquivos(caminho))
    else if (/\.ts$/.test(nome) && !/\.test\.ts$/.test(nome) && !caminho.includes(`${join("src", "i18n")}`) && !/[\\/]i18n[\\/]/.test(caminho)) saida.push(caminho)
  }
  return saida
}

describe("traduções do servidor", () => {
  it("todo módulo que existe traz mensagens, e as chaves começam pelo id dele", async () => {
    const todos = await conjuntos()
    expect(todos.length).toBeGreaterThan(2)
    for (const c of todos) {
      for (const idioma of IDIOMAS.map((i) => i.id)) {
        for (const chave of Object.keys(c.dicionarios[idioma])) expect(chave.startsWith(c.prefixo), `${c.dono}/${idioma}: ${chave}`).toBe(true)
      }
    }
  })

  it("en e es têm todas as chaves do pt, com os mesmos {valores}, e nenhum texto vazio", async () => {
    for (const c of await conjuntos()) {
      const falta: string[] = []
      const marcadoresErrados: string[] = []
      const vazios: string[] = []
      for (const [chave, texto] of Object.entries(c.dicionarios.pt)) {
        if (!texto.trim()) vazios.push(`pt:${chave}`)
        for (const idioma of OUTROS) {
          const outro = c.dicionarios[idioma][chave]
          if (outro === undefined) falta.push(`${idioma}:${chave}`)
          else {
            if (!outro.trim()) vazios.push(`${idioma}:${chave}`)
            if (marcadores(outro).join() !== marcadores(texto).join()) marcadoresErrados.push(`${idioma}:${chave}`)
          }
        }
      }
      expect(falta, `${c.dono}: faltam traduções`).toEqual([])
      expect(marcadoresErrados, `${c.dono}: {valores} diferentes do português`).toEqual([])
      expect(vazios, `${c.dono}: textos vazios`).toEqual([])
      for (const idioma of OUTROS) {
        const sobrando = Object.keys(c.dicionarios[idioma]).filter((k) => !(k in c.dicionarios.pt) && !EXTRAS_DE_PLURAL.test(k))
        expect(sobrando, `${c.dono}/${idioma}: chaves que não existem em português`).toEqual([])
      }
    }
  })

  it("nenhum texto usa travessão (— ou –): vírgula, ponto, dois-pontos ou parênteses fazem o mesmo trabalho", async () => {
    const achados: string[] = []
    for (const c of await conjuntos()) {
      for (const idioma of IDIOMAS.map((i) => i.id)) {
        for (const [chave, texto] of Object.entries(c.dicionarios[idioma])) if (/[—–]/.test(texto)) achados.push(`${c.dono}/${idioma}: ${chave}`)
      }
    }
    expect(achados).toEqual([])
  })

  it("todo t(\"chave\") escrito no código aponta para uma chave que existe em português", async () => {
    const existentes = new Set((await conjuntos()).flatMap((c) => Object.keys(c.dicionarios.pt)))
    // a chave de plural "x_one"/"x_other" é pedida como "x"
    const base = (k: string) => k.replace(/_(one|other|zero)$/, "")
    const bases = new Set([...existentes, ...[...existentes].map(base)])
    const faltando: string[] = []
    for (const arquivo of arquivos(SRC)) {
      const texto = readFileSync(arquivo, "utf8")
      for (const m of texto.matchAll(/(?<![\w.])t\(\s*["']([a-z][\w.]*)["']/g)) {
        if (!bases.has(m[1]!)) faltando.push(`${arquivo.slice(SRC.length + 1)}: ${m[1]}`)
      }
    }
    expect(faltando).toEqual([])
  })
})
