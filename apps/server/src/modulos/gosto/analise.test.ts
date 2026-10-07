import { describe, expect, it } from "vitest"
import { DIMENSOES } from "../../providers/jev"
import { analisar, primeiraLinha, temLegendaParaClassificar, type ContaParaAnalise, type ItemParaAnalise } from "./analise"
import type { Classificacao, Classe, Sugestao } from "./tipos"

let sequencia = 0
const conta = (usuario: string, parte: Partial<ContaParaAnalise> = {}): ContaParaAnalise => ({
  id: `id-${usuario}`,
  usuario,
  nome: null,
  seguidores: null,
  contagens: {},
  pontos: 0,
  decisao: null,
  sugestao: null,
  ...parte,
})
const item = (usuario: string, parte: Partial<ItemParaAnalise> = {}): ItemParaAnalise => ({
  contaId: `id-${usuario}`,
  tipo: "curtida",
  formato: "reel",
  url: `https://www.instagram.com/reel/${++sequencia}/`,
  interagiuEm: new Date("2026-09-10T12:00:00Z"),
  legenda: "",
  hashtags: [],
  classificacao: null,
  ...parte,
})
const classificacao = (natureza: string, labels: Record<string, string> = {}): Classificacao => ({
  natureza,
  labels: Object.fromEntries(Object.entries(labels).map(([dim, valor]) => [dim, { valor, confianca: 0.9 }])),
  modelo: "jev-teste",
})
const decidida = (usuario: string, decisao: Classe | null, sugestao: Sugestao | null = null) => conta(usuario, { decisao, sugestao })

describe("a base da análise", () => {
  it("fica fora quem a pessoa conhece (relação) ou descartou (ignorar), pela classe efetiva", () => {
    const contas = [decidida("a", "interesse"), decidida("b", "relacao"), decidida("c", "ignorar"), decidida("d", null, "relacao"), decidida("e", null, "interesse"), decidida("f", "interesse", "relacao"), decidida("g", "relacao", "interesse")]
    const itens = contas.map((c) => item(c.usuario))
    const r = analisar(contas, itens, { incluirSemDecisao: true })
    // entram: a (interesse), e (sugestão interesse), f (a decisão interesse vence a sugestão de relação)
    expect(r.base).toMatchObject({ interacoes: 3, contas: 3, contasSemDecisao: 0 })
    expect(r.topContas.map((c) => c.usuario).sort()).toEqual(["a", "e", "f"])
  })

  it("conta sem decisão nem sugestão entra só com incluirSemDecisao, e é contada em contasSemDecisao", () => {
    const contas = [decidida("a", "interesse"), decidida("b", null), decidida("c", null)]
    const itens = [item("a"), item("b"), item("b"), item("c")]
    expect(analisar(contas, itens, { incluirSemDecisao: true }).base).toMatchObject({ interacoes: 4, contas: 3, contasSemDecisao: 2 })
    expect(analisar(contas, itens, { incluirSemDecisao: false }).base).toMatchObject({ interacoes: 1, contas: 1, contasSemDecisao: 0 })
  })

  it("o período é do item mais antigo ao mais novo da base", () => {
    const contas = [decidida("a", "interesse"), decidida("b", "relacao")]
    const itens = [item("a", { interagiuEm: new Date("2026-03-01T00:00:00Z") }), item("a", { interagiuEm: new Date("2026-09-30T00:00:00Z") }), item("b", { interagiuEm: new Date("2020-01-01T00:00:00Z") })]
    const r = analisar(contas, itens, { incluirSemDecisao: true })
    expect(r.base).toMatchObject({ periodoInicio: "2026-03-01T00:00:00.000Z", periodoFim: "2026-09-30T00:00:00.000Z" })
  })

  it("sem dados, tudo vazio e nada quebra", () => {
    const r = analisar([], [], { incluirSemDecisao: true })
    expect(r).toMatchObject({ base: { interacoes: 0, contas: 0, contasSemDecisao: 0, periodoInicio: null, periodoFim: null }, porTipo: {}, porFormato: { reel: 0, post: 0, story: 0, outro: 0 }, porMes: [], topContas: [], hashtags: [], natureza: [], classificados: 0, elegiveis: 0, aberturas: [] })
    expect(Object.keys(r.dimensoes)).toEqual([...DIMENSOES])
    expect(Object.values(r.dimensoes).every((v) => v.length === 0)).toBe(true)
  })
})

describe("contagens da análise", () => {
  const contas = [decidida("a", "interesse")]

  it("porTipo conta só os tipos que existem; porFormato traz os quatro", () => {
    const itens = [item("a", { tipo: "curtida", formato: "reel" }), item("a", { tipo: "curtida", formato: "post" }), item("a", { tipo: "salvo", formato: "post" }), item("a", { tipo: "story_curtido", formato: "story" }), item("a", { tipo: "comentario", formato: "outro" })]
    const r = analisar(contas, itens, { incluirSemDecisao: true })
    expect(r.porTipo).toEqual({ curtida: 2, salvo: 1, story_curtido: 1, comentario: 1 })
    expect(r.porFormato).toEqual({ reel: 1, post: 2, story: 1, outro: 1 })
  })

  it("porMes soma curtidas (de posts e de stories) e salvos, em ordem, e um mês sem nada entra com zero", () => {
    const itens = [
      item("a", { tipo: "curtida", interagiuEm: new Date("2026-07-15T12:00:00Z") }),
      item("a", { tipo: "story_curtido", interagiuEm: new Date("2026-07-20T12:00:00Z") }),
      item("a", { tipo: "salvo", interagiuEm: new Date("2026-07-21T12:00:00Z") }),
      item("a", { tipo: "salvo", interagiuEm: new Date("2026-09-02T12:00:00Z") }),
      item("a", { tipo: "visto", interagiuEm: new Date("2026-10-01T12:00:00Z") }),
    ]
    expect(analisar(contas, itens, { incluirSemDecisao: true }).porMes).toEqual([
      { mes: "2026-07", curtidas: 2, salvos: 1 },
      { mes: "2026-08", curtidas: 0, salvos: 0 },
      { mes: "2026-09", curtidas: 0, salvos: 1 },
    ])
  })

  it("porMes atravessa a virada do ano", () => {
    const itens = [item("a", { interagiuEm: new Date("2025-11-10T12:00:00Z") }), item("a", { interagiuEm: new Date("2026-02-10T12:00:00Z") })]
    expect(analisar(contas, itens, { incluirSemDecisao: true }).porMes.map((m) => m.mes)).toEqual(["2025-11", "2025-12", "2026-01", "2026-02"])
  })

  it("hashtags: cada uma conta uma vez por item, as mais usadas primeiro, até 20", () => {
    const itens = [
      item("a", { hashtags: ["vendas", "copy"] }),
      item("a", { hashtags: ["vendas", "anuncio"] }),
      item("a", { hashtags: ["vendas"] }),
      ...Array.from({ length: 25 }, (_, n) => item("a", { hashtags: [`tag${String(n).padStart(2, "0")}`] })),
    ]
    const r = analisar(contas, itens, { incluirSemDecisao: true })
    expect(r.hashtags).toHaveLength(20)
    expect(r.hashtags[0]).toEqual({ tag: "vendas", n: 3 })
    // empate: ordem alfabética
    expect(r.hashtags.slice(1, 4).map((h) => h.tag)).toEqual(["anuncio", "copy", "tag00"])
  })

  it("topContas: até 10, por pontos, e o empate se desfaz pelo @", () => {
    const todas = Array.from({ length: 12 }, (_, n) => decidida(`conta${String(n).padStart(2, "0")}`, "interesse"))
    todas.forEach((c, n) => Object.assign(c, { pontos: n === 0 ? 50 : 10, seguidores: n === 0 ? 1500 : null, nome: n === 0 ? "Conta Zero" : null, contagens: { salvo: 1 } }))
    const r = analisar(todas, [], { incluirSemDecisao: true })
    expect(r.topContas).toHaveLength(10)
    expect(r.topContas[0]).toEqual({ usuario: "conta00", nome: "Conta Zero", seguidores: 1500, pontos: 50, contagens: { salvo: 1 } })
    expect(r.topContas.slice(1, 4).map((c) => c.usuario)).toEqual(["conta01", "conta02", "conta03"])
  })
})

describe("classificação na análise", () => {
  const contas = [decidida("a", "interesse")]

  it("natureza: quantos e quantos salvos por valor, sem `incerto`, do maior para o menor", () => {
    const itens = [
      item("a", { tipo: "salvo", classificacao: classificacao("ensina") }),
      item("a", { tipo: "salvo", classificacao: classificacao("ensina") }),
      item("a", { tipo: "curtida", classificacao: classificacao("ensina") }),
      item("a", { tipo: "curtida", classificacao: classificacao("relato_pessoal") }),
      item("a", { tipo: "curtida", classificacao: classificacao("incerto") }),
      item("a", { tipo: "curtida", classificacao: null }),
    ]
    const r = analisar(contas, itens, { incluirSemDecisao: true })
    expect(r.natureza).toEqual([
      { valor: "ensina", n: 3, salvos: 2 },
      { valor: "relato_pessoal", n: 1, salvos: 0 },
    ])
    // o `incerto` conta como classificado, só não vira barra
    expect(r.classificados).toBe(5)
  })

  it("dimensões: só itens classificados, sem `incerto`, até 6 valores, e as oito chaves sempre presentes", () => {
    const valores = ["produto_servico", "dica_pratica", "mito_erro", "resultado_caso", "bastidores_rotina", "historia_pessoal", "oferta", "entretenimento"]
    const itens = [
      ...valores.map((v, n) => Array.from({ length: 10 - n }, () => item("a", { classificacao: classificacao("ensina", { tema: v, abertura: "pergunta" }) }))).flat(),
      item("a", { classificacao: classificacao("ensina", { tema: "incerto", abertura: "incerto" }) }),
      item("a", { classificacao: null }),
    ]
    const r = analisar(contas, itens, { incluirSemDecisao: true })
    expect(Object.keys(r.dimensoes)).toEqual([...DIMENSOES])
    expect(r.dimensoes.tema).toHaveLength(6)
    expect(r.dimensoes.tema!.map((v) => v.valor)).toEqual(valores.slice(0, 6))
    expect(r.dimensoes.tema![0]).toEqual({ valor: "produto_servico", n: 10 })
    expect(r.dimensoes.abertura).toEqual([{ valor: "pergunta", n: valores.reduce((s, _, n) => s + 10 - n, 0) }])
    expect(r.dimensoes.cta).toEqual([])
  })

  it("elegíveis são os itens da base com legenda de 15 caracteres ou mais", () => {
    const itens = [item("a", { legenda: "curta" }), item("a", { legenda: "uma legenda longa o bastante" }), item("a", { legenda: "" }), item("a", { legenda: "               " })]
    expect(analisar(contas, itens, { incluirSemDecisao: true }).elegiveis).toBe(1)
    expect(temLegendaParaClassificar("123456789012345")).toBe(true)
    expect(temLegendaParaClassificar("12345678901234")).toBe(false)
    // um emoji conta como um caractere, como no banco
    expect(temLegendaParaClassificar("😀".repeat(14))).toBe(false)
    expect(temLegendaParaClassificar("😀".repeat(15))).toBe(true)
  })
})

describe("aberturas de exemplo", () => {
  const contas = [decidida("a", "interesse"), decidida("b", "interesse")]

  it("primeira linha da legenda, as mais pesadas primeiro: salvo antes de curtida, e o mais recente primeiro entre iguais", () => {
    const itens = [
      item("a", { tipo: "curtida", legenda: "Curtida velha\nresto", interagiuEm: new Date("2026-08-01T00:00:00Z") }),
      item("b", { tipo: "curtida", legenda: "Curtida nova", interagiuEm: new Date("2026-09-01T00:00:00Z") }),
      item("a", { tipo: "salvo", legenda: "\n\n  Salvo, primeira linha não vazia  \nsegunda", interagiuEm: new Date("2026-07-01T00:00:00Z") }),
      item("b", { tipo: "visto", legenda: "Visto, pesa pouco", interagiuEm: new Date("2026-10-01T00:00:00Z") }),
      item("b", { tipo: "curtida", legenda: "" }),
    ]
    const r = analisar(contas, itens, { incluirSemDecisao: true })
    expect(r.aberturas.map((a) => [a.usuario, a.tipo, a.texto])).toEqual([
      ["a", "salvo", "Salvo, primeira linha não vazia"],
      ["b", "curtida", "Curtida nova"],
      ["a", "curtida", "Curtida velha"],
      ["b", "visto", "Visto, pesa pouco"],
    ])
    expect(r.aberturas[0]!.url).toBe(itens[2]!.url)
  })

  it("no máximo 12, sem texto repetido", () => {
    const itens = [...Array.from({ length: 20 }, (_, n) => item("a", { legenda: `Legenda número ${n}` })), item("b", { legenda: "Legenda número 0" })]
    const r = analisar(contas, itens, { incluirSemDecisao: true })
    expect(r.aberturas).toHaveLength(12)
    expect(new Set(r.aberturas.map((a) => a.texto)).size).toBe(12)
  })

  it("a primeira linha passa de 140 caracteres? É cortada em 140, com reticências, sem quebrar um emoji ao meio", () => {
    const longa = "x".repeat(300)
    expect(primeiraLinha(longa)).toHaveLength(140)
    expect(primeiraLinha(longa).endsWith("…")).toBe(true)
    expect(primeiraLinha("x".repeat(140))).toBe("x".repeat(140))
    const emojis = "😀".repeat(200)
    const cortada = primeiraLinha(emojis)
    expect(Array.from(cortada)).toHaveLength(140)
    expect(cortada).not.toMatch(/[\ud800-\udbff](?![\udc00-\udfff])/)
    expect(primeiraLinha("")).toBe("")
    expect(primeiraLinha("\n  \n")).toBe("")
  })

  it("só entram aberturas de contas da base", () => {
    const todas = [decidida("a", "interesse"), decidida("b", "relacao")]
    const r = analisar(todas, [item("a", { legenda: "da conta a" }), item("b", { legenda: "da conta b" })], { incluirSemDecisao: true })
    expect(r.aberturas.map((a) => a.usuario)).toEqual(["a"])
  })
})
