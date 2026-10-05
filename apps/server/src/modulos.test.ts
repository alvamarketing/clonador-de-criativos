import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import { carregarModulos, ErroDeModulo, ordenarPorDependencia } from "./modulos"
import { lerManifesto, modulosInstalados, RAIZ_PADRAO } from "./scripts/modulo/arquivos"
import { dependenciasAbaixoDoMinimo } from "./versao"

const m = (id: string, depende: string[] = []) => ({ id, depende })

describe("ordenarPorDependencia", () => {
  it("põe cada módulo depois dos que ele precisa, qualquer que seja a ordem de entrada", () => {
    expect(ordenarPorDependencia([m("funil", ["pesquisa"]), m("criacao", ["pesquisa"]), m("pesquisa")]).map((x) => x.id)).toEqual(["pesquisa", "criacao", "funil"])
  })

  it("dependência que não está instalada vira erro dizendo o que instalar", () => {
    expect(() => ordenarPorDependencia([m("criacao", ["pesquisa"])])).toThrow(/precisa do módulo "pesquisa".*Instale "pesquisa" primeiro/)
    expect(() => ordenarPorDependencia([m("criacao", ["pesquisa"])])).toThrow(ErroDeModulo)
  })

  it("dependência circular é recusada", () => {
    expect(() => ordenarPorDependencia([m("a", ["b"]), m("b", ["a"])])).toThrow(/ciclo/)
  })

  it("módulo sozinho e lista vazia funcionam", () => {
    expect(ordenarPorDependencia([m("pesquisa")]).map((x) => x.id)).toEqual(["pesquisa"])
    expect(ordenarPorDependencia([])).toEqual([])
  })
})

const pastas: string[] = []
afterEach(() => {
  for (const p of pastas.splice(0)) rmSync(p, { recursive: true, force: true })
})

interface ModuloDeTeste {
  versao: string
  depende?: string[]
  /** Vai para o manifesto do jeito que vier: os testes de manifesto torto passam valores tortos de propósito. */
  dependeVersoes?: unknown
  nucleoMinimo?: string
  /** Texto do index.ts do módulo. O padrão liga sem fazer nada; um que explode prova que o código do módulo nem foi importado. */
  codigo?: string
}

/** Uma pasta de projeto de mentira (com barra no fim, como a raiz do servidor): package.json do núcleo, manifestos e um index.ts por módulo. */
function projeto(modulos: Record<string, ModuloDeTeste>, nucleo = "1.6.0"): string {
  const raiz = `${mkdtempSync(join(tmpdir(), "clonador-carregar-"))}/`
  pastas.push(raiz)
  const escrever = (caminho: string, texto: string) => {
    mkdirSync(dirname(join(raiz, caminho)), { recursive: true })
    writeFileSync(join(raiz, caminho), texto)
  }
  escrever("package.json", JSON.stringify({ name: "x", version: nucleo }))
  for (const [id, m] of Object.entries(modulos)) {
    escrever(`modulos/${id}.json`, JSON.stringify({ id, nome: id.toUpperCase(), versao: m.versao, depende: m.depende ?? [], dependeVersoes: m.dependeVersoes, nucleoMinimo: m.nucleoMinimo, descricao: `Módulo ${id}.` }))
    escrever(`apps/server/src/modulos/${id}/index.ts`, m.codigo ?? `export const modulo = { migracoes: "nenhuma" }\n`)
  }
  return raiz
}

const EXPLODE = 'throw new Error("o código do módulo foi importado")\n'

describe("carregarModulos: versão mínima da dependência (dependeVersoes)", () => {
  it("recusa a dependência numa versão menor e diz qual zip instalar antes, sem importar o código do módulo", async () => {
    const raiz = projeto({ pesquisa: { versao: "1.9.0" }, funil: { versao: "1.0.0", depende: ["pesquisa"], dependeVersoes: { pesquisa: "1.10.0" }, codigo: EXPLODE } })
    const erro = await carregarModulos(undefined, raiz).catch((e: unknown) => e)
    expect(erro).toBeInstanceOf(ErroDeModulo)
    expect((erro as Error).message).toBe(
      'O módulo "funil" precisa do módulo "pesquisa" na versão 1.10.0 ou mais nova, e este projeto tem a 1.9.0. Instale primeiro o zip novo do módulo "pesquisa" (versão 1.10.0 ou mais nova) e depois o do "funil".',
    )
  })

  it("compara pelos números, não pelo texto: 1.9.0 é menor que 1.10.0", async () => {
    const raiz = projeto({ pesquisa: { versao: "1.9.0" }, funil: { versao: "1.0.0", depende: ["pesquisa"], dependeVersoes: { pesquisa: "1.10.0" } } })
    await expect(carregarModulos(undefined, raiz)).rejects.toThrow(ErroDeModulo)
    const mesmaMajor = projeto({ pesquisa: { versao: "1.10.0" }, funil: { versao: "1.0.0", depende: ["pesquisa"], dependeVersoes: { pesquisa: "1.9.0" } } })
    await expect(carregarModulos(undefined, mesmaMajor)).resolves.toHaveLength(2)
  })

  it("aceita a versão igual e a mais nova, e entrega o campo no módulo carregado", async () => {
    for (const instalada of ["1.10.0", "1.10.1", "1.11.0", "2.0.0"]) {
      const raiz = projeto({ funil: { versao: "1.0.0", depende: ["pesquisa"], dependeVersoes: { pesquisa: "1.10.0" } }, pesquisa: { versao: instalada } })
      const carregados = await carregarModulos(undefined, raiz)
      expect(carregados.map((m) => m.id), instalada).toEqual(["pesquisa", "funil"])
      expect(carregados.find((m) => m.id === "funil")!.dependeVersoes).toEqual({ pesquisa: "1.10.0" })
      expect(carregados.find((m) => m.id === "pesquisa")!.dependeVersoes).toBeUndefined()
    }
  })

  it("confere cada módulo que o manifesto cita e para no primeiro que está velho", async () => {
    const raiz = projeto({
      pesquisa: { versao: "1.10.0" },
      criacao: { versao: "1.3.0", depende: ["pesquisa"] },
      funil: { versao: "1.0.0", depende: ["pesquisa", "criacao"], dependeVersoes: { pesquisa: "1.10.0", criacao: "1.4.0" }, codigo: EXPLODE },
    })
    await expect(carregarModulos(undefined, raiz)).rejects.toThrow(/"funil" precisa do módulo "criacao" na versão 1\.4\.0 ou mais nova, e este projeto tem a 1\.3\.0/)
  })

  it("manifesto sem o campo continua valendo para qualquer versão da dependência", async () => {
    const raiz = projeto({ pesquisa: { versao: "0.0.1" }, funil: { versao: "1.0.0", depende: ["pesquisa"] } })
    expect((await carregarModulos(undefined, raiz)).map((m) => m.id)).toEqual(["pesquisa", "funil"])
  })

  it("dependência sem manifesto na pasta vira o erro de módulo que não está instalado", async () => {
    const raiz = projeto({ funil: { versao: "1.0.0", depende: ["pesquisa"], dependeVersoes: { pesquisa: "1.10.0" }, codigo: EXPLODE } })
    await expect(carregarModulos(undefined, raiz)).rejects.toThrow('O módulo "funil" precisa do módulo "pesquisa", que não está instalado. Instale "pesquisa" primeiro.')
  })

  it("recusa o manifesto torto, com a mensagem do que corrigir", async () => {
    const torto = (dependeVersoes: unknown, depende = ["pesquisa"]) => projeto({ pesquisa: { versao: "1.10.0" }, funil: { versao: "1.0.0", depende, dependeVersoes, codigo: EXPLODE } })
    await expect(carregarModulos(undefined, torto("1.10.0"))).rejects.toThrow(/dependeVersoes do manifesto modulos\/funil\.json precisa ser uma lista de módulo e versão mínima/)
    await expect(carregarModulos(undefined, torto(["pesquisa"]))).rejects.toThrow(/precisa ser uma lista/)
    await expect(carregarModulos(undefined, torto(null))).rejects.toThrow(/precisa ser uma lista/)
    await expect(carregarModulos(undefined, torto({ criacao: "1.0.0" }))).rejects.toThrow(/"criacao" não está em depende/)
    await expect(carregarModulos(undefined, torto({ pesquisa: "1.10.0" }, []))).rejects.toThrow(/"pesquisa" não está em depende/)
    await expect(carregarModulos(undefined, torto({ pesquisa: "1.10" }))).rejects.toThrow(/versão mínima "1\.10" do módulo "pesquisa" em dependeVersoes de modulos\/funil\.json precisa ter o formato 1\.2\.3/)
    await expect(carregarModulos(undefined, torto({ pesquisa: 110 }))).rejects.toThrow(/versão mínima "110"/)
    await expect(carregarModulos(undefined, torto({ pesquisa: "" }))).rejects.toThrow(/formato 1\.2\.3/)
    for (const certo of [{}, { pesquisa: "1.10.0" }]) await expect(carregarModulos(undefined, torto(certo))).rejects.toThrow(/o código do módulo foi importado/)
  })

  it("a versão mínima do núcleo continua sendo conferida na pasta pedida", async () => {
    const velho = projeto({ pesquisa: { versao: "1.0.0", nucleoMinimo: "1.7.0", codigo: EXPLODE } }, "1.6.0")
    await expect(carregarModulos(undefined, velho)).rejects.toThrow(/precisa do núcleo 1\.7\.0 ou mais novo, e este projeto tem o 1\.6\.0/)
    await expect(carregarModulos(undefined, projeto({ pesquisa: { versao: "1.0.0", nucleoMinimo: "1.6.0" } }, "1.6.0"))).resolves.toHaveLength(1)
  })
})

describe("manifestos deste projeto", () => {
  it("toda versão mínima de dependência (dependeVersoes) é válida e já está atendida pelo módulo instalado aqui", () => {
    const ids = modulosInstalados(RAIZ_PADRAO)
    expect(ids).toContain("pesquisa")
    for (const id of ids) {
      // lerManifesto recusa o campo torto: chave fora de depende ou versão que não é 1.2.3
      const m = lerManifesto(RAIZ_PADRAO, id)
      const abaixo = dependenciasAbaixoDoMinimo(m.dependeVersoes, (dep) => (ids.includes(dep) ? lerManifesto(RAIZ_PADRAO, dep).versao : null))
      expect(abaixo, `${id}: dependências abaixo da versão mínima que ele pede`).toEqual([])
    }
  })
})
