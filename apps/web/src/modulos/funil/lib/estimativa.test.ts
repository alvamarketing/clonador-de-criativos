import { describe, expect, it } from "vitest"
import {
  FOLGA_DO_TETO_USD,
  ANUNCIOS_DA_PAGINA,
  ANUNCIOS_NA_BUSCA,
  ANUNCIOS_NA_BUSCA_PADRAO,
  ANUNCIOS_POR_CONCORRENTE,
  CONCORRENTES,
  OPCOES_PADRAO,
  TETO_DO_GASTO,
  anunciosNaBuscaPadraoDoModo,
  anunciosNaBuscaValidos,
  anunciosPorConcorrenteValidos,
  concorrentesValidos,
  custoDaEscolha,
  custoDoFunilExistente,
  etapasComCusto,
  excessoDoDia,
  gruposDoCusto,
  linhasDoCusto,
  modoComFases,
  situacaoDoFunil,
  tetoDoFunil,
} from "./estimativa"
import type { EstimativaDoFunil, EtapaDaEstimativa } from "./types"

const etapa = (id: string, usd: number): EtapaDaEstimativa => ({
  id,
  rotulo: `Etapa ${id}`,
  usd,
  detalhe: "",
})

const ETAPAS = [
  etapa("busca", 0.034),
  etapa("concorrentes", 0),
  etapa("varredura", 0.04),
  etapa("leitura", 0.025),
  etapa("anuncios", 0.87),
  etapa("sintese", 0.06),
]

function estimativa(extra: Partial<EstimativaDoFunil> = {}): EstimativaDoFunil {
  return {
    etapas: ETAPAS,
    totalUsd: 1.029,
    hojeUsd: 0.5,
    orcamentoUsdDia: 5,
    chaves: { apify: true, openrouter: true, jev: true },
    avisos: [],
    ...extra,
  }
}

const TUDO = { lerPaginas: true, sintese: true }

describe("as escolhas permitidas", () => {
  it("o padrão começa pela pessoa ou empresa: 50 anúncios da página, cinco ofertas, cruzar com o Google e as etapas ligadas", () => {
    expect(OPCOES_PADRAO).toEqual({
      concorrentes: 5,
      anuncios: true,
      anunciosPorConcorrente: 10,
      lerPaginas: true,
      sintese: true,
      modo: "pessoa",
      anunciosNaBusca: 50,
      cruzarComGoogle: true,
    })
    expect(CONCORRENTES).toContain(OPCOES_PADRAO.concorrentes)
    expect(ANUNCIOS_POR_CONCORRENTE).toContain(
      OPCOES_PADRAO.anunciosPorConcorrente
    )
    expect(ANUNCIOS_DA_PAGINA).toContain(OPCOES_PADRAO.anunciosNaBusca)
  })

  it("a busca de anúncios por palavra aceita 50, 100 e 200: o resto volta ao padrão, 100", () => {
    expect(ANUNCIOS_NA_BUSCA).toEqual([50, 100, 200])
    expect(ANUNCIOS_NA_BUSCA.map((n) => anunciosNaBuscaValidos(n))).toEqual([
      50, 100, 200,
    ])
    expect(
      [0, 10, 99, 150, 201, 1000, NaN].map((n) => anunciosNaBuscaValidos(n))
    ).toEqual([100, 100, 100, 100, 100, 100, 100])
  })

  it("os anúncios puxados da página aceitam 30, 50 e 100: o resto volta ao padrão, 50", () => {
    expect(ANUNCIOS_DA_PAGINA).toEqual([30, 50, 100])
    expect(
      ANUNCIOS_DA_PAGINA.map((n) => anunciosNaBuscaValidos(n, "pessoa"))
    ).toEqual([30, 50, 100])
    expect(
      [0, 10, 99, 150, 200, 1000, NaN].map((n) =>
        anunciosNaBuscaValidos(n, "pessoa")
      )
    ).toEqual([50, 50, 50, 50, 50, 50, 50])
  })

  it("cada modo tem a lista dele: 200 só vale por palavra e 30 só vale na página", () => {
    expect(anunciosNaBuscaValidos(200, "anuncios")).toBe(200)
    expect(anunciosNaBuscaValidos(200, "pessoa")).toBe(50)
    expect(anunciosNaBuscaValidos(30, "pessoa")).toBe(30)
    expect(anunciosNaBuscaValidos(30, "anuncios")).toBe(100)
  })

  it("o padrão de anúncios a buscar é 50 na pessoa e 100 por palavra (o Google vale o de palavra)", () => {
    expect(ANUNCIOS_NA_BUSCA_PADRAO).toEqual({ anuncios: 100, pessoa: 50 })
    expect(anunciosNaBuscaPadraoDoModo("pessoa")).toBe(50)
    expect(anunciosNaBuscaPadraoDoModo("anuncios")).toBe(100)
    expect(anunciosNaBuscaPadraoDoModo("google")).toBe(100)
    expect(anunciosNaBuscaPadraoDoModo(undefined)).toBe(100)
  })

  it("Pessoa e Anúncios se pagam em duas fases; o Google, não", () => {
    expect(modoComFases("pessoa")).toBe(true)
    expect(modoComFases("anuncios")).toBe(true)
    expect(modoComFases("google")).toBe(false)
    expect(modoComFases(undefined)).toBe(false)
  })

  it("número fora das listas volta ao padrão, e o das listas passa", () => {
    expect(CONCORRENTES).toEqual([3, 5, 8, 20])
    expect(CONCORRENTES.map(concorrentesValidos)).toEqual([3, 5, 8, 20])
    expect([0, 1, 4, 9, 19, 21, 100, NaN].map(concorrentesValidos)).toEqual([
      5, 5, 5, 5, 5, 5, 5, 5,
    ])
    expect(ANUNCIOS_POR_CONCORRENTE.map(anunciosPorConcorrenteValidos)).toEqual(
      [5, 10, 15, 30]
    )
    expect([0, 7, 31, 100].map(anunciosPorConcorrenteValidos)).toEqual([
      10, 10, 10, 10,
    ])
  })
})

describe("o custo por etapa", () => {
  it("só as etapas que custam entram nas linhas do detalhe, na ordem da estimativa", () => {
    expect(etapasComCusto(ETAPAS).map((e) => e.id)).toEqual([
      "busca",
      "varredura",
      "leitura",
      "anuncios",
      "sintese",
    ])
    expect(linhasDoCusto(estimativa())).toEqual([
      { rotulo: "Etapa busca", usd: 0.034 },
      { rotulo: "Etapa varredura", usd: 0.04 },
      { rotulo: "Etapa leitura", usd: 0.025 },
      { rotulo: "Etapa anuncios", usd: 0.87 },
      { rotulo: "Etapa sintese", usd: 0.06 },
    ])
  })

  it("sem nenhuma etapa que custe, não há linha", () => {
    expect(linhasDoCusto({ etapas: [etapa("concorrentes", 0)] })).toEqual([])
    expect(linhasDoCusto({ etapas: [] })).toEqual([])
  })
})

describe("o teto do gasto", () => {
  it("é o maior entre 1,5 vez a estimativa e a estimativa mais US$ 0,30, a mesma conta do servidor", () => {
    expect(TETO_DO_GASTO).toBe(1.5)
    expect(FOLGA_DO_TETO_USD).toBe(0.3)
    // funil grande: 1,5 vez vale mais que a folga
    expect(tetoDoFunil(1.03)).toBeCloseTo(1.545, 6)
    expect(tetoDoFunil(2)).toBeCloseTo(3, 6)
    expect(tetoDoFunil(0.7543)).toBeCloseTo(1.13145, 6)
  })

  it("funil pequeno: a folga de US$ 0,30 vale mais que meia estimativa", () => {
    expect(tetoDoFunil(0.0885)).toBeCloseTo(0.3885, 6)
    expect(tetoDoFunil(0.5)).toBeCloseTo(0.8, 6)
  })

  it("no ponto de virada (estimativa de US$ 0,60) as duas contas dão o mesmo teto", () => {
    expect(tetoDoFunil(0.6)).toBeCloseTo(0.9, 6)
  })

  it("estimativa zero ainda tem a folga", () => {
    expect(tetoDoFunil(0)).toBeCloseTo(0.3, 6)
  })
})

describe("o que a estimativa diz sobre poder pedir", () => {
  it("sem estimativa ainda, o pedido fica bloqueado e sem aviso", () => {
    expect(situacaoDoFunil(undefined, TUDO)).toEqual({
      faltam: [],
      excesso: 0,
      bloqueado: true,
      fase2PassaLimite: false,
    })
  })

  it("com as chaves e o limite do dia, pode pedir", () => {
    expect(situacaoDoFunil(estimativa(), TUDO)).toEqual({
      faltam: [],
      excesso: 0,
      bloqueado: false,
      fase2PassaLimite: false,
    })
  })

  it("sem a chave do Apify, bloqueia, mesmo sem nenhuma etapa de IA", () => {
    const e = estimativa({
      chaves: { apify: false, openrouter: true, jev: true },
    })
    expect(
      situacaoDoFunil(e, { lerPaginas: false, sintese: false })
    ).toMatchObject({ faltam: ["Apify"], bloqueado: true })
  })

  it("a chave do OpenRouter só faz falta com leitura ou comparação ligadas", () => {
    const e = estimativa({
      chaves: { apify: true, openrouter: false, jev: true },
    })
    expect(situacaoDoFunil(e, TUDO)).toMatchObject({
      faltam: ["OpenRouter"],
      bloqueado: true,
    })
    expect(
      situacaoDoFunil(e, { lerPaginas: true, sintese: false }).faltam
    ).toEqual(["OpenRouter"])
    expect(
      situacaoDoFunil(e, { lerPaginas: false, sintese: true }).faltam
    ).toEqual(["OpenRouter"])
    expect(
      situacaoDoFunil(e, { lerPaginas: false, sintese: false })
    ).toMatchObject({ faltam: [], bloqueado: false })
  })

  it("sem as duas chaves, lista as duas, na ordem Apify e OpenRouter", () => {
    const e = estimativa({
      chaves: { apify: false, openrouter: false, jev: true },
    })
    expect(situacaoDoFunil(e, TUDO).faltam).toEqual(["Apify", "OpenRouter"])
  })

  it("sem a chave do Jev não bloqueia, e a tela não cria aviso próprio (o aviso, no modo Google, vem do servidor)", () => {
    const e = estimativa({
      chaves: { apify: true, openrouter: true, jev: false },
    })
    const s = situacaoDoFunil(e, TUDO)
    expect(s).toMatchObject({ faltam: [], bloqueado: false })
    expect(s).not.toHaveProperty("semJev")
  })

  it("passar do limite do dia bloqueia e diz quanto passa", () => {
    const e = estimativa({ hojeUsd: 4.5, totalUsd: 1.03, orcamentoUsdDia: 5 })
    const s = situacaoDoFunil(e, TUDO)
    expect(s.bloqueado).toBe(true)
    expect(s.excesso).toBeCloseTo(0.53, 6)
  })

  it("no modo Google o limite do dia confere o total", () => {
    const e = estimativa({
      hojeUsd: 4.5,
      totalUsd: 1.03,
      fase1Usd: null,
      fase2Usd: null,
      orcamentoUsdDia: 5,
    })
    expect(situacaoDoFunil(e, { ...TUDO, modo: "google" })).toMatchObject({
      bloqueado: true,
      fase2PassaLimite: false,
    })
  })

  it("caber exatamente no limite não bloqueia, mesmo com a conta de ponto flutuante (0,1 + 0,2 contra 0,3)", () => {
    expect(
      situacaoDoFunil(
        estimativa({ hojeUsd: 0.1, totalUsd: 0.2, orcamentoUsdDia: 0.3 }),
        TUDO
      )
    ).toMatchObject({ excesso: 0, bloqueado: false })
    expect(
      situacaoDoFunil(
        estimativa({ hojeUsd: 3.97, totalUsd: 1.03, orcamentoUsdDia: 5 }),
        TUDO
      )
    ).toMatchObject({ excesso: 0, bloqueado: false })
  })
})

describe("o que o clique autoriza no modo Anúncios: a Fase 1", () => {
  const ANUNCIOS = { ...TUDO, modo: "anuncios" as const }
  /** Fase 1 de US$ 0,58 e funil inteiro de US$ 0,75. */
  const e = (extra: Partial<EstimativaDoFunil> = {}) =>
    estimativa({ totalUsd: 0.75, fase1Usd: 0.58, fase2Usd: 0.17, ...extra })

  it("a Fase 1 cabe no limite: pode pedir, mesmo que o funil inteiro não coubesse", () => {
    const s = situacaoDoFunil(e({ hojeUsd: 0.3, orcamentoUsdDia: 1 }), ANUNCIOS)
    expect(s.excesso).toBe(0)
    expect(s.bloqueado).toBe(false)
  })

  it("nesse caso a Fase 2 vira só um aviso suave, sem bloquear nada", () => {
    const s = situacaoDoFunil(e({ hojeUsd: 0.3, orcamentoUsdDia: 1 }), ANUNCIOS)
    expect(s.fase2PassaLimite).toBe(true)
    expect(s.bloqueado).toBe(false)
  })

  it("a Fase 1 e a Fase 2 cabem: sem bloqueio e sem aviso", () => {
    expect(
      situacaoDoFunil(e({ hojeUsd: 0, orcamentoUsdDia: 5 }), ANUNCIOS)
    ).toMatchObject({ bloqueado: false, fase2PassaLimite: false })
  })

  it("a Fase 1 não cabe: bloqueia, diz quanto passa dela, e o aviso da Fase 2 não repete o problema", () => {
    const s = situacaoDoFunil(e({ hojeUsd: 0.8, orcamentoUsdDia: 1 }), ANUNCIOS)
    expect(s.bloqueado).toBe(true)
    expect(s.excesso).toBeCloseTo(0.38, 6)
    expect(s.fase2PassaLimite).toBe(false)
  })

  it("a Fase 1 cabe exatamente no limite", () => {
    expect(
      situacaoDoFunil(e({ hojeUsd: 0.42, orcamentoUsdDia: 1 }), ANUNCIOS)
    ).toMatchObject({ excesso: 0, bloqueado: false })
  })

  it("sem a divisão em fases (servidor sem fase1Usd), vale o total, como no modo Google", () => {
    const s = situacaoDoFunil(
      e({ fase1Usd: null, fase2Usd: null, hojeUsd: 0.3, orcamentoUsdDia: 1 }),
      ANUNCIOS
    )
    expect(s.excesso).toBeCloseTo(0.05, 6)
    expect(s.bloqueado).toBe(true)
    expect(s.fase2PassaLimite).toBe(false)
  })

  it("chave que falta continua bloqueando", () => {
    const sem = e({ chaves: { apify: false, openrouter: true, jev: true } })
    expect(situacaoDoFunil(sem, ANUNCIOS)).toMatchObject({
      faltam: ["Apify"],
      bloqueado: true,
    })
  })
})

/** O funil de anúncios: a Fase 1 é a busca dos anúncios, e a Fase 2 é o resto. */
const ETAPAS_EM_FASES: EtapaDaEstimativa[] = [
  { ...etapa("anuncios", 0.58), fase: 1 },
  { ...etapa("varredura", 0.04), fase: 2 },
  { ...etapa("leitura", 0.03), fase: 2 },
  { ...etapa("cruzamento", 0.0385), fase: 2 },
  { ...etapa("sintese", 0.06), fase: 2 },
]

describe("o custo separado em fases (modo Anúncios)", () => {
  const e = {
    etapas: ETAPAS_EM_FASES,
    fase1Usd: 0.58,
    fase2Usd: 0.1685,
  }

  it("separa a Fase 1 da Fase 2, cada uma com o subtotal que o servidor mandou e as etapas que a formam", () => {
    const grupos = gruposDoCusto(e)
    expect(grupos?.map((g) => [g.fase, g.subtotalUsd])).toEqual([
      [1, 0.58],
      [2, 0.1685],
    ])
    expect(grupos?.[0]?.linhas.map((l) => l.rotulo)).toEqual(["Etapa anuncios"])
    expect(grupos?.[1]?.linhas.map((l) => l.rotulo)).toEqual([
      "Etapa varredura",
      "Etapa leitura",
      "Etapa cruzamento",
      "Etapa sintese",
    ])
  })

  it("etapa de custo zero não ganha linha dentro da fase", () => {
    const grupos = gruposDoCusto({
      ...e,
      etapas: [...ETAPAS_EM_FASES, { ...etapa("escolha", 0), fase: 2 }],
    })
    expect(grupos?.[1]?.linhas.map((l) => l.rotulo)).not.toContain(
      "Etapa escolha"
    )
  })

  it("no modo Google não há fase nem subtotal: a janela mostra uma lista só", () => {
    expect(
      gruposDoCusto({ etapas: ETAPAS, fase1Usd: null, fase2Usd: null })
    ).toBeNull()
    expect(gruposDoCusto({ etapas: ETAPAS })).toBeNull()
    expect(
      gruposDoCusto({ etapas: ETAPAS, fase1Usd: 0.5, fase2Usd: null })
    ).toBeNull()
  })

  it("Fase 1 com custo zero (anúncios já pagos) continua sendo um grupo", () => {
    expect(
      gruposDoCusto({ etapas: ETAPAS_EM_FASES, fase1Usd: 0, fase2Usd: 0.17 })
    ).toHaveLength(2)
  })
})

describe("o custo de um funil que já existe", () => {
  const e = {
    etapas: ETAPAS_EM_FASES,
    totalUsd: 0.7485,
    fase1Usd: 0.58,
    fase2Usd: 0.1685,
  }

  it("na pausa da escolha só a Fase 1 entra: a Fase 2 depende de quem for marcado, e o custo dela vem da faixa da escolha", () => {
    const c = custoDoFunilExistente(e, { estado: "aguardando", gastoUsd: 0.58 })
    expect(c.faltaGastarUsd).toBe(0)
    expect(c.gastoUsd).toBe(0.58)
    expect(c.totalUsd).toBe(0.58)
    expect(c.grupos?.map((g) => g.fase)).toEqual([1])
    expect(c.linhas.map((l) => l.rotulo)).toEqual(["Etapa anuncios"])
  })

  it("enquanto anda, falta o que a estimativa tem e o funil ainda não gastou", () => {
    const c = custoDoFunilExistente(e, { estado: "lendo", gastoUsd: 0.65 })
    expect(c.faltaGastarUsd).toBeCloseTo(0.0985, 6)
  })

  it("gasto acima da estimativa não deixa o que falta ficar negativo", () => {
    expect(
      custoDoFunilExistente(e, { estado: "lendo", gastoUsd: 2 }).faltaGastarUsd
    ).toBe(0)
  })

  it("funil que terminou (pronto, falhou ou cancelado) não tem o que gastar", () => {
    for (const estado of ["pronto", "falhou", "cancelado"] as const)
      expect(
        custoDoFunilExistente(e, { estado, gastoUsd: 0.3 }).faltaGastarUsd
      ).toBe(0)
  })

  it("no modo Google não há grupos, e o que falta é a estimativa menos o gasto", () => {
    const c = custoDoFunilExistente(
      { etapas: ETAPAS, totalUsd: 1.029 },
      { estado: "anuncios", gastoUsd: 0.1 }
    )
    expect(c.grupos).toBeNull()
    expect(c.faltaGastarUsd).toBeCloseTo(0.929, 6)
    expect(c.linhas).toHaveLength(5)
  })
})

describe("quanto passa do limite do dia", () => {
  it("é zero quando cabe, mesmo exatamente no limite, e diz o excesso quando passa", () => {
    expect(excessoDoDia(0.1, 0.2, 0.3)).toBe(0)
    expect(excessoDoDia(3.97, 1.03, 5)).toBe(0)
    expect(excessoDoDia(4.5, 1.03, 5)).toBeCloseTo(0.53, 6)
  })
})

describe("o custo na pausa da escolha, para os marcados", () => {
  const e = {
    etapas: ETAPAS_EM_FASES,
    fase1Usd: 0.58,
    fase2Usd: 0.1685,
  }
  const fase2 = {
    fase2Usd: 0.1,
    hojeUsd: 0.8,
    orcamentoUsdDia: 1,
    passaLimite: true,
  }

  it("o subtotal e o total vêm do servidor, calculados para quem está marcado", () => {
    const c = custoDaEscolha(e, { gastoUsd: 0.58 }, fase2)
    expect(c.fase2Usd).toBe(0.1)
    expect(c.totalUsd).toBeCloseTo(0.68, 6)
    expect(c.grupos?.map((g) => [g.fase, g.subtotalUsd])).toEqual([
      [1, 0.58],
      [2, 0.1],
    ])
  })

  it("o limite do dia e o aviso são os que o servidor calculou, não os da estimativa do formulário", () => {
    const c = custoDaEscolha(e, { gastoUsd: 0.58 }, fase2)
    expect(c.hojeUsd).toBe(0.8)
    expect(c.orcamentoUsdDia).toBe(1)
    expect(c.passaLimite).toBe(true)
    expect(
      custoDaEscolha(e, { gastoUsd: 0.58 }, { ...fase2, passaLimite: false })
        .passaLimite
    ).toBe(false)
  })

  it("as etapas da Fase 2 só dizem o que cobrem, sem valor: o valor de cada uma é o do número de concorrentes pedido, não o dos marcados", () => {
    const c = custoDaEscolha(e, { gastoUsd: 0.58 }, fase2)
    const doisValores = c.grupos?.[1]?.linhas ?? []
    expect(doisValores.map((l) => l.rotulo)).toEqual([
      "Etapa varredura",
      "Etapa leitura",
      "Etapa cruzamento",
      "Etapa sintese",
    ])
    expect(doisValores.every((l) => l.usd === undefined)).toBe(true)
    // a Fase 1 já foi paga e mantém os valores
    expect(c.grupos?.[0]?.linhas.every((l) => typeof l.usd === "number")).toBe(
      true
    )
  })

  it("marcar menos muda o subtotal e o total junto", () => {
    const poucos = custoDaEscolha(
      e,
      { gastoUsd: 0.58 },
      { ...fase2, fase2Usd: 0.05 }
    )
    const muitos = custoDaEscolha(
      e,
      { gastoUsd: 0.58 },
      { ...fase2, fase2Usd: 0.17 }
    )
    expect(muitos.fase2Usd - poucos.fase2Usd).toBeCloseTo(0.12, 6)
    expect(muitos.totalUsd - poucos.totalUsd).toBeCloseTo(0.12, 6)
  })

  it("sem a estimativa geral (ainda carregando), o custo dos marcados já aparece, só sem a lista de etapas", () => {
    const c = custoDaEscolha(null, { gastoUsd: 0.58 }, fase2)
    expect(c.grupos).toBeNull()
    expect(c.linhas).toEqual([])
    expect(c.fase2Usd).toBe(0.1)
    expect(c.totalUsd).toBeCloseTo(0.68, 6)
  })
})

/**
 * O modo Pessoa: Fase 1 é puxar os anúncios da página (50 anúncios a US$ 0,0058 cada); Fase 2 é varrer e ler as páginas das ofertas
 * marcadas, consultar o Transparency Center do Google e resumir. Os valores são os do contrato (estimativa de teto, não medição).
 */
describe("o custo do modo Pessoa, em duas fases", () => {
  const PESSOA = { ...TUDO, modo: "pessoa" as const }
  const ETAPAS_DA_PESSOA: EtapaDaEstimativa[] = [
    { ...etapa("colhendo", 0.29), fase: 1 },
    { ...etapa("varrendo", 0.05), fase: 2 },
    { ...etapa("lendo", 0.026), fase: 2 },
    { ...etapa("cruzando", 0.2), fase: 2 },
    { ...etapa("sintetizando", 0.08), fase: 2 },
  ]
  const e = (extra: Partial<EstimativaDoFunil> = {}) =>
    estimativa({
      etapas: ETAPAS_DA_PESSOA,
      totalUsd: 0.646,
      fase1Usd: 0.29,
      fase2Usd: 0.356,
      ...extra,
    })

  it("a janela do cifrão separa a Fase 1 (anúncios da página) da Fase 2 (o resto), cada uma com o subtotal do servidor", () => {
    const grupos = gruposDoCusto(e())
    expect(grupos?.map((g) => [g.fase, g.subtotalUsd])).toEqual([
      [1, 0.29],
      [2, 0.356],
    ])
    expect(grupos?.[0]?.linhas.map((l) => l.rotulo)).toEqual(["Etapa colhendo"])
    expect(grupos?.[1]?.linhas.map((l) => l.rotulo)).toEqual([
      "Etapa varrendo",
      "Etapa lendo",
      "Etapa cruzando",
      "Etapa sintetizando",
    ])
  })

  it("o clique autoriza só a Fase 1: ela cabe no limite do dia mesmo que o funil inteiro não coubesse", () => {
    const s = situacaoDoFunil(e({ hojeUsd: 0.5, orcamentoUsdDia: 1 }), PESSOA)
    expect(s.excesso).toBe(0)
    expect(s.bloqueado).toBe(false)
    expect(s.fase2PassaLimite).toBe(true)
  })

  it("a Fase 1 que não cabe no limite bloqueia, e o aviso da Fase 2 não aparece junto", () => {
    const s = situacaoDoFunil(e({ hojeUsd: 0.8, orcamentoUsdDia: 1 }), PESSOA)
    expect(s.excesso).toBeCloseTo(0.09, 6)
    expect(s.bloqueado).toBe(true)
    expect(s.fase2PassaLimite).toBe(false)
  })

  it("com o funil inteiro dentro do limite, não há aviso nenhum", () => {
    expect(
      situacaoDoFunil(e({ hojeUsd: 0, orcamentoUsdDia: 5 }), PESSOA)
    ).toMatchObject({ excesso: 0, bloqueado: false, fase2PassaLimite: false })
  })

  it("falta chave de IA bloqueia só quando há leitura ou resumo ligados", () => {
    const semOpenRouter = e({
      chaves: { apify: true, openrouter: false, jev: true },
    })
    expect(situacaoDoFunil(semOpenRouter, PESSOA).faltam).toEqual([
      "OpenRouter",
    ])
    expect(
      situacaoDoFunil(semOpenRouter, {
        modo: "pessoa",
        lerPaginas: false,
        sintese: false,
      }).faltam
    ).toEqual([])
  })

  it("na pausa da escolha só a Fase 1 entra no custo do funil que existe, e nada falta gastar", () => {
    const c = custoDoFunilExistente(e(), {
      estado: "aguardando",
      gastoUsd: 0.29,
    })
    expect(c.totalUsd).toBe(0.29)
    expect(c.grupos?.map((g) => g.fase)).toEqual([1])
    expect(c.faltaGastarUsd).toBe(0)
  })

  it("na consulta ao Google Transparency (cruzando), falta o que a estimativa tem e o funil ainda não gastou", () => {
    const c = custoDoFunilExistente(e(), { estado: "cruzando", gastoUsd: 0.4 })
    expect(c.faltaGastarUsd).toBeCloseTo(0.246, 6)
    expect(c.grupos?.map((g) => g.fase)).toEqual([1, 2])
  })

  it("na escolha, o total é a Fase 1 mais a Fase 2 dos marcados, e as etapas da Fase 2 só dizem o que cobrem", () => {
    const c = custoDaEscolha(
      e(),
      { gastoUsd: 0.29 },
      {
        fase2Usd: 0.12,
        hojeUsd: 0.3,
        orcamentoUsdDia: 1,
        passaLimite: false,
      }
    )
    expect(c.totalUsd).toBeCloseTo(0.41, 6)
    expect(c.grupos?.map((g) => [g.fase, g.subtotalUsd])).toEqual([
      [1, 0.29],
      [2, 0.12],
    ])
    expect(c.grupos?.[1]?.linhas.every((l) => l.usd === undefined)).toBe(true)
  })
})
