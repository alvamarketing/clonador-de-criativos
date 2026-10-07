import { describe, expect, it } from "vitest"
import { DIMENSOES, PERGUNTAS_ORGANICO } from "../../providers/jev"
import { estadoParaOJev, LEGENDA_PARA_O_JEV, mascararMencoes, NATUREZAS, OPCOES_VALIDAS, PERGUNTAS_DO_GOSTO } from "./perguntas"

describe("perguntas para o Jev", () => {
  it("são a natureza mais as oito dimensões da Pesquisa, com as mesmas chaves de opção", () => {
    expect(Object.keys(PERGUNTAS_DO_GOSTO)).toEqual(["natureza", ...DIMENSOES])
    for (const dimensao of DIMENSOES) expect(PERGUNTAS_DO_GOSTO[dimensao], dimensao).toBe(PERGUNTAS_ORGANICO[dimensao])
  })

  it("a natureza tem as seis opções do desenho e `incerto`", () => {
    const natureza = PERGUNTAS_DO_GOSTO.natureza!
    expect(natureza.type).toBe("choice")
    expect(Object.keys((natureza as { criteria: Record<string, string> }).criteria)).toEqual([...NATUREZAS, "incerto"])
    expect(NATUREZAS).toEqual(["relato_pessoal", "ensina", "opiniao_ou_noticia", "entretenimento", "divulgacao_ou_venda", "outro"])
  })

  it("as opções válidas de cada pergunta vêm das próprias perguntas", () => {
    expect(OPCOES_VALIDAS.natureza!.has("relato_pessoal")).toBe(true)
    expect(OPCOES_VALIDAS.natureza!.has("inventada")).toBe(false)
    expect(OPCOES_VALIDAS.mecanismo!.has("contradicao")).toBe(true)
    expect(OPCOES_VALIDAS.tema!.has("incerto")).toBe(true)
  })
})

describe("o que o Jev recebe", () => {
  it("só a legenda, a primeira linha dela e o formato: nada de @, nome, seguidores ou data", () => {
    const estado = estadoParaOJev("Primeira linha da legenda\nSegunda linha", "reel")
    expect(Object.keys(estado).sort()).toEqual(["abertura", "observacao", "roteiro_completo", "tipo_de_publicacao"])
    expect(estado).toMatchObject({ abertura: "Primeira linha da legenda", roteiro_completo: "Primeira linha da legenda\nSegunda linha", tipo_de_publicacao: "reel" })
  })

  it("a legenda vai até 1.500 caracteres", () => {
    const estado = estadoParaOJev("a".repeat(5000), "post")
    expect((estado.roteiro_completo as string).length).toBe(LEGENDA_PARA_O_JEV)
    expect(LEGENDA_PARA_O_JEV).toBe(1500)
    expect((estado.abertura as string).length).toBe(300)
  })

  it("a abertura é a primeira linha que tem texto", () => {
    expect(estadoParaOJev("\n\n  Depois das linhas vazias  \nresto", "story").abertura).toBe("Depois das linhas vazias")
  })
})

describe("menções @ na legenda", () => {
  it("troca cada @conta citada por @conta, sem comer a pontuação", () => {
    expect(mascararMencoes("Fala com @maria.exemplo e com @joao_silva!")).toBe("Fala com @conta e com @conta!")
    expect(mascararMencoes("Parceria com @marca.oficial.")).toBe("Parceria com @conta.")
    expect(mascararMencoes("@a @b2 (@c.d) e @e_f.")).toBe("@conta @conta (@conta) e @conta.")
    expect(mascararMencoes("sem menção nenhuma")).toBe("sem menção nenhuma")
    expect(mascararMencoes("um @ sozinho e arroba@")).toBe("um @ sozinho e arroba@")
  })

  it("e-mail não é menção: o @ colado numa letra fica como está", () => {
    expect(mascararMencoes("fale pelo contato@marca.com.br ou @marca")).toBe("fale pelo contato@marca.com.br ou @conta")
  })

  it("o Jev recebe a legenda mascarada, também na abertura, e o corte de 1.500 caracteres vale depois da troca", () => {
    const estado = estadoParaOJev("@maria.exemplo ensina a vender\nMarque @joao.silva", "reel")
    expect(estado.abertura).toBe("@conta ensina a vender")
    expect(estado.roteiro_completo).toBe("@conta ensina a vender\nMarque @conta")
    expect(JSON.stringify(estado)).not.toMatch(/maria|joao/)
    const longa = estadoParaOJev(`${"@usuario.comprido.demais ".repeat(400)}`, "post")
    expect((longa.roteiro_completo as string).length).toBe(LEGENDA_PARA_O_JEV)
    expect(longa.roteiro_completo as string).not.toContain("usuario")
  })
})
