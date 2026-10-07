import { describe, expect, it } from "vitest"
import {
  compararItens,
  LIMITE_DE_ITENS_DA_CONTA,
  montarItem,
  montarItensDaConta,
  ordenarItens,
  ORDEM_DOS_TIPOS,
  posicaoDoTipo,
  temConteudoGuardado,
  TIPOS_SEM_CONTEUDO,
  totalComConteudo,
  totalSemConteudo,
  type LinhaDeItem,
} from "./itens-da-conta"
import { TIPOS_DE_INTERACAO, type Classificacao, type TipoInteracao } from "./tipos"

let n = 0
const linha = (parte: Partial<LinhaDeItem> = {}): LinhaDeItem => {
  n += 1
  return {
    id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
    tipo: "curtida",
    formato: "reel",
    url: `https://www.instagram.com/reel/${n}/`,
    interagiuEm: new Date("2026-09-10T12:00:00Z"),
    legenda: "",
    hashtags: [],
    classificacao: null,
    ...parte,
  }
}
const classificacao = (natureza: string, tema?: string): Classificacao => ({
  natureza,
  labels: tema === undefined ? {} : { tema: { valor: tema, confianca: 0.9 } },
  modelo: "jev-teste",
})
const conta = { id: "conta-1", usuario: "thaisa.valdez", nome: "Thaisa Valdez", seguidores: 1200 }

describe("a ordem dos tipos", () => {
  it("é salvo, comentário, curtida, vídeo assistido, post visto, visto e story curtido, e cobre os sete tipos", () => {
    expect([...ORDEM_DOS_TIPOS]).toEqual(["salvo", "comentario", "curtida", "video_assistido", "post_visto", "visto", "story_curtido"])
    expect([...ORDEM_DOS_TIPOS].sort()).toEqual([...TIPOS_DE_INTERACAO].sort())
  })

  it("a posição de cada tipo é o lugar dele na ordem, e um tipo desconhecido vai para o fim", () => {
    expect(ORDEM_DOS_TIPOS.map(posicaoDoTipo)).toEqual([0, 1, 2, 3, 4, 5, 6])
    expect(posicaoDoTipo("tipo_novo")).toBe(7)
  })

  it("só story curtido e comentário ficam sem conteúdo guardado", () => {
    expect([...TIPOS_SEM_CONTEUDO].sort()).toEqual(["comentario", "story_curtido"])
    expect(TIPOS_DE_INTERACAO.filter((t) => !temConteudoGuardado(t))).toEqual(expect.arrayContaining(["comentario", "story_curtido"]))
    expect(TIPOS_DE_INTERACAO.filter(temConteudoGuardado)).toHaveLength(5)
  })
})

describe("ordenar os itens", () => {
  const item = (id: string, tipo: TipoInteracao, data: string) => ({ id, tipo, interagiuEm: data })

  it("por tipo na ordem fixa, não pela data", () => {
    const itens = [
      item("a", "story_curtido", "2026-10-05T00:00:00Z"),
      item("b", "visto", "2026-10-04T00:00:00Z"),
      item("c", "curtida", "2026-10-03T00:00:00Z"),
      item("d", "salvo", "2026-01-01T00:00:00Z"),
      item("e", "comentario", "2026-10-02T00:00:00Z"),
      item("f", "post_visto", "2026-10-01T00:00:00Z"),
      item("g", "video_assistido", "2026-09-30T00:00:00Z"),
    ]
    expect(ordenarItens(itens).map((i) => i.tipo)).toEqual(["salvo", "comentario", "curtida", "video_assistido", "post_visto", "visto", "story_curtido"])
  })

  it("dentro de cada tipo, o mais recente primeiro", () => {
    const itens = [item("a", "curtida", "2026-08-01T00:00:00Z"), item("b", "curtida", "2026-10-01T00:00:00Z"), item("c", "curtida", "2026-09-01T00:00:00Z")]
    expect(ordenarItens(itens).map((i) => i.id)).toEqual(["b", "c", "a"])
  })

  it("no empate de tipo e de instante, pelo id, e o resultado não depende da ordem de entrada", () => {
    const iguais = [item("c", "salvo", "2026-09-01T00:00:00Z"), item("a", "salvo", "2026-09-01T00:00:00Z"), item("b", "salvo", "2026-09-01T00:00:00Z")]
    expect(ordenarItens(iguais).map((i) => i.id)).toEqual(["a", "b", "c"])
    expect(ordenarItens([...iguais].reverse()).map((i) => i.id)).toEqual(["a", "b", "c"])
  })

  it("não muda a lista que recebeu", () => {
    const itens = [item("b", "visto", "2026-09-01T00:00:00Z"), item("a", "salvo", "2026-09-01T00:00:00Z")]
    ordenarItens(itens)
    expect(itens.map((i) => i.id)).toEqual(["b", "a"])
  })

  it("um item igual a si mesmo compara zero", () => {
    const i = item("a", "salvo", "2026-09-01T00:00:00Z")
    expect(compararItens(i, i)).toBe(0)
  })
})

describe("montar um item", () => {
  it("passa o que o banco guarda, com a data em texto ISO", () => {
    const l = linha({ tipo: "salvo", formato: "post", url: "https://www.instagram.com/p/CAAA111/", legenda: "Uma legenda", hashtags: ["marketing", "vendas"], interagiuEm: new Date("2026-09-20T12:00:00Z") })
    expect(montarItem(l)).toEqual({
      id: l.id,
      tipo: "salvo",
      formato: "post",
      url: "https://www.instagram.com/p/CAAA111/",
      interagiuEm: "2026-09-20T12:00:00.000Z",
      legenda: "Uma legenda",
      hashtags: ["marketing", "vendas"],
      natureza: null,
      tema: null,
    })
  })

  it("comentário não tem link (a chave é interna) e story também não (o link some em 24 horas)", () => {
    expect(montarItem(linha({ tipo: "comentario", formato: "reel", url: "comentario:1791146626:maria.exemplo:0" })).url).toBeNull()
    expect(montarItem(linha({ tipo: "visto", formato: "story", url: "https://www.instagram.com/stories/maria/123/" })).url).toBeNull()
    expect(montarItem(linha({ tipo: "visto", formato: "reel" })).url).toMatch(/^https:\/\/www\.instagram\.com\/reel\//)
  })

  it("um tipo sem conteúdo nunca devolve legenda nem hashtags", () => {
    const m = montarItem(linha({ tipo: "comentario", legenda: "texto que não deveria estar aqui", hashtags: ["x"] }))
    expect(m).toMatchObject({ legenda: "", hashtags: [] })
  })

  it("hashtags que não são lista viram lista vazia", () => {
    expect(montarItem(linha({ hashtags: null })).hashtags).toEqual([])
  })

  it("natureza e tema aparecem quando o item foi classificado", () => {
    expect(montarItem(linha({ classificacao: classificacao("ensina", "marketing_digital") }))).toMatchObject({ natureza: "ensina", tema: "marketing_digital" })
  })

  it("natureza e tema somem quando o Jev ficou em dúvida (incerto) ou o item não foi classificado", () => {
    expect(montarItem(linha({ classificacao: classificacao("incerto", "incerto") }))).toMatchObject({ natureza: null, tema: null })
    expect(montarItem(linha({ classificacao: classificacao("ensina", "incerto") }))).toMatchObject({ natureza: "ensina", tema: null })
    expect(montarItem(linha({ classificacao: classificacao("incerto", "marketing_digital") }))).toMatchObject({ natureza: null, tema: "marketing_digital" })
    expect(montarItem(linha({ classificacao: classificacao("ensina") }))).toMatchObject({ natureza: "ensina", tema: null })
    expect(montarItem(linha({ classificacao: null }))).toMatchObject({ natureza: null, tema: null })
  })
})

describe("as contagens", () => {
  it("o total conta só o que tem conteúdo guardado, e o sem conteúdo soma stories curtidos e comentários", () => {
    const porTipo = { salvo: 2, curtida: 5, visto: 3, story_curtido: 79, comentario: 4 }
    expect(totalComConteudo(porTipo)).toBe(10)
    expect(totalSemConteudo(porTipo)).toBe(83)
  })

  it("sem nada, zero nos dois", () => {
    expect(totalComConteudo({})).toBe(0)
    expect(totalSemConteudo({})).toBe(0)
  })
})

describe("montar a resposta da conta", () => {
  it("os itens saem na ordem do desenho, com a contagem de todos os tipos e o que não tem conteúdo à parte", () => {
    const r = montarItensDaConta({
      conta,
      linhas: [
        linha({ tipo: "visto", interagiuEm: new Date("2026-10-01T00:00:00Z") }),
        linha({ tipo: "curtida", interagiuEm: new Date("2026-09-01T00:00:00Z") }),
        linha({ tipo: "salvo", interagiuEm: new Date("2026-08-01T00:00:00Z") }),
        linha({ tipo: "video_assistido", interagiuEm: new Date("2026-09-15T00:00:00Z") }),
        linha({ tipo: "post_visto", formato: "post", interagiuEm: new Date("2026-09-20T00:00:00Z") }),
      ],
      porTipo: { salvo: 1, curtida: 1, visto: 1, video_assistido: 1, post_visto: 1, story_curtido: 6, comentario: 2 },
    })
    expect(r.conta).toEqual(conta)
    expect(r.itens.map((i) => i.tipo)).toEqual(["salvo", "curtida", "video_assistido", "post_visto", "visto"])
    expect(r.total).toBe(5)
    expect(r.semConteudo).toBe(8)
    expect(r.porTipo).toEqual({ salvo: 1, curtida: 1, visto: 1, video_assistido: 1, post_visto: 1, story_curtido: 6, comentario: 2 })
  })

  it("story curtido e comentário só entram na contagem, mesmo que cheguem na lista que o banco leu", () => {
    const r = montarItensDaConta({
      conta,
      linhas: [linha({ tipo: "story_curtido", formato: "story" }), linha({ tipo: "comentario" }), linha({ tipo: "salvo" })],
      porTipo: { salvo: 1, story_curtido: 1, comentario: 1 },
    })
    expect(r.itens.map((i) => i.tipo)).toEqual(["salvo"])
    expect(r.semConteudo).toBe(2)
    expect(r.total).toBe(1)
  })

  it("passa de 200: a lista traz 200 e o total diz quantos a conta tem", () => {
    const linhas = Array.from({ length: LIMITE_DE_ITENS_DA_CONTA + 15 }, (_, i) => linha({ interagiuEm: new Date(Date.UTC(2026, 0, 1) + i * 60_000) }))
    const r = montarItensDaConta({ conta, linhas, porTipo: { curtida: 350 } })
    expect(r.itens).toHaveLength(200)
    expect(r.total).toBe(350)
    // os 200 que ficam são os mais recentes
    expect(r.itens[0]!.interagiuEm).toBe(new Date(Date.UTC(2026, 0, 1) + (LIMITE_DE_ITENS_DA_CONTA + 14) * 60_000).toISOString())
  })

  it("conta só com stories curtidos: lista vazia, total zero, e tudo em semConteudo", () => {
    const r = montarItensDaConta({ conta, linhas: [], porTipo: { story_curtido: 12 } })
    expect(r).toMatchObject({ itens: [], total: 0, semConteudo: 12, porTipo: { story_curtido: 12 } })
  })

  it("o texto de um comentário não aparece em lugar nenhum da resposta", () => {
    const r = montarItensDaConta({ conta, linhas: [linha({ tipo: "comentario", legenda: "texto do comentário" })], porTipo: { comentario: 1 } })
    expect(JSON.stringify(r)).not.toContain("texto do comentário")
  })
})
