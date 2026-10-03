import { Hono } from "hono"
import { describe, expect, it } from "vitest"
import { guardaLocal } from "./guarda"

const app = new Hono()
app.use("*", guardaLocal)
app.get("/", (c) => c.text("ok"))

const pedir = (cabecalhos: Record<string, string>) => app.request("http://servidor/", { headers: cabecalhos })

describe("guardaLocal", () => {
  it("aceita a própria máquina", async () => {
    expect((await pedir({ host: "localhost:3310" })).status).toBe(200)
    expect((await pedir({ host: "127.0.0.1:3310" })).status).toBe(200)
  })
  it("aceita a tela local como origem", async () => {
    expect((await pedir({ host: "localhost:3310", origin: "http://localhost:5310" })).status).toBe(200)
  })
  it("barra endereço de fora", async () => {
    expect((await pedir({ host: "evil.com" })).status).toBe(403)
  })
  it("barra página de fora tentando usar o navegador local", async () => {
    expect((await pedir({ host: "localhost:3310", origin: "http://evil.com" })).status).toBe(403)
  })
  it("barra origem malformada", async () => {
    expect((await pedir({ host: "localhost:3310", origin: "isto nao e uma origem" })).status).toBe(403)
  })
})
