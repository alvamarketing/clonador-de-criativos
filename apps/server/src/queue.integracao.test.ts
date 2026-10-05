/**
 * A recuperação de tarefas travadas (uma queda do servidor deixa tarefas `rodando` para sempre): na subida, com o limite de 15 minutos, e
 * agora também com o servidor de pé, a cada 5 minutos e com o limite de 20.
 * Como rodar: veja testes/ajuda-integracao.ts.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import { bancoLigado, exigirBancoDeTeste, iniciarApp, limparTabelas } from "./testes/ajuda-integracao"

exigirBancoDeTeste()

describe.skipIf(!bancoLigado)("fila: recuperação de tarefas travadas", () => {
  let db: Awaited<ReturnType<typeof iniciarApp>>["db"]
  let schema: typeof import("./db/schema")
  let queue: typeof import("./queue")
  let eq: typeof import("drizzle-orm").eq
  let ESPACO_PADRAO: string

  const velha = (minutos: number) => new Date(Date.now() - minutos * 60_000)
  const semear = async (nome: string, minutos: number) => {
    const [t] = await db.insert(schema.tarefas).values({ espacoId: ESPACO_PADRAO, tipo: nome, status: "rodando", atualizadoEm: velha(minutos) }).returning()
    return t!.id
  }
  const statusDe = async (id: string) => (await db.select().from(schema.tarefas).where(eq(schema.tarefas.id, id)))[0]!.status

  beforeAll(async () => {
    ;({ db } = await iniciarApp(["pesquisa"]))
    schema = await import("./db/schema")
    queue = await import("./queue")
    ;({ eq } = await import("drizzle-orm"))
    ;({ ESPACO_PADRAO } = await import("./db"))
  })

  beforeEach(async () => {
    await limparTabelas(["tarefas"])
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it("na subida (15 minutos), a tarefa `rodando` há mais que isso volta para a fila; a mais nova não", async () => {
    const travada = await semear("tarefa_travada", 17)
    const viva = await semear("tarefa_viva", 5)
    expect(await queue.recuperarTravadas()).toBe(1)
    expect(await statusDe(travada)).toBe("pendente")
    expect(await statusDe(viva)).toBe("rodando")
  })

  it("a recuperação periódica usa o limite de 20 minutos: a de 17 espera, a de 25 volta", async () => {
    const de17 = await semear("tarefa_de_17", 17)
    const de25 = await semear("tarefa_de_25", 25)
    expect(queue.LIMITE_DA_RECUPERACAO_PERIODICA_MIN).toBe(20)
    expect(await queue.recuperarTravadas(queue.LIMITE_DA_RECUPERACAO_PERIODICA_MIN)).toBe(1)
    expect(await statusDe(de25)).toBe("pendente")
    expect(await statusDe(de17)).toBe("rodando")
  })

  it("o relógio da recuperação olha a fila sozinho, no intervalo dado, e para quando é desligado", async () => {
    const travada = await semear("travada_antes", 30)
    const parar = queue.iniciarRecuperacaoPeriodica({ intervaloMs: 40 })
    try {
      await vi.waitFor(async () => expect(await statusDe(travada)).toBe("pendente"), { timeout: 3000, interval: 20 })
    } finally {
      parar()
    }
    // desligado, uma tarefa que trava depois fica como está
    const depois = await semear("travada_depois", 30)
    await new Promise((r) => setTimeout(r, 200))
    expect(await statusDe(depois)).toBe("rodando")
  })

  it("os operários ligam a recuperação periódica (de 5 em 5 minutos, sem segurar o processo) e a desligam ao parar", async () => {
    const espiaLiga = vi.spyOn(globalThis, "setInterval")
    const espiaDesliga = vi.spyOn(globalThis, "clearInterval")
    const parar = queue.iniciarOperarios({}, 1)
    const chamada = espiaLiga.mock.calls.find((c) => c[1] === 5 * 60_000)
    expect(chamada, "setInterval de 5 minutos").toBeDefined()
    const relogio = espiaLiga.mock.results[espiaLiga.mock.calls.indexOf(chamada!)]!.value as NodeJS.Timeout
    // o relógio não segura o processo ligado
    expect(relogio.hasRef()).toBe(false)
    expect(queue.INTERVALO_DA_RECUPERACAO_MS).toBe(5 * 60_000)
    await parar()
    expect(espiaDesliga).toHaveBeenCalledWith(relogio)
  })
})
