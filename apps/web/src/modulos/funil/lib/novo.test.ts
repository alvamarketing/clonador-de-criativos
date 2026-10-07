import { afterEach, describe, expect, it } from "vitest"
import { definirIdioma, limparMensagens } from "@/lib/i18n"
import {
  MAX_LETRAS,
  MAX_PALAVRAS,
  MAX_TERMOS,
  caminhoDoNovoFunil,
  consultaDaEstimativa,
  corpoDoFunil,
  erroDaPalavra,
  limparPalavra,
  parametrosDaEstimativa,
  parametrosDoFunil,
  rascunhoInicial,
  termoDaConsulta,
  termosDoPedido,
  type RascunhoDoFunil,
} from "./novo"

afterEach(() => limparMensagens())

/** Um rascunho do modo Anúncios (o padrão da tela). */
const rascunho = (extra: Partial<RascunhoDoFunil> = {}): RascunhoDoFunil => ({
  ...rascunhoInicial(),
  palavra: "curso de hof online",
  ...extra,
})

/** Um rascunho do modo Google, o funil de antes. */
const doGoogle = (extra: Partial<RascunhoDoFunil> = {}): RascunhoDoFunil =>
  rascunho({ modo: "google", ...extra })

describe("a palavra de busca no modo Google", () => {
  it("espaço repetido vira um só e as pontas saem", () => {
    expect(limparPalavra("  curso   de hof \t online  ")).toBe(
      "curso de hof online"
    )
  })

  it("com menos de 2 letras, ou em branco, é curta", () => {
    expect(erroDaPalavra("")).toBe("curta")
    expect(erroDaPalavra("   ")).toBe("curta")
    expect(erroDaPalavra("a")).toBe("curta")
    expect(erroDaPalavra(" a ")).toBe("curta")
    expect(erroDaPalavra("hof")).toBeNull()
    expect(erroDaPalavra("ab")).toBeNull()
    expect(limparPalavra("a")).toBeNull()
  })

  it("aceita 32 palavras e recusa 33", () => {
    const palavras = (n: number) =>
      Array.from({ length: n }, (_, i) => `p${i}`).join(" ")
    expect(MAX_PALAVRAS).toBe(32)
    expect(erroDaPalavra(palavras(32))).toBeNull()
    expect(erroDaPalavra(palavras(33))).toBe("palavras")
    expect(limparPalavra(palavras(33))).toBeNull()
  })

  it("recusa texto de mais de 200 letras, mesmo com poucas palavras", () => {
    expect(erroDaPalavra("a".repeat(MAX_LETRAS))).toBeNull()
    expect(erroDaPalavra("a".repeat(MAX_LETRAS + 1))).toBe("longa")
  })

  it("sem dizer o modo, vale o Google, e uma vírgula não separa nada", () => {
    expect(limparPalavra("hof, botox", "google")).toBe("hof, botox")
    expect(erroDaPalavra("a, b, c, d, e", "google")).toBeNull()
  })
})

describe("as palavras do modo Anúncios (1 a 3, separadas por vírgula)", () => {
  it("separam por vírgula e por ponto e vírgula, e arrumam os espaços", () => {
    expect(
      termosDoPedido("  harmonização   facial ,curso de harmonização;hof ")
    ).toEqual(["harmonização facial", "curso de harmonização", "hof"])
  })

  it("uma palavra basta, e até 3 passam", () => {
    expect(MAX_TERMOS).toBe(3)
    expect(erroDaPalavra("hof", "anuncios")).toBeNull()
    expect(erroDaPalavra("hof, botox", "anuncios")).toBeNull()
    expect(erroDaPalavra("hof, botox, lipo de papada", "anuncios")).toBeNull()
  })

  it("a quarta palavra é erro: a tela diz o limite em vez de cortar sem avisar", () => {
    expect(erroDaPalavra("a1, b2, c3, d4", "anuncios")).toBe("termos")
    expect(limparPalavra("a1, b2, c3, d4", "anuncios")).toBeNull()
  })

  it("campo em branco, só vírgulas ou só palavras de uma letra são curtos", () => {
    expect(erroDaPalavra("", "anuncios")).toBe("curta")
    expect(erroDaPalavra("  ,  ; ", "anuncios")).toBe("curta")
    expect(erroDaPalavra("a, b", "anuncios")).toBe("curta")
  })

  it("palavra de uma letra no meio das outras é descartada, sem erro", () => {
    expect(limparPalavra("hof, x, botox", "anuncios")).toBe("hof, botox")
  })

  it("passa de 200 letras no total é longo", () => {
    const longa = "a".repeat(99)
    expect(erroDaPalavra(`${longa}, ${longa}, ${longa}`, "anuncios")).toBe(
      "longa"
    )
    // 99 + ", " + 99 = 200 letras: cabe.
    expect(erroDaPalavra(`${longa}, ${longa}`, "anuncios")).toBeNull()
  })

  it("vai ao servidor limpa, separada por vírgula e espaço", () => {
    expect(limparPalavra("  hof ,botox;  lipo   de papada", "anuncios")).toBe(
      "hof, botox, lipo de papada"
    )
  })
})

describe("o rascunho inicial", () => {
  it("vem pelos anúncios, com as escolhas padrão e o país do idioma da tela", () => {
    definirIdioma("pt")
    expect(rascunhoInicial()).toEqual({
      palavra: "",
      pais: "br",
      modo: "anuncios",
      concorrentes: 5,
      anuncios: true,
      anunciosPorConcorrente: 10,
      anunciosNaBusca: 100,
      cruzarComGoogle: true,
      lerPaginas: true,
      sintese: true,
    })
    definirIdioma("en")
    expect(rascunhoInicial().pais).toBe("us")
    definirIdioma("es")
    expect(rascunhoInicial().pais).toBe("es")
  })
})

describe("o pedido que vai ao servidor no modo Anúncios", () => {
  it("sempre leva o modo, a palavra limpa, a busca de anúncios e o cruzamento", () => {
    expect(
      corpoDoFunil(rascunho({ palavra: "  curso de   hof ,online " }))
    ).toEqual({
      termo: "curso de hof, online",
      pais: "br",
      modo: "anuncios",
      concorrentes: 5,
      anuncios: true,
      anunciosPorConcorrente: 10,
      anunciosNaBusca: 100,
      cruzarComGoogle: true,
      lerPaginas: true,
      sintese: true,
    })
  })

  it("leva as escolhas feitas: 200 anúncios, 8 concorrentes, sem cruzar nem comparar", () => {
    expect(
      corpoDoFunil(
        rascunho({
          anunciosNaBusca: 200,
          concorrentes: 8,
          cruzarComGoogle: false,
          sintese: false,
          lerPaginas: false,
        })
      )
    ).toMatchObject({
      modo: "anuncios",
      anunciosNaBusca: 200,
      concorrentes: 8,
      cruzarComGoogle: false,
      sintese: false,
      lerPaginas: false,
    })
  })

  it("o que sobrou de uma escolha do modo Google não muda o pedido: anúncios por concorrente volta ao padrão", () => {
    expect(
      corpoDoFunil(rascunho({ anuncios: false, anunciosPorConcorrente: 30 }))
    ).toMatchObject({ anuncios: true, anunciosPorConcorrente: 10 })
  })

  it("número fora das listas volta ao padrão", () => {
    expect(
      corpoDoFunil(rascunho({ anunciosNaBusca: 75, concorrentes: 4 }))
    ).toMatchObject({ anunciosNaBusca: 100, concorrentes: 5 })
  })

  it("as palavras: 3 passam, 4 não geram pedido", () => {
    expect(corpoDoFunil(rascunho({ palavra: "a1, b2, c3" }))).toMatchObject({
      termo: "a1, b2, c3",
    })
    expect(corpoDoFunil(rascunho({ palavra: "a1, b2, c3, d4" }))).toBeNull()
  })

  it("sem palavra que valha, não há pedido", () => {
    expect(corpoDoFunil(rascunho({ palavra: "x" }))).toBeNull()
    expect(corpoDoFunil(rascunho({ palavra: "" }))).toBeNull()
  })
})

describe("o pedido que vai ao servidor no modo Google", () => {
  it("leva o modo Google, a palavra limpa e todas as escolhas de antes, sem as do modo Anúncios", () => {
    const corpo = corpoDoFunil(
      doGoogle({ palavra: "  curso de   hof online " })
    )
    expect(corpo).toEqual({
      termo: "curso de hof online",
      pais: "br",
      modo: "google",
      concorrentes: 5,
      anuncios: true,
      anunciosPorConcorrente: 10,
      lerPaginas: true,
      sintese: true,
    })
    expect(corpo).not.toHaveProperty("anunciosNaBusca")
    expect(corpo).not.toHaveProperty("cruzarComGoogle")
  })

  it("sem palavra que valha, não há pedido", () => {
    expect(corpoDoFunil(doGoogle({ palavra: "x" }))).toBeNull()
  })

  it("número fora das listas volta ao padrão: a tela nunca manda o que o servidor recusaria", () => {
    expect(
      corpoDoFunil(doGoogle({ concorrentes: 4, anunciosPorConcorrente: 7 }))
    ).toMatchObject({ concorrentes: 5, anunciosPorConcorrente: 10 })
  })

  it("20 concorrentes passa até o servidor, no pedido e na estimativa", () => {
    expect(corpoDoFunil(doGoogle({ concorrentes: 20 }))).toMatchObject({
      concorrentes: 20,
    })
    expect(
      consultaDaEstimativa(
        parametrosDaEstimativa(doGoogle({ concorrentes: 20 }))
      )
    ).toContain("concorrentes=20&")
  })

  it("etapa desligada vai desligada", () => {
    expect(
      corpoDoFunil(
        doGoogle({ anuncios: false, lerPaginas: false, sintese: false })
      )
    ).toMatchObject({ anuncios: false, lerPaginas: false, sintese: false })
  })
})

describe("a consulta da estimativa", () => {
  it("leva só as escolhas que mudam o custo: a palavra e o país não entram", () => {
    expect(
      parametrosDaEstimativa(rascunho({ palavra: "curso de hof", pais: "pt" }))
    ).toEqual({
      concorrentes: 5,
      modo: "anuncios",
      anuncios: true,
      anunciosPorConcorrente: 10,
      anunciosNaBusca: 100,
      cruzarComGoogle: true,
      lerPaginas: true,
      sintese: true,
    })
  })

  it("é a mesma com a palavra escrita, em branco ou torta", () => {
    expect(parametrosDaEstimativa(rascunho({ palavra: "" }))).toEqual(
      parametrosDaEstimativa(rascunho({ palavra: "outra coisa" }))
    )
  })

  it("no modo Anúncios, o que só importa ao modo Google não muda a conta", () => {
    expect(parametrosDaEstimativa(rascunho({ anuncios: false }))).toEqual(
      parametrosDaEstimativa(rascunho({ anunciosPorConcorrente: 30 }))
    )
  })

  it("no modo Google, o que só importa ao modo Anúncios não muda a conta", () => {
    expect(parametrosDaEstimativa(doGoogle({ anunciosNaBusca: 200 }))).toEqual(
      parametrosDaEstimativa(doGoogle({ cruzarComGoogle: false }))
    )
  })

  it("monta a URL do modo Anúncios na ordem que o servidor lê", () => {
    expect(
      consultaDaEstimativa(
        parametrosDaEstimativa(
          rascunho({ concorrentes: 8, anunciosNaBusca: 200, sintese: false })
        )
      )
    ).toBe(
      "concorrentes=8&anuncios=true&anunciosPorConcorrente=10&lerPaginas=true&sintese=false&modo=anuncios&anunciosNaBusca=200&cruzarComGoogle=true"
    )
  })

  it("monta a URL do modo Google com o modo e sem as escolhas do modo Anúncios", () => {
    expect(
      consultaDaEstimativa(
        parametrosDaEstimativa(
          doGoogle({
            concorrentes: 8,
            anunciosPorConcorrente: 30,
            sintese: false,
          })
        )
      )
    ).toBe(
      "concorrentes=8&anuncios=true&anunciosPorConcorrente=30&lerPaginas=true&sintese=false&modo=google"
    )
  })

  it("etapa desligada vai desligada, e número fora das listas volta ao padrão", () => {
    expect(
      consultaDaEstimativa(
        parametrosDaEstimativa(
          doGoogle({
            anuncios: false,
            lerPaginas: false,
            concorrentes: 4,
            anunciosPorConcorrente: 7,
          })
        )
      )
    ).toBe(
      "concorrentes=5&anuncios=false&anunciosPorConcorrente=10&lerPaginas=false&sintese=true&modo=google"
    )
  })

  it("cruzar com o Google desligado vai desligado", () => {
    expect(
      consultaDaEstimativa(
        parametrosDaEstimativa(rascunho({ cruzarComGoogle: false }))
      )
    ).toContain("&cruzarComGoogle=false")
  })
})

describe("as opções de um funil que já existe", () => {
  it("funil antigo, sem modo nem campos novos, é lido como Google", () => {
    expect(
      parametrosDoFunil({
        concorrentes: 8,
        anuncios: false,
        anunciosPorConcorrente: 15,
        lerPaginas: false,
        sintese: true,
      })
    ).toEqual({
      concorrentes: 8,
      modo: "google",
      anuncios: false,
      anunciosPorConcorrente: 15,
      lerPaginas: false,
      sintese: true,
    })
  })

  it("funil do modo Anúncios leva a busca de anúncios e o cruzamento que ele guardou", () => {
    expect(
      parametrosDoFunil({
        modo: "anuncios",
        concorrentes: 3,
        anunciosNaBusca: 50,
        cruzarComGoogle: false,
        lerPaginas: true,
        sintese: false,
      })
    ).toMatchObject({
      modo: "anuncios",
      concorrentes: 3,
      anunciosNaBusca: 50,
      cruzarComGoogle: false,
      sintese: false,
    })
  })

  it("opções vazias valem o padrão, no modo Google", () => {
    expect(parametrosDoFunil({})).toMatchObject({
      modo: "google",
      concorrentes: 5,
    })
  })
})

describe("o formulário aberto de um funil que falhou sem anúncios", () => {
  it("o endereço leva a palavra, escapada, para o botão Novo funil", () => {
    expect(caminhoDoNovoFunil("harmonização facial, hof")).toBe(
      "/funil/novo?termo=harmoniza%C3%A7%C3%A3o+facial%2C+hof"
    )
  })

  it("sem palavra, o endereço é o do formulário em branco", () => {
    expect(caminhoDoNovoFunil("")).toBe("/funil/novo")
    expect(caminhoDoNovoFunil("   ")).toBe("/funil/novo")
  })

  it("a palavra que volta do endereço chega ao campo igual ao que foi", () => {
    const termo = "harmonização facial, curso de harmonização, hof"
    const consulta = new URLSearchParams(
      caminhoDoNovoFunil(termo).split("?")[1]
    )
    expect(termoDaConsulta(consulta.get("termo"))).toBe(termo)
  })

  it("do endereço, espaço de sobra sai, e nada passa de 200 letras", () => {
    expect(termoDaConsulta("  hof   botox ")).toBe("hof botox")
    expect(termoDaConsulta("a".repeat(500))).toHaveLength(MAX_LETRAS)
    expect(termoDaConsulta(null)).toBe("")
    expect(termoDaConsulta(undefined)).toBe("")
  })

  it("o rascunho já vem com a palavra, no modo Anúncios e com as escolhas padrão", () => {
    const r = rascunhoInicial("hof, botox")
    expect(r.palavra).toBe("hof, botox")
    expect(r.modo).toBe("anuncios")
    expect(rascunhoInicial().palavra).toBe("")
  })
})

describe("as opções de um funil criado pela API com número fora da lista", () => {
  it("concorrentes fora de 3, 5, 8 e 20 vira 5 na estimativa (só afeta funil criado fora da tela)", () => {
    expect(parametrosDoFunil({ concorrentes: 4 }).concorrentes).toBe(5)
    expect(parametrosDoFunil({ concorrentes: 12 }).concorrentes).toBe(5)
    expect(parametrosDoFunil({ concorrentes: 8 }).concorrentes).toBe(8)
  })
})
