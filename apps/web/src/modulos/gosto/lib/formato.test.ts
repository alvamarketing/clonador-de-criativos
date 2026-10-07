import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { definirIdioma, limparMensagens, registrarMensagens } from "@/lib/i18n"
import en from "../i18n/en"
import es from "../i18n/es"
import pt from "../i18n/pt"
import {
  dataCurta,
  dataPorExtenso,
  escaparMarkdown,
  fmtDolar,
  fmtInteiro,
  fmtMegas,
  fmtSeguidores,
  iniciais,
  linkDaConta,
  linkSeguro,
  nomeDoMes,
  pct,
  textoDoPeriodo,
} from "./formato"

/** O Intl separa número e unidade com espaço sem quebra: nos testes vira espaço comum. */
const comum = (texto: string) => texto.replace(/\u00a0/g, " ")

beforeEach(() => registrarMensagens({ pt, en, es }))
afterEach(() => limparMensagens())

describe("seguidores", () => {
  it("formata no jeito curto: 850, 12 mil, 2,3 mi, e ? quando não foi lido", () => {
    expect(fmtSeguidores(null)).toBe("?")
    expect(fmtSeguidores(0)).toBe("0")
    expect(fmtSeguidores(850)).toBe("850")
    expect(comum(fmtSeguidores(1500))).toBe("1,5 mil")
    expect(comum(fmtSeguidores(12_000))).toBe("12 mil")
    expect(comum(fmtSeguidores(2_300_000))).toBe("2,3 mi")
  })

  it("segue o idioma da tela", () => {
    definirIdioma("en")
    expect(fmtSeguidores(12_000)).toBe("12K")
    expect(fmtSeguidores(2_300_000)).toBe("2.3M")
  })
})

describe("data curta de um item", () => {
  it("escreve dia, mês abreviado e ano, no idioma da tela", () => {
    expect(comum(dataCurta("2026-10-07T12:00:00Z", "UTC"))).toBe("7 de out. de 2026")
    definirIdioma("en")
    expect(dataCurta("2026-10-07T12:00:00Z", "UTC")).toBe("Oct 7, 2026")
    definirIdioma("es")
    expect(comum(dataCurta("2026-10-07T12:00:00Z", "UTC"))).toMatch(/^7 oct\.? 2026$/)
  })

  it("data ilegível volta como veio, sem quebrar", () => {
    expect(dataCurta("ontem")).toBe("ontem")
  })
})

describe("datas", () => {
  const INICIO = "2025-10-07T12:00:00Z"
  const FIM = "2026-10-06T12:00:00Z"

  it("escreve a data por extenso, com dia, mês e ano", () => {
    expect(dataPorExtenso(INICIO, "UTC")).toBe("7 de outubro de 2025")
    definirIdioma("en")
    expect(dataPorExtenso(INICIO, "UTC")).toBe("October 7, 2025")
    definirIdioma("es")
    expect(dataPorExtenso(INICIO, "UTC")).toBe("7 de octubre de 2025")
  })

  it("data que não dá para ler volta como veio", () => {
    expect(dataPorExtenso("ontem")).toBe("ontem")
  })

  it("o período junta as duas pontas, e sem uma delas não diz nada", () => {
    expect(textoDoPeriodo(INICIO, FIM, "UTC")).toBe(
      "de 7 de outubro de 2025 a 6 de outubro de 2026"
    )
    expect(textoDoPeriodo(null, FIM)).toBe("")
    expect(textoDoPeriodo(INICIO, null)).toBe("")
  })

  it("o mês do gráfico sai com nome e ano; mês fora do desenho volta como veio", () => {
    expect(nomeDoMes("2026-09")).toMatch(/^set\.? de 2026$/)
    expect(nomeDoMes("2026-9")).toBe("2026-9")
    expect(nomeDoMes("setembro")).toBe("setembro")
  })
})

describe("porcentagem", () => {
  it("arredonda para inteiro e total zero dá zero", () => {
    expect(pct(1, 3)).toBe(33)
    expect(pct(2, 3)).toBe(67)
    expect(pct(3, 3)).toBe(100)
    expect(pct(5, 0)).toBe(0)
  })
})

describe("iniciais", () => {
  it("pega as letras iniciais das duas primeiras palavras do nome, pulando símbolos", () => {
    expect(iniciais("Maria Exemplo | Marketing", "maria.exemplo")).toBe("ME")
    expect(iniciais("Édson Álvares", "edson")).toBe("ÉÁ")
    expect(iniciais("joão", "joao")).toBe("J")
  })

  it("sem nome com letras, usa as duas primeiras do @", () => {
    expect(iniciais(null, "maria.exemplo")).toBe("MA")
    expect(iniciais("🔥🔥", "x_y")).toBe("XY")
    expect(iniciais("", "___")).toBe("?")
  })
})

describe("links", () => {
  it("o link da conta vai para o Instagram, só com o usuário", () => {
    expect(linkDaConta("maria.exemplo")).toBe(
      "https://www.instagram.com/maria.exemplo/"
    )
    expect(linkDaConta("@maria")).toBe("https://www.instagram.com/maria/")
  })

  it("usuário estranho não escapa do caminho", () => {
    expect(linkDaConta("a/b?x=1#y")).toBe(
      "https://www.instagram.com/a%2Fb%3Fx%3D1%23y/"
    )
  })

  it("só http e https viram link", () => {
    expect(linkSeguro("https://www.instagram.com/reel/AbC123/")).toBe(
      "https://www.instagram.com/reel/AbC123/"
    )
    expect(linkSeguro("javascript:alert(1)")).toBeNull()
    expect(linkSeguro("data:text/html,x")).toBeNull()
    expect(linkSeguro("sem protocolo")).toBeNull()
  })
})

describe("tamanho do arquivo", () => {
  it("escreve megabytes com no máximo uma casa", () => {
    expect(fmtMegas(150 * 1024 * 1024)).toBe("150")
    expect(fmtMegas(212.44 * 1024 * 1024)).toBe("212,4")
  })
})

describe("números inteiros no jeito do idioma", () => {
  it("1.486 em português, 1,486 em inglês, 1486 em espanhol (sem separador abaixo de 10 mil)", () => {
    expect(fmtInteiro(1486)).toBe("1.486")
    expect(fmtInteiro(60)).toBe("60")
    definirIdioma("en")
    expect(fmtInteiro(1486)).toBe("1,486")
    definirIdioma("es")
    expect(fmtInteiro(1486)).toBe("1486")
    expect(fmtInteiro(12345)).toBe("12.345")
  })
})

describe("dólar abaixo de um centavo", () => {
  it("usa 4 casas: US$ 0,0003 em vez de US$ 0,00", () => {
    expect(comum(fmtDolar(0.0003))).toBe("US$ 0,0003")
    expect(comum(fmtDolar(0.0026))).toBe("US$ 0,0026")
    expect(comum(fmtDolar(0.0099))).toBe("US$ 0,0099")
  })

  it("de um centavo para cima, segue o jeito do app", () => {
    expect(comum(fmtDolar(0.01))).toBe("US$ 0,01")
    expect(comum(fmtDolar(0.151))).toBe("US$ 0,151")
    expect(comum(fmtDolar(1.2))).toBe("US$ 1,20")
  })

  it("zero é zero, e o idioma troca o símbolo e o separador", () => {
    expect(comum(fmtDolar(0))).toBe("US$ 0,00")
    definirIdioma("en")
    expect(comum(fmtDolar(0.0003))).toBe("$0.0003")
  })
})

describe("texto do Instagram dentro do Markdown", () => {
  it("escapa sublinhado, asterisco, crase, colchete, barra vertical, barra invertida, sinais de maior e menor e til", () => {
    expect(escaparMarkdown("maria_exemplo")).toBe("maria\\_exemplo")
    expect(escaparMarkdown("**dica**")).toBe("\\*\\*dica\\*\\*")
    expect(escaparMarkdown("`codigo`")).toBe("\\`codigo\\`")
    expect(escaparMarkdown("[link](x)")).toBe("\\[link\\](x)")
    expect(escaparMarkdown("a|b")).toBe("a\\|b")
    expect(escaparMarkdown("a\\b")).toBe("a\\\\b")
    expect(escaparMarkdown("<b>x</b> ~y~")).toBe("\\<b\\>x\\</b\\> \\~y\\~")
  })

  it("texto comum, com acento, ponto e emoji, passa como está", () => {
    expect(escaparMarkdown("Maria Évora, 10 anos de marketing.")).toBe(
      "Maria Évora, 10 anos de marketing."
    )
    expect(escaparMarkdown("🔥 oferta")).toBe("🔥 oferta")
    expect(escaparMarkdown("")).toBe("")
  })
})
