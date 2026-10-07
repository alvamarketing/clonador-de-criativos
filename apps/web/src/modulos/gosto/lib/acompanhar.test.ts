import { QueryClient } from "@tanstack/react-query"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { definirIdioma, limparMensagens, registrarMensagens } from "@/lib/i18n"
import { definirProjeto } from "@/lib/projeto"
import pesquisaEn from "@/modulos/pesquisa/i18n/en"
import pesquisaEs from "@/modulos/pesquisa/i18n/es"
import pesquisaPt from "@/modulos/pesquisa/i18n/pt"
import en from "../i18n/en"
import es from "../i18n/es"
import pt from "../i18n/pt"
import {
  chavesParaInvalidarAoAcompanhar,
  destinosDoAcompanhar,
  dicaDoAcompanhar,
  emEnvio,
  frasesDoResultado,
  jaAcompanhada,
  LIMITE_POR_RODADA,
  linhaEmEnvio,
  linkDaEtiqueta,
  LINK_DOS_FAVORITOS,
  rodadaDe,
  situacaoDeAcompanhar,
} from "./acompanhar"
import { chavesDoGosto } from "./chaves"
import type { ContaGosto } from "./types"

beforeEach(() =>
  registrarMensagens({
    pt: { ...pt, ...pesquisaPt },
    en: { ...en, ...pesquisaEn },
    es: { ...es, ...pesquisaEs },
  })
)
afterEach(() => {
  limparMensagens()
  definirProjeto(null)
})

let n = 0
function conta(extra: Partial<ContaGosto> = {}): ContaGosto {
  n += 1
  return {
    id: `c${n}`,
    usuario: `conta${n}`,
    nome: null,
    seguidores: null,
    seguidoresStatus: null,
    empresa: null,
    verificada: null,
    contagens: { curtida: 1 },
    interacoes: 1,
    pontos: 2,
    ultimaInteracao: null,
    classificados: 0,
    pessoalPct: null,
    sugestao: null,
    motivos: [],
    decisao: null,
    classe: null,
    acompanhadoId: null,
    etiquetaId: null,
    ...extra,
  }
}

describe("o que a linha mostra da ligação com a Pesquisa", () => {
  it("sem acompanhado é o botão; com etiqueta é o selo que leva a ela; com acompanhado e sem etiqueta é o selo sem link", () => {
    expect(situacaoDeAcompanhar(conta())).toBe("nao")
    expect(
      situacaoDeAcompanhar(conta({ acompanhadoId: "a1", etiquetaId: "e1" }))
    ).toBe("com_etiqueta")
    expect(situacaoDeAcompanhar(conta({ acompanhadoId: "a1" }))).toBe(
      "sem_etiqueta"
    )
  })

  it("jaAcompanhada vale para os dois selos, e só para eles", () => {
    expect(jaAcompanhada(conta())).toBe(false)
    expect(jaAcompanhada(conta({ acompanhadoId: "a1" }))).toBe(true)
    expect(
      jaAcompanhada(conta({ acompanhadoId: "a1", etiquetaId: "e1" }))
    ).toBe(true)
  })

  it("o selo leva à etiqueta em Pessoas e negócios, e o resultado leva às favoritas", () => {
    expect(linkDaEtiqueta("abc-123")).toBe("/etiquetas/abc-123")
    expect(linkDaEtiqueta("a/b")).toBe("/etiquetas/a%2Fb")
    expect(LINK_DOS_FAVORITOS).toBe("/etiquetas?grupo=favoritos")
  })
})

describe("as rodadas de 500", () => {
  it("leva até 500 de uma vez e deixa o resto para depois", () => {
    expect(LIMITE_POR_RODADA).toBe(500)
    expect(rodadaDe(0)).toEqual({ agora: 0, depois: 0 })
    expect(rodadaDe(1)).toEqual({ agora: 1, depois: 0 })
    expect(rodadaDe(500)).toEqual({ agora: 500, depois: 0 })
    expect(rodadaDe(501)).toEqual({ agora: 500, depois: 1 })
    expect(rodadaDe(1234)).toEqual({ agora: 500, depois: 734 })
  })

  it("número negativo não vira conta negativa", () => {
    expect(rodadaDe(-3)).toEqual({ agora: 0, depois: 0 })
  })
})

describe("quais linhas estão enviando", () => {
  it("o pedido de uma conta desliga só o botão dessa conta", () => {
    const a = conta()
    const b = conta()
    const envio = emEnvio([{ ids: [a.id] }])
    expect(linhaEmEnvio(a, envio)).toBe(true)
    expect(linhaEmEnvio(b, envio)).toBe(false)
  })

  it("dois pedidos a caminho (duas linhas clicadas em seguida) desligam as duas", () => {
    const a = conta()
    const b = conta()
    const c = conta()
    const envio = emEnvio([{ ids: [a.id] }, { ids: [b.id] }])
    expect([a, b, c].map((x) => linhaEmEnvio(x, envio))).toEqual([
      true,
      true,
      false,
    ])
  })

  it("o pedido de todas as de Interesse desliga as contas de Interesse que ainda não são acompanhadas", () => {
    const interesse = conta({ classe: "interesse", decisao: "interesse" })
    const sugerida = conta({ classe: "interesse", sugestao: "interesse" })
    const relacao = conta({ classe: "relacao", decisao: "relacao" })
    const semClasse = conta()
    const jaEstava = conta({
      classe: "interesse",
      acompanhadoId: "a1",
      etiquetaId: "e1",
    })
    const envio = emEnvio([{ classe: "interesse" }])
    expect(
      [interesse, sugerida, relacao, semClasse, jaEstava].map((x) =>
        linhaEmEnvio(x, envio)
      )
    ).toEqual([true, true, false, false, false])
  })

  it("conta que já virou acompanhada nunca fica 'enviando', nem com o pedido ainda a caminho", () => {
    const a = conta({ acompanhadoId: "a1", etiquetaId: "e1" })
    expect(linhaEmEnvio(a, emEnvio([{ ids: [a.id] }]))).toBe(false)
  })

  it("sem pedido a caminho, ninguém está enviando", () => {
    const envio = emEnvio([])
    expect(envio.interesse).toBe(false)
    expect(envio.ids.size).toBe(0)
    expect(linhaEmEnvio(conta({ classe: "interesse" }), envio)).toBe(false)
  })
})

describe("a dica do botão", () => {
  it("diz o que faz e que não coleta nada (só centavos da IA), com os nomes que a Pesquisa dá às telas", () => {
    expect(dicaDoAcompanhar()).toBe(
      "Acompanhar: manda para Pessoas e negócios e Redes sociais. Não coleta nada (no máximo centavos para a IA ver se é pessoa ou negócio)"
    )
    expect(destinosDoAcompanhar()).toEqual({
      pessoas: "Pessoas e negócios",
      redes: "Redes sociais",
    })
    definirIdioma("en")
    expect(dicaDoAcompanhar()).toBe(
      "Follow: sends it to People and businesses and Social media. It collects nothing (at most a few cents for the AI to tell a person from a business)"
    )
    definirIdioma("es")
    expect(dicaDoAcompanhar()).toBe(
      "Seguir: lo envía a Personas y negocios y Redes sociales. No recopila nada (como mucho unos centavos para que la IA distinga persona de negocio)"
    )
  })
})

describe("as frases depois de enviar", () => {
  it("singular e plural de 'contas enviadas'", () => {
    expect(
      frasesDoResultado({ criados: 1, jaAcompanhados: 0, restantes: 0 })
    ).toEqual({ principal: "1 conta enviada.", extras: [] })
    expect(
      frasesDoResultado({ criados: 26, jaAcompanhados: 0, restantes: 0 })
    ).toEqual({ principal: "26 contas enviadas.", extras: [] })
  })

  it("diz o que já estava em Redes sociais e o que ficou para uma nova rodada", () => {
    const r = frasesDoResultado({
      criados: 500,
      jaAcompanhados: 3,
      restantes: 20,
    })
    expect(r.principal).toBe("500 contas enviadas.")
    expect(r.extras).toEqual([
      "3 contas já estavam em Redes sociais.",
      "Ficaram 20 contas de Interesse para uma nova rodada: clique no botão de novo.",
    ])
    expect(
      frasesDoResultado({ criados: 5, jaAcompanhados: 1, restantes: 1 }).extras
    ).toEqual([
      "1 conta já estava em Redes sociais.",
      "Ficou 1 conta de Interesse para uma nova rodada: clique no botão de novo.",
    ])
  })

  it("sem nenhuma conta nova, não diz '0 contas enviadas': diz que nada era novo", () => {
    expect(
      frasesDoResultado({ criados: 0, jaAcompanhados: 4, restantes: 0 })
    ).toEqual({
      principal: "Nenhuma conta nova: elas já estavam em Redes sociais.",
      extras: [],
    })
  })

  it("lê natural em inglês e em espanhol", () => {
    definirIdioma("en")
    expect(
      frasesDoResultado({ criados: 1, jaAcompanhados: 0, restantes: 0 })
        .principal
    ).toBe("1 account sent.")
    expect(
      frasesDoResultado({ criados: 2, jaAcompanhados: 0, restantes: 0 })
        .principal
    ).toBe("2 accounts sent.")
    definirIdioma("es")
    expect(
      frasesDoResultado({ criados: 1, jaAcompanhados: 0, restantes: 0 })
        .principal
    ).toBe("1 cuenta enviada.")
    expect(
      frasesDoResultado({ criados: 0, jaAcompanhados: 2, restantes: 0 })
        .principal
    ).toBe("Ninguna cuenta nueva: ya estaban en Redes sociales.")
  })
})

describe("o que se busca de novo depois de acompanhar", () => {
  it("as contas e o estado do módulo, no projeto atual, e as telas da Pesquisa", () => {
    definirProjeto("projeto-a")
    const chaves = chavesParaInvalidarAoAcompanhar()
    expect(chaves).toContainEqual(chavesDoGosto.contas())
    expect(chaves).toContainEqual(chavesDoGosto.estado())
    expect(chaves).toContainEqual(["perfis"])
    expect(chaves).toContainEqual(["etiquetas"])
    expect(chaves).toContainEqual(["etiqueta"])
    // as chaves do módulo levam o projeto: acompanhar num projeto não invalida o cache de outro
    for (const chave of chaves.filter((c) => c[0] === "gosto"))
      expect(chave[1]).toBe("projeto-a")
  })

  it("de verdade: invalida a lista de contas, o estado, Redes sociais e as duas telas de Pessoas e negócios, e deixa o resto", async () => {
    definirProjeto("projeto-a")
    const cliente = new QueryClient()
    const guardadas = [
      chavesDoGosto.contasTodas(),
      chavesDoGosto.contasDoServidor("interesse", "", "pontos"),
      chavesDoGosto.estado(),
      ["perfis", "pt"],
      ["etiquetas", "visiveis"],
      ["etiqueta", "e1"],
    ] as const
    const intactas = [
      chavesDoGosto.analiseDe(true),
      chavesDoGosto.estimativaClassificacao(),
      ["pedidos", "todos"],
    ] as const
    for (const chave of [...guardadas, ...intactas])
      cliente.setQueryData(chave, "dados")
    for (const queryKey of chavesParaInvalidarAoAcompanhar())
      await cliente.invalidateQueries({ queryKey, refetchType: "none" })
    for (const chave of guardadas)
      expect(
        cliente.getQueryState(chave)?.isInvalidated,
        JSON.stringify(chave)
      ).toBe(true)
    for (const chave of intactas)
      expect(
        cliente.getQueryState(chave)?.isInvalidated,
        JSON.stringify(chave)
      ).toBe(false)
  })
})
