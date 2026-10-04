import { describe, expect, it } from "vitest"
import { caminhoGlobal } from "./projeto"

describe("caminhoGlobal", () => {
  it("configuração e a lista de projetos valem para o app inteiro, com ou sem barra e parâmetros", () => {
    for (const c of ["/config", "/config/apify", "/config/izi/saldo", "/ajustes", "/aparencia/logo", "/modulos", "/saude", "/projetos", "/projetos/abc", "/projetos?x=1"]) {
      expect(caminhoGlobal(c), c).toBe(true)
    }
  })

  it("o que é dado de projeto leva o cabeçalho, mesmo com nome parecido", () => {
    for (const c of ["/pedidos", "/custos", "/custos?escopo=todos", "/fila", "/marcas/1", "/configuracoes-falsas", "/projetos-antigos", "/perfis"]) {
      expect(caminhoGlobal(c), c).toBe(false)
    }
  })
})
