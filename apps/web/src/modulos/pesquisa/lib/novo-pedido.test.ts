import { describe, expect, it } from "vitest"
import {
  alvoPadrao,
  alvosDaFonte,
  combinacaoDaUrl,
  combinacaoExiste,
  destinoDeAnuncios,
  destinoDeRedes,
  destinoDoGoogle,
  enderecoDoNovoPedido,
  escreverCombinacaoNaUrl,
  FONTES,
  trocarAlvo,
  trocarFonte,
  urlNoFormatoAntigo,
  type Combinacao,
} from "./novo-pedido"

const url = (texto: string) => new URLSearchParams(texto)

describe("quais combinações existem", () => {
  it("Anúncios tem palavra e site, e perfil em breve", () => {
    expect(alvosDaFonte("anuncios")).toEqual([
      { alvo: "palavra", disponivel: true },
      { alvo: "site", disponivel: true },
      { alvo: "perfil", disponivel: false },
    ])
  })

  it("Google tem palavra e site em breve, e nunca mostra perfil", () => {
    expect(alvosDaFonte("google")).toEqual([
      { alvo: "palavra", disponivel: true },
      { alvo: "site", disponivel: false },
    ])
  })

  it("Redes sociais tem perfil e palavra em breve, e nunca mostra site", () => {
    expect(alvosDaFonte("redes")).toEqual([
      { alvo: "palavra", disponivel: false },
      { alvo: "perfil", disponivel: true },
    ])
  })

  it("só as quatro combinações prontas dão para pedir", () => {
    const prontas = FONTES.flatMap((fonte) =>
      alvosDaFonte(fonte)
        .filter((o) => combinacaoExiste(fonte, o.alvo))
        .map((o) => `${fonte}:${o.alvo}`)
    )
    expect(prontas).toEqual([
      "anuncios:palavra",
      "anuncios:site",
      "google:palavra",
      "redes:perfil",
    ])
    expect(combinacaoExiste("google", "perfil")).toBe(false)
    expect(combinacaoExiste("redes", "site")).toBe(false)
    expect(combinacaoExiste("anuncios", "perfil")).toBe(false)
  })

  it("cada fonte já vem com o primeiro alvo que existe", () => {
    expect(alvoPadrao("anuncios")).toBe("palavra")
    expect(alvoPadrao("google")).toBe("palavra")
    expect(alvoPadrao("redes")).toBe("perfil")
  })
})

describe("a escolha na URL (?fonte= e ?por=)", () => {
  it("lê fonte e alvo", () => {
    expect(combinacaoDaUrl(url("fonte=google&por=palavra"))).toEqual({
      fonte: "google",
      por: "palavra",
    })
    expect(combinacaoDaUrl(url("fonte=anuncios&por=site"))).toEqual({
      fonte: "anuncios",
      por: "site",
    })
    expect(combinacaoDaUrl(url("fonte=redes&por=perfil"))).toEqual({
      fonte: "redes",
      por: "perfil",
    })
  })

  it("sem nada na URL, abre Anúncios por palavra", () => {
    expect(combinacaoDaUrl(url(""))).toEqual({
      fonte: "anuncios",
      por: "palavra",
    })
  })

  it("só a fonte: o alvo é o primeiro que existe nela", () => {
    expect(combinacaoDaUrl(url("fonte=anuncios"))).toEqual({
      fonte: "anuncios",
      por: "palavra",
    })
    expect(combinacaoDaUrl(url("fonte=redes"))).toEqual({
      fonte: "redes",
      por: "perfil",
    })
  })

  it("alvo em breve ou sem sentido para a fonte cai no padrão da fonte", () => {
    expect(combinacaoDaUrl(url("fonte=google&por=site"))).toEqual({
      fonte: "google",
      por: "palavra",
    })
    expect(combinacaoDaUrl(url("fonte=google&por=perfil"))).toEqual({
      fonte: "google",
      por: "palavra",
    })
    expect(combinacaoDaUrl(url("fonte=redes&por=palavra"))).toEqual({
      fonte: "redes",
      por: "perfil",
    })
    expect(combinacaoDaUrl(url("fonte=anuncios&por=perfil"))).toEqual({
      fonte: "anuncios",
      por: "palavra",
    })
  })

  it("valor desconhecido na URL não quebra: volta ao padrão", () => {
    expect(combinacaoDaUrl(url("fonte=orkut&por=banana"))).toEqual({
      fonte: "anuncios",
      por: "palavra",
    })
    expect(combinacaoDaUrl(url("fonte=google&por=banana"))).toEqual({
      fonte: "google",
      por: "palavra",
    })
  })

  it("só o alvo: acha a primeira fonte que tem esse alvo", () => {
    expect(combinacaoDaUrl(url("por=perfil"))).toEqual({
      fonte: "redes",
      por: "perfil",
    })
    expect(combinacaoDaUrl(url("por=site"))).toEqual({
      fonte: "anuncios",
      por: "site",
    })
    expect(combinacaoDaUrl(url("por=palavra"))).toEqual({
      fonte: "anuncios",
      por: "palavra",
    })
  })

  it("escreve fonte e alvo e guarda os outros parâmetros", () => {
    const antes = url("etiqueta=abc&fonte=anuncios&por=palavra")
    const depois = escreverCombinacaoNaUrl(antes, {
      fonte: "redes",
      por: "perfil",
    })
    expect(depois.get("fonte")).toBe("redes")
    expect(depois.get("por")).toBe("perfil")
    expect(depois.get("etiqueta")).toBe("abc")
    // Não mexe nos parâmetros que recebeu.
    expect(antes.get("fonte")).toBe("anuncios")
  })

  it("o que se escreve é o que se lê, em todas as combinações que existem", () => {
    for (const fonte of FONTES) {
      for (const { alvo, disponivel } of alvosDaFonte(fonte)) {
        if (!disponivel) continue
        const c: Combinacao = { fonte, por: alvo }
        expect(combinacaoDaUrl(escreverCombinacaoNaUrl(url(""), c))).toEqual(c)
      }
    }
  })
})

describe("o formato antigo (?tipo=) continua valendo", () => {
  it("palavra e site viram Anúncios, e perfil vira Redes sociais", () => {
    expect(combinacaoDaUrl(url("tipo=palavra"))).toEqual({
      fonte: "anuncios",
      por: "palavra",
    })
    expect(combinacaoDaUrl(url("tipo=site"))).toEqual({
      fonte: "anuncios",
      por: "site",
    })
    expect(combinacaoDaUrl(url("tipo=perfil"))).toEqual({
      fonte: "redes",
      por: "perfil",
    })
  })

  it("tipo desconhecido não vale", () => {
    expect(combinacaoDaUrl(url("tipo=banana"))).toEqual({
      fonte: "anuncios",
      por: "palavra",
    })
  })

  it("a fonte nova vale mais que o tipo antigo", () => {
    expect(combinacaoDaUrl(url("fonte=google&tipo=site"))).toEqual({
      fonte: "google",
      por: "palavra",
    })
    expect(combinacaoDaUrl(url("fonte=anuncios&tipo=site"))).toEqual({
      fonte: "anuncios",
      por: "site",
    })
  })

  it("a URL antiga é reconhecida e, ao escrever a combinação, o ?tipo= sai", () => {
    const antiga = url("tipo=site&etiqueta=abc")
    expect(urlNoFormatoAntigo(antiga)).toBe(true)
    expect(urlNoFormatoAntigo(url("fonte=anuncios&por=site"))).toBe(false)
    const nova = escreverCombinacaoNaUrl(antiga, combinacaoDaUrl(antiga))
    expect(nova.has("tipo")).toBe(false)
    expect(nova.get("fonte")).toBe("anuncios")
    expect(nova.get("por")).toBe("site")
    expect(nova.get("etiqueta")).toBe("abc")
    expect(urlNoFormatoAntigo(nova)).toBe(false)
  })
})

describe("trocar de fonte ou de alvo", () => {
  it("ao trocar a fonte, o alvo fica quando existe na fonte nova", () => {
    expect(
      trocarFonte({ fonte: "anuncios", por: "palavra" }, "google")
    ).toEqual({ fonte: "google", por: "palavra" })
  })

  it("ao trocar a fonte, o alvo que não existe na nova vai para o padrão dela", () => {
    expect(trocarFonte({ fonte: "anuncios", por: "site" }, "google")).toEqual({
      fonte: "google",
      por: "palavra",
    })
    expect(trocarFonte({ fonte: "anuncios", por: "palavra" }, "redes")).toEqual(
      { fonte: "redes", por: "perfil" }
    )
    expect(trocarFonte({ fonte: "redes", por: "perfil" }, "anuncios")).toEqual({
      fonte: "anuncios",
      por: "palavra",
    })
  })

  it("trocar para um alvo em breve não muda nada", () => {
    const atual: Combinacao = { fonte: "anuncios", por: "palavra" }
    expect(trocarAlvo(atual, "perfil")).toBe(atual)
    expect(trocarAlvo(atual, "site")).toEqual({
      fonte: "anuncios",
      por: "site",
    })
  })
})

describe("o botão Novo pedido de cada histórico", () => {
  it("leva à fonte da tela", () => {
    expect(enderecoDoNovoPedido("anuncios")).toBe("/?fonte=anuncios")
    expect(enderecoDoNovoPedido("google")).toBe("/?fonte=google&por=palavra")
    expect(enderecoDoNovoPedido("redes")).toBe("/?fonte=redes&por=perfil")
  })

  it("com o alvo, abre a combinação exata", () => {
    expect(enderecoDoNovoPedido("anuncios", "site")).toBe(
      "/?fonte=anuncios&por=site"
    )
    expect(enderecoDoNovoPedido("anuncios", "palavra")).toBe(
      "/?fonte=anuncios&por=palavra"
    )
    expect(combinacaoDaUrl(url("fonte=anuncios&por=site"))).toEqual({
      fonte: "anuncios",
      por: "site",
    })
  })

  it("cada endereço abre a combinação que o histórico espera", () => {
    for (const fonte of FONTES) {
      const [, busca = ""] = enderecoDoNovoPedido(fonte).split("?")
      expect(combinacaoDaUrl(url(busca)).fonte).toBe(fonte)
    }
  })
})

describe("para onde vai cada pedido criado", () => {
  it("anúncios por palavra abre o pedido, e por site abre a página do concorrente", () => {
    expect(destinoDeAnuncios("palavra", "p1")).toBe("/anuncios/p1")
    expect(destinoDeAnuncios("site", "p2")).toBe("/concorrentes/p2")
  })

  it("a busca no Google abre a página da busca", () => {
    expect(destinoDoGoogle("b1")).toBe("/concorrentes/google/b1")
  })

  it("o perfil abre o acompanhado, e sem ele abre a conta", () => {
    expect(destinoDeRedes({ acompanhadoId: "a1", perfilId: "c1" })).toBe(
      "/organico/a1"
    )
    expect(destinoDeRedes({ acompanhadoId: null, perfilId: "c1" })).toBe(
      "/perfil/c1"
    )
  })
})
