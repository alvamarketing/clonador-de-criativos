import { describe, expect, it } from "vitest"
import en from "../i18n/en"
import es from "../i18n/es"
import pt from "../i18n/pt"

/**
 * Valor em dólar não fica solto na tela: mora no cifrão. Estes textos do modo Anúncios (os avisos de limite e a autorização da Fase 1)
 * dizem a situação sem número, nos três idiomas. O texto de autorização do modo Google (`autoriza`) já existia com valor e teto, e
 * continua assim.
 */
const SEM_VALOR = [
  "funil.novo.autorizaFase1",
  "funil.custo.passaLimiteAnuncios",
  "funil.custo.fase2PodePassar",
  "funil.escolha.passaLimite",
  "funil.escolha.custoExplicacao",
  "funil.escolha.calculando",
  // modo Pessoa
  "funil.novo.autorizaFase1Pessoa",
  "funil.custo.explicacaoPessoa",
  "funil.escolha.pessoa.passaLimite",
  "funil.escolha.pessoa.custoExplicacao",
] as const

const IDIOMAS = { pt, en, es } as Record<string, Record<string, string>>

describe("textos do modo Anúncios sem valor em dólar", () => {
  for (const [idioma, dic] of Object.entries(IDIOMAS))
    for (const chave of SEM_VALOR)
      it(`${idioma}: ${chave} não leva {valor}, {teto}, US$ nem $`, () => {
        const texto = dic[chave]
        expect(texto, "o texto existe").toBeTypeOf("string")
        expect(texto).not.toMatch(/\{(valor|teto|gasto|custo)\}|US\$|\$\s?\d/)
      })

  it("o texto do modo Google que já levava valor e teto continua levando", () => {
    expect(pt["funil.novo.autoriza"]).toContain("{valor}")
    expect(pt["funil.novo.autoriza"]).toContain("{teto}")
  })

  it("o texto da busca do Google diz que ela usa só a primeira palavra, nos três idiomas", () => {
    expect(pt["funil.novo.cruzarComGoogleDica"]).toMatch(/primeira palavra/)
    expect(en["funil.novo.cruzarComGoogleDica"]).toMatch(/first keyword/)
    expect(es["funil.novo.cruzarComGoogleDica"]).toMatch(/primera palabra/)
  })

  it("no modo Anúncios, quem escolhe os concorrentes é a pessoa, e o texto de espera não diz que o funil os escolhe", () => {
    expect(pt["funil.concorrentes.aguardando"]).toMatch(/o funil os escolher/)
    expect(pt["funil.concorrentes.aguardandoAnuncios"]).toMatch(/você escolhe/)
    expect(pt["funil.concorrentes.aguardandoAnuncios"]).not.toMatch(
      /o funil os escolher/
    )
  })

  it("Anúncios por palavra diz com honestidade que traz uma amostra e manda para Pessoa ou empresa medir o funil, nos três idiomas", () => {
    expect(pt["funil.novo.modo.dicaAnuncios"]).toMatch(
      /Traz uma amostra: serve para descobrir quem anuncia; para medir o funil de alguém, use Pessoa ou empresa/
    )
    expect(en["funil.novo.modo.dicaAnuncios"]).toMatch(
      /sample.*to find out who advertises.*to measure someone's funnel, use Person or company/
    )
    expect(es["funil.novo.modo.dicaAnuncios"]).toMatch(
      /muestra.*descubrir quién anuncia.*medir el embudo de alguien, usa Persona o empresa/
    )
  })

  it("a escolha das ofertas e as abas de quem entender têm os textos combinados", () => {
    expect(pt["funil.escolha.pessoa.titulo"]).toBe(
      "Escolha as ofertas que entram no mapa"
    )
    expect(pt["funil.novo.modo.pessoa"]).toMatch(/^Pessoa ou empresa/)
    expect(pt["funil.novo.pessoa.aba.favoritos"]).toBe("Dos meus favoritos")
    expect(pt["funil.novo.pessoa.aba.colar"]).toBe("Colar link ou número")
    expect(pt["funil.novo.pessoa.erroLink"]).toMatch(/view_all_page_id/)
  })
})
