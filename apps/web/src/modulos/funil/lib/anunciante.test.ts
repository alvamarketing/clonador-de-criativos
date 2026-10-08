import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { definirIdioma, limparMensagens, registrarMensagens } from "@/lib/i18n"
import en from "../i18n/en"
import es from "../i18n/es"
import pt from "../i18n/pt"
import {
  DIAS_DO_SUSTENTADO,
  FAIXAS_DE_IDADE,
  barraDeIdade,
  corDaFatia,
  descricaoDaBarra,
  diasEscritos,
  entradaParaMostrar,
  entradaSemPagina,
  fmtInteiro,
  formatosDoAnunciante,
  resumoDaTransparencia,
  resumoDasMetricas,
  rotuloDaFaixa,
  textoDaDistribuicao,
} from "./anunciante"
import type { DistribuicaoDeIdade, MetricasDoAnunciante, TransparenciaDoGoogle } from "./types"

beforeEach(() => {
  registrarMensagens({ pt, en, es })
})
afterEach(() => limparMensagens())

const distribuicao = (
  extra: Partial<DistribuicaoDeIdade> = {}
): DistribuicaoDeIdade => ({
  ate30: 0,
  de31a90: 0,
  de91a180: 0,
  de181a365: 0,
  acima365: 0,
  ...extra,
})

const metricas = (
  extra: Partial<MetricasDoAnunciante> = {}
): MetricasDoAnunciante => ({
  criativosAtivos: 12,
  criativoDias: 2160,
  sustentados90: 8,
  maisAntigoDias: 210,
  copias: 14,
  distribuicao: distribuicao({
    ate30: 2,
    de31a90: 2,
    de91a180: 4,
    de181a365: 4,
  }),
  formatos: { video: 8, imagem: 3, carrossel: 0 },
  ...extra,
})

describe("a barra de idade dos criativos", () => {
  it("tem sempre as cinco faixas, da mais nova à mais velha", () => {
    expect(barraDeIdade(distribuicao()).fatias.map((f) => f.id)).toEqual([
      "ate30",
      "de31a90",
      "de91a180",
      "de181a365",
      "acima365",
    ])
    expect(FAIXAS_DE_IDADE.map((f) => f.id)).toEqual(
      barraDeIdade(distribuicao()).fatias.map((f) => f.id)
    )
  })

  it("cada faixa ocupa a proporção dos criativos que cabem nela, e as cinco somam 100", () => {
    const b = barraDeIdade(
      distribuicao({ ate30: 2, de31a90: 3, de91a180: 5, acima365: 10 })
    )
    expect(b.total).toBe(20)
    expect(b.vazia).toBe(false)
    expect(b.fatias.map((f) => f.pct)).toEqual([10, 15, 25, 0, 50])
    expect(b.fatias.reduce((soma, f) => soma + f.pct, 0)).toBeCloseTo(100, 9)
  })

  it("proporções que não fecham em número redondo ainda somam 100", () => {
    const b = barraDeIdade(distribuicao({ ate30: 1, de31a90: 1, de91a180: 1 }))
    expect(b.fatias[0]!.pct).toBeCloseTo(33.333, 2)
    expect(b.fatias.reduce((soma, f) => soma + f.pct, 0)).toBeCloseTo(100, 9)
  })

  it("faixa sem criativo fica com zero, e os números de cada faixa são mantidos", () => {
    const b = barraDeIdade(distribuicao({ de31a90: 4 }))
    expect(b.fatias.map((f) => f.n)).toEqual([0, 4, 0, 0, 0])
    expect(b.fatias.map((f) => f.pct)).toEqual([0, 100, 0, 0, 0])
  })

  it("sem nenhum criativo a barra é vazia, sem fatia e sem divisão por zero", () => {
    const b = barraDeIdade(distribuicao())
    expect(b.vazia).toBe(true)
    expect(b.total).toBe(0)
    expect(b.fatias.every((f) => f.pct === 0 && f.n === 0)).toBe(true)
  })

  it("número torto (negativo, quebrado ou NaN) vira zero ou o inteiro de baixo", () => {
    const b = barraDeIdade(
      distribuicao({ ate30: -3, de31a90: 2.9, de91a180: NaN })
    )
    expect(b.fatias.map((f) => f.n)).toEqual([0, 2, 0, 0, 0])
    expect(b.total).toBe(2)
  })

  it("as cores vão do tom claro ao cheio, sem repetir, para o mais velho pesar mais", () => {
    const intensidades = FAIXAS_DE_IDADE.map((f) => f.intensidade)
    expect(intensidades).toEqual([...intensidades].sort((a, b) => a - b))
    expect(new Set(intensidades).size).toBe(5)
    expect(intensidades[0]).toBeGreaterThan(0)
    expect(intensidades[4]).toBe(100)
  })

  it("a cor vem do destaque do app e do fundo do cartão, nunca de uma cor fixa: segue o tema e a cor escolhida", () => {
    expect(corDaFatia(46)).toBe(
      "color-mix(in oklab, var(--brand) 46%, var(--card))"
    )
    for (const f of FAIXAS_DE_IDADE)
      expect(corDaFatia(f.intensidade)).not.toMatch(/#|rgb|hsl/)
  })

  it("a barra é lida em voz alta com o nome e o número de cada faixa que tem criativo", () => {
    definirIdioma("pt")
    expect(
      descricaoDaBarra(barraDeIdade(distribuicao({ ate30: 2, acima365: 1 })))
    ).toBe("Idade dos criativos. Até 30 dias: 2, Mais de 1 ano: 1")
  })

  it("sem criativo, a leitura em voz alta diz que não há o que mostrar", () => {
    definirIdioma("pt")
    expect(descricaoDaBarra(barraDeIdade(distribuicao()))).toBe(
      "Nenhum criativo ativo para mostrar."
    )
  })

  it("as faixas têm nome nos três idiomas, para a legenda não depender só de cor", () => {
    definirIdioma("pt")
    expect(FAIXAS_DE_IDADE.map((f) => rotuloDaFaixa(f.id))).toEqual([
      "Até 30 dias",
      "31 a 90 dias",
      "91 a 180 dias",
      "181 a 365 dias",
      "Mais de 1 ano",
    ])
    definirIdioma("en")
    expect(rotuloDaFaixa("acima365")).toBe("Over 1 year")
    definirIdioma("es")
    expect(rotuloDaFaixa("acima365")).toBe("Más de 1 año")
  })

  it("a distribuição escrita (texto copiado) lista as cinco faixas, com zero onde não há", () => {
    definirIdioma("pt")
    expect(textoDaDistribuicao(distribuicao({ ate30: 2, de91a180: 3 }))).toBe(
      "Até 30 dias: 2, 31 a 90 dias: 0, 91 a 180 dias: 3, 181 a 365 dias: 0, Mais de 1 ano: 0"
    )
  })
})

describe("a entrada do funil do anunciante", () => {
  it("página: mostra o domínio e abre o endereço, que é http ou https", () => {
    definirIdioma("pt")
    expect(
      entradaParaMostrar({
        tipo: "pagina",
        url: "https://loja.com.br/oferta",
        dominio: "loja.com.br",
      })
    ).toEqual({
      tipo: "pagina",
      rotulo: "loja.com.br",
      url: "https://loja.com.br/oferta",
      semPagina: false,
      nota: null,
    })
  })

  it("página com endereço que não é http nem https não vira link", () => {
    expect(
      entradaParaMostrar({
        tipo: "pagina",
        url: "javascript:alert(1)",
        dominio: "loja.com.br",
      }).url
    ).toBeNull()
  })

  it("WhatsApp direto: sem página para ler e sem link", () => {
    definirIdioma("pt")
    const e = entradaParaMostrar({
      tipo: "whatsapp",
      url: "https://wa.me/5511999990000",
    })
    expect(e).toMatchObject({
      tipo: "whatsapp",
      rotulo: "WhatsApp direto",
      url: null,
      semPagina: true,
    })
  })

  it("checkout direto: só registrado, nunca aberto, com a plataforma quando se sabe", () => {
    definirIdioma("pt")
    const e = entradaParaMostrar({
      tipo: "checkout",
      url: "https://pay.hotmart.com/ABC",
      plataforma: "Hotmart",
    })
    expect(e.rotulo).toBe("Checkout direto (Hotmart)")
    expect(e.url).toBeNull()
    expect(e.semPagina).toBe(true)
    expect(e.nota).toMatch(/nunca aberto/)
  })

  it("checkout sem plataforma conhecida diz só Checkout direto, e nunca vira link", () => {
    definirIdioma("pt")
    for (const plataforma of [null, "", "   "]) {
      const e = entradaParaMostrar({
        tipo: "checkout",
        url: "https://pay.exemplo.com/x",
        plataforma,
      })
      expect(e.rotulo).toBe("Checkout direto")
      expect(e.url).toBeNull()
    }
  })

  it("só a página tem o que ler: WhatsApp e checkout são entrada sem página", () => {
    expect(
      entradaSemPagina({
        tipo: "pagina",
        url: "https://a.com",
        dominio: "a.com",
      })
    ).toBe(false)
    expect(entradaSemPagina({ tipo: "whatsapp", url: "https://wa.me/1" })).toBe(
      true
    )
    expect(
      entradaSemPagina({
        tipo: "checkout",
        url: "https://pay.x/1",
        plataforma: null,
      })
    ).toBe(true)
  })
})

describe("o resumo das métricas", () => {
  it("diz criativos ativos, criativo-dias, o mais antigo, os sustentados e as cópias", () => {
    definirIdioma("pt")
    expect(resumoDasMetricas(metricas())).toEqual([
      "12 criativos ativos",
      "2.160 criativo-dias",
      "mais antigo há 210 dias",
      "8 sustentados (90 dias ou mais)",
      "14 cópias",
    ])
    expect(DIAS_DO_SUSTENTADO).toBe(90)
  })

  it("singular quando é um só", () => {
    definirIdioma("pt")
    expect(
      resumoDasMetricas(
        metricas({
          criativosAtivos: 1,
          sustentados90: 1,
          copias: 1,
          maisAntigoDias: 1,
        })
      )
    ).toEqual([
      "1 criativo ativo",
      "2.160 criativo-dias",
      "mais antigo há 1 dia",
      "1 sustentado (90 dias ou mais)",
      "1 cópia",
    ])
  })

  it("sem a data do mais antigo, essa frase não entra", () => {
    definirIdioma("pt")
    expect(resumoDasMetricas(metricas({ maisAntigoDias: null }))).toHaveLength(
      4
    )
  })

  it("segue o idioma da tela", () => {
    definirIdioma("en")
    expect(resumoDasMetricas(metricas())[0]).toBe("12 active creatives")
  })

  it("os dias e os números saem no formato do idioma", () => {
    definirIdioma("pt")
    expect(diasEscritos(0)).toBe("0 dias")
    expect(diasEscritos(1)).toBe("1 dia")
    expect(diasEscritos(365)).toBe("365 dias")
    expect(diasEscritos(null)).toBe("-")
    expect(fmtInteiro(1234567)).toBe("1.234.567")
    definirIdioma("en")
    expect(fmtInteiro(1234567)).toBe("1,234,567")
  })
})

describe("os formatos do anunciante", () => {
  it("saem na ordem vídeo, imagem e carrossel, sem os que têm zero", () => {
    expect(formatosDoAnunciante({ video: 8, imagem: 3, carrossel: 0 })).toEqual(
      [
        { formato: "video", n: 8 },
        { formato: "imagem", n: 3 },
      ]
    )
    expect(formatosDoAnunciante({ video: 0, imagem: 0, carrossel: 2 })).toEqual(
      [{ formato: "carrossel", n: 2 }]
    )
    expect(formatosDoAnunciante({ video: 0, imagem: 0, carrossel: 0 })).toEqual(
      []
    )
  })
})

describe("resumoDaTransparencia: o que o Google mostrou do domínio da oferta", () => {
  const google = (extra: Partial<TransparenciaDoGoogle> = {}): TransparenciaDoGoogle => ({
    status: "ok",
    dominio: "marca.com.br",
    anuncios: 12,
    maisAntigoDias: 210,
    formatos: { texto: 4, imagem: 5, video: 3, outros: 0 },
    anunciantes: [{ nome: "Marca", anuncios: 12 }],
    url: "https://adstransparency.google.com/?region=BR&domain=marca.com.br",
    ...extra,
  })

  it("com anúncios diz quantos são e há quanto tempo o mais antigo aparece; o cartão pode pedir só o número", () => {
    definirIdioma("pt")
    expect(resumoDaTransparencia(google())).toBe("Anúncios no Google: 12, o mais antigo há 210 dias")
    expect(resumoDaTransparencia(google(), false)).toBe("Anúncios no Google: 12")
    expect(resumoDaTransparencia(google({ maisAntigoDias: null }))).toBe("Anúncios no Google: 12")
  })

  it("sem anúncios e não consultado são frases diferentes: o Google não mostrar nada não é o Google não ter respondido", () => {
    definirIdioma("pt")
    expect(resumoDaTransparencia(google({ status: "sem_anuncios", anuncios: 0, maisAntigoDias: null }))).toBe("Nenhum anúncio no Google")
    expect(resumoDaTransparencia(google({ status: "falhou", anuncios: 0, maisAntigoDias: null }))).toBe("Google: não consultado")
    definirIdioma("en")
    expect(resumoDaTransparencia(google({ status: "falhou" }))).toBe("Google: not checked")
  })
})
