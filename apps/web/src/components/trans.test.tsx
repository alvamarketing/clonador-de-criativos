import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { renderizarMarcacao } from "./trans"

const html = (texto: string, componentes: Parameters<typeof renderizarMarcacao>[1]) =>
  renderToStaticMarkup(createElement("p", null, ...renderizarMarcacao(texto, componentes)))

describe("renderizarMarcacao", () => {
  it("troca cada marca pelo componente dado, no meio do texto", () => {
    expect(html("Sem marcas. <link>Criar uma marca</link>.", { link: createElement("a", { href: "/marcas" }) })).toBe(
      '<p>Sem marcas. <a href="/marcas">Criar uma marca</a>.</p>'
    )
  })

  it("aceita marca dentro de marca, marca sozinha e várias marcas", () => {
    const c = { b: createElement("b"), i: createElement("i"), br: createElement("br") }
    expect(html("<b>muito <i>muito</i></b> bom<br/>fim", c)).toBe("<p><b>muito <i>muito</i></b> bom<br/>fim</p>")
    expect(html("<b>a</b> e <b>b</b>", c)).toBe("<p><b>a</b> e <b>b</b></p>")
  })

  it("marca que não foi dada, ou sem fechamento, fica como texto e nada quebra", () => {
    expect(html("a <x>b</x> c", { b: createElement("b") })).toBe("<p>a &lt;x&gt;b&lt;/x&gt; c</p>")
    expect(html("a <b>sem fim", { b: createElement("b") })).toBe("<p>a &lt;b&gt;sem fim</p>")
    expect(html("texto puro", {})).toBe("<p>texto puro</p>")
  })
})
