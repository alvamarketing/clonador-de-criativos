import { afterEach, describe, expect, it } from "vitest"
import { definirIdioma, limparMensagens, registrarMensagens } from "@/lib/i18n"
import enFunil from "../i18n/en"
import esFunil from "../i18n/es"
import ptFunil from "../i18n/pt"
import {
  MAX_LETRAS,
  MAX_PALAVRAS,
  MAX_TERMOS,
  caminhoDoNovoFunil,
  consultaDaEstimativa,
  corpoDoFunil,
  erroDaPalavra,
  limparPalavra,
  modoDaConsulta,
  parametrosDaEstimativa,
  parametrosDoFunil,
  rascunhoInicial,
  termoDaConsulta,
  termosDoPedido,
  trocarDeModo,
  type RascunhoDoFunil,
} from "./novo"

afterEach(() => limparMensagens())

/** Um rascunho do modo Anúncios por palavra. */
const rascunho = (extra: Partial<RascunhoDoFunil> = {}): RascunhoDoFunil => ({
  ...rascunhoInicial("", "anuncios"),
  palavra: "curso de hof online",
  ...extra,
})

/** Um rascunho do modo Pessoa (o padrão da tela), com a página do Pedro Sobral já escolhida. */
const daPessoa = (extra: Partial<RascunhoDoFunil> = {}): RascunhoDoFunil => ({
  ...rascunhoInicial(),
  anunciante: { id: "738424242687707", nome: "Pedro Sobral - CST" },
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
  it("vem pela pessoa ou empresa, sem página escolhida, com as escolhas padrão e o país do idioma da tela", () => {
    definirIdioma("pt")
    expect(rascunhoInicial()).toEqual({
      palavra: "",
      pais: "br",
      modo: "pessoa",
      anunciante: null,
      concorrentes: 5,
      anuncios: true,
      anunciosPorConcorrente: 10,
      anunciosNaBusca: 50,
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

  it("o rascunho já vem com a palavra e com o modo que o endereço pediu, e cada modo começa no padrão de anúncios dele", () => {
    const r = rascunhoInicial("hof, botox", "anuncios")
    expect(r.palavra).toBe("hof, botox")
    expect(r.modo).toBe("anuncios")
    expect(r.anunciosNaBusca).toBe(100)
    expect(rascunhoInicial().palavra).toBe("")
    expect(rascunhoInicial("Pedro Sobral", "pessoa")).toMatchObject({
      modo: "pessoa",
      palavra: "Pedro Sobral",
      anunciosNaBusca: 50,
    })
    expect(rascunhoInicial("", "google").modo).toBe("google")
  })
})

describe("as opções de um funil criado pela API com número fora da lista", () => {
  it("concorrentes fora de 3, 5, 8 e 20 vira 5 na estimativa (só afeta funil criado fora da tela)", () => {
    expect(parametrosDoFunil({ concorrentes: 4 }).concorrentes).toBe(5)
    expect(parametrosDoFunil({ concorrentes: 12 }).concorrentes).toBe(5)
    expect(parametrosDoFunil({ concorrentes: 8 }).concorrentes).toBe(8)
  })
})

describe("o pedido que vai ao servidor no modo Pessoa", () => {
  it("sempre leva o modo, o nome da página como termo, a página escolhida e as escolhas do modo, sem as do modo Google", () => {
    const corpo = corpoDoFunil(daPessoa())
    expect(corpo).toEqual({
      termo: "Pedro Sobral - CST",
      pais: "br",
      modo: "pessoa",
      anunciante: { id: "738424242687707", nome: "Pedro Sobral - CST" },
      concorrentes: 5,
      anuncios: true,
      anunciosPorConcorrente: 10,
      anunciosNaBusca: 50,
      cruzarComGoogle: true,
      lerPaginas: true,
      sintese: true,
    })
  })

  it("sem página escolhida, não há pedido: a palavra não vale nesse modo", () => {
    expect(corpoDoFunil(daPessoa({ anunciante: null }))).toBeNull()
    expect(
      corpoDoFunil(daPessoa({ anunciante: null, palavra: "curso de hof" }))
    ).toBeNull()
  })

  it("número de página que não vale (curto, longo, com letras) não gera pedido", () => {
    for (const id of ["1234", "1".repeat(26), "73842a", ""])
      expect(
        corpoDoFunil(daPessoa({ anunciante: { id, nome: "Fulano" } }))
      ).toBeNull()
  })

  it("o número de 5 e o de 25 dígitos passam", () => {
    for (const id of ["12345", "1".repeat(25)])
      expect(
        corpoDoFunil(daPessoa({ anunciante: { id, nome: "Fulano" } }))
      ).toMatchObject({ anunciante: { id } })
  })

  it("o nome vai com os espaços arrumados e sem passar de 200 letras, e é o mesmo no termo e na página", () => {
    const corpo = corpoDoFunil(
      daPessoa({
        anunciante: { id: "12345", nome: "  Pedro   Sobral \t CST " },
      })
    )
    expect(corpo?.termo).toBe("Pedro Sobral CST")
    expect(corpo?.anunciante?.nome).toBe("Pedro Sobral CST")
    const longo = corpoDoFunil(
      daPessoa({ anunciante: { id: "12345", nome: "a".repeat(500) } })
    )
    expect(longo?.termo).toHaveLength(MAX_LETRAS)
  })

  it("sem nome que valha (colou só o número), o nome é Página e o número", () => {
    registrarMensagens({
      pt: ptFunil,
      en: enFunil,
      es: esFunil,
    })
    definirIdioma("pt")
    for (const nome of ["", "   ", "x"])
      expect(
        corpoDoFunil(daPessoa({ anunciante: { id: "738424242687707", nome } }))
      ).toMatchObject({
        termo: "Página 738424242687707",
        anunciante: { id: "738424242687707", nome: "Página 738424242687707" },
      })
  })

  it("leva as escolhas feitas: 100 anúncios, 8 ofertas, sem ler e sem resumir", () => {
    expect(
      corpoDoFunil(
        daPessoa({
          anunciosNaBusca: 100,
          concorrentes: 8,
          lerPaginas: false,
          sintese: false,
        })
      )
    ).toMatchObject({
      modo: "pessoa",
      anunciosNaBusca: 100,
      concorrentes: 8,
      lerPaginas: false,
      sintese: false,
    })
  })

  it("manda a escolha do Google como a pessoa a fez: ligada vale a consulta ao Transparency Center, desligada não se paga", () => {
    expect(
      corpoDoFunil(daPessoa({ cruzarComGoogle: true }))?.cruzarComGoogle
    ).toBe(true)
    expect(
      corpoDoFunil(daPessoa({ cruzarComGoogle: false }))?.cruzarComGoogle
    ).toBe(false)
    // o formulário novo já abre com o Google ligado, e a conta mostra isso
    expect(corpoDoFunil(daPessoa())?.cruzarComGoogle).toBe(true)
  })

  it("um funil por pessoa criado antes da consulta existir não a tem: a conta dele não ganha o Google que ele nunca fez", () => {
    expect(parametrosDoFunil({ modo: "pessoa", concorrentes: 5 }).cruzarComGoogle).toBe(false)
    expect(parametrosDoFunil({ modo: "pessoa", concorrentes: 5, cruzarComGoogle: true }).cruzarComGoogle).toBe(true)
    // no modo Anúncios o padrão continua ligado
    expect(parametrosDoFunil({ modo: "anuncios", concorrentes: 5 }).cruzarComGoogle).toBe(true)
  })

  it("30 e 100 passam, e o que não é da lista de página volta ao padrão, 50: 200 era do modo por palavra", () => {
    expect(corpoDoFunil(daPessoa({ anunciosNaBusca: 30 }))).toMatchObject({
      anunciosNaBusca: 30,
    })
    for (const n of [200, 75, 0, NaN])
      expect(corpoDoFunil(daPessoa({ anunciosNaBusca: n }))).toMatchObject({
        anunciosNaBusca: 50,
      })
  })

  it("o que sobrou de uma escolha do modo Google não muda o pedido, e 20 ofertas passa", () => {
    expect(
      corpoDoFunil(
        daPessoa({
          anuncios: false,
          anunciosPorConcorrente: 30,
          concorrentes: 20,
        })
      )
    ).toMatchObject({
      anuncios: true,
      anunciosPorConcorrente: 10,
      concorrentes: 20,
    })
    expect(corpoDoFunil(daPessoa({ concorrentes: 4 }))).toMatchObject({
      concorrentes: 5,
    })
  })
})

describe("a consulta da estimativa no modo Pessoa", () => {
  it("leva as escolhas do modo e nada da página nem da palavra: elas não mudam o custo", () => {
    const params = parametrosDaEstimativa(
      daPessoa({ palavra: "qualquer coisa", pais: "pt" })
    )
    expect(params).toEqual({
      concorrentes: 5,
      modo: "pessoa",
      anuncios: true,
      anunciosPorConcorrente: 10,
      anunciosNaBusca: 50,
      cruzarComGoogle: true,
      lerPaginas: true,
      sintese: true,
    })
    expect(params).not.toHaveProperty("anunciante")
  })

  it("é a mesma com qualquer página escolhida ou sem nenhuma (a consulta não refaz a conta ao marcar uma página)", () => {
    expect(parametrosDaEstimativa(daPessoa({ anunciante: null }))).toEqual(
      parametrosDaEstimativa(
        daPessoa({ anunciante: { id: "99999", nome: "Outra" } })
      )
    )
  })

  it("monta a URL na ordem que o servidor lê, com o modo pessoa e a busca de anúncios", () => {
    expect(
      consultaDaEstimativa(
        parametrosDaEstimativa(
          daPessoa({ concorrentes: 3, anunciosNaBusca: 100, sintese: false })
        )
      )
    ).toBe(
      "concorrentes=3&anuncios=true&anunciosPorConcorrente=10&lerPaginas=true&sintese=false&modo=pessoa&anunciosNaBusca=100&cruzarComGoogle=true"
    )
  })

  it("o funil que já existe no modo Pessoa leva as opções que ele guardou", () => {
    expect(
      parametrosDoFunil({
        modo: "pessoa",
        concorrentes: 8,
        anunciosNaBusca: 30,
        lerPaginas: true,
        sintese: false,
        anunciante: { id: "738424242687707", nome: "Pedro Sobral - CST" },
      })
    ).toMatchObject({
      modo: "pessoa",
      concorrentes: 8,
      anunciosNaBusca: 30,
      sintese: false,
    })
  })

  it("funil do modo Pessoa sem o número de anúncios vale o padrão dele, 50; o do modo por palavra, 100", () => {
    expect(parametrosDoFunil({ modo: "pessoa" }).anunciosNaBusca).toBe(50)
    expect(parametrosDoFunil({ modo: "anuncios" }).anunciosNaBusca).toBe(100)
  })
})

describe("trocar o modo do rascunho", () => {
  it("o número de anúncios que ainda é o padrão do modo de antes vira o padrão do modo novo", () => {
    expect(trocarDeModo(daPessoa(), "anuncios").anunciosNaBusca).toBe(100)
    expect(trocarDeModo(rascunho(), "pessoa").anunciosNaBusca).toBe(50)
    expect(trocarDeModo(rascunho(), "google").anunciosNaBusca).toBe(100)
  })

  it("o número que a pessoa escolheu fica quando vale no modo novo, e volta ao padrão dele quando não vale", () => {
    expect(
      trocarDeModo(rascunho({ anunciosNaBusca: 50 }), "pessoa").anunciosNaBusca
    ).toBe(50)
    expect(
      trocarDeModo(daPessoa({ anunciosNaBusca: 100 }), "anuncios")
        .anunciosNaBusca
    ).toBe(100)
    expect(
      trocarDeModo(rascunho({ anunciosNaBusca: 200 }), "pessoa").anunciosNaBusca
    ).toBe(50)
    expect(
      trocarDeModo(daPessoa({ anunciosNaBusca: 30 }), "anuncios")
        .anunciosNaBusca
    ).toBe(100)
  })

  it("a página escolhida, a palavra e o resto das escolhas ficam ao trocar de modo e voltar", () => {
    const r = daPessoa({ palavra: "hof", concorrentes: 8, lerPaginas: false })
    const volta = trocarDeModo(trocarDeModo(r, "google"), "pessoa")
    expect(volta).toMatchObject({
      modo: "pessoa",
      palavra: "hof",
      concorrentes: 8,
      lerPaginas: false,
      anunciante: { id: "738424242687707" },
    })
  })
})

describe("o modo e o endereço do formulário de funil novo", () => {
  it("o modo que o endereço pede é um dos três; qualquer outra coisa não vale", () => {
    expect(modoDaConsulta("pessoa")).toBe("pessoa")
    expect(modoDaConsulta("anuncios")).toBe("anuncios")
    expect(modoDaConsulta("google")).toBe("google")
    for (const x of ["", "Pessoa", "outro", null, undefined])
      expect(modoDaConsulta(x)).toBeNull()
  })

  it("o endereço leva a palavra e o modo, para o funil que falhou voltar ao formulário do mesmo modo", () => {
    expect(caminhoDoNovoFunil("Pedro Sobral - CST", "pessoa")).toBe(
      "/funil/novo?termo=Pedro+Sobral+-+CST&modo=pessoa"
    )
    expect(caminhoDoNovoFunil("hof, botox", "anuncios")).toBe(
      "/funil/novo?termo=hof%2C+botox&modo=anuncios"
    )
  })

  it("sem palavra mas com modo, o endereço só leva o modo; sem os dois, é o formulário em branco", () => {
    expect(caminhoDoNovoFunil("", "pessoa")).toBe("/funil/novo?modo=pessoa")
    expect(caminhoDoNovoFunil("  ")).toBe("/funil/novo")
  })

  it("o modo e a palavra que voltam do endereço chegam ao formulário iguais ao que foram", () => {
    const consulta = new URLSearchParams(
      caminhoDoNovoFunil("Pedro Sobral - CST", "pessoa").split("?")[1]
    )
    expect(modoDaConsulta(consulta.get("modo"))).toBe("pessoa")
    expect(termoDaConsulta(consulta.get("termo"))).toBe("Pedro Sobral - CST")
  })
})
