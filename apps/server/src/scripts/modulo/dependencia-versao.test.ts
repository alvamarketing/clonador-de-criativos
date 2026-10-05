import { spawnSync } from "node:child_process"
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { definirIdioma, IDIOMAS, type Idioma } from "../../i18n"
import { conferirDependeVersoes, dependenciasAbaixoDoMinimo, ehVersaoValida } from "../../versao"
import { caminhosDoInstalar, interpretarManifesto, listarProjeto, sha256, type ManifestoDoModulo } from "./arquivos"
import { instalarDoModulo } from "./docs"
import { empacotarModulo } from "./empacotar"
import { conferirModulo, ErroDeInstalacao, instalarZip, planejarInstalacao } from "./instalar"
import { noIdioma, t } from "./mensagens"
import { lerZip, montarZip } from "./zip"

/**
 * Versão mínima do módulo de que outro depende (campo `dependeVersoes` do manifesto): o manifesto, o instalador, a verificação
 * e o guia INSTALAR. O carregador do servidor (carregarModulos) é testado em src/modulos.test.ts.
 */

const pastas: string[] = []
beforeEach(() => definirIdioma("pt"))
afterEach(() => {
  definirIdioma("pt")
  for (const p of pastas.splice(0)) rmSync(p, { recursive: true, force: true })
})

const TODOS: Idioma[] = IDIOMAS.map((i) => i.id)
const TRAVESSAO = new RegExp("[\\u2014\\u2013]")
const AQUI = dirname(fileURLToPath(import.meta.url))
const SERVIDOR = join(AQUI, "..", "..", "..")

function projetoVazio(): string {
  const p = mkdtempSync(join(tmpdir(), "clonador-depversao-"))
  pastas.push(p)
  writeFileSync(join(p, "package.json"), JSON.stringify({ name: "x", version: "1.0.0" }))
  return p
}

function escrever(raiz: string, caminho: string, texto: string) {
  mkdirSync(dirname(join(raiz, caminho)), { recursive: true })
  writeFileSync(join(raiz, caminho), texto)
}

/** Um módulo mínimo, com servidor, migração e tela. O texto do index.ts muda com a versão, para a atualização ter o que trocar. */
function criarModulo(raiz: string, id: string, versao = "1.0.0", extras: Partial<ManifestoDoModulo> = {}) {
  escrever(raiz, `modulos/${id}.json`, JSON.stringify({ id, nome: id.toUpperCase(), versao, depende: [], descricao: `Módulo ${id}.`, ...extras }))
  escrever(raiz, `apps/server/src/modulos/${id}/index.ts`, `export const modulo = { versao: "${versao}" }\n`)
  escrever(raiz, `apps/server/src/modulos/${id}/migracoes/0001_${id}.sql`, `CREATE TABLE "${id}_t" ("id" uuid);\n`)
  escrever(raiz, `apps/web/src/modulos/${id}/index.tsx`, `export const modulo = { id: "${id}" }\n`)
}

/** O projeto do autor, com um módulo "base" que ele empacota em três versões, e um "extra" que exige a base 1.1.0 ou mais nova. */
function autor(exige = "1.1.0") {
  const raiz = projetoVazio()
  const base: Record<string, Buffer> = {}
  for (const v of ["1.0.0", "1.1.0", "1.2.0"]) {
    criarModulo(raiz, "base", v)
    base[v] = empacotarModulo(raiz, "base").zip
  }
  criarModulo(raiz, "extra", "1.0.0", { depende: ["base"], dependeVersoes: { base: exige } })
  return { raiz, base, extra: empacotarModulo(raiz, "extra").zip }
}

/** Um projeto do cliente com a base instalada na versão pedida. */
function clienteComBase(zipDaBase: Buffer): string {
  const raiz = projetoVazio()
  instalarZip(raiz, zipDaBase)
  return raiz
}

/** Tudo o que há na pasta, com a impressão digital: igual antes e depois quer dizer que a instalação recusada não deixou sobras. */
const retrato = (raiz: string) => [...listarProjeto(raiz).map((c) => `${c}:${sha256(readFileSync(join(raiz, c)))}`), `backup:${existsSync(join(raiz, ".clonador-backup"))}`]

/** Roda o index.ts de verdade, sem variável de idioma do ambiente (só as que o teste passar). */
function rodarComando(args: string[], env: Record<string, string> = {}) {
  const base = { ...process.env }
  for (const k of ["CLONADOR_IDIOMA", "LC_ALL", "LC_MESSAGES", "LANG", "IDIOMA"]) delete base[k]
  const r = spawnSync(process.execPath, ["--import", "tsx", join(AQUI, "index.ts"), ...args], { cwd: SERVIDOR, env: { ...base, ...env }, encoding: "utf8", timeout: 60_000 })
  return { codigo: r.status, saida: r.stdout, erro: r.stderr }
}

describe("dependeVersoes no manifesto", () => {
  const base = { id: "x", nome: "X", versao: "1.0.0", depende: ["pesquisa", "criacao"] }
  const ler = (dependeVersoes: unknown, depende: string[] = base.depende) => interpretarManifesto(JSON.stringify({ ...base, depende, dependeVersoes }), "x")

  it("aceita o campo no formato certo e o entrega como está; sem o campo, ele fica indefinido", () => {
    expect(ler({ pesquisa: "1.10.0" }).dependeVersoes).toEqual({ pesquisa: "1.10.0" })
    expect(ler({ pesquisa: "1.10.0", criacao: "0.2.7" }).dependeVersoes).toEqual({ pesquisa: "1.10.0", criacao: "0.2.7" })
    expect(ler({}).dependeVersoes).toEqual({})
    expect(interpretarManifesto(JSON.stringify(base), "x").dependeVersoes).toBeUndefined()
  })

  it("recusa o campo que não é uma lista de módulo e versão", () => {
    for (const torto of ["1.10.0", ["pesquisa"], null, 110, true]) expect(() => ler(torto), JSON.stringify(torto)).toThrow(/O campo dependeVersoes do manifesto de x precisa ser uma lista de módulo e versão mínima, como "pesquisa": "1\.10\.0"\./)
  })

  it("recusa versão mínima de módulo que o manifesto não declara em depende", () => {
    expect(() => ler({ funil: "1.0.0" })).toThrow('O manifesto de x pede uma versão mínima do módulo "funil" em dependeVersoes, mas "funil" não está em depende. Ponha "funil" em depende ou tire essa linha.')
    expect(() => ler({ pesquisa: "1.0.0" }, [])).toThrow(/"pesquisa" não está em depende/)
  })

  it("recusa versão mínima que não tem o formato 1.2.3", () => {
    for (const versao of ["1.10", "1", "v1.10.0", "1.10.0-beta", "1.10.x", "", 1.1, 110, null]) {
      expect(() => ler({ pesquisa: versao }), String(versao)).toThrow(new RegExp(`A versão mínima "${String(versao).replace(/\./g, "\\.")}" do módulo "pesquisa" em dependeVersoes de x precisa ter o formato 1\\.2\\.3\\.`))
    }
  })

  it("as três mensagens do manifesto saem no idioma pedido", () => {
    definirIdioma("en")
    expect(() => ler("1.10.0")).toThrow('The dependeVersoes field of the manifest of x must be a list of module and minimum version, like "pesquisa": "1.10.0".')
    expect(() => ler({ funil: "1.0.0" })).toThrow('The manifest of x asks for a minimum version of the module "funil" in dependeVersoes, but "funil" is not in depende. Add "funil" to depende or remove that line.')
    expect(() => ler({ pesquisa: "1.10" })).toThrow('The minimum version "1.10" of the module "pesquisa" in dependeVersoes of x must look like 1.2.3.')
    definirIdioma("es")
    expect(() => ler("1.10.0")).toThrow('El campo dependeVersoes del manifiesto de x debe ser una lista de módulo y versión mínima, como "pesquisa": "1.10.0".')
    expect(() => ler({ funil: "1.0.0" })).toThrow('El manifiesto de x pide una versión mínima del módulo "funil" en dependeVersoes, pero "funil" no está en depende. Pon "funil" en depende o quita esa línea.')
    expect(() => ler({ pesquisa: "1.10" })).toThrow('La versión mínima "1.10" del módulo "pesquisa" en dependeVersoes de x debe tener el formato 1.2.3.')
  })
})

describe("a conta das versões (versao.ts)", () => {
  it("só 1.2.3 é versão válida", () => {
    for (const v of ["0.0.1", "1.10.0", "12.345.6789"]) expect(ehVersaoValida(v), v).toBe(true)
    for (const v of ["1.10", "1.10.0.1", "v1.0.0", "1.0.x", "", " 1.0.0", 1.1, null, undefined]) expect(ehVersaoValida(v), String(v)).toBe(false)
  })

  it("conferirDependeVersoes devolve o primeiro problema, ou nulo quando está certo ou ausente", () => {
    expect(conferirDependeVersoes(undefined, [])).toBeNull()
    expect(conferirDependeVersoes({}, [])).toBeNull()
    expect(conferirDependeVersoes({ a: "1.0.0" }, ["a", "b"])).toBeNull()
    expect(conferirDependeVersoes([], ["a"])).toEqual({ tipo: "formato" })
    expect(conferirDependeVersoes("1.0.0", ["a"])).toEqual({ tipo: "formato" })
    expect(conferirDependeVersoes({ c: "1.0.0" }, ["a"])).toEqual({ tipo: "semDepende", dep: "c" })
    expect(conferirDependeVersoes({ a: "1.0" }, ["a"])).toEqual({ tipo: "versao", dep: "a", versao: "1.0" })
  })

  it("dependenciasAbaixoDoMinimo compara pelos números e marca a dependência que nem está instalada", () => {
    const instaladas: Record<string, string> = { a: "1.9.0", b: "1.10.0", c: "2.0.0" }
    const versaoDe = (id: string) => instaladas[id] ?? null
    expect(dependenciasAbaixoDoMinimo(undefined, versaoDe)).toEqual([])
    expect(dependenciasAbaixoDoMinimo({}, versaoDe)).toEqual([])
    expect(dependenciasAbaixoDoMinimo({ a: "1.9.0", b: "1.10.0", c: "1.99.99" }, versaoDe)).toEqual([])
    expect(dependenciasAbaixoDoMinimo({ a: "1.10.0", b: "1.10.1", c: "2.0.0", d: "1.0.0" }, versaoDe)).toEqual([
      { dep: "a", minimo: "1.10.0", instalada: "1.9.0" },
      { dep: "b", minimo: "1.10.1", instalada: "1.10.0" },
      { dep: "d", minimo: "1.0.0", instalada: null },
    ])
  })
})

describe("instalar com dependeVersoes", () => {
  it("recusa quando a dependência instalada é mais velha, diz o que instalar antes e não deixa sobras", () => {
    const { base, extra } = autor()
    const raiz = clienteComBase(base["1.0.0"]!)
    const antes = retrato(raiz)
    const mensagem = 'O módulo "extra" precisa do módulo "base" na versão 1.1.0 ou mais nova, mas ele está na versão 1.0.0. Instale primeiro o zip do módulo "base" na versão 1.1.0 ou mais nova. Não instalei nada.'
    expect(() => planejarInstalacao(raiz, extra)).toThrow(mensagem)
    expect(() => instalarZip(raiz, extra)).toThrow(ErroDeInstalacao)
    expect(() => instalarZip(raiz, extra, { sobrescrever: true })).toThrow(mensagem)
    expect(retrato(raiz)).toEqual(antes)
    expect(existsSync(join(raiz, "modulos/extra.json"))).toBe(false)
    expect(existsSync(join(raiz, "apps/server/src/modulos/extra"))).toBe(false)
    expect(existsSync(join(raiz, "docs/modulos/extra"))).toBe(false)
  })

  it("a recusa sai no idioma pedido", () => {
    const { base, extra } = autor()
    const raiz = clienteComBase(base["1.0.0"]!)
    definirIdioma("en")
    expect(() => instalarZip(raiz, extra)).toThrow('The module "extra" needs the module "base" in version 1.1.0 or newer, but it is in version 1.0.0. Install the zip of the module "base" in version 1.1.0 or newer first. Nothing was installed.')
    definirIdioma("es")
    expect(() => instalarZip(raiz, extra)).toThrow('El módulo "extra" necesita el módulo "base" en la versión 1.1.0 o más nueva, pero este está en la versión 1.0.0. Instala primero el zip del módulo "base" en la versión 1.1.0 o más nueva. No instalé nada.')
  })

  it("compara pelos números: a base 1.9.0 não atende quem pede a 1.10.0, e a 1.10.0 atende quem pede a 1.9.0", () => {
    const autorRaiz = projetoVazio()
    criarModulo(autorRaiz, "base", "1.9.0")
    const base19 = empacotarModulo(autorRaiz, "base").zip
    criarModulo(autorRaiz, "base", "1.10.0")
    const base110 = empacotarModulo(autorRaiz, "base").zip
    criarModulo(autorRaiz, "pede110", "1.0.0", { depende: ["base"], dependeVersoes: { base: "1.10.0" } })
    criarModulo(autorRaiz, "pede19", "1.0.0", { depende: ["base"], dependeVersoes: { base: "1.9.0" } })
    expect(() => instalarZip(clienteComBase(base19), empacotarModulo(autorRaiz, "pede110").zip)).toThrow(/na versão 1\.10\.0 ou mais nova, mas ele está na versão 1\.9\.0/)
    expect(instalarZip(clienteComBase(base110), empacotarModulo(autorRaiz, "pede19").zip).conferencias.pede19!.ok).toBe(true)
  })

  it("aceita a dependência na versão igual ou mais nova que a mínima", () => {
    const { base, extra } = autor()
    for (const v of ["1.1.0", "1.2.0"]) {
      const raiz = clienteComBase(base[v]!)
      const r = instalarZip(raiz, extra)
      expect(r.plano.ids, v).toEqual(["extra"])
      expect(r.conferencias.extra!.ok, v).toBe(true)
      expect(existsSync(join(raiz, "apps/server/src/modulos/extra/index.ts")), v).toBe(true)
    }
  })

  it("depois de instalar o zip novo da dependência, o módulo entra (o caminho que a mensagem manda seguir)", () => {
    const { base, extra } = autor()
    const raiz = clienteComBase(base["1.0.0"]!)
    expect(() => instalarZip(raiz, extra)).toThrow(/Instale primeiro o zip do módulo "base"/)
    instalarZip(raiz, base["1.1.0"]!)
    const r = instalarZip(raiz, extra)
    expect(r.conferencias.extra!.ok).toBe(true)
    expect(conferirModulo(raiz, "base").ok).toBe(true)
  })

  it("com a dependência no mesmo pedido, vale a versão que vem no zip", () => {
    const { base, extra } = autor()
    const junto = (zipDaBase: Buffer) => montarZip([...lerZip(zipDaBase), ...lerZip(extra)])

    const vazio = projetoVazio()
    const antes = retrato(vazio)
    expect(() => instalarZip(vazio, junto(base["1.0.0"]!))).toThrow('O módulo "extra" precisa do módulo "base" na versão 1.1.0 ou mais nova, mas ele está na versão 1.0.0.')
    expect(retrato(vazio)).toEqual(antes)

    const r = instalarZip(vazio, junto(base["1.1.0"]!))
    expect(r.plano.ids).toEqual(["base", "extra"])
    expect(r.conferencias.base!.ok && r.conferencias.extra!.ok).toBe(true)

    // base já instalada em versão velha, e o pedido traz a nova junto com o módulo que a exige: o que vale é o zip
    const velha = clienteComBase(base["1.0.0"]!)
    expect(instalarZip(velha, junto(base["1.2.0"]!)).conferencias.extra!.ok).toBe(true)
  })

  it("dependência que nem está instalada continua pedindo para instalar o módulo, não a versão", () => {
    const { extra } = autor()
    expect(() => instalarZip(projetoVazio(), extra)).toThrow('O módulo "extra" precisa do módulo "base", que não está instalado. Instale "base" primeiro.')
  })

  it("módulo sem dependeVersoes instala sobre qualquer versão da dependência", () => {
    const autorRaiz = projetoVazio()
    criarModulo(autorRaiz, "base", "0.0.1")
    const base = empacotarModulo(autorRaiz, "base").zip
    criarModulo(autorRaiz, "extra", "1.0.0", { depende: ["base"] })
    expect(instalarZip(clienteComBase(base), empacotarModulo(autorRaiz, "extra").zip).conferencias.extra!.ok).toBe(true)
  })

  it("zip com dependeVersoes torto no manifesto é recusado antes de qualquer coisa, e o empacotador recusa o autor que o escreveu", () => {
    const { base, extra, raiz: autorRaiz } = autor()
    const torto = Buffer.from(JSON.stringify({ id: "extra", nome: "EXTRA", versao: "1.0.0", depende: ["base"], dependeVersoes: { base: "1.1" }, descricao: "x" }))
    const adulterado = montarZip(lerZip(extra).map((e) => (e.nome === "modulos/extra.json" ? { ...e, dados: torto } : e)))
    const raiz = clienteComBase(base["1.1.0"]!)
    const antes = retrato(raiz)
    expect(() => instalarZip(raiz, adulterado)).toThrow('A versão mínima "1.1" do módulo "base" em dependeVersoes de extra precisa ter o formato 1.2.3.')
    expect(retrato(raiz)).toEqual(antes)
    escrever(autorRaiz, "modulos/extra.json", torto.toString("utf8"))
    expect(() => empacotarModulo(autorRaiz, "extra")).toThrow(/formato 1\.2\.3/)
  })
})

describe("verificar com dependeVersoes", () => {
  it("mostra a linha de versão certa, no idioma, e fecha com tudo certo", () => {
    const { base, extra } = autor()
    const raiz = clienteComBase(base["1.1.0"]!)
    instalarZip(raiz, extra)
    const esperado: Record<Idioma, string[]> = {
      pt: ['  ✓ depende de "base", que está instalado', '  ✓ módulo "base" na versão 1.1.0 ou mais nova, como o módulo exige'],
      en: ['  ✓ depends on "base", which is installed', '  ✓ module "base" in version 1.1.0 or newer, as the module requires'],
      es: ['  ✓ depende de "base", que está instalado', '  ✓ módulo "base" en la versión 1.1.0 o más nueva, como exige el módulo'],
    }
    for (const idioma of TODOS) {
      definirIdioma(idioma)
      const c = conferirModulo(raiz, "extra")
      expect(c.ok, idioma).toBe(true)
      expect(c.linhas.slice(1, 3), idioma).toEqual(esperado[idioma])
    }
  })

  it("aponta a dependência que ficou mais velha que o mínimo, com o que fazer, nos três idiomas", () => {
    const { base, extra } = autor()
    const raiz = clienteComBase(base["1.1.0"]!)
    instalarZip(raiz, extra)
    // alguém trocou a base por uma versão antiga depois (a mão ou por zip velho forçado)
    writeFileSync(join(raiz, "modulos/base.json"), JSON.stringify({ id: "base", nome: "BASE", versao: "1.0.0", depende: [], descricao: "Módulo base." }))
    const esperado: Record<Idioma, string> = {
      pt: '  ✗ precisa do módulo "base" na versão 1.1.0 ou mais nova, mas ele está na versão 1.0.0. Instale primeiro o zip novo do módulo "base".',
      en: '  ✗ needs the module "base" in version 1.1.0 or newer, but it is in version 1.0.0. Install the new zip of the module "base" first.',
      es: '  ✗ necesita el módulo "base" en la versión 1.1.0 o más nueva, pero este está en la versión 1.0.0. Instala primero el zip nuevo del módulo "base".',
    }
    for (const idioma of TODOS) {
      definirIdioma(idioma)
      const c = conferirModulo(raiz, "extra")
      expect(c.ok, idioma).toBe(false)
      expect(c.linhas, idioma).toContain(esperado[idioma])
      expect(c.linhas.filter((l) => l.includes("✓")).length, `${idioma}: o resto continua certo`).toBeGreaterThan(3)
    }
  })

  it("dependência que nem está instalada sai como ✗ de uma linha só, sem a linha de versão", () => {
    const { base, extra } = autor()
    const raiz = clienteComBase(base["1.1.0"]!)
    instalarZip(raiz, extra)
    rmSync(join(raiz, "modulos/base.json"))
    const c = conferirModulo(raiz, "extra")
    expect(c.ok).toBe(false)
    expect(c.linhas.filter((l) => /"base"/.test(l))).toEqual(['  ✗ depende de "base", que NÃO está instalado. Instale "base" primeiro.'])
  })

  it("módulo sem dependeVersoes não ganha linha de versão", () => {
    const autorRaiz = projetoVazio()
    criarModulo(autorRaiz, "base")
    const base = empacotarModulo(autorRaiz, "base").zip
    criarModulo(autorRaiz, "extra", "1.0.0", { depende: ["base"] })
    const raiz = clienteComBase(base)
    instalarZip(raiz, empacotarModulo(autorRaiz, "extra").zip)
    expect(conferirModulo(raiz, "extra").linhas.some((l) => l.includes("ou mais nova"))).toBe(false)
  })

  it("o comando de verdade: instalar recusa com saída 1, e verificar mostra a linha no idioma", () => {
    const { base, extra } = autor()
    const raiz = clienteComBase(base["1.0.0"]!)
    const pastaDoZip = mkdtempSync(join(tmpdir(), "clonador-depversao-zip-"))
    pastas.push(pastaDoZip)
    const zip = join(pastaDoZip, "extra.zip")
    writeFileSync(zip, extra)
    const recusa = rodarComando(["instalar", zip, "--raiz", raiz], { CLONADOR_IDIOMA: "en" })
    expect(recusa.codigo).toBe(1)
    expect(recusa.erro).toContain('The module "extra" needs the module "base" in version 1.1.0 or newer, but it is in version 1.0.0.')
    expect(existsSync(join(raiz, "modulos/extra.json"))).toBe(false)

    instalarZip(raiz, base["1.1.0"]!)
    const ok = rodarComando(["instalar", zip, "--raiz", raiz], { CLONADOR_IDIOMA: "es" })
    expect(ok.codigo, ok.erro).toBe(0)
    expect(ok.saida).toContain('módulo "base" en la versión 1.1.0 o más nueva, como exige el módulo')
    const verificar = rodarComando(["verificar", "extra", "--raiz", raiz])
    expect(verificar.codigo).toBe(0)
    expect(verificar.saida).toContain('módulo "base" na versão 1.1.0 ou mais nova, como o módulo exige')
  })
})

describe("INSTALAR gerado com dependeVersoes", () => {
  const funil: ManifestoDoModulo = {
    id: "funil",
    nome: "Funil",
    versao: "1.0.0",
    depende: ["pesquisa", "criacao"],
    dependeVersoes: { pesquisa: "1.10.0", criacao: "1.4.0" },
    descricao: "Descrição.",
  }
  const arquivos = ["apps/server/src/modulos/funil/index.ts", "modulos/funil.json"].map((caminho) => ({ caminho, sha256: "", bytes: 0 }))
  const guia = (idioma: Idioma, m: ManifestoDoModulo = funil) => instalarDoModulo(m, arquivos, "clonador-modulo-funil-1.0.0.zip", { pesquisa: "Pesquisa", criacao: "Criação" }, idioma)

  it("cita a versão mínima de cada módulo de que depende, com o nome dele, nos três idiomas", () => {
    expect(guia("pt")).toContain("- O módulo **Pesquisa** precisa estar na versão **1.10.0** ou mais nova. Se o seu estiver mais antigo, instale primeiro o zip novo dele.")
    expect(guia("pt")).toContain("- O módulo **Criação** precisa estar na versão **1.4.0** ou mais nova. Se o seu estiver mais antigo, instale primeiro o zip novo dele.")
    expect(guia("en")).toContain("- The **Pesquisa** module must be in version **1.10.0** or newer. If yours is older, install its new zip first.")
    expect(guia("en")).toContain("- The **Criação** module must be in version **1.4.0** or newer. If yours is older, install its new zip first.")
    expect(guia("es")).toContain("- El módulo **Pesquisa** debe estar en la versión **1.10.0** o más nueva. Si el tuyo es más antiguo, instala primero su zip nuevo.")
    expect(guia("es")).toContain("- El módulo **Criação** debe estar en la versión **1.4.0** o más nueva. Si el tuyo es más antiguo, instala primero su zip nuevo.")
  })

  it("a linha fica na lista 'Antes de começar', logo depois de 'precisa de'", () => {
    for (const idioma of TODOS) {
      const linhas = guia(idioma).split("\n")
      const precisa = linhas.findIndex((l) => l.includes("**Pesquisa** y **Criação**") || l.includes("**Pesquisa** and **Criação**") || l.includes("**Pesquisa** e **Criação**"))
      expect(precisa, idioma).toBeGreaterThan(0)
      expect(linhas[precisa + 1], idioma).toContain("**1.10.0**")
      expect(linhas[precisa + 2], idioma).toContain("**1.4.0**")
    }
  })

  it("sem o campo, o guia não cita versão de dependência; sem nome conhecido, cita o id", () => {
    const sem = { ...funil, dependeVersoes: undefined }
    for (const idioma of TODOS) expect(guia(idioma, sem), idioma).not.toMatch(/\*\*1\.10\.0\*\*/)
    const semNomes = instalarDoModulo(funil, arquivos, "clonador-modulo-funil-1.0.0.zip", {}, "pt")
    expect(semNomes).toContain("O módulo **pesquisa** precisa estar na versão **1.10.0**")
  })

  it("nenhum travessão no guia nem nas mensagens novas", () => {
    for (const idioma of TODOS) {
      expect(TRAVESSAO.test(guia(idioma)), idioma).toBe(false)
      for (const chave of ["cli.doc.modulo.precisaDeVersao", "cli.instalar.dependeVersaoAntiga", "cli.conferir.dependeVersaoAntiga", "cli.conferir.dependeVersaoOk", "cli.manifesto.dependeVersoes"]) {
        expect(TRAVESSAO.test(noIdioma(idioma, () => t(chave, { nome: "x", versao: "1.0.0", id: "x", dep: "y", minimo: "1.0.0", instalada: "0.9.0" }))), `${idioma}:${chave}`).toBe(false)
      }
    }
  })

  it("empacotar grava a linha nos três INSTALAR do zip, e instalar leva os três para o projeto", () => {
    const { raiz: autorRaiz, base, extra } = autor()
    for (const idioma of TODOS) {
      const arquivo = caminhosDoInstalar("extra")[TODOS.indexOf(idioma)]!
      const doZip = lerZip(extra).find((e) => e.nome === arquivo)!.dados.toString("utf8")
      expect(doZip, idioma).toContain("**1.1.0**")
      expect(readFileSync(join(autorRaiz, arquivo), "utf8"), idioma).toBe(doZip)
    }
    const raiz = clienteComBase(base["1.1.0"]!)
    instalarZip(raiz, extra)
    expect(readFileSync(join(raiz, "docs/modulos/extra/INSTALAR.md"), "utf8")).toContain("O módulo **BASE** precisa estar na versão **1.1.0** ou mais nova.")
    expect(readFileSync(join(raiz, "docs/modulos/extra/INSTALL.md"), "utf8")).toContain("The **BASE** module must be in version **1.1.0** or newer.")
    expect(readFileSync(join(raiz, "docs/modulos/extra/INSTALAR.es.md"), "utf8")).toContain("El módulo **BASE** debe estar en la versión **1.1.0** o más nueva.")
  })
})
