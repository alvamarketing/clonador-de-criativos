/**
 * Aparência (nome, cor e logo da instalação), pela API e pelo banco de verdade.
 * Como rodar: veja testes/ajuda-integracao.ts.
 */
import { describe, expect, it } from "vitest"
import { bancoLigado, exigirBancoDeTeste, iniciarApp, limparTabelas } from "./testes/ajuda-integracao"

exigirBancoDeTeste()

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64, 7)])
const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(64, 3)])

describe.skipIf(!bancoLigado)("aparência", () => {
  async function ligar() {
    const { app, pedir } = await iniciarApp([])
    await limparTabelas(["ajustes"])
    const enviarLogo = (bytes: Buffer, nome = "logo.png") => {
      const form = new FormData()
      form.set("arquivo", new File([new Uint8Array(bytes)], nome))
      return app.request("/api/aparencia/logo", { method: "PUT", body: form, headers: { Host: "localhost" } })
    }
    const ler = async () => (await (await pedir("/aparencia")).json()) as { nome: string; cor: string | null; logoUrl: string | null; idioma: string | null; idiomaConteudo: string }
    return { pedir, enviarLogo, ler }
  }

  it("começa no padrão, muda nome e cor, recusa valor inválido e volta ao padrão", async () => {
    const { pedir, ler } = await ligar()
    expect(await ler()).toMatchObject({ nome: "Clonador", cor: null, logoUrl: null })

    await pedir("/aparencia", { method: "PUT", body: JSON.stringify({ nome: "  Radar da Loja  ", cor: "#E5484D" }) })
    expect(await ler()).toMatchObject({ nome: "Radar da Loja", cor: "#e5484d", logoUrl: null })

    // muda só o que veio: o nome fica
    await pedir("/aparencia", { method: "PUT", body: JSON.stringify({ cor: null }) })
    expect(await ler()).toMatchObject({ nome: "Radar da Loja", cor: null })

    for (const ruim of [{ nome: "" }, { nome: "x".repeat(41) }, { cor: "vermelho" }, { cor: "#fff" }, { cor: "#gggggg" }]) {
      expect((await pedir("/aparencia", { method: "PUT", body: JSON.stringify(ruim) })).status, JSON.stringify(ruim)).toBe(400)
    }
    expect(await ler()).toMatchObject({ nome: "Radar da Loja" })

    await pedir("/aparencia", { method: "DELETE" })
    expect(await ler()).toMatchObject({ nome: "Clonador", cor: null, logoUrl: null })
  })

  it("idioma do app e idioma do conteúdo: valem na hora, sobrevivem a \"voltar ao padrão\" e recusam valor inválido", async () => {
    const { pedir, ler } = await ligar()
    const { t, idiomaAtual } = await import("./i18n")
    expect(await ler()).toMatchObject({ idioma: null, idiomaConteudo: "app" })

    await pedir("/aparencia", { method: "PUT", body: JSON.stringify({ idioma: "en", idiomaConteudo: "referencia" }) })
    expect(await ler()).toMatchObject({ idioma: "en", idiomaConteudo: "referencia" })
    // as mensagens do servidor passam a sair em inglês, sem reiniciar
    expect(idiomaAtual()).toBe("en")
    const ruim = await pedir("/aparencia", { method: "PUT", body: JSON.stringify({ nome: "" }) })
    const { erro } = (await ruim.json()) as { erro: string }
    expect(erro).toBe(t("nucleo.aparencia.invalida"))
    expect(erro).toMatch(/must be 1 to 40/)

    for (const invalido of [{ idioma: "fr" }, { idiomaConteudo: "klingon" }]) {
      expect((await pedir("/aparencia", { method: "PUT", body: JSON.stringify(invalido) })).status, JSON.stringify(invalido)).toBe(400)
    }

    // "voltar ao padrão" tira nome, cor e logo, mas o idioma é escolha da pessoa e fica
    await pedir("/aparencia", { method: "PUT", body: JSON.stringify({ nome: "Radar" }) })
    await pedir("/aparencia", { method: "DELETE" })
    expect(await ler()).toMatchObject({ nome: "Clonador", idioma: "en", idiomaConteudo: "referencia" })

    await pedir("/aparencia", { method: "PUT", body: JSON.stringify({ idioma: "pt", idiomaConteudo: "app" }) })
    expect(idiomaAtual()).toBe("pt")
  })

  it("logo: guarda pelo conteúdo, serve com o tipo certo, troca a versão, recusa o que não é imagem e remove", async () => {
    const { pedir, enviarLogo, ler } = await ligar()
    expect((await pedir("/aparencia/logo")).status).toBe(404)

    expect((await enviarLogo(PNG)).status).toBe(200)
    const a = await ler()
    expect(a.logoUrl).toMatch(/^\/api\/aparencia\/logo\?v=\d+$/)
    const servido = await pedir("/aparencia/logo")
    expect(servido.status).toBe(200)
    expect(servido.headers.get("content-type")).toBe("image/png")
    expect(servido.headers.get("x-content-type-options")).toBe("nosniff")
    expect(Buffer.from(await servido.arrayBuffer()).equals(PNG)).toBe(true)

    // o nome do arquivo não manda: um JPG chamado .png vira JPG, e o PNG antigo some
    await new Promise((r) => setTimeout(r, 5))
    expect((await enviarLogo(JPG, "foto.png")).status).toBe(200)
    expect((await ler()).logoUrl).not.toBe(a.logoUrl)
    expect((await pedir("/aparencia/logo")).headers.get("content-type")).toBe("image/jpeg")

    // texto disfarçado de imagem, arquivo vazio e arquivo grande demais
    expect((await enviarLogo(Buffer.from("<svg onload=alert(1)></svg>"), "logo.png")).status).toBe(415)
    expect((await enviarLogo(Buffer.alloc(0))).status).toBe(415)
    expect((await enviarLogo(Buffer.concat([PNG, Buffer.alloc(2 * 1024 * 1024)]))).status).toBe(413)
    expect((await pedir("/aparencia/logo")).headers.get("content-type")).toBe("image/jpeg")

    await pedir("/aparencia/logo", { method: "DELETE" })
    expect((await ler()).logoUrl).toBeNull()
    expect((await pedir("/aparencia/logo")).status).toBe(404)
  })
})
