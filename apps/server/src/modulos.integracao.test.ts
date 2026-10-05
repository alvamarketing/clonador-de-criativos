/**
 * Teste de integração do sistema de módulos: o app liga só com a base (Pesquisa) e depois com Criação junto.
 * Como rodar: veja testes/ajuda-integracao.ts.
 */
import { existsSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { compararVersoes } from "./versao"
import { bancoLigado, exigirBancoDeTeste, iniciarApp, limparTabelas } from "./testes/ajuda-integracao"

exigirBancoDeTeste()

// O pacote base não traz a Criação: os testes que dependem dela só rodam quando ela está instalada.
const criacaoInstalada = existsSync(new URL("./modulos/criacao", import.meta.url))

describe.skipIf(!bancoLigado)("módulos instalados", () => {
  it("só com a Pesquisa: o menu da Criação não existe e pedir marca é recusado com explicação", async () => {
    const { pedir, modulos } = await iniciarApp(["pesquisa"])
    expect(modulos.map((m) => m.id)).toEqual(["pesquisa"])
    const lista = (await (await pedir("/modulos")).json()) as { id: string }[]
    expect(lista.map((m) => m.id)).toEqual(["pesquisa"])
    // rotas da Criação não existem sem o módulo
    expect((await pedir("/clones")).status).toBe(404)
    expect((await pedir("/marcas")).status).toBe(404)
    // a Pesquisa segue funcionando e responde sobre marca com clareza
    const { guardarSegredo } = await import("./segredos")
    await guardarSegredo("apify", "token-de-teste-123")
    await guardarSegredo("openrouter", "chave-de-teste-123")
    const r = await pedir("/pedidos", { method: "POST", body: JSON.stringify({ tipo: "palavra", termo: "botox", limite: 10, marcaId: "aa0e91a7-fb15-4e28-b83f-f22b5e44e5de" }) })
    expect(r.status).toBe(409)
    expect(((await r.json()) as { erro: string }).erro).toMatch(/módulo Criação/)
  })

  it.skipIf(!criacaoInstalada)("com a Criação: aparece no menu e as rotas dela respondem", async () => {
    const { pedir, modulos } = await iniciarApp(["pesquisa", "criacao"])
    expect(modulos.map((m) => m.id)).toEqual(["pesquisa", "criacao"])
    expect((await pedir("/marcas")).status).toBe(200)
    expect((await pedir("/clones")).status).toBe(200)
  })

  it("o servidor liga com todos os módulos instalados, e cada um tem a versão mínima que os outros pedem (dependeVersoes)", async () => {
    const { modulos } = await iniciarApp()
    const versoes = new Map(modulos.map((m) => [m.id, m.versao]))
    for (const m of modulos) {
      for (const [dep, minimo] of Object.entries(m.dependeVersoes ?? {})) {
        expect(m.depende, `${m.id}: ${dep} está em depende`).toContain(dep)
        expect(compararVersoes(versoes.get(dep) ?? "0.0.0", minimo), `${m.id} pede ${dep} ${minimo} ou mais nova, e está ${versoes.get(dep)}`).toBeGreaterThanOrEqual(0)
      }
    }
  })

  it("as migrações de cada módulo ficam registradas, por módulo", async () => {
    const { modulos } = await iniciarApp()
    const { migracoesAplicadas } = await import("./migrador")
    const feitas = await migracoesAplicadas()
    expect(Object.keys(feitas).sort()).toEqual(["nucleo", ...modulos.map((m) => m.id)].sort())
    expect(feitas.nucleo).toContain("0001_nucleo.sql")
    expect(feitas.pesquisa).toContain("0001_pesquisa.sql")
    if (criacaoInstalada) expect(feitas.criacao).toContain("0001_criacao.sql")
    await limparTabelas(["tarefas"])
  })
})
