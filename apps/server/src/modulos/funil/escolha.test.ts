import { describe, expect, it } from "vitest"
import { dominioDoPedidoDeAnuncios, escolherConcorrentes, type PaginaParaEscolha } from "./escolha"

let n = 0
const pagina = (posicao: number, dominio: string, tipo: PaginaParaEscolha["tipo"]): PaginaParaEscolha => ({ id: `p${posicao}-${++n}`, posicao, dominio, tipo })

/** Uma busca real para "curso de hof online", como o Google a mostra e como o Jev a classifica (outubro de 2026). */
const BUSCA_DE_HOF: PaginaParaEscolha[] = [
  pagina(1, "blog.hofnews.com.br", "conteudo"),
  pagina(2, "facialacademy.com.br", "venda_direta"),
  pagina(3, "instagram.com", "rede_social"),
  pagina(4, "hotmart.com", "marketplace"),
  pagina(5, "hofpro.com.br", "captura"),
  pagina(6, "www.udemy.com", "marketplace"),
  pagina(7, "facialacademy.com.br", "venda_direta"),
  pagina(8, "joao.lowify.com.br", "venda_direta"),
  pagina(9, "prefeitura.sp.gov.br", "fora_do_assunto"),
  pagina(10, "pay.hotmart.com", "venda_direta"),
  pagina(11, "cursos.hofpro.com.br", "venda_direta"),
  pagina(12, "escolahof.com.br", "institucional"),
]

describe("escolherConcorrentes", () => {
  it("quem vende ou capta contato vem antes, e dentro da faixa vale a posição no Google", () => {
    const escolhidos = escolherConcorrentes(BUSCA_DE_HOF, 3)
    expect(escolhidos.map((c) => c.dominio)).toEqual(["facialacademy.com.br", "hofpro.com.br", "joao.lowify.com.br"])
    expect(escolhidos.map((c) => c.posicao)).toEqual([2, 5, 8])
  })

  it("rede social, marketplace e fora do assunto nunca entram, mesmo quando faltam concorrentes", () => {
    const escolhidos = escolherConcorrentes(BUSCA_DE_HOF, 8)
    const dominios = escolhidos.map((c) => c.dominio)
    for (const proibido of ["instagram.com", "hotmart.com", "udemy.com", "prefeitura.sp.gov.br"]) expect(dominios).not.toContain(proibido)
    // sobram os que não vendem direto (blog e institucional), em ordem de posição, depois dos que vendem
    expect(dominios).toEqual(["facialacademy.com.br", "hofpro.com.br", "joao.lowify.com.br", "blog.hofnews.com.br", "escolahof.com.br"])
  })

  it("um concorrente por negócio: o mesmo domínio e os subdomínios dele contam uma vez, com a melhor página", () => {
    const escolhidos = escolherConcorrentes(BUSCA_DE_HOF, 8)
    expect(escolhidos.filter((c) => c.dominio.endsWith("facialacademy.com.br"))).toHaveLength(1)
    // `cursos.hofpro.com.br` é o mesmo negócio de `hofpro.com.br`, que já entrou (posição 5)
    expect(escolhidos.filter((c) => c.dominio.includes("hofpro"))).toEqual([{ paginaId: expect.any(String), dominio: "hofpro.com.br", posicao: 5 }])
  })

  it("a página do concorrente é a melhor dele: uma página de venda mais abaixo vence um blog do mesmo domínio que apareceu antes", () => {
    const paginas = [pagina(1, "marca.com.br", "conteudo"), pagina(4, "marca.com.br", "venda_direta"), pagina(2, "outra.com.br", "venda_direta")]
    const escolhidos = escolherConcorrentes(paginas, 5)
    expect(escolhidos).toEqual([
      { paginaId: paginas[2]!.id, dominio: "outra.com.br", posicao: 2 },
      { paginaId: paginas[1]!.id, dominio: "marca.com.br", posicao: 4 },
    ])
  })

  it("domínio de plataforma (checkout, construtor de páginas) e de governo não vira concorrente: não tem marca", () => {
    const paginas = [
      pagina(1, "pay.hotmart.com", "venda_direta"),
      pagina(2, "kiwify.com.br", "venda_direta"),
      pagina(3, "paginas.lowify.com.br", "captura"),
      pagina(4, "prefeitura.sp.gov.br", "venda_direta"),
      pagina(5, "mercadolivre.com.br", "venda_direta"),
      pagina(6, "clinicasol.com.br", "venda_direta"),
    ]
    expect(escolherConcorrentes(paginas, 5).map((c) => c.dominio)).toEqual(["clinicasol.com.br"])
  })

  it("sem a chave do Jev as páginas vêm sem tipo: valem pela posição, e a rede social (que a Pesquisa já marca pelo domínio) continua de fora", () => {
    const paginas = [pagina(1, "www.instagram.com", null), pagina(2, "www.loja-a.com.br", null), pagina(3, "loja-b.com.br", null), pagina(4, "youtube.com", null)]
    expect(escolherConcorrentes(paginas, 5).map((c) => c.dominio)).toEqual(["loja-a.com.br", "loja-b.com.br"])
  })

  it("respeita o número pedido, e pedir zero (ou negativo) não escolhe nada", () => {
    expect(escolherConcorrentes(BUSCA_DE_HOF, 1)).toHaveLength(1)
    expect(escolherConcorrentes(BUSCA_DE_HOF, 0)).toEqual([])
    expect(escolherConcorrentes(BUSCA_DE_HOF, -2)).toEqual([])
  })

  it("escolher é \"até N\": com 20 pedidos e 25 negócios na busca, escolhe 20; com menos negócios que N, segue com os que existem", () => {
    const negocios = Array.from({ length: 25 }, (_, i) => pagina(i + 1, `negocio${String.fromCharCode(97 + (i % 26))}${i}.com.br`, "venda_direta"))
    const vinte = escolherConcorrentes(negocios, 20)
    expect(vinte).toHaveLength(20)
    expect(new Set(vinte.map((c) => c.dominio)).size).toBe(20)
    expect(vinte.map((c) => c.posicao)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1))
    // só 3 negócios distintos (o resto é repetido, rede social ou marketplace): o funil mapeia os 3
    const poucos = [pagina(1, "loja-a.com.br", "venda_direta"), pagina(2, "loja-a.com.br", "venda_direta"), pagina(3, "loja-b.com.br", "captura"), pagina(4, "instagram.com", "rede_social"), pagina(5, "loja-c.com.br", "conteudo"), pagina(6, "hotmart.com", "marketplace")]
    expect(escolherConcorrentes(poucos, 20).map((c) => c.dominio)).toEqual(["loja-a.com.br", "loja-b.com.br", "loja-c.com.br"])
  })

  it("busca sem nenhum candidato devolve lista vazia, e não depende da ordem em que as páginas chegam", () => {
    expect(escolherConcorrentes([pagina(1, "instagram.com", "rede_social"), pagina(2, "hotmart.com", "marketplace")], 5)).toEqual([])
    expect(escolherConcorrentes([], 5)).toEqual([])
    const embaralhada = [...BUSCA_DE_HOF].reverse()
    expect(escolherConcorrentes(embaralhada, 3).map((c) => c.dominio)).toEqual(escolherConcorrentes(BUSCA_DE_HOF, 3).map((c) => c.dominio))
  })

  it("página de checkout nunca é concorrente, ainda que o Jev a chame de venda e o domínio tenha marca (a lista de checkouts da Pesquisa)", () => {
    const checkouts = [
      "payfast.greenn.com.br",
      "pay.kiwify.app",
      "checkout.ticto.app",
      "seguro.yampi.com.br",
      "checkout.stripe.com",
      "link.mercadopago.com.br",
      // os que já não tinham marca
      "pay.hub.la",
      "pay.hotmart.com",
      "pay.kiwify.com.br",
      "sun.eduzz.com",
      "pay.cakto.com.br",
      "mpago.la",
    ]
    const paginas = [...checkouts.map((d, i) => pagina(i + 1, d, "venda_direta")), pagina(20, "clinicasol.com.br", "venda_direta")]
    expect(escolherConcorrentes(paginas, 20).map((c) => c.dominio)).toEqual(["clinicasol.com.br"])
  })

  it("o mesmo negócio com a página de checkout e a de venda: escolhe a de venda", () => {
    const paginas = [pagina(1, "checkout.stripe.com", "captura"), pagina(2, "stripe.com", "venda_direta"), pagina(3, "loja-boa.com.br", "venda_direta")]
    expect(escolherConcorrentes(paginas, 5).map((c) => c.dominio)).toEqual(["loja-boa.com.br"])
  })
})

describe("domínio do pedido de anúncios", () => {
  it("é o registrável, não o subdomínio da página: o anúncio do negócio leva a qualquer página dele", () => {
    // a página escolhida é a `lp.`, mas a Pesquisa de anúncios por site casa o domínio e os subdomínios dele
    const [escolhido] = escolherConcorrentes([pagina(1, "lp.cursohof.com.br", "venda_direta"), pagina(2, "cursohof.com.br", "conteudo")], 5)
    expect(escolhido!.dominio).toBe("lp.cursohof.com.br")
    expect(dominioDoPedidoDeAnuncios(escolhido!.dominio)).toBe("cursohof.com.br")
    expect(dominioDoPedidoDeAnuncios("www.Loja.com.br")).toBe("loja.com.br")
    expect(dominioDoPedidoDeAnuncios("curso.marca.com.br")).toBe("marca.com.br")
    expect(dominioDoPedidoDeAnuncios("silva.adv.br")).toBe("silva.adv.br")
  })

  it("sem domínio registrável (construtor de páginas, em que o negócio é o subdomínio), vale o próprio host", () => {
    expect(dominioDoPedidoDeAnuncios("joao.lowify.com.br")).toBe("joao.lowify.com.br")
    expect(dominioDoPedidoDeAnuncios("minhaloja.wixsite.com")).toBe("minhaloja.wixsite.com")
    // e o que não tem marca nenhuma também
    expect(dominioDoPedidoDeAnuncios("ab.com.br")).toBe("ab.com.br")
  })
})

describe("escolherConcorrentes recusa o que parece checkout ou link encurtado, sem mudar o que aceitava", () => {
  const com = (posicao: number, url: string, tipo: PaginaParaEscolha["tipo"] = "venda_direta"): PaginaParaEscolha => ({ id: `u${posicao}-${++n}`, posicao, dominio: new URL(url).hostname.replace(/^www\./, ""), url, tipo })

  it("um subdomínio de pagamento, um caminho de checkout e um link encurtado nunca são o concorrente", () => {
    const escolhidos = escolherConcorrentes(
      [
        com(1, "https://pay.cursoproprio.com.br/checkout/abc"),
        com(2, "https://checkout.lojaalfa.com.br/p/abc"),
        com(3, "https://abre.ai/clinicazap"),
        com(4, "https://hotm.art/xyz"),
        com(5, "https://marca.com.br/checkout/abc"),
        com(6, "https://escolabeta.com.br/oferta"),
      ],
      8,
    )
    expect(escolhidos.map((c) => c.dominio)).toEqual(["escolabeta.com.br"])
  })

  it("a recusa é por página: o domínio que tem uma página de checkout e uma de venda fica com a de venda", () => {
    const escolhidos = escolherConcorrentes([com(1, "https://marca.com.br/checkout/abc"), com(2, "https://marca.com.br/oferta")], 3)
    expect(escolhidos).toHaveLength(1)
    expect(escolhidos[0]).toMatchObject({ dominio: "marca.com.br", posicao: 2 })
  })

  it("o que se aceitava continua aceito: página de venda normal, com ou sem o endereço, e subdomínio de campanha", () => {
    const comUrl = escolherConcorrentes([com(1, "https://lp.marca.com.br/oferta"), com(2, "https://curso.com.br/"), com(3, "https://outra.com.br/aula-gratis")], 5)
    expect(comUrl.map((c) => c.dominio)).toEqual(["lp.marca.com.br", "curso.com.br", "outra.com.br"])
    const semUrl = escolherConcorrentes([pagina(1, "lp.marca.com.br", "venda_direta"), pagina(2, "curso.com.br", "venda_direta")], 5)
    expect(semUrl.map((c) => c.dominio)).toEqual(["lp.marca.com.br", "curso.com.br"])
    // só pelo domínio (sem o endereço), o subdomínio de pagamento também é recusado
    expect(escolherConcorrentes([pagina(1, "pay.cursoproprio.com.br", "venda_direta"), pagina(2, "abre.ai", "captura")], 5)).toEqual([])
  })
})
