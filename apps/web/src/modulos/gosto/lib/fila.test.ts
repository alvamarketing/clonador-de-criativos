import { describe, expect, it } from "vitest"
import { criarFilaPorChave } from "./fila"

/** Uma tarefa que só termina quando o teste manda, e que anota o começo e o fim num diário. */
function tarefaManual(diario: string[], nome: string) {
  let terminar: (v: string) => void = () => undefined
  let falhar: (e: Error) => void = () => undefined
  const espera = new Promise<string>((ok, nao) => {
    terminar = ok
    falhar = nao
  })
  const tarefa = async () => {
    diario.push(`${nome} começa`)
    try {
      return await espera
    } finally {
      diario.push(`${nome} termina`)
    }
  }
  return { tarefa, terminar, falhar }
}

const vazio = () => new Promise((ok) => setTimeout(ok, 0))

describe("a fila das decisões da mesma conta", () => {
  it("a segunda tarefa da mesma chave só começa quando a primeira termina", async () => {
    const emFila = criarFilaPorChave()
    const diario: string[] = []
    const a = tarefaManual(diario, "a")
    const b = tarefaManual(diario, "b")
    const pa = emFila("conta1", a.tarefa)
    const pb = emFila("conta1", b.tarefa)
    await vazio()
    expect(diario).toEqual(["a começa"])
    a.terminar("A")
    await expect(pa).resolves.toBe("A")
    await vazio()
    expect(diario).toEqual(["a começa", "a termina", "b começa"])
    b.terminar("B")
    await expect(pb).resolves.toBe("B")
    expect(diario.at(-1)).toBe("b termina")
  })

  it("chaves diferentes andam ao mesmo tempo", async () => {
    const emFila = criarFilaPorChave()
    const diario: string[] = []
    const a = tarefaManual(diario, "a")
    const b = tarefaManual(diario, "b")
    const pa = emFila("conta1", a.tarefa)
    const pb = emFila("conta2", b.tarefa)
    await vazio()
    expect(diario).toEqual(["a começa", "b começa"])
    a.terminar("A")
    b.terminar("B")
    await Promise.all([pa, pb])
  })

  it("uma tarefa que falha não trava a seguinte, e o erro vai só para quem a pediu", async () => {
    const emFila = criarFilaPorChave()
    const diario: string[] = []
    const a = tarefaManual(diario, "a")
    const b = tarefaManual(diario, "b")
    const pa = emFila("conta1", a.tarefa)
    const pb = emFila("conta1", b.tarefa)
    const erroDeA = expect(pa).rejects.toThrow("recusou")
    a.falhar(new Error("recusou"))
    await erroDeA
    await vazio()
    expect(diario).toEqual(["a começa", "a termina", "b começa"])
    b.terminar("B")
    await expect(pb).resolves.toBe("B")
  })

  it("três cliques seguidos chegam ao servidor na ordem em que foram dados", async () => {
    const emFila = criarFilaPorChave()
    const chegada: string[] = []
    const chamar = (valor: string, ms: number) =>
      emFila("conta1", async () => {
        // O primeiro demora mais que os outros: sem a fila, ele chegaria por último.
        await new Promise((ok) => setTimeout(ok, ms))
        chegada.push(valor)
      })
    await Promise.all([
      chamar("interesse", 20),
      chamar("relacao", 1),
      chamar("ignorar", 1),
    ])
    expect(chegada).toEqual(["interesse", "relacao", "ignorar"])
  })

  it("a chave esvaziada pode ser usada de novo", async () => {
    const emFila = criarFilaPorChave()
    await emFila("c", async () => 1)
    await vazio()
    await expect(emFila("c", async () => 2)).resolves.toBe(2)
  })
})
