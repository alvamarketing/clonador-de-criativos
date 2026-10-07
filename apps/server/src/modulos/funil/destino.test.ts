import { describe, expect, it } from "vitest"
import { dominioRegistravel, ehEncurtador, pareceCheckoutOuEncurtado, temMarcaPropria } from "./destino"

describe("pareceCheckoutOuEncurtado: só pelo endereço, nunca abrindo nada", () => {
  it.each([
    "https://abre.ai/clinicazap",
    "https://hotm.art/xyz",
    "https://tinyurl.com/abc",
    "https://cutt.ly/abc",
    "https://bit.ly/abc",
    "https://wa.link/abc",
    "https://rebrand.ly/abc",
    "https://is.gd/abc",
    "https://t.ly/abc",
    "https://shorturl.at/abc",
    "https://ow.ly/abc",
    "https://encurtador.com.br/abc",
    "https://linktr.ee/clinica",
    "https://lnk.bio/clinica",
    "https://beacons.ai/clinica",
    "https://bio.link/clinica",
    "https://www.bit.ly/abc",
    "https://sub.tinyurl.com/abc",
  ])("%s é encurtador", (url) => {
    expect(pareceCheckoutOuEncurtado(url)).toBe("encurtador")
  })

  it.each([
    "https://pay.hotmart.com/ABC",
    "https://payfast.greenn.com.br/123",
    "https://pay.cursoproprio.com.br/checkout/abc",
    "https://checkout.lojaalfa.com.br/p/abc",
    "https://pagar.marca.com.br/x",
    "https://pagamento.marca.com.br/x",
    "https://payment.marca.com.br/x",
    "https://comprar.marca.com.br/",
    "https://compra.marca.com.br/",
    "https://secure.marca.com.br/x",
    "https://sales.marca.com.br/x",
    "https://marca.com.br/checkout",
    "https://marca.com.br/checkout/abc?x=1",
    "https://marca.com.br/pay/abc",
    "https://marca.com.br/pagamento",
    "https://marca.com.br/comprar",
    "https://marca.com.br/cart",
    "https://marca.com.br/carrinho",
    "https://marca.com.br/checkout-seguro/abc",
    "https://marca.com.br/oferta?pref_id=123-abc",
    "https://marca.com.br/oferta?preference_id=123-abc",
    "https://marca.com.br/oferta?CHECKOUT_ID=abc",
    "https://marca.com.br/oferta?session_id=cs_live_abc",
    "https://marca.com.br/oferta?token=EC-1AB23",
    "https://www.paypal.com/checkoutnow?token=EC-1",
    "https://pagseguro.uol.com.br/checkout/v2/payment.html?code=ABC",
    "https://www.mercadopago.com.br/checkout/v1/redirect?pref_id=1",
    "https://checkout.stripe.com/c/pay/cs_live_abc",
    "https://pay.marca.com.br",
  ])("%s é checkout", (url) => {
    expect(pareceCheckoutOuEncurtado(url)).toBe("checkout")
  })

  it.each([
    "https://curso.com.br",
    "https://curso.com.br/",
    "https://lp.marca.com.br/oferta",
    "https://marca.com.br/aula-gratis",
    "https://marca.com.br/pagina-de-vendas",
    "https://marca.com.br/inscricao?utm_source=fb&fbclid=abc",
    "https://marca.com.br/payroll-curso",
    "https://marca.com.br/blog/como-pagar-menos",
    "https://joao.lowify.com.br/oferta",
    "https://form.typeform.com/to/AAA",
    "https://cursohof.com.br/",
    "https://marca.com.br/oferta?token=abc",
    "https://marca.com.br/oferta?session_id=abc",
  ])("%s é uma página comum", (url) => {
    expect(pareceCheckoutOuEncurtado(url)).toBeNull()
  })

  it("aceita só o host, e então só vale o que o host mostra; texto que não é endereço dá nulo", () => {
    expect(pareceCheckoutOuEncurtado("pay.marca.com.br")).toBe("checkout")
    expect(pareceCheckoutOuEncurtado("abre.ai")).toBe("encurtador")
    expect(pareceCheckoutOuEncurtado("marca.com.br")).toBeNull()
    expect(pareceCheckoutOuEncurtado("")).toBeNull()
    expect(pareceCheckoutOuEncurtado("ftp://pay.marca.com.br/")).toBeNull()
    expect(pareceCheckoutOuEncurtado("isso não é um endereço")).toBeNull()
  })

  it("o rótulo vale só à esquerda do domínio registrável: um domínio que se chama checkout não é por isso um checkout", () => {
    expect(pareceCheckoutOuEncurtado("https://checkout.com.br/")).toBeNull()
    expect(pareceCheckoutOuEncurtado("https://www.marca.com.br/")).toBeNull()
    // o rótulo em qualquer posição do subdomínio vale
    expect(pareceCheckoutOuEncurtado("https://x.pay.marca.com.br/")).toBe("checkout")
  })
})

describe("marca própria e domínio registrável", () => {
  it("o domínio registrável tira o subdomínio e o www, e o construtor de páginas fica com o próprio host", () => {
    expect(dominioRegistravel("lp.cursohof.com.br")).toBe("cursohof.com.br")
    expect(dominioRegistravel("www.CursoHOF.com.br")).toBe("cursohof.com.br")
    expect(dominioRegistravel("joao.lowify.com.br")).toBe("joao.lowify.com.br")
  })

  it("só tem marca própria o domínio de um negócio: plataforma, formulário e marketplace não", () => {
    for (const host of ["cursohof.com.br", "lp.cursohof.com.br", "joao.lowify.com.br", "meunegocio.vercel.app", "marca.com"]) expect(temMarcaPropria(host), host).toBe(true)
    for (const host of ["form.typeform.com", "forms.gle", "tally.so", "form.jotform.com", "linktr.ee", "hotmart.com", "www.magazineluiza.com.br", "udemy.com", "a.com.br", "203.0.113.9"]) expect(temMarcaPropria(host), host).toBe(false)
  })

  it("reconhece o encurtador pelo host", () => {
    expect(ehEncurtador("abre.ai")).toBe(true)
    expect(ehEncurtador("WWW.Bit.ly")).toBe(true)
    expect(ehEncurtador("cursohof.com.br")).toBe(false)
  })
})
