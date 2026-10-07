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
})
