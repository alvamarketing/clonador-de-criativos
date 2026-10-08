import { beforeAll, describe, expect, it } from "vitest"
import { carregarModulos } from "../../modulos"
import { ANUNCIOS_NA_BUSCA_PADRAO, ANUNCIOS_NA_PAGINA_OPCOES, ANUNCIOS_NA_PAGINA_PADRAO, ANUNCIOS_POR_CONCORRENTE_PADRAO, CONCORRENTES_MAX, custoDaBusca, custoDaLeitura, custoDaSintese, custoDaVarredura, custoDosAnuncios, custoDosAnunciosDaPagina, custoDosAnunciosPorPalavra, estimarFase2, estimarFunil, PISO_DA_VARREDURA_USD, resultadosDaBusca, tetoDoFunil } from "./estimativa"
import type { OpcoesDoFunil } from "./schema"
import { custoDaTransparencia } from "./transparencia"

const TUDO: OpcoesDoFunil = { concorrentes: 5, anuncios: true, anunciosPorConcorrente: ANUNCIOS_POR_CONCORRENTE_PADRAO, lerPaginas: true, sintese: true }

describe("estimativa do funil", () => {
  beforeAll(async () => {
    // Os rótulos vêm do dicionário do módulo, que entra quando o módulo é carregado.
    await carregarModulos(["pesquisa", "funil"])
  })

  it("o padrão são 10 anúncios por concorrente, e cinco concorrentes com tudo ligado cabem no limite diário padrão (US$ 1)", () => {
    expect(ANUNCIOS_POR_CONCORRENTE_PADRAO).toBe(10)
    const { totalUsd } = estimarFunil(TUDO)
    expect(totalUsd).toBeCloseTo(0.7543, 3)
    expect(totalUsd).toBeLessThan(1)
    // com os 15 de antes o funil passava do limite diário padrão
    expect(estimarFunil({ ...TUDO, anunciosPorConcorrente: 15 }).totalUsd).toBeGreaterThan(1)
  })

  it("cada etapa usa as constantes da Pesquisa", () => {
    // a busca soma a classificação do Jev de cada um dos 30 resultados (US$ 0,00015 cada, cerca de US$ 0,0045)
    expect(custoDaBusca()).toBeCloseTo(0.034 + 30 * 0.00015, 4)
    expect(custoDaLeitura(5)).toBeCloseTo(0.0258, 4)
    // 10 anúncios por concorrente, o dobro pedido na busca por site, a US$ 0,0058 cada, e nenhuma leitura de cada anúncio
    expect(custoDosAnuncios(5, 10)).toBeCloseTo(5 * 10 * 2 * 0.0058, 4)
    expect(custoDaSintese()).toBeCloseTo(0.06, 4)
    const { etapas, totalUsd } = estimarFunil(TUDO)
    expect(etapas.map((e) => e.id)).toEqual(["buscando", "varrendo", "lendo", "anuncios", "sintetizando"])
    expect(totalUsd).toBeCloseTo(etapas.reduce((s, e) => s + e.usd, 0), 4)
  })

  it("o máximo é 20 concorrentes, e a busca pede resultados de sobra: 30 até 8 concorrentes e 50 (o máximo da Pesquisa) acima disso", () => {
    expect(CONCORRENTES_MAX).toBe(20)
    for (const n of [1, 3, 5, 8]) expect(resultadosDaBusca(n), `${n} concorrentes`).toBe(30)
    for (const n of [9, 12, 20]) expect(resultadosDaBusca(n), `${n} concorrentes`).toBe(50)
  })

  it("a busca de 50 resultados custa as 5 páginas de resultado e de anúncios pagos mais a classificação proporcional do Jev", () => {
    // 5 páginas de resultado (US$ 0,001 + 5 x 0,0045), 5 de anúncios pagos (5 x 0,0065) e 50 classificações (50 x 0,00015)
    expect(custoDaBusca(50)).toBeCloseTo(0.001 + 5 * 0.0045 + 5 * 0.0065 + 50 * 0.00015, 4)
    expect(custoDaBusca(50)).toBeCloseTo(0.0635, 4)
    expect(custoDaBusca(30)).toBeCloseTo(0.0385, 4)
    expect(custoDaBusca()).toBe(custoDaBusca(30))
  })

  it("a síntese custa US$ 0,06 até 8 funis e cresce US$ 0,003 por funil a mais: 20 funis ficam em US$ 0,096", () => {
    expect(custoDaSintese()).toBeCloseTo(0.06, 4)
    for (const n of [2, 5, 8]) expect(custoDaSintese(n), `${n} funis`).toBeCloseTo(0.06, 4)
    expect(custoDaSintese(9)).toBeCloseTo(0.063, 4)
    expect(custoDaSintese(12)).toBeCloseTo(0.072, 4)
    expect(custoDaSintese(20)).toBeCloseTo(0.096, 4)
  })

  it("20 concorrentes com 10 anúncios cada: busca de 50, varredura de 20 páginas, leitura de 20, anúncios de 20 e a síntese de 20 funis", () => {
    const { etapas, totalUsd } = estimarFunil({ ...TUDO, concorrentes: 20 })
    expect(etapas.map((e) => [e.id, e.usd])).toEqual([
      ["buscando", 0.0635],
      // 20 páginas a US$ 0,008 passam do piso de US$ 0,05
      ["varrendo", 0.16],
      ["lendo", 0.103],
      ["anuncios", 2.32],
      ["sintetizando", 0.096],
    ])
    expect(totalUsd).toBeCloseTo(2.7425, 4)
    // a escolha é "até N": a tela mostra o máximo que o funil pode custar, e as etapas dizem "até"
    expect(etapas[0]!.detalhe).toBe("Busca de 50 resultados, com os anúncios pagos do Google, para até 20 concorrentes")
    expect(etapas[1]!.detalhe).toBe("até 20 páginas: texto, links e print")
    expect(etapas[2]!.detalhe).toBe("até 20 páginas, com o print")
    expect(etapas[3]!.detalhe).toBe("até 20 concorrentes, até 10 anúncios cada, sem a leitura de cada anúncio")
    expect(etapas[4]!.detalhe).toBe("Uma chamada ao modelo forte, para comparar até 20 funis")
    // o teto do funil de 20 é 1,5 vez a estimativa
    expect(tetoDoFunil(totalUsd)).toBeCloseTo(totalUsd * 1.5, 4)
  })

  it("a varredura tem um piso: o Apify cobra o navegador por execução, quase sem depender do número de páginas", () => {
    expect(PISO_DA_VARREDURA_USD).toBe(0.05)
    // 5 páginas custaram US$ 0,0485 de verdade (5 de outubro de 2026), e US$ 0,008 por página dava 0,04
    for (const paginas of [1, 2, 5, 6]) expect(custoDaVarredura(paginas), `${paginas} páginas`).toBe(0.05)
    // com mais páginas, vale o preço por página
    expect(custoDaVarredura(8)).toBeCloseTo(0.064, 4)
  })

  it("sem anúncios o funil custa cerca de US$ 0,17, e etapa desligada custa zero e diz que está desligada", () => {
    const { etapas, totalUsd } = estimarFunil({ ...TUDO, anuncios: false })
    expect(totalUsd).toBeCloseTo(0.1743, 3)
    expect(etapas.find((e) => e.id === "anuncios")).toMatchObject({ usd: 0, detalhe: "Desligada" })
    const minimo = estimarFunil({ ...TUDO, anuncios: false, lerPaginas: false, sintese: false })
    expect(minimo.totalUsd).toBeCloseTo(0.0385 + 0.05, 4)
    expect(minimo.etapas.filter((e) => e.usd === 0).map((e) => e.id)).toEqual(["lendo", "anuncios", "sintetizando"])
  })

  it("o custo cresce com os concorrentes e com os anúncios por concorrente", () => {
    const base = estimarFunil(TUDO).totalUsd
    expect(estimarFunil({ ...TUDO, concorrentes: 8 }).totalUsd).toBeGreaterThan(base)
    expect(estimarFunil({ ...TUDO, anunciosPorConcorrente: 30 }).totalUsd).toBeGreaterThan(base)
    expect(estimarFunil({ ...TUDO, concorrentes: 1, anunciosPorConcorrente: 5 }).totalUsd).toBeLessThan(base)
  })
})

describe("estimativa do modo anuncios, em duas fases", () => {
  beforeAll(async () => {
    await carregarModulos(["pesquisa", "funil"])
  })

  const ANUNCIOS: OpcoesDoFunil = { ...TUDO, modo: "anuncios", anunciosNaBusca: 100, cruzarComGoogle: true }

  it("o padrão são 100 anúncios, a US$ 0,0058 cada pelo preço publicado, e a Fase 1 custa só a busca de anúncios", () => {
    expect(ANUNCIOS_NA_BUSCA_PADRAO).toBe(100)
    expect(custoDosAnunciosPorPalavra(100)).toBeCloseTo(0.58, 4)
    expect(custoDosAnunciosPorPalavra(50)).toBeCloseTo(0.29, 4)
    expect(custoDosAnunciosPorPalavra(200)).toBeCloseTo(1.16, 4)
    const { fase1Usd } = estimarFunil(ANUNCIOS)
    expect(fase1Usd).toBeCloseTo(0.58, 4)
  })

  it("cinco concorrentes com tudo ligado: Fase 1 de US$ 0,58, Fase 2 de cerca de US$ 0,17 e total de cerca de US$ 0,75", () => {
    const { etapas, totalUsd, fase1Usd, fase2Usd } = estimarFunil(ANUNCIOS)
    expect(etapas.map((e) => [e.id, e.fase])).toEqual([["colhendo", 1], ["varrendo", 2], ["lendo", 2], ["cruzando", 2], ["sintetizando", 2]])
    // varredura (piso de US$ 0,05), leitura, a busca no Google (US$ 0,0385) e a comparação
    expect(etapas.map((e) => e.usd)).toEqual([0.58, 0.05, custoDaLeitura(5), 0.0385, 0.06])
    expect(fase2Usd).toBeCloseTo(0.05 + custoDaLeitura(5) + 0.0385 + 0.06, 4)
    expect(totalUsd).toBeCloseTo(0.7543, 3)
    expect(fase1Usd! + fase2Usd!).toBeCloseTo(totalUsd, 4)
    expect(totalUsd).toBeLessThan(1)
  })

  it("com 200 anúncios o funil passa do limite diário padrão (US$ 1), e a pessoa vê os dois valores", () => {
    const { totalUsd, fase1Usd, fase2Usd } = estimarFunil({ ...ANUNCIOS, anunciosNaBusca: 200 })
    expect(fase1Usd).toBeCloseTo(1.16, 4)
    expect(fase2Usd).toBeCloseTo(0.1743, 3)
    expect(totalUsd).toBeCloseTo(1.3343, 3)
  })

  it("etapa desligada custa zero e diz que está desligada, e continua na Fase 2", () => {
    const { etapas, fase2Usd } = estimarFunil({ ...ANUNCIOS, lerPaginas: false, cruzarComGoogle: false, sintese: false })
    expect(etapas.filter((e) => e.usd === 0).map((e) => [e.id, e.fase, e.detalhe])).toEqual([["lendo", 2, "Desligada"], ["cruzando", 2, "Desligada"], ["sintetizando", 2, "Desligada"]])
    expect(fase2Usd).toBe(0.05)
  })

  it("o cruzamento é ligado quando a opção falta, e os rótulos e detalhes vêm traduzidos", () => {
    const { cruzarComGoogle: _, ...semOpcao } = ANUNCIOS
    expect(estimarFunil(semOpcao).etapas.find((e) => e.id === "cruzando")!.usd).toBeCloseTo(0.0385, 4)
    const { etapas } = estimarFunil(ANUNCIOS)
    expect(etapas[0]).toMatchObject({ rotulo: "Anúncios da Meta pela palavra", detalhe: "100 anúncios no ar da Meta pela palavra, sem a leitura de cada anúncio" })
    expect(etapas[3]!.detalhe).toBe("Uma busca no Google da mesma palavra (30 resultados), só para marcar quem aparece lá")
  })

  it("o modo google não muda: sem fases nas etapas e com as duas fases nulas", () => {
    const r = estimarFunil(TUDO)
    expect(r.fase1Usd).toBeNull()
    expect(r.fase2Usd).toBeNull()
    expect(r.etapas.every((e) => !("fase" in e))).toBe(true)
    expect(estimarFunil({ ...TUDO, modo: "google" }).totalUsd).toBe(r.totalUsd)
  })

  it("a Fase 2 da confirmação conta só quem tem página: WhatsApp e checkout não são varridos nem lidos", () => {
    expect(estimarFase2(ANUNCIOS, 5, 5)).toBeCloseTo(estimarFunil(ANUNCIOS).fase2Usd!, 4)
    // 5 escolhidos, nenhum com página: sobram a busca do cruzamento e a comparação
    expect(estimarFase2(ANUNCIOS, 5, 0)).toBeCloseTo(0.0385 + 0.06, 4)
    expect(estimarFase2({ ...ANUNCIOS, cruzarComGoogle: false, sintese: false }, 3, 0)).toBe(0)
    expect(estimarFase2({ ...ANUNCIOS, lerPaginas: false }, 2, 2)).toBeCloseTo(0.05 + 0.0385 + 0.06, 4)
  })
})

describe("teto do funil", () => {
  it("é o maior entre 1,5 vez a estimativa e a estimativa mais US$ 0,30: o funil pequeno também tem folga", () => {
    // funil pequeno: a folga de US$ 0,30 vale mais que meia estimativa
    expect(tetoDoFunil(0.0885)).toBeCloseTo(0.3885, 4)
    expect(tetoDoFunil(0.5)).toBeCloseTo(0.8, 4)
    // a partir de US$ 0,60 de estimativa, vale 1,5 vez
    expect(tetoDoFunil(0.6)).toBeCloseTo(0.9, 4)
    expect(tetoDoFunil(0.7543)).toBeCloseTo(1.13145, 4)
    expect(tetoDoFunil(2)).toBeCloseTo(3, 4)
  })
})

describe("estimativa do modo pessoa, em duas fases e com o Google opcional", () => {
  beforeAll(async () => {
    await carregarModulos(["pesquisa", "funil"])
  })

  const PESSOA: OpcoesDoFunil = { ...TUDO, modo: "pessoa", estudarAnuncios: false, anunciosNaBusca: 50, anunciante: { id: "738424242687707", nome: "Pedro Sobral - CST" } }

  it("a Fase 1 puxa os anúncios ativos da página (padrão 50, opções 30, 50 e 100), a US$ 0,0058 cada", () => {
    expect(ANUNCIOS_NA_PAGINA_PADRAO).toBe(50)
    expect([...ANUNCIOS_NA_PAGINA_OPCOES]).toEqual([30, 50, 100])
    expect(custoDosAnunciosDaPagina(50)).toBeCloseTo(0.29, 4)
    expect(custoDosAnunciosDaPagina(30)).toBeCloseTo(0.174, 4)
    expect(custoDosAnunciosDaPagina(100)).toBeCloseTo(0.58, 4)
    expect(estimarFunil(PESSOA).fase1Usd).toBeCloseTo(0.29, 4)
    // sem a opção, vale o padrão da página (e não os 100 da palavra)
    const { anunciosNaBusca: _, ...semOpcao } = PESSOA
    expect(estimarFunil(semOpcao).fase1Usd).toBeCloseTo(0.29, 4)
  })

  it("cinco ofertas com tudo ligado e o Google desligado: Fase 1 de US$ 0,29, Fase 2 de cerca de US$ 0,16 e total de teto de cerca de US$ 0,45", () => {
    const { etapas, totalUsd, fase1Usd, fase2Usd } = estimarFunil(PESSOA)
    expect(etapas.map((e) => [e.id, e.fase])).toEqual([["colhendo", 1], ["varrendo", 2], ["lendo", 2], ["cruzando", 2], ["sintetizando", 2]])
    // varredura (piso de US$ 0,05), leitura, o Google desligado (zero) e o resumo (US$ 0,08)
    expect(etapas.map((e) => e.usd)).toEqual([0.29, 0.05, custoDaLeitura(5), 0, 0.08])
    expect(fase2Usd).toBeCloseTo(0.05 + custoDaLeitura(5) + 0.08, 4)
    expect(totalUsd).toBeCloseTo(0.4458, 3)
    expect(fase1Usd! + fase2Usd!).toBeCloseTo(totalUsd, 4)
    // um funil criado antes da etapa existir (sem a opção) continua sem ela: só `true` liga
    expect(estimarFunil({ ...PESSOA, cruzarComGoogle: false }).totalUsd).toBe(totalUsd)
  })

  it("com o Google ligado a Fase 2 ganha até US$ 0,04 por oferta (20 anúncios a US$ 0,002), e a confirmação conta só quem tem página", () => {
    const sem = estimarFunil(PESSOA)
    const com = estimarFunil({ ...PESSOA, cruzarComGoogle: true })
    expect(custoDaTransparencia(1)).toBeCloseTo(0.04, 4)
    expect(com.etapas.find((e) => e.id === "cruzando")).toMatchObject({ rotulo: "Anúncios do Google", usd: 0.2, fase: 2 })
    expect(com.fase1Usd).toBeCloseTo(sem.fase1Usd!, 4)
    expect(com.fase2Usd! - sem.fase2Usd!).toBeCloseTo(0.2, 4)
    expect(com.totalUsd - sem.totalUsd).toBeCloseTo(0.2, 4)
    // na confirmação: 5 ofertas, 3 com página (as outras entram por WhatsApp ou checkout e não têm domínio)
    expect(estimarFase2({ ...PESSOA, cruzarComGoogle: true }, 5, 3) - estimarFase2(PESSOA, 5, 3)).toBeCloseTo(0.12, 4)
  })

  it("a síntese do modo pessoa custa US$ 0,08, e US$ 0,003 a mais por oferta acima de 8; os outros modos seguem em US$ 0,06", () => {
    expect(custoDaSintese(5, "pessoa")).toBeCloseTo(0.08, 4)
    expect(custoDaSintese(8, "pessoa")).toBeCloseTo(0.08, 4)
    expect(custoDaSintese(9, "pessoa")).toBeCloseTo(0.083, 4)
    expect(custoDaSintese(20, "pessoa")).toBeCloseTo(0.116, 4)
    for (const modo of [undefined, "google", "anuncios"] as const) expect(custoDaSintese(5, modo), String(modo)).toBeCloseTo(0.06, 4)
    expect(custoDaSintese(20, "anuncios")).toBeCloseTo(0.096, 4)
  })

  it("etapa desligada custa zero e diz que está desligada, e continua na Fase 2; os rótulos vêm traduzidos", () => {
    const { etapas, fase2Usd } = estimarFunil({ ...PESSOA, lerPaginas: false, sintese: false })
    expect(etapas.filter((e) => e.usd === 0).map((e) => [e.id, e.fase, e.detalhe])).toEqual([["lendo", 2, "Desligada"], ["cruzando", 2, "Desligada"], ["sintetizando", 2, "Desligada"]])
    expect(fase2Usd).toBe(0.05)
    const completa = estimarFunil(PESSOA).etapas
    expect(completa[0]).toMatchObject({ rotulo: "Anúncios ativos da página", detalhe: "Até 50 anúncios ativos da página na Meta, sem a leitura de cada anúncio" })
    expect(completa[4]).toMatchObject({ rotulo: "Resumo executivo", detalhe: "Uma chamada ao modelo forte, para comparar até 5 ofertas e escrever o resumo executivo" })
  })

  it("a Fase 2 da confirmação conta só quem tem página: WhatsApp e checkout não custam varredura nem leitura, e o resumo é do modo pessoa", () => {
    expect(estimarFase2(PESSOA, 5, 5)).toBeCloseTo(estimarFunil(PESSOA).fase2Usd!, 4)
    expect(estimarFase2(PESSOA, 5, 3)).toBeCloseTo(custoDaVarredura(3) + custoDaLeitura(3) + 0.08, 4)
    expect(estimarFase2(PESSOA, 5, 0)).toBeCloseTo(0.08, 4)
    expect(estimarFase2({ ...PESSOA, sintese: false }, 5, 0)).toBe(0)
  })

  it("o modo anuncios não muda: a Fase 2 continua com a busca do Google, e o modo google segue sem fases", () => {
    const anuncios: OpcoesDoFunil = { ...TUDO, modo: "anuncios", anunciosNaBusca: 100, cruzarComGoogle: true }
    expect(estimarFase2(anuncios, 5, 5)).toBeCloseTo(estimarFunil(anuncios).fase2Usd!, 4)
    expect(estimarFunil(TUDO).fase1Usd).toBeNull()
  })
})
