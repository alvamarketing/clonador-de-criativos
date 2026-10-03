import { spawnSync } from "node:child_process"
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync, existsSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { definirIdioma, IDIOMAS, type Idioma } from "../../i18n"
import { arquivosDoModulo, caminhosDoInstalar, compararVersoes, donoDoCaminho, ehInstalarGerado, NOME_DO_INSTALAR, sha256, type ManifestoDoModulo } from "./arquivos"
import { instalarDaBase, instalarDoModulo } from "./docs"
import { empacotarBase, empacotarModulo } from "./empacotar"
import { escolherIdioma, idiomaDoTexto, valorDaOpcaoIdioma } from "./escolher-idioma"
import { conferirModulo, ErroDeInstalacao, instalarZip, planejarInstalacao, removerModulo } from "./instalar"
import { en, es, noIdioma, pt, t } from "./mensagens"
import { criarModuloNovo } from "./novo"
import { caminhoSeguro, lerZip, montarZip } from "./zip"

const pastas: string[] = []
// Os testes de baixo conferem trechos em português: o idioma do servidor nunca pode vazar de um teste para o outro.
beforeEach(() => definirIdioma("pt"))
afterEach(() => {
  definirIdioma("pt")
  for (const p of pastas.splice(0)) rmSync(p, { recursive: true, force: true })
})

function projetoVazio(): string {
  const p = mkdtempSync(join(tmpdir(), "clonador-modulo-"))
  pastas.push(p)
  writeFileSync(join(p, "package.json"), JSON.stringify({ name: "x", version: "1.0.0" }))
  return p
}

function escrever(raiz: string, caminho: string, texto: string) {
  mkdirSync(dirname(join(raiz, caminho)), { recursive: true })
  writeFileSync(join(raiz, caminho), texto)
}

/** Um módulo mínimo, com servidor, migração e tela. */
function criarModulo(raiz: string, id: string, depende: string[] = [], versao = "1.0.0", extras: Partial<ManifestoDoModulo> = {}) {
  escrever(raiz, `modulos/${id}.json`, JSON.stringify({ id, nome: id.toUpperCase(), versao, depende, descricao: `Módulo ${id}.`, ...extras }))
  escrever(raiz, `apps/server/src/modulos/${id}/index.ts`, `export const modulo = { versao: "${versao}" }\n`)
  escrever(raiz, `apps/server/src/modulos/${id}/migracoes/0001_${id}.sql`, `CREATE TABLE "${id}_t" ("id" uuid);\n`)
  escrever(raiz, `apps/web/src/modulos/${id}/index.tsx`, `export const modulo = { id: "${id}" }\n`)
}

/** Projeto "do autor" com um módulo base e um que depende dele, já empacotados. */
function autor() {
  const raiz = projetoVazio()
  criarModulo(raiz, "base")
  criarModulo(raiz, "extra", ["base"])
  return { raiz, zipBase: empacotarModulo(raiz, "base").zip, zipExtra: empacotarModulo(raiz, "extra").zip }
}

/** Projeto "do cliente" com o módulo base instalado. */
function cliente(zipBase: Buffer) {
  const raiz = projetoVazio()
  instalarZip(raiz, zipBase)
  return raiz
}

describe("zip", () => {
  it("volta igual ao que entrou, comprimido ou não, e sai igual a cada vez", () => {
    const entradas = [
      { nome: "a/texto.txt", dados: Buffer.from("olá ".repeat(500)) },
      { nome: "b/binario.bin", dados: Buffer.from(Array.from({ length: 64 }, (_, i) => (i * 37) % 256)) },
      { nome: "vazio.txt", dados: Buffer.alloc(0) },
    ]
    const zip = montarZip(entradas)
    expect(lerZip(zip)).toEqual(entradas)
    expect(montarZip(entradas).equals(zip)).toBe(true)
    expect(zip.length).toBeLessThan(2000)
  })

  it("recusa arquivo corrompido", () => {
    const zip = Buffer.from(montarZip([{ nome: "a.txt", dados: Buffer.from("conteúdo importante") }]))
    zip[40] = zip[40]! ^ 0xff
    expect(() => lerZip(zip)).toThrow()
    expect(() => lerZip(Buffer.from("isto não é um zip"))).toThrow(/não parece um \.zip/)
  })

  it("só aceita caminhos que ficam dentro da pasta de destino", () => {
    expect(caminhoSeguro("apps/web/x.ts")).toBe(true)
    for (const ruim of ["../x", "a/../../x", "/etc/passwd", "a//b", "C:\\x", "a\\b", ""]) expect(caminhoSeguro(ruim), ruim).toBe(false)
  })
})

describe("de quem é cada arquivo", () => {
  it("reconhece os cinco lugares de um módulo e trata o resto como núcleo", () => {
    expect(donoDoCaminho("modulos/funil.json")).toBe("funil")
    expect(donoDoCaminho("modulos/arquivos/funil.json")).toBe("funil")
    expect(donoDoCaminho("apps/server/src/modulos/funil/routes/x.ts")).toBe("funil")
    expect(donoDoCaminho("apps/web/src/modulos/funil/index.tsx")).toBe("funil")
    expect(donoDoCaminho("docs/modulos/funil/INSTALAR.md")).toBe("funil")
    for (const nucleo of ["package.json", "apps/server/src/queue.ts", "apps/web/src/App.tsx", "apps/server/src/modulos.ts", "apps/web/src/registro-modulos.tsx"]) {
      expect(donoDoCaminho(nucleo), nucleo).toBeNull()
    }
  })

  it("compara versões", () => {
    expect(compararVersoes("1.2.0", "1.10.0")).toBeLessThan(0)
    expect(compararVersoes("2.0.0", "1.99.99")).toBeGreaterThan(0)
    expect(compararVersoes("1.0.0", "1.0.0")).toBe(0)
  })
})

describe("instalar", () => {
  it("instala um módulo e a conferência fecha com tudo certo", () => {
    const { zipBase } = autor()
    const raiz = projetoVazio()
    const r = instalarZip(raiz, zipBase)
    expect(r.plano.ids).toEqual(["base"])
    expect(r.conferencias.base!.ok).toBe(true)
    expect(existsSync(join(raiz, "apps/server/src/modulos/base/index.ts"))).toBe(true)
    expect(existsSync(join(raiz, "docs/modulos/base/INSTALAR.md"))).toBe(true)
    expect(readFileSync(join(raiz, "docs/modulos/base/INSTALAR.md"), "utf8")).toMatch(/pnpm modulo instalar/)
    // os guias em inglês e em espanhol chegam junto
    expect(existsSync(join(raiz, "docs/modulos/base/INSTALL.md"))).toBe(true)
    expect(existsSync(join(raiz, "docs/modulos/base/INSTALAR.es.md"))).toBe(true)
  })

  it("instalar o mesmo zip de novo não grava nada", () => {
    const { zipBase } = autor()
    const raiz = cliente(zipBase)
    const r = instalarZip(raiz, zipBase)
    expect(r.plano.gravar).toEqual([])
    expect(r.plano.iguais.length).toBeGreaterThan(3)
  })

  it("módulo que depende de outro só entra quando o outro já está instalado", () => {
    const { zipBase, zipExtra } = autor()
    const vazio = projetoVazio()
    expect(() => instalarZip(vazio, zipExtra)).toThrow(/precisa do módulo "base".*Instale "base" primeiro/)
    expect(existsSync(join(vazio, "modulos/extra.json"))).toBe(false)
    const raiz = cliente(zipBase)
    expect(instalarZip(raiz, zipExtra).conferencias.extra!.ok).toBe(true)
  })

  it("recusa o pacote base e zip sem módulo", () => {
    const raiz = projetoVazio()
    expect(() => instalarZip(raiz, montarZip([{ nome: "package.json", dados: Buffer.from("{}") }]))).toThrow(/pacote BASE/)
    expect(() => instalarZip(raiz, montarZip([{ nome: "leia.txt", dados: Buffer.from("oi") }]))).toThrow(/nenhum módulo/)
  })

  it("recusa zip que tenta mexer fora do módulo, e não grava nada", () => {
    const { raiz: autorRaiz } = autor()
    const bom = lerZip(empacotarModulo(autorRaiz, "base").zip)
    const lista = JSON.parse(bom.find((e) => e.nome === "modulos/arquivos/base.json")!.dados.toString("utf8")) as { arquivos: { caminho: string; sha256: string; bytes: number }[] }
    const intruso = Buffer.from("export const x = 1\n")

    // 1. a lista cita um arquivo do núcleo
    const comNucleo = [...bom.filter((e) => e.nome !== "modulos/arquivos/base.json"), { nome: "apps/server/src/queue.ts", dados: intruso }]
    lista.arquivos.push({ caminho: "apps/server/src/queue.ts", sha256: sha256(intruso), bytes: intruso.length })
    comNucleo.push({ nome: "modulos/arquivos/base.json", dados: Buffer.from(JSON.stringify({ id: "base", versao: "1.0.0", ...lista })) })
    const raiz = projetoVazio()
    expect(() => instalarZip(raiz, montarZip(comNucleo))).toThrow(/não é deste módulo/)
    expect(existsSync(join(raiz, "apps/server/src/queue.ts"))).toBe(false)

    // 2. caminho que sai da pasta
    expect(() => instalarZip(raiz, montarZip([...bom, { nome: "../fora.txt", dados: intruso }]))).toThrow(/caminhos perigosos/)

    // 3. arquivo do módulo que não está na lista
    expect(() => instalarZip(raiz, montarZip([...bom, { nome: "apps/server/src/modulos/base/extra.ts", dados: intruso }]))).toThrow(/não está na lista/)
    expect(() => instalarZip(raiz, montarZip([...bom, { nome: "LEIA-ME.txt", dados: intruso }]))).toThrow(/não está na lista/)
    expect(existsSync(join(raiz, "modulos/base.json"))).toBe(false)
  })

  it("recusa arquivo adulterado", () => {
    const { raiz: autorRaiz } = autor()
    const entradas = lerZip(empacotarModulo(autorRaiz, "base").zip).map((e) => (e.nome.endsWith("index.ts") ? { ...e, dados: Buffer.from("// trocado\n") } : e))
    expect(() => instalarZip(projetoVazio(), montarZip(entradas))).toThrow(/não confere com a lista/)
  })
})

describe("atualizar", () => {
  function versao2(raizAutor: string) {
    escrever(raizAutor, "modulos/base.json", JSON.stringify({ id: "base", nome: "BASE", versao: "1.1.0", depende: [], descricao: "Módulo base." }))
    escrever(raizAutor, "apps/server/src/modulos/base/index.ts", 'export const modulo = { versao: "1.1.0" }\n')
    escrever(raizAutor, "apps/server/src/modulos/base/novo.ts", "export const novo = 1\n")
    rmSync(join(raizAutor, "apps/web/src/modulos/base/index.tsx"))
    return empacotarModulo(raizAutor, "base").zip
  }

  it("troca o que está como a instalação deixou, traz arquivo novo e tira o que saiu", () => {
    const { raiz: autorRaiz, zipBase } = autor()
    const raiz = cliente(zipBase)
    const r = instalarZip(raiz, versao2(autorRaiz))
    expect(readFileSync(join(raiz, "apps/server/src/modulos/base/index.ts"), "utf8")).toContain("1.1.0")
    expect(existsSync(join(raiz, "apps/server/src/modulos/base/novo.ts"))).toBe(true)
    expect(existsSync(join(raiz, "apps/web/src/modulos/base/index.tsx"))).toBe(false)
    expect(r.plano.apagar).toContain("apps/web/src/modulos/base/index.tsx")
    expect(r.conferencias.base!.ok).toBe(true)
  })

  it("não volta para uma versão mais antiga", () => {
    const { raiz: autorRaiz, zipBase } = autor()
    const raiz = cliente(zipBase)
    instalarZip(raiz, versao2(autorRaiz))
    expect(() => instalarZip(raiz, zipBase)).toThrow(/mais nova que a do zip/)
  })

  it("arquivo editado à mão vira conflito: só passa com --sobrescrever, e a cópia fica guardada", () => {
    const { raiz: autorRaiz, zipBase } = autor()
    const raiz = cliente(zipBase)
    const editado = join(raiz, "apps/server/src/modulos/base/index.ts")
    writeFileSync(editado, "// o cliente mexeu aqui\n")
    const novo = versao2(autorRaiz)
    expect(planejarInstalacao(raiz, novo).conflitos).toEqual(["apps/server/src/modulos/base/index.ts"])
    expect(() => instalarZip(raiz, novo)).toThrow(ErroDeInstalacao)
    expect(readFileSync(editado, "utf8")).toBe("// o cliente mexeu aqui\n")
    const r = instalarZip(raiz, novo, { sobrescrever: true, agora: new Date("2026-10-03T12:00:00Z") })
    expect(readFileSync(editado, "utf8")).toContain("1.1.0")
    expect(readFileSync(join(r.backup!, "apps/server/src/modulos/base/index.ts"), "utf8")).toBe("// o cliente mexeu aqui\n")
  })
})

describe("verificar e remover", () => {
  it("a verificação aponta arquivo faltando, arquivo editado e dependência ausente", () => {
    const { zipBase, zipExtra } = autor()
    const raiz = cliente(zipBase)
    instalarZip(raiz, zipExtra)
    rmSync(join(raiz, "apps/server/src/modulos/base/index.ts"))
    writeFileSync(join(raiz, "apps/web/src/modulos/base/index.tsx"), "// editado\n")
    const c = conferirModulo(raiz, "base")
    expect(c.ok).toBe(false)
    expect(c.faltando).toEqual(["apps/server/src/modulos/base/index.ts"])
    expect(c.alterados).toEqual(["apps/web/src/modulos/base/index.tsx"])
    rmSync(join(raiz, "modulos/base.json"))
    expect(conferirModulo(raiz, "extra").linhas.join("\n")).toMatch(/NÃO está instalado/)
  })

  it("remove só o que ainda está como foi instalado e respeita quem depende", () => {
    const { zipBase, zipExtra } = autor()
    const raiz = cliente(zipBase)
    instalarZip(raiz, zipExtra)
    expect(() => removerModulo(raiz, "base")).toThrow(/depende dele/)
    const r = removerModulo(raiz, "extra")
    expect(r.apagados).toContain("apps/server/src/modulos/extra/index.ts")
    expect(existsSync(join(raiz, "apps/server/src/modulos/extra"))).toBe(false)
    expect(existsSync(join(raiz, "modulos/extra.json"))).toBe(false)

    writeFileSync(join(raiz, "apps/web/src/modulos/base/index.tsx"), "// editado\n")
    const r2 = removerModulo(raiz, "base")
    expect(r2.mantidos).toEqual(["apps/web/src/modulos/base/index.tsx"])
    expect(existsSync(join(raiz, "apps/web/src/modulos/base/index.tsx"))).toBe(true)
    expect(existsSync(join(raiz, "apps/server/src/modulos/base"))).toBe(false)
  })
})

describe("módulo novo", () => {
  it("cria um esqueleto que já se empacota e se instala", () => {
    const raiz = projetoVazio()
    criarModulo(raiz, "pesquisa")
    const criados = criarModuloNovo(raiz, "funil", "Funil", ["pesquisa"])
    expect(criados).toContain("apps/server/src/modulos/funil/index.ts")
    expect(criados).toContain("apps/web/src/modulos/funil/index.tsx")
    expect(JSON.parse(readFileSync(join(raiz, "modulos/funil.json"), "utf8"))).toMatchObject({ id: "funil", depende: ["pesquisa"], versao: "0.1.0" })
    const zip = empacotarModulo(raiz, "funil").zip
    expect(instalarZip(cliente(empacotarModulo(raiz, "pesquisa").zip), zip).conferencias.funil!.ok).toBe(true)
  })

  it("o esqueleto já traz a descrição e as telas em inglês e espanhol, e o INSTALAR sai nos três idiomas", () => {
    const raiz = projetoVazio()
    criarModulo(raiz, "pesquisa")
    criarModuloNovo(raiz, "funil", "Funil", ["pesquisa"])
    empacotarModulo(raiz, "funil")
    expect(readFileSync(join(raiz, "docs/modulos/funil/INSTALL.md"), "utf8")).toContain("Describe in one sentence what the Funil module does for whoever installs it.")
    expect(readFileSync(join(raiz, "docs/modulos/funil/INSTALAR.es.md"), "utf8")).toContain("Describe en una frase lo que hace el módulo Funil para quien lo instala.")
    expect(readFileSync(join(raiz, "docs/modulos/funil/INSTALAR.md"), "utf8")).toContain("Descreva em uma frase o que o módulo Funil faz por quem o instala.")
  })

  it("recusa id inválido, repetido ou dependência que não existe", () => {
    const raiz = projetoVazio()
    criarModulo(raiz, "pesquisa")
    expect(() => criarModuloNovo(raiz, "Funil Novo", "x", [])).toThrow(/letras minúsculas/)
    expect(() => criarModuloNovo(raiz, "pesquisa", "x", [])).toThrow(/já existe/)
    expect(() => criarModuloNovo(raiz, "arquivos", "x", [])).toThrow(/reservado/)
    expect(() => criarModuloNovo(raiz, "funil", "x", ["nada"])).toThrow(/não está instalado/)
  })
})

// ---------------------------------------------------------------------------------------------------------------------
// Três idiomas: o que o comando imprime e os INSTALAR que ele gera.
// ---------------------------------------------------------------------------------------------------------------------

const AQUI = dirname(fileURLToPath(import.meta.url))
const SERVIDOR = join(AQUI, "..", "..", "..")
const TODOS: Idioma[] = IDIOMAS.map((i) => i.id)
const TRAVESSAO = new RegExp("[\\u2014\\u2013]")
const marcadores = (texto: string) => [...texto.matchAll(/\{(\w+)\}/g)].map((m) => m[1]!).sort()

/** Roda o index.ts de verdade, sem nenhuma variável de idioma do ambiente (só as que o teste passar). */
function rodarComando(args: string[], env: Record<string, string> = {}) {
  const base = { ...process.env }
  for (const k of ["CLONADOR_IDIOMA", "LC_ALL", "LC_MESSAGES", "LANG", "IDIOMA"]) delete base[k]
  const r = spawnSync(process.execPath, ["--import", "tsx", join(AQUI, "index.ts"), ...args], { cwd: SERVIDOR, env: { ...base, ...env }, encoding: "utf8", timeout: 60_000 })
  return { codigo: r.status, saida: r.stdout, erro: r.stderr }
}

describe("idioma do comando (escolherIdioma)", () => {
  it("sem nenhuma pista, fala português", () => {
    expect(escolherIdioma({}, [])).toBe("pt")
    expect(escolherIdioma({ HOME: "/x", PATH: "/bin" }, ["listar"])).toBe("pt")
  })

  it("a opção --idioma vence a variável CLONADOR_IDIOMA, e a variável vence o idioma do terminal", () => {
    expect(escolherIdioma({ CLONADOR_IDIOMA: "es", LANG: "en_US.UTF-8" }, ["--idioma", "en"])).toBe("en")
    expect(escolherIdioma({ CLONADOR_IDIOMA: "es", LANG: "en_US.UTF-8" }, [])).toBe("es")
    expect(escolherIdioma({ LANG: "es_ES.UTF-8", LC_ALL: "pt_BR.UTF-8" }, ["--idioma", "en"])).toBe("en")
  })

  it("a opção vale em qualquer posição, junto das outras opções, nas duas formas", () => {
    const argvs = [
      ["--idioma", "en", "listar"],
      ["listar", "--idioma", "en"],
      ["verificar", "base", "--servidor", "http://127.0.0.1:3310", "--idioma", "en"],
      ["--raiz", "/x", "--idioma", "en", "verificar"],
      ["--idioma=en", "listar"],
    ]
    for (const argv of argvs) expect(escolherIdioma({}, argv), argv.join(" ")).toBe("en")
    expect(valorDaOpcaoIdioma(["listar"])).toBeUndefined()
    expect(valorDaOpcaoIdioma(["--idioma", "fr"])).toBe("fr")
    expect(valorDaOpcaoIdioma(["--idioma", "en", "--idioma", "es"])).toBe("es")
  })

  it("do terminal, vale LC_ALL, depois LC_MESSAGES, depois LANG, em qualquer formato de locale", () => {
    expect(escolherIdioma({ LC_ALL: "es_MX.UTF-8", LC_MESSAGES: "en_US", LANG: "pt_BR" }, [])).toBe("es")
    expect(escolherIdioma({ LC_MESSAGES: "en_GB.UTF-8", LANG: "pt_BR.UTF-8" }, [])).toBe("en")
    expect(escolherIdioma({ LANG: "pt_BR.UTF-8" }, [])).toBe("pt")
    expect(escolherIdioma({ LANG: "en-US" }, [])).toBe("en")
    expect(escolherIdioma({ LANG: "ES_ES" }, [])).toBe("es")
    expect(escolherIdioma({ CLONADOR_IDIOMA: "en_US.UTF-8" }, [])).toBe("en")
  })

  it("valor que não é um idioma do comando é pulado: vale a próxima pista e, no fim, o português", () => {
    expect(escolherIdioma({ CLONADOR_IDIOMA: "fr", LANG: "es_ES.UTF-8" }, [])).toBe("es")
    expect(escolherIdioma({ LC_ALL: "C", LANG: "en_US.UTF-8" }, [])).toBe("en")
    expect(escolherIdioma({ LC_ALL: "", LANG: "" }, ["--idioma"])).toBe("pt")
    expect(escolherIdioma({ LANG: "fr_FR.UTF-8" }, ["--idioma", "english"])).toBe("pt")
    expect(idiomaDoTexto("english")).toBeUndefined()
    expect(idiomaDoTexto(" EN ")).toBe("en")
  })
})

describe("o comando de verdade (index.ts)", () => {
  it("fala o idioma pedido pela variável, pela opção ou pelo terminal, e português sem pista", () => {
    const { zipBase } = autor()
    const raiz = cliente(zipBase)
    const verificar = (args: string[], env: Record<string, string> = {}) => rodarComando(["verificar", ...args, "--raiz", raiz], env)
    expect(verificar([]).saida).toContain("Tudo certo.")
    expect(verificar([], { CLONADOR_IDIOMA: "en", LANG: "pt_BR.UTF-8" }).saida).toContain("All good.")
    expect(verificar(["--idioma", "es"], { LANG: "en_US.UTF-8" }).saida).toContain("Todo en orden.")
    expect(verificar([], { LANG: "es_MX.UTF-8" }).saida).toContain("Todo en orden.")
    const ingles = verificar(["base", "--idioma=en"])
    expect(ingles.codigo).toBe(0)
    expect(ingles.saida).toContain("files in place")
  })

  it("a ajuda, as listas e os erros também saem no idioma", () => {
    const { zipBase, zipExtra } = autor()
    const raiz = cliente(zipBase)
    instalarZip(raiz, zipExtra)
    expect(rodarComando(["ajuda"]).saida).toContain("Módulos instalados e se estão íntegros")
    const ajudaEn = rodarComando(["ajuda", "--idioma", "en"]).saida
    expect(ajudaEn).toContain("Installed modules and whether they are intact")
    expect(ajudaEn).toContain("--idioma <pt|en|es>")
    expect(rodarComando(["ajuda", "--idioma", "es"]).saida).toContain("Módulos instalados y si están íntegros")
    expect(rodarComando(["listar", "--raiz", raiz, "--idioma", "en"]).saida).toContain("(extra)  needs: base")
    expect(rodarComando(["listar", "--raiz", raiz, "--idioma", "es"]).saida).toContain("(extra)  necesita: base")
    expect(rodarComando(["listar", "--raiz", raiz]).saida).toContain("(extra)  precisa de: base")
    const sem = rodarComando(["remover", "nada", "--raiz", raiz], { CLONADOR_IDIOMA: "es" })
    expect(sem.codigo).toBe(1)
    expect(sem.erro).toContain('El módulo "nada" no está instalado.')
    expect(rodarComando(["foo"], { LANG: "en_US.UTF-8" }).erro).toContain('I do not know the command "foo".')
    expect(rodarComando(["instalar"], { CLONADOR_IDIOMA: "en" }).erro).toContain("Give the path of the zip")
  })

  it("as quatro formas da linha de listar (precisa de módulo, arquivo editado) saem em cada idioma", () => {
    const autorRaiz = projetoVazio()
    criarModulo(autorRaiz, "base")
    criarModulo(autorRaiz, "extra", ["base"])
    criarModulo(autorRaiz, "extra2", ["base"])
    criarModulo(autorRaiz, "solo")
    const raiz = projetoVazio()
    for (const id of ["base", "extra", "extra2", "solo"]) instalarZip(raiz, empacotarModulo(autorRaiz, id).zip)
    writeFileSync(join(raiz, "apps/server/src/modulos/base/index.ts"), "// editado\n")
    writeFileSync(join(raiz, "apps/server/src/modulos/extra/index.ts"), "// editado\n")
    const linhas = (idioma: string) => rodarComando(["listar", "--raiz", raiz, "--idioma", idioma]).saida.trim().split("\n")
    expect(linhas("pt")).toEqual([
      "✓ BASE 1.0.0 (base)  [1 arquivo(s) editado(s)]",
      "✓ EXTRA 1.0.0 (extra)  precisa de: base  [1 arquivo(s) editado(s)]",
      "✓ EXTRA2 1.0.0 (extra2)  precisa de: base",
      "✓ SOLO 1.0.0 (solo)",
    ])
    expect(linhas("en")).toEqual([
      "✓ BASE 1.0.0 (base)  [1 file(s) edited]",
      "✓ EXTRA 1.0.0 (extra)  needs: base  [1 file(s) edited]",
      "✓ EXTRA2 1.0.0 (extra2)  needs: base",
      "✓ SOLO 1.0.0 (solo)",
    ])
    expect(linhas("es")).toEqual([
      "✓ BASE 1.0.0 (base)  [1 archivo(s) editado(s)]",
      "✓ EXTRA 1.0.0 (extra)  necesita: base  [1 archivo(s) editado(s)]",
      "✓ EXTRA2 1.0.0 (extra2)  necesita: base",
      "✓ SOLO 1.0.0 (solo)",
    ])
  })

  it("--idioma com um valor que não existe é recusado, com a mensagem no idioma que valer", () => {
    const r = rodarComando(["listar", "--idioma", "fr"], { LANG: "en_US.UTF-8" })
    expect(r.codigo).toBe(1)
    expect(r.erro).toContain('I do not know the language "fr". Use pt, en or es.')
    expect(rodarComando(["listar", "--idioma"]).erro).toContain("Não conheço o idioma")
  })
})

describe("mensagens do comando (cli.*)", () => {
  const dicionarios: Record<Idioma, Record<string, string>> = { pt, en, es }

  it("pt, en e es têm as mesmas chaves, os mesmos {valores} e nenhum texto vazio ou com espaço sobrando", () => {
    const chaves = Object.keys(pt).sort()
    expect(chaves.length).toBeGreaterThan(100)
    for (const idioma of TODOS) {
      expect(Object.keys(dicionarios[idioma]).sort(), idioma).toEqual(chaves)
      for (const [chave, texto] of Object.entries(dicionarios[idioma])) {
        expect(chave.startsWith("cli."), chave).toBe(true)
        expect(texto.trim(), `${idioma}:${chave}`).not.toBe("")
        expect(texto, `${idioma}:${chave} (espaço nas pontas)`).toBe(texto.trim())
        expect(marcadores(texto), `${idioma}:${chave}`).toEqual(marcadores(pt[chave as keyof typeof pt]))
      }
    }
  })

  it("nenhum travessão em texto algum: nos dicionários, nos INSTALAR gerados e no código desta pasta", () => {
    for (const idioma of TODOS) {
      for (const [chave, texto] of Object.entries(dicionarios[idioma])) expect(TRAVESSAO.test(texto), `${idioma}:${chave}`).toBe(false)
    }
    for (const nome of readdirSync(AQUI).filter((n) => n.endsWith(".ts"))) expect(TRAVESSAO.test(readFileSync(join(AQUI, nome), "utf8")), nome).toBe(false)
    const { raiz } = autor()
    for (const c of caminhosDoInstalar("base")) expect(TRAVESSAO.test(readFileSync(join(raiz, c), "utf8")), c).toBe(false)
  })

  it("toda chave pedida no código existe, e toda chave do dicionário é usada em algum lugar", () => {
    const usadas = new Set<string>()
    for (const nome of readdirSync(AQUI).filter((n) => n.endsWith(".ts") && !n.endsWith(".test.ts") && n !== "mensagens.ts")) {
      for (const m of readFileSync(join(AQUI, nome), "utf8").matchAll(/["'`](cli\.[A-Za-z0-9_.]+)["'`]/g)) usadas.add(m[1]!)
    }
    const base = (k: string) => k.replace(/_(one|other)$/, "")
    const existentes = new Set(Object.keys(pt).map(base))
    expect([...usadas].filter((k) => !existentes.has(k)), "chaves pedidas que não existem").toEqual([])
    expect([...existentes].filter((k) => !usadas.has(k)), "chaves que ninguém pede").toEqual([])
  })

  it("plural: a mesma chave escolhe a frase no singular ou no plural, em cada idioma", () => {
    const em = (idioma: Idioma, n: number) => noIdioma(idioma, () => t("cli.remover.dependentes", { id: "base", lista: '"a"', count: n }))
    expect(em("pt", 1)).toContain("depende dele")
    expect(em("pt", 2)).toContain("dependem dele")
    expect(em("en", 1)).toContain("the module")
    expect(em("en", 2)).toContain("the modules")
    expect(em("es", 1)).toContain("depende de él")
    expect(em("es", 2)).toContain("dependen de él")
  })
})

describe("instalar, remover e erros em inglês e em espanhol", () => {
  it("instalar e conferir saem no idioma, com a mesma estrutura de linhas", () => {
    const { zipBase, zipExtra } = autor()
    const esperado: Record<"en" | "es", string[]> = {
      en: ["  ✓ manifest modulos/base.json (BASE 1.0.0)", "  ✓ 7 files in place", "  ✓ server: the module's index.ts is present", "  ✓ database: 1 migration(s) (0001_base.sql), applied on their own when the server starts", "  ✓ screen: the module's index.tsx is present"],
      es: ["  ✓ manifiesto modulos/base.json (BASE 1.0.0)", "  ✓ 7 archivos en su lugar", "  ✓ servidor: el index.ts del módulo está presente", "  ✓ base de datos: 1 migración(es) (0001_base.sql), que se aplican solas cuando el servidor arranca", "  ✓ pantalla: el index.tsx del módulo está presente"],
    }
    for (const idioma of ["en", "es"] as const) {
      definirIdioma(idioma)
      const raiz = projetoVazio()
      const r = instalarZip(raiz, zipBase)
      expect(r.conferencias.base!.ok).toBe(true)
      // 7 arquivos na lista: 4 do módulo (manifesto, servidor, migração, tela) e os 3 INSTALAR
      expect(r.conferencias.base!.linhas).toEqual(esperado[idioma])
      expect(instalarZip(raiz, zipExtra).conferencias.extra!.linhas[1]).toBe(idioma === "en" ? '  ✓ depends on "base", which is installed' : '  ✓ depende de "base", que está instalado')
    }
  })

  it("a verificação aponta os problemas no idioma: faltando, editado e dependência ausente", () => {
    const { zipBase, zipExtra } = autor()
    const raiz = cliente(zipBase)
    instalarZip(raiz, zipExtra)
    rmSync(join(raiz, "apps/server/src/modulos/base/index.ts"))
    writeFileSync(join(raiz, "apps/web/src/modulos/base/index.tsx"), "// editado\n")
    definirIdioma("en")
    const en1 = conferirModulo(raiz, "base").linhas.join("\n")
    expect(en1).toContain("  ✗ 1 file(s) missing: apps/server/src/modulos/base/index.ts")
    expect(en1).toContain("  ! 1 file(s) were edited after the installation: apps/web/src/modulos/base/index.tsx")
    expect(en1).toContain("  ✗ server: apps/server/src/modulos/base/index.ts is missing")
    definirIdioma("es")
    const es1 = conferirModulo(raiz, "base").linhas.join("\n")
    expect(es1).toContain("  ✗ 1 archivo(s) que faltan: apps/server/src/modulos/base/index.ts")
    expect(es1).toContain("  ! 1 archivo(s) se editaron después de la instalación: apps/web/src/modulos/base/index.tsx")
    rmSync(join(raiz, "modulos/base.json"))
    expect(conferirModulo(raiz, "extra").linhas.join("\n")).toContain('depende de "base", que NO está instalado. Instala "base" primero.')
    definirIdioma("en")
    expect(conferirModulo(raiz, "extra").linhas.join("\n")).toContain('depends on "base", which is NOT installed. Install "base" first.')
  })

  it("os erros lançados saem no idioma e voltam ao português quando o idioma volta", () => {
    const { zipBase, zipExtra } = autor()
    const vazio = projetoVazio()
    const raiz = cliente(zipBase)
    instalarZip(raiz, zipExtra)
    writeFileSync(join(raiz, "apps/server/src/modulos/base/index.ts"), "// editado\n")
    definirIdioma("en")
    expect(() => instalarZip(vazio, zipExtra)).toThrow(/needs the module "base".*Install "base" first/)
    expect(() => removerModulo(raiz, "base")).toThrow(/Cannot remove "base": the module "extra" depends on it\. Remove that one first\./)
    expect(() => removerModulo(raiz, "nada")).toThrow('The module "nada" is not installed.')
    expect(() => instalarZip(vazio, montarZip([{ nome: "package.json", dados: Buffer.from("{}") }]))).toThrow(/BASE package.*follow the INSTALL\.md inside/)
    expect(() => instalarZip(vazio, montarZip([{ nome: "leia.txt", dados: Buffer.from("oi") }]))).toThrow(/no module/)
    expect(() => lerZip(Buffer.from("isto não é um zip"))).toThrow(/does not look like a \.zip/)
    expect(() => criarModuloNovo(vazio, "Funil Novo", "x", [])).toThrow(/lowercase letters/)
    expect(() => criarModuloNovo(vazio, "arquivos", "x", [])).toThrow('The id "arquivos" is reserved.')
    const { raiz: autorRaiz } = autor()
    writeFileSync(join(autorRaiz, "apps/server/src/modulos/base/index.ts"), 'export const modulo = { versao: "1.1.0" }\n')
    escrever(autorRaiz, "modulos/base.json", JSON.stringify({ id: "base", nome: "BASE", versao: "1.1.0", depende: [], descricao: "x" }))
    expect(() => instalarZip(raiz, empacotarModulo(autorRaiz, "base").zip)).toThrow(/These files already exist and differ from the zip.*--sobrescrever/s)
    escrever(vazio, "modulos/solto.json", JSON.stringify({ id: "solto", nome: "Solto", versao: "1.0.0", depende: [] }))
    expect(() => empacotarModulo(vazio, "solto")).toThrow('The module "solto" has no apps/server/src/modulos/solto/ folder. Nothing to pack.')
    const { raiz: completa } = autor()
    expect(() => empacotarBase(completa, ["nada"])).toThrow('The module "nada" is not installed in this folder.')
    expect(() => empacotarBase(completa, ["extra"])).toThrow(/depends on "base", which is not in the package\. Include "base" too\./)

    definirIdioma("es")
    expect(() => instalarZip(vazio, zipExtra)).toThrow(/necesita el módulo "base".*Instala "base" primero/)
    expect(() => removerModulo(raiz, "base")).toThrow(/No se puede quitar "base": el módulo "extra" depende de él\. Quita ese primero\./)
    expect(() => instalarZip(vazio, montarZip([{ nome: "package.json", dados: Buffer.from("{}") }]))).toThrow(/paquete BASE.*INSTALAR\.es\.md/)
    expect(() => lerZip(Buffer.from("isto não é um zip"))).toThrow(/no parece un \.zip/)
    expect(() => criarModuloNovo(vazio, "Funil Novo", "x", [])).toThrow(/letras minúsculas/)

    definirIdioma("pt")
    expect(() => removerModulo(raiz, "base")).toThrow(/depende dele/)
  })

  it("dependentes no plural pedem o plural no idioma", () => {
    const autorRaiz = projetoVazio()
    criarModulo(autorRaiz, "base")
    criarModulo(autorRaiz, "extra", ["base"])
    criarModulo(autorRaiz, "extra2", ["base"])
    const raiz = projetoVazio()
    for (const id of ["base", "extra", "extra2"]) instalarZip(raiz, empacotarModulo(autorRaiz, id).zip)
    definirIdioma("en")
    expect(() => removerModulo(raiz, "base")).toThrow(/the modules "extra", "extra2" depend on it\. Remove those first\./)
    definirIdioma("es")
    expect(() => removerModulo(raiz, "base")).toThrow(/los módulos "extra", "extra2" dependen de él\. Quita esos primero\./)
    definirIdioma("pt")
    expect(() => removerModulo(raiz, "base")).toThrow(/os módulos "extra", "extra2" dependem dele\. Remova esses primeiro\./)
  })
})

describe("INSTALAR em três idiomas", () => {
  const pesquisa: ManifestoDoModulo = { id: "pesquisa", nome: "Pesquisa", versao: "1.0.0", depende: [], descricao: "Espie concorrentes.", base: true, chaves: ["OpenRouter", "Apify"] }
  const funil: ManifestoDoModulo = {
    id: "funil",
    nome: "Funil",
    versao: "2.1.0",
    depende: ["pesquisa", "criacao"],
    descricao: "Descrição em português.",
    chaves: ["OpenRouter", "Apify"],
    telas: ["Funis", "Etapas"],
    preenche: ["pesquisa:clonar"],
    traducoes: { en: { descricao: "Description in English.", telas: ["Funnels", "Stages"] } },
  }
  const arquivosDoFunil = [
    "apps/server/src/modulos/funil/index.ts",
    "apps/server/src/modulos/funil/migracoes/0001_funil.sql",
    "apps/server/src/modulos/funil/i18n/pt.ts",
    "apps/web/src/modulos/funil/index.tsx",
    "modulos/funil.json",
  ].map((caminho) => ({ caminho, sha256: "", bytes: 0 }))
  const zipDoFunil = "clonador-modulo-funil-2.1.0.zip"
  const nomesDasDependencias = { pesquisa: "Pesquisa", criacao: "Criação" }
  const guiaDoModulo = (idioma: Idioma) => instalarDoModulo(funil, arquivosDoFunil, zipDoFunil, nomesDasDependencias, idioma)
  const guiaDaBase = (idioma: Idioma) => instalarDaBase("1.0.0", [pesquisa, { ...funil, depende: [] }], "clonador-base-1.0.0.zip", idioma)

  /** Os blocos de código (comandos de terminal) e os trechos `pnpm ...` no meio do texto. */
  const blocos = (md: string) => [...md.matchAll(/```(\w+)\n([\s\S]*?)```/g)].map((m) => `${m[1]}: ${m[2]!.trim()}`)
  const comandosEmLinha = (md: string) => [...md.matchAll(/`([^`\n]+)`/g)].map((m) => m[1]!).filter((c) => /^(pnpm|corepack|node|docker|unzip|cp|Expand-Archive) /.test(c))
  const trechosEmLinha = (md: string) => new Set([...md.matchAll(/`([^`\n]+)`/g)].map((m) => m[1]!))

  /** O que o comando imprime, no idioma, para conferir contra o que o guia cita. */
  const doComando = (idioma: Idioma) => ({
    sucesso: noIdioma(idioma, () => t("cli.verificar.tudoCerto")),
    proximoPasso: noIdioma(idioma, () => t("cli.instalar.proximoPasso")),
  })

  it("cada guia fala o próprio idioma e aponta, no topo, para os guias irmãos", () => {
    const titulos: Record<Idioma, string> = { pt: "# Instalar o módulo Funil (versão 2.1.0)", en: "# Install the Funil module (version 2.1.0)", es: "# Instalar el módulo Funil (versión 2.1.0)" }
    const links: Record<Idioma, string[]> = {
      pt: ["[English](INSTALL.md)", "[Español](INSTALAR.es.md)"],
      en: ["[Português](INSTALAR.md)", "[Español](INSTALAR.es.md)"],
      es: ["[Português](INSTALAR.md)", "[English](INSTALL.md)"],
    }
    for (const idioma of TODOS) {
      const topo = guiaDoModulo(idioma).split("\n").slice(0, 6).join("\n")
      expect(topo, idioma).toContain(titulos[idioma])
      for (const link of links[idioma]) expect(topo, `${idioma}: ${link}`).toContain(link)
      const base = guiaDaBase(idioma).split("\n").slice(0, 6).join("\n")
      for (const link of links[idioma]) expect(base, `base ${idioma}: ${link}`).toContain(link)
      const proprio = `](${NOME_DO_INSTALAR[idioma]})`
      expect(topo.includes(proprio) || base.includes(proprio), `${idioma} não aponta para si mesmo`).toBe(false)
    }
  })

  it("os três têm os mesmos comandos de terminal e os mesmos caminhos de arquivo", () => {
    for (const guia of [guiaDoModulo, guiaDaBase]) {
      const [a, b, c] = TODOS.map((i) => guia(i))
      expect(blocos(a!).length).toBeGreaterThan(3)
      expect(blocos(b!)).toEqual(blocos(a!))
      expect(blocos(c!)).toEqual(blocos(a!))
      expect(comandosEmLinha(b!)).toEqual(comandosEmLinha(a!))
      expect(comandosEmLinha(c!)).toEqual(comandosEmLinha(a!))
      // todo trecho de código do português que não é uma mensagem do comando aparece igual nos outros dois
      const fixos = [...trechosEmLinha(a!)].filter((x) => !/^(O módulo "|Estes arquivos|A porta)/.test(x))
      for (const x of fixos) {
        expect(trechosEmLinha(b!).has(x), `en: ${x}`).toBe(true)
        expect(trechosEmLinha(c!).has(x), `es: ${x}`).toBe(true)
      }
    }
    const caminhos = (md: string) => [...md.matchAll(/^- `([^`]+)`$/gm)].map((m) => m[1]!)
    const [a, b, c] = TODOS.map((i) => guiaDoModulo(i))
    expect(caminhos(a!)).toContain("apps/server/src/modulos/funil/migracoes/0001_funil.sql")
    expect(caminhos(b!)).toEqual(caminhos(a!))
    expect(caminhos(c!)).toEqual(caminhos(a!))
  })

  it("cada guia cita o que o comando imprime, no próprio idioma, e diz como trocar o idioma do comando", () => {
    for (const idioma of TODOS) {
      const { sucesso, proximoPasso } = doComando(idioma)
      for (const guia of [guiaDoModulo(idioma), guiaDaBase(idioma)]) {
        expect(guia, `${idioma}: sucesso`).toContain(`"${sucesso}"`)
        expect(guia, `${idioma}: próximo passo`).toContain(`"${proximoPasso}"`)
        expect(guia, `${idioma}: opção`).toContain("`--idioma en`")
        expect(guia, `${idioma}: variável`).toContain("`CLONADOR_IDIOMA`")
      }
    }
    expect(doComando("pt").sucesso).toBe("Tudo certo.")
    expect(doComando("en").sucesso).toBe("All good.")
    expect(doComando("es").sucesso).toBe("Todo en orden.")
  })

  it("as mensagens do comando citadas na tabela de erros existem de fato na saída do comando, no idioma", () => {
    for (const idioma of TODOS) {
      const guia = guiaDoModulo(idioma)
      const real = noIdioma(idioma, () => ({
        precisa: t("cli.instalar.precisaDe", { id: "funil", dep: "§" }).split('"§"')[0]!.trim(),
        conflitos: t("cli.instalar.conflitos", { lista: "§" }).split(" (")[0]!.trim(),
        faltando: t("cli.conferir.arquivosFaltando", { n: "§", lista: "x" }).split("§")[1]!.split(":")[0]!.trim(),
      }))
      expect(guia, `${idioma}: precisa`).toContain(`\`${real.precisa} ...\``)
      expect(guia, `${idioma}: conflitos`).toContain(`\`${real.conflitos}\``)
      expect(guia, `${idioma}: faltando`).toContain(`"${real.faltando}"`)
      expect(noIdioma(idioma, () => t("cli.instalar.conflitos", { lista: "x" }))).toContain("--sobrescrever")
    }
  })

  it("a tabela de arquivos lista os três INSTALAR, e a descrição do manifesto vale por idioma (com português de reserva)", () => {
    for (const idioma of TODOS) {
      const guia = guiaDoModulo(idioma)
      for (const c of caminhosDoInstalar("funil")) expect(guia, `${idioma}: ${c}`).toContain(`- \`${c}\``)
      expect(guia, idioma).toContain("**Pesquisa**")
    }
    const [pt1, en1, es1] = TODOS.map((i) => guiaDoModulo(i))
    expect(pt1).toContain("Descrição em português.")
    expect(en1).toContain("Description in English.")
    expect(en1).toContain("**Funnels**, **Stages**")
    expect(es1).toContain("Descrição em português.")
    expect(es1).toContain("**Funis**, **Etapas**")
    expect(pt1).toContain("**Pesquisa** e **Criação**")
    expect(en1).toContain("**Pesquisa** and **Criação**")
    expect(es1).toContain("**Pesquisa** y **Criação**")
    // sem módulo de que depender, a frase é outra
    expect(instalarDoModulo({ ...funil, depende: [] }, arquivosDoFunil, zipDoFunil, {}, "en")).toContain("does not need any other module")
    // as pastas são descritas no idioma
    expect(en1).toContain("Server: the module's entry point")
    expect(es1).toContain("Servidor: el punto de entrada del módulo")
    expect(pt1).toContain("Servidor: o ponto de entrada do módulo")
  })

  it("o guia do pacote base cita os módulos, as chaves e o próprio nome de arquivo no idioma", () => {
    const [pt1, en1, es1] = TODOS.map((i) => guiaDaBase(i))
    expect(pt1).toContain("com **Pesquisa** 1.0.0 e **Funil** 2.1.0.")
    expect(en1).toContain("with **Pesquisa** 1.0.0 and **Funil** 2.1.0.")
    expect(es1).toContain("con **Pesquisa** 1.0.0 y **Funil** 2.1.0.")
    expect(pt1).toContain("**Configurações** (os módulos deste pacote usam: OpenRouter, Apify)")
    expect(en1).toContain("**Settings** (the modules of this package use: OpenRouter, Apify)")
    expect(es1).toContain("**Configuración** (los módulos de este paquete usan: OpenRouter, Apify)")
    expect(pt1).toContain("Siga o INSTALAR.md deste projeto")
    expect(en1).toContain("Follow the INSTALL.md of this project")
    expect(es1).toContain("Sigue el INSTALAR.es.md de este proyecto")
    expect(instalarDaBase("1.0.0", [{ ...pesquisa, chaves: [] }], "x.zip", "en")).toContain("Paste your keys in **Settings**.")
  })

  it("instalarDoModulo e instalarDaBase partem do português quando o idioma não é dito, e nunca mudam o idioma do app", () => {
    expect(instalarDoModulo(funil, arquivosDoFunil, zipDoFunil, nomesDasDependencias)).toBe(guiaDoModulo("pt"))
    expect(instalarDaBase("1.0.0", [pesquisa], "x.zip")).toBe(instalarDaBase("1.0.0", [pesquisa], "x.zip", "pt"))
    definirIdioma("es")
    guiaDoModulo("en")
    expect(t("cli.verificar.tudoCerto")).toBe("Todo en orden.")
    // o mesmo texto, no mesmo idioma, sai igual a cada vez (o zip depende disso)
    expect(guiaDoModulo("en")).toBe(guiaDoModulo("en"))
  })

  it("empacotar um módulo grava os três INSTALAR, põe os três na lista com a impressão digital e no zip", () => {
    const { raiz, zipBase } = autor()
    const lista = JSON.parse(readFileSync(join(raiz, "modulos/arquivos/base.json"), "utf8")) as { arquivos: { caminho: string; sha256: string }[] }
    const noZip = lerZip(zipBase).map((e) => e.nome)
    expect(caminhosDoInstalar("base")).toEqual(["docs/modulos/base/INSTALAR.md", "docs/modulos/base/INSTALL.md", "docs/modulos/base/INSTALAR.es.md"])
    for (const c of caminhosDoInstalar("base")) {
      expect(existsSync(join(raiz, c)), c).toBe(true)
      expect(lista.arquivos.find((a) => a.caminho === c)?.sha256, c).toBe(sha256(readFileSync(join(raiz, c))))
      expect(noZip, c).toContain(c)
    }
    expect(readFileSync(join(raiz, "docs/modulos/base/INSTALL.md"), "utf8")).toContain("# Install the BASE module (version 1.0.0)")
    expect(readFileSync(join(raiz, "docs/modulos/base/INSTALAR.es.md"), "utf8")).toContain("# Instalar el módulo BASE (versión 1.0.0)")
    // o levantamento do que é do módulo não conta os gerados, e gerar de novo dá o mesmo zip, byte a byte
    expect(arquivosDoModulo(raiz, "base").some((c) => ehInstalarGerado(c))).toBe(false)
    expect(ehInstalarGerado("docs/modulos/base/INSTALL.md")).toBe(true)
    expect(ehInstalarGerado("docs/modulos/base/README.md")).toBe(false)
    expect(empacotarModulo(raiz, "base").zip.equals(zipBase)).toBe(true)
  })

  it("o pacote base traz INSTALAR.md, INSTALL.md e INSTALAR.es.md na raiz, cada um no seu idioma", () => {
    const { raiz } = autor()
    const pacote = empacotarBase(raiz, ["base"])
    const noZip = new Map(lerZip(pacote.zip).map((e) => [e.nome, e.dados.toString("utf8")]))
    for (const idioma of TODOS) {
      const nome = NOME_DO_INSTALAR[idioma]
      expect(noZip.has(nome), nome).toBe(true)
      expect(existsSync(join(raiz, nome)), nome).toBe(true)
      expect(noZip.get(nome), nome).toContain(`"${doComando(idioma).sucesso}"`)
    }
    expect(noZip.get("INSTALL.md")).toContain("# Install Clonador (version 1.0.0)")
    expect(noZip.get("INSTALAR.es.md")).toContain("# Instalar Clonador (versión 1.0.0)")
    expect(noZip.get("INSTALAR.md")).toContain("# Instalar o Clonador (versão 1.0.0)")
    for (const idioma of TODOS) expect(noZip.get(NOME_DO_INSTALAR[idioma])).toContain("unzip clonador-base-1.0.0.zip -d clonador && cd clonador")
  })

  it("instalar grava os três, atualizar troca sem acusar conflito e remover apaga os três", () => {
    const { raiz: autorRaiz, zipBase } = autor()
    const raiz = cliente(zipBase)
    for (const c of caminhosDoInstalar("base")) expect(existsSync(join(raiz, c)), c).toBe(true)
    // o mesmo zip de novo: tudo igual
    const de2 = planejarInstalacao(raiz, zipBase)
    expect(de2.gravar).toEqual([])
    for (const c of caminhosDoInstalar("base")) expect(de2.iguais, c).toContain(c)

    // versão nova: o guia é gerado, então editado à mão não vira conflito; só os arquivos do módulo contam
    escrever(autorRaiz, "modulos/base.json", JSON.stringify({ id: "base", nome: "BASE", versao: "1.1.0", depende: [], descricao: "Módulo base." }))
    const novo = empacotarModulo(autorRaiz, "base").zip
    writeFileSync(join(raiz, "docs/modulos/base/INSTALL.md"), "# editado\n")
    writeFileSync(join(raiz, "docs/modulos/base/INSTALAR.es.md"), "# editado\n")
    const plano = planejarInstalacao(raiz, novo)
    expect(plano.conflitos).toEqual([])
    for (const c of caminhosDoInstalar("base")) expect(plano.atualizar, c).toContain(c)
    instalarZip(raiz, novo)
    expect(readFileSync(join(raiz, "docs/modulos/base/INSTALL.md"), "utf8")).toContain("(version 1.1.0)")

    // remover leva os três, e a pasta de documentação vazia some
    writeFileSync(join(raiz, "docs/modulos/base/INSTALAR.md"), "# editado\n")
    const r = removerModulo(raiz, "base")
    for (const c of caminhosDoInstalar("base")) {
      expect(r.apagados, c).toContain(c)
      expect(existsSync(join(raiz, c)), c).toBe(false)
    }
    expect(existsSync(join(raiz, "docs/modulos/base"))).toBe(false)
  })

  it("um zip antigo, que só trazia o INSTALAR.md em português, ainda se instala e se remove", () => {
    const { raiz: autorRaiz } = autor()
    const antigo = lerZip(empacotarModulo(autorRaiz, "base").zip).filter((e) => !/\/(INSTALL|INSTALAR\.es)\.md$/.test(e.nome))
    const lista = JSON.parse(antigo.find((e) => e.nome === "modulos/arquivos/base.json")!.dados.toString("utf8")) as { id: string; versao: string; arquivos: { caminho: string }[] }
    lista.arquivos = lista.arquivos.filter((a) => !/\/(INSTALL|INSTALAR\.es)\.md$/.test(a.caminho))
    const entradas = antigo.map((e) => (e.nome === "modulos/arquivos/base.json" ? { ...e, dados: Buffer.from(JSON.stringify(lista)) } : e))
    const raiz = projetoVazio()
    expect(instalarZip(raiz, montarZip(entradas)).conferencias.base!.ok).toBe(true)
    expect(existsSync(join(raiz, "docs/modulos/base/INSTALAR.md"))).toBe(true)
    expect(existsSync(join(raiz, "docs/modulos/base/INSTALL.md"))).toBe(false)
    removerModulo(raiz, "base")
    expect(existsSync(join(raiz, "docs/modulos/base"))).toBe(false)
  })
})
