import { afterEach, beforeEach, describe, expect, it } from "vitest"
import {
  definirIdioma,
  limparMensagens,
  registrarMensagens,
  t,
} from "@/lib/i18n"
import en from "../i18n/en"
import es from "../i18n/es"
import pt from "../i18n/pt"
import { textoDeContas, textoDeInteracoes } from "./resumo"
import { textoDoPeriodo } from "./formato"

beforeEach(() => registrarMensagens({ pt, en, es }))
afterEach(() => limparMensagens())

describe("singular e plural dos textos", () => {
  it("todo texto com forma de plural tem a forma singular e a plural, em cada idioma", () => {
    for (const [idioma, dicionario] of [
      ["pt", pt],
      ["en", en],
      ["es", es],
    ] as const) {
      const chaves = Object.keys(dicionario)
      for (const chave of chaves.filter((c) => c.endsWith("_one")))
        expect(
          chaves,
          `${idioma}: falta ${chave.replace(/_one$/, "_other")}`
        ).toContain(chave.replace(/_one$/, "_other"))
      for (const chave of chaves.filter((c) => c.endsWith("_other")))
        expect(
          chaves,
          `${idioma}: falta ${chave.replace(/_other$/, "_one")}`
        ).toContain(chave.replace(/_other$/, "_one"))
    }
  })

  it("falta classificar: com um item, 'Falta'; com mais, 'Faltam'", () => {
    expect(t("gosto.analise.convite.texto", { count: 1 })).toMatch(
      /^Falta classificar 1 item da base/
    )
    expect(t("gosto.analise.convite.texto", { count: 2 })).toMatch(
      /^Faltam classificar 2 itens da base/
    )
    definirIdioma("es")
    expect(t("gosto.analise.convite.texto", { count: 1 })).toMatch(
      /^Falta clasificar 1 elemento/
    )
    expect(t("gosto.analise.convite.texto", { count: 5 })).toMatch(
      /^Faltan por clasificar 5 elementos/
    )
    definirIdioma("en")
    expect(t("gosto.analise.convite.texto", { count: 1 })).toMatch(
      /^1 item in the base is left/
    )
    expect(t("gosto.analise.convite.texto", { count: 3 })).toMatch(
      /^3 items in the base are left/
    )
  })

  it("o plural vale para as contas sem decisão, o aceitar e a leitura de seguidores", () => {
    expect(t("gosto.analise.semDecisaoEntram", { count: 1 })).toContain(
      "1 conta sem decisão entra"
    )
    expect(t("gosto.analise.semDecisaoEntram", { count: 87 })).toContain(
      "87 contas sem decisão entram"
    )
    expect(t("gosto.contas.aceitou", { count: 1 })).toBe(
      "1 conta marcada com a sugestão do app."
    )
    expect(t("gosto.contas.aceitou", { count: 26 })).toBe(
      "26 contas marcadas com a sugestão do app."
    )
    expect(t("gosto.contas.aceitarConfirma", { count: 1 })).toContain(
      "a sugestão do app em decisão sua na conta"
    )
    expect(t("gosto.contas.aceitarConfirma", { count: 26 })).toContain(
      "nas 26 contas"
    )
  })
})

describe("o texto diz a verdade sobre o que fica de fora do retrato", () => {
  it("contas marcadas ou sugeridas como Relação e as marcadas como Ignorar, nos três idiomas", () => {
    expect(t("gosto.analise.fora")).toBe(
      "Ficam de fora as contas marcadas ou sugeridas como Relação e as marcadas como Ignorar."
    )
    definirIdioma("en")
    expect(t("gosto.analise.fora")).toBe(
      "Accounts marked or suggested as Relationship, and accounts marked as Ignore, are left out."
    )
    definirIdioma("es")
    expect(t("gosto.analise.fora")).toBe(
      "Quedan fuera las cuentas marcadas o sugeridas como Relación y las marcadas como Ignorar."
    )
  })
})

describe("o que a leitura do histórico diz de si mesma", () => {
  it("é das legendas e das ações da pessoa, e o vídeo e a transcrição dos reels não entram, nos três idiomas", () => {
    expect(t("gosto.analise.leitura")).toBe(
      "A leitura é das legendas e das ações da pessoa (curtir, salvar, comentar). O vídeo e a transcrição dos reels não entram: o arquivo do Instagram não traz o vídeo."
    )
    definirIdioma("en")
    expect(t("gosto.analise.leitura")).toMatch(
      /captions .* actions .* video .* transcript/
    )
    definirIdioma("es")
    expect(t("gosto.analise.leitura")).toMatch(
      /pies de foto .* acciones .* video .* transcripción/
    )
  })
})

describe("frases que liam mal", () => {
  it("o botão marcado diz 'Marcado como Relação', sem concordância torta", () => {
    expect(t("gosto.decisao.desmarcar", { classe: "Relação" })).toBe(
      "Marcado como Relação. Clique para desmarcar"
    )
    definirIdioma("en")
    expect(t("gosto.decisao.desmarcar", { classe: "Relationship" })).toBe(
      "Marked as Relationship. Click to unmark"
    )
    definirIdioma("es")
    expect(t("gosto.decisao.desmarcar", { classe: "Relación" })).toBe(
      "Marcado como Relación. Haz clic para desmarcar"
    )
  })

  it("o resumo do arquivo lê natural em inglês", () => {
    definirIdioma("en")
    const periodo = textoDoPeriodo(
      "2025-10-07T12:00:00Z",
      "2026-10-06T12:00:00Z",
      "UTC"
    )
    expect(
      t("gosto.faixa.resumo", {
        interacoes: textoDeInteracoes(1486),
        contas: textoDeContas(60),
        periodo,
      })
    ).toBe(
      "1,486 interactions across 60 accounts, between October 7, 2025 and October 6, 2026"
    )
  })

  it("a abertura em espanhol usa 'marcó con me gusta'", () => {
    definirIdioma("es")
    expect(t("gosto.importar.descricao")).toContain(
      "todo lo que la persona marcó con me gusta, guardó, comentó y vio"
    )
  })
})
