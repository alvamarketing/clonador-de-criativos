import { describe, expect, it } from "vitest"
import {
  alternarEtiqueta,
  candidatasDaLista,
  chaveComEtiqueta,
  comFavorita,
  contagemNaLista,
  contagensComItens,
  dividirEmGrupos,
  ehIdDeEtiqueta,
  enderecoComEtiqueta,
  escreverEtiquetaNaUrl,
  escreverGrupoNaUrl,
  etiquetaParaServidor,
  filtrarPorTipoEBusca,
  grupoPadrao,
  lerEtiquetaDaUrl,
  lerGrupoDaUrl,
  limitarChips,
  listaTemFavoritos,
  montarChips,
  normalizar,
  ordenarChips,
  repartirChips,
  selosDoCartao,
  situacaoDoGrupo,
  temPessoasENegocios,
  textoDeConsulta,
} from "./etiquetas"
import type {
  ContagensDeEtiqueta,
  Etiqueta,
  EtiquetaResumo,
  TipoDeEtiqueta,
} from "./types"

const ID = "0b1f4c2e-7a3d-4e58-9c21-6d5a8e0f3b19"

const vazias: ContagensDeEtiqueta = {
  organico: 0,
  anuncios: 0,
  concorrentes: 0,
  buscas: 0,
  paginas: 0,
  criativos: 0,
}

function etiqueta(
  id: string,
  nome: string,
  tipo: TipoDeEtiqueta | null,
  contagens: Partial<ContagensDeEtiqueta> = {},
  oculta = false,
  favorita = false
): Etiqueta {
  return {
    id,
    nome,
    tipo,
    oculta,
    favorita,
    contagens: { ...vazias, ...contagens },
  }
}

describe("etiqueta na URL", () => {
  it("lê o parâmetro, sem espaços, e trata vazio como nada", () => {
    expect(lerEtiquetaDaUrl(new URLSearchParams(`etiqueta=${ID}`))).toBe(ID)
    expect(lerEtiquetaDaUrl(new URLSearchParams(`etiqueta=%20${ID}%20`))).toBe(
      ID
    )
    expect(lerEtiquetaDaUrl(new URLSearchParams("etiqueta="))).toBeUndefined()
    expect(
      lerEtiquetaDaUrl(new URLSearchParams("tipo=palavra"))
    ).toBeUndefined()
  })

  it("escreve a etiqueta sem mexer nos outros parâmetros nem no original", () => {
    const antes = new URLSearchParams("tipo=palavra")
    const depois = escreverEtiquetaNaUrl(antes, ID)
    expect(depois.get("etiqueta")).toBe(ID)
    expect(depois.get("tipo")).toBe("palavra")
    expect(antes.has("etiqueta")).toBe(false)
  })

  it("tira a etiqueta com nulo e troca por outra", () => {
    const com = new URLSearchParams(`etiqueta=${ID}&tipo=site`)
    expect(escreverEtiquetaNaUrl(com, null).toString()).toBe("tipo=site")
    expect(escreverEtiquetaNaUrl(com, undefined).has("etiqueta")).toBe(false)
    expect(escreverEtiquetaNaUrl(com, "outra").get("etiqueta")).toBe("outra")
  })

  it("clicar na etiqueta escolhida desmarca; clicar em outra troca", () => {
    expect(alternarEtiqueta(ID, ID)).toBeNull()
    expect(alternarEtiqueta(undefined, ID)).toBe(ID)
    expect(alternarEtiqueta("outra", ID)).toBe(ID)
  })

  it("só um uuid vai ao servidor", () => {
    expect(ehIdDeEtiqueta(ID)).toBe(true)
    expect(ehIdDeEtiqueta(ID.toUpperCase())).toBe(true)
    expect(ehIdDeEtiqueta("pedro-sobral")).toBe(false)
    expect(ehIdDeEtiqueta(`${ID}x`)).toBe(false)
    expect(etiquetaParaServidor(ID)).toBe(ID)
    expect(etiquetaParaServidor("lixo")).toBeUndefined()
    expect(etiquetaParaServidor(undefined)).toBeUndefined()
  })
})

describe("consulta e chave de cache", () => {
  it("monta a consulta só com o que tem valor", () => {
    expect(textoDeConsulta({})).toBe("")
    expect(textoDeConsulta({ tipo: undefined, etiqueta: undefined })).toBe("")
    expect(textoDeConsulta({ tipo: "palavra" })).toBe("?tipo=palavra")
    expect(textoDeConsulta({ tipo: "site", etiqueta: ID })).toBe(
      `?tipo=site&etiqueta=${ID}`
    )
  })

  it("o endereço de uma lista leva só a etiqueta, e nada quando ela não há", () => {
    expect(enderecoComEtiqueta("/anuncios", new URLSearchParams(`etiqueta=${ID}`))).toBe(
      `/anuncios?etiqueta=${ID}`
    )
    expect(
      enderecoComEtiqueta("/google", new URLSearchParams(`tipo=site&etiqueta=${ID}&x=1`))
    ).toBe(`/google?etiqueta=${ID}`)
    expect(enderecoComEtiqueta("/redes", new URLSearchParams("tipo=site"))).toBe("/redes")
    expect(enderecoComEtiqueta("/redes", new URLSearchParams("etiqueta="))).toBe("/redes")
  })

  it("sem etiqueta a chave é a de sempre (o cache das outras telas vale); com etiqueta, ganha o id", () => {
    expect(chaveComEtiqueta(["pedidos", "todos"], undefined)).toEqual([
      "pedidos",
      "todos",
    ])
    expect(chaveComEtiqueta(["pedidos", "todos"], ID)).toEqual([
      "pedidos",
      "todos",
      ID,
    ])
  })
})

describe("barra de chips", () => {
  const todas = [
    etiqueta("a", "Pedro Sobral", "pessoa", { anuncios: 3, organico: 1 }),
    etiqueta("b", "UNINOVE", "negocio", { anuncios: 5, buscas: 2 }),
    etiqueta("c", "vivadehof.com.br", "negocio", { concorrentes: 4 }),
    etiqueta("d", "Ana Souza", null, { anuncios: 3 }),
    etiqueta("e", "Oculta Ltda", "negocio", { anuncios: 9 }, true),
    etiqueta("f", "Sem itens", "pessoa", {}),
  ]

  it("a lista de pedidos junta os pedidos por palavra e por site", () => {
    expect(contagemNaLista(todas[0]!, "pedidos")).toBe(3)
    expect(contagemNaLista(todas[2]!, "pedidos")).toBe(4)
    expect(contagemNaLista(etiqueta("g", "Dois jeitos", "pessoa", { anuncios: 2, concorrentes: 5 }), "pedidos")).toBe(7)
    expect(contagemNaLista(todas[1]!, "buscas")).toBe(2)
    expect(candidatasDaLista(todas, "pedidos").map((e) => e.id)).toEqual(["a", "b", "c", "d"])
    // Ordena pela soma das duas contagens e, no empate, por nome.
    expect(ordenarChips(candidatasDaLista(todas, "pedidos"), "pedidos").map((e) => e.id)).toEqual(["b", "c", "d", "a"])
  })

  it("cada lista mostra só as etiquetas com itens nela, sem as ocultas", () => {
    expect(candidatasDaLista(todas, "anuncios").map((e) => e.id)).toEqual([
      "a",
      "b",
      "d",
    ])
    expect(candidatasDaLista(todas, "concorrentes").map((e) => e.id)).toEqual([
      "c",
    ])
    expect(candidatasDaLista(todas, "buscas").map((e) => e.id)).toEqual(["b"])
    expect(candidatasDaLista(todas, "organico").map((e) => e.id)).toEqual(["a"])
    expect(candidatasDaLista(todas, "criativos")).toEqual([])
  })

  it("o seletor de tipo só existe quando há pessoas e negócios", () => {
    expect(temPessoasENegocios(todas)).toBe(true)
    expect(temPessoasENegocios([todas[0]!, todas[3]!])).toBe(false)
    expect(temPessoasENegocios([todas[1]!, todas[2]!])).toBe(false)
    expect(temPessoasENegocios([])).toBe(false)
  })

  it("filtra por tipo (sem tipo só em Todos) e pelo nome, sem ligar para acento ou maiúscula", () => {
    expect(filtrarPorTipoEBusca(todas, "pessoa", "").map((e) => e.id)).toEqual([
      "a",
      "f",
    ])
    expect(filtrarPorTipoEBusca(todas, "negocio", "").map((e) => e.id)).toEqual(
      ["b", "c", "e"]
    )
    expect(filtrarPorTipoEBusca(todas, "todos", "").length).toBe(todas.length)
    expect(
      filtrarPorTipoEBusca(todas, "todos", "  SOBRAL ").map((e) => e.id)
    ).toEqual(["a"])
    expect(
      filtrarPorTipoEBusca(todas, "todos", "souza").map((e) => e.id)
    ).toEqual(["d"])
    expect(
      filtrarPorTipoEBusca(
        [etiqueta("x", "José Antônio", "pessoa")],
        "todos",
        "jose antonio"
      )
    ).toHaveLength(1)
    expect(filtrarPorTipoEBusca(todas, "pessoa", "uninove")).toEqual([])
  })

  it("normaliza acentos e caixa", () => {
    expect(normalizar("  Negócio Ação ")).toBe("negocio acao")
  })

  it("ordena pelas mais cheias da lista e, no empate, por nome", () => {
    const ordem = ordenarChips(
      candidatasDaLista(todas, "anuncios"),
      "anuncios",
      "pt-BR"
    ).map((e) => e.id)
    expect(ordem).toEqual(["b", "d", "a"])
  })

  it("a etiqueta escolhida entra sempre, mesmo sem itens na lista ou fora do tipo e da busca", () => {
    const candidatas = candidatasDaLista(todas, "anuncios")
    const semItens = todas[5]!
    const chips = montarChips({
      candidatas,
      lista: "anuncios",
      tipo: "negocio",
      busca: "uninove",
      selecionada: semItens,
    })
    expect(chips.map((e) => e.id)).toEqual(["b", "f"])
    // sem escolhida, só o que passa no filtro
    expect(
      montarChips({
        candidatas,
        lista: "anuncios",
        tipo: "negocio",
        busca: "",
        selecionada: undefined,
      }).map((e) => e.id)
    ).toEqual(["b"])
    // escolhida que já passa no filtro não duplica
    expect(
      montarChips({
        candidatas,
        lista: "anuncios",
        tipo: "todos",
        busca: "",
        selecionada: todas[1],
      }).map((e) => e.id)
    ).toEqual(["b", "d", "a"])
  })

  it("corta a fila de chips sem esconder a etiqueta escolhida", () => {
    const chips = Array.from({ length: 30 }, (_, i) => ({ id: `e${i}` }))
    expect(limitarChips(chips, 30)).toEqual({ visiveis: chips, escondidas: 0 })
    const simples = limitarChips(chips, 20)
    expect(simples.visiveis).toHaveLength(20)
    expect(simples.escondidas).toBe(10)
    const comEscolhida = limitarChips(chips, 20, "e27")
    expect(comEscolhida.visiveis).toHaveLength(20)
    expect(comEscolhida.visiveis.at(-1)?.id).toBe("e27")
    expect(comEscolhida.visiveis.map((c) => c.id)).not.toContain("e19")
    expect(comEscolhida.escondidas).toBe(10)
    // escolhida que já está entre as primeiras não muda nada
    expect(limitarChips(chips, 20, "e3").visiveis.map((c) => c.id)).toEqual(
      simples.visiveis.map((c) => c.id)
    )
  })
})

describe("selos de um cartão", () => {
  const selo = (n: number, favorita = false): EtiquetaResumo => ({
    id: `s${n}`,
    nome: `Etiqueta ${n}`,
    tipo: "pessoa",
    favorita,
  })

  it("até 3 selos e nenhum +N quando tudo cabe", () => {
    expect(selosDoCartao([], 0)).toEqual({ visiveis: [], restantes: 0 })
    expect(selosDoCartao(undefined, undefined)).toEqual({
      visiveis: [],
      restantes: 0,
    })
    expect(selosDoCartao([selo(1), selo(2), selo(3)], 0)).toEqual({
      visiveis: [selo(1), selo(2), selo(3)],
      restantes: 0,
    })
  })

  it("o +N soma os que sobraram aqui com os que o servidor deixou de fora", () => {
    const seis = [1, 2, 3, 4, 5, 6].map((n) => selo(n))
    expect(selosDoCartao(seis, 0)).toEqual({
      visiveis: seis.slice(0, 3),
      restantes: 3,
    })
    expect(selosDoCartao(seis, 4)).toEqual({
      visiveis: seis.slice(0, 3),
      restantes: 7,
    })
    expect(selosDoCartao([selo(1)], 2)).toEqual({
      visiveis: [selo(1)],
      restantes: 2,
    })
  })

  it("ignora um etiquetasMais negativo", () => {
    expect(selosDoCartao([selo(1)], -5).restantes).toBe(0)
  })

  it("as favoritas ficam à frente, mesmo vindo depois, e as outras seguem na ordem do servidor", () => {
    const seis = [
      selo(1),
      selo(2),
      selo(3),
      selo(4, true),
      selo(5),
      selo(6, true),
    ]
    const { visiveis, restantes } = selosDoCartao(seis, 2)
    expect(visiveis.map((e) => e.id)).toEqual(["s4", "s6", "s1"])
    expect(restantes).toBe(3 + 2)
  })

  it("com mais favoritas que lugares, só elas aparecem e o resto vai para o +N", () => {
    const quatro = [
      selo(1),
      selo(2, true),
      selo(3, true),
      selo(4, true),
      selo(5, true),
    ]
    const { visiveis, restantes } = selosDoCartao(quatro, 0)
    expect(visiveis.map((e) => e.id)).toEqual(["s2", "s3", "s4"])
    expect(restantes).toBe(2)
  })

  it("não mexe na lista que recebeu", () => {
    const lista = [selo(1), selo(2, true)]
    selosDoCartao(lista, 0)
    expect(lista.map((e) => e.id)).toEqual(["s1", "s2"])
  })
})

describe("contagens de uma etiqueta", () => {
  it("lista só as telas que têm itens, na ordem do cartão", () => {
    const e = etiqueta("a", "X", "pessoa", {
      buscas: 2,
      organico: 1,
      criativos: 7,
    })
    expect(contagensComItens(e)).toEqual([
      { tela: "organico", n: 1 },
      { tela: "buscas", n: 2 },
      { tela: "criativos", n: 7 },
    ])
    expect(contagensComItens(etiqueta("b", "Y", null))).toEqual([])
  })
})

describe("favoritos na barra de chips", () => {
  const todas = [
    etiqueta("a", "Pedro Sobral", "pessoa", { anuncios: 3 }, false, true),
    etiqueta("b", "UNINOVE", "negocio", { anuncios: 9 }),
    etiqueta("c", "Ana Souza", "pessoa", { anuncios: 1 }, false, true),
    etiqueta("d", "Escola Beta", "negocio", { anuncios: 5 }),
    etiqueta("e", "Escola Alfa", "negocio", { anuncios: 5 }),
    etiqueta("f", "Sem itens", "pessoa", {}, false, true),
  ]
  const candidatas = candidatasDaLista(todas, "anuncios")

  it("ordena as favoritas primeiro, mesmo com menos itens; em cada grupo, as mais cheias e, no empate, por nome", () => {
    expect(ordenarChips(candidatas, "anuncios").map((e) => e.id)).toEqual([
      "a",
      "c",
      "b",
      "e",
      "d",
    ])
  })

  it("montarChips já entrega os favoritos na frente, e a escolhida entra no seu grupo", () => {
    const chips = montarChips({
      candidatas,
      lista: "anuncios",
      tipo: "todos",
      busca: "",
      selecionada: todas[5],
    })
    expect(chips.map((e) => e.id)).toEqual(["a", "c", "f", "b", "e", "d"])
  })

  it("a lista tem favorito quando alguma candidata é favorita ou quando a escolhida é", () => {
    expect(listaTemFavoritos(candidatas)).toBe(true)
    expect(listaTemFavoritos([todas[1]!, todas[3]!])).toBe(false)
    expect(listaTemFavoritos([todas[1]!], todas[5])).toBe(true)
    expect(listaTemFavoritos([todas[1]!], todas[3])).toBe(false)
    expect(listaTemFavoritos([])).toBe(false)
  })

  const chips = ordenarChips(candidatas, "anuncios")

  it("sem favorito na lista mostra todos e não há Outros", () => {
    const semFavoritos = chips.filter((e) => !e.favorita)
    expect(
      repartirChips(semFavoritos, { temFavoritos: false, aberto: false })
    ).toEqual({ visiveis: semFavoritos, outros: 0 })
  })

  it("com favorito e Outros fechado mostra só os favoritos; N conta os demais", () => {
    const r = repartirChips(chips, { temFavoritos: true, aberto: false })
    expect(r.visiveis.map((e) => e.id)).toEqual(["a", "c"])
    expect(r.outros).toBe(3)
  })

  it("com Outros aberto mostra todos, na mesma ordem, e N continua o mesmo", () => {
    const r = repartirChips(chips, { temFavoritos: true, aberto: true })
    expect(r.visiveis.map((e) => e.id)).toEqual(["a", "c", "b", "e", "d"])
    expect(r.outros).toBe(3)
  })

  it("a escolhida que não é favorita aparece sempre e não entra na conta do Outros", () => {
    const fechado = repartirChips(chips, {
      temFavoritos: true,
      aberto: false,
      selecionadaId: "e",
    })
    expect(fechado.visiveis.map((e) => e.id)).toEqual(["a", "c", "e"])
    expect(fechado.outros).toBe(2)
    const aberto = repartirChips(chips, {
      temFavoritos: true,
      aberto: true,
      selecionadaId: "e",
    })
    expect(aberto.visiveis).toHaveLength(5)
    expect(aberto.outros).toBe(2)
  })

  it("quando todos são favoritos não há Outros", () => {
    const so = chips.filter((e) => e.favorita)
    expect(repartirChips(so, { temFavoritos: true, aberto: false })).toEqual({
      visiveis: so,
      outros: 0,
    })
  })

  it("filtros por tipo e busca encolhem os dois lados; N conta só o que passou no filtro", () => {
    const negocios = montarChips({
      candidatas,
      lista: "anuncios",
      tipo: "negocio",
      busca: "",
    })
    const r = repartirChips(negocios, { temFavoritos: true, aberto: false })
    expect(r.visiveis).toEqual([])
    expect(r.outros).toBe(3)
    const escola = montarChips({
      candidatas,
      lista: "anuncios",
      tipo: "todos",
      busca: "escola",
    })
    expect(
      repartirChips(escola, { temFavoritos: true, aberto: false }).outros
    ).toBe(2)
  })
})

describe("a estrela de uma etiqueta", () => {
  it("favoritar tira a etiqueta do oculto, e tirar a estrela não a esconde de novo", () => {
    const oculta = etiqueta("a", "X", "pessoa", {}, true, false)
    expect(comFavorita(oculta, true)).toMatchObject({
      favorita: true,
      oculta: false,
    })
    const visivel = etiqueta("b", "Y", "negocio", {}, false, true)
    expect(comFavorita(visivel, false)).toMatchObject({
      favorita: false,
      oculta: false,
    })
  })

  it("mantém o resto da etiqueta e não altera a original", () => {
    const original = etiqueta("a", "X", "pessoa", { anuncios: 4 }, true, false)
    const nova = comFavorita(original, true)
    expect(nova).toMatchObject({
      id: "a",
      nome: "X",
      tipo: "pessoa",
      contagens: { anuncios: 4 },
    })
    expect(original).toMatchObject({ favorita: false, oculta: true })
  })
})

describe("grupos da página Pessoas e negócios", () => {
  const todas = [
    etiqueta("a", "Pedro Sobral", "pessoa", { organico: 2 }, false, true),
    etiqueta("b", "UNINOVE", "negocio", { anuncios: 5 }),
    etiqueta("c", "Ana Souza", "pessoa", {}, false, true),
    etiqueta("d", "Escola Beta", "negocio"),
    etiqueta("e", "Pessoa Oculta", "pessoa", {}, true),
  ]

  it("lê o grupo da URL; valor desconhecido ou vazio não vale", () => {
    expect(lerGrupoDaUrl(new URLSearchParams("grupo=favoritos"))).toBe(
      "favoritos"
    )
    expect(lerGrupoDaUrl(new URLSearchParams("grupo=outros"))).toBe("outros")
    expect(lerGrupoDaUrl(new URLSearchParams("grupo=%20outros%20"))).toBe(
      "outros"
    )
    expect(lerGrupoDaUrl(new URLSearchParams("grupo=todos"))).toBeUndefined()
    expect(lerGrupoDaUrl(new URLSearchParams("grupo="))).toBeUndefined()
    expect(lerGrupoDaUrl(new URLSearchParams("etiqueta=x"))).toBeUndefined()
  })

  it("escreve o grupo sem mexer nos outros parâmetros nem no original", () => {
    const antes = new URLSearchParams("etiqueta=x")
    const depois = escreverGrupoNaUrl(antes, "outros")
    expect(depois.get("grupo")).toBe("outros")
    expect(depois.get("etiqueta")).toBe("x")
    expect(antes.has("grupo")).toBe(false)
    expect(escreverGrupoNaUrl(depois, "favoritos").get("grupo")).toBe(
      "favoritos"
    )
    expect(escreverGrupoNaUrl(depois, null).has("grupo")).toBe(false)
  })

  it("divide em favoritos e outros sem mudar a ordem de cada lado", () => {
    const g = dividirEmGrupos(todas)
    expect(g.favoritos.map((e) => e.id)).toEqual(["a", "c"])
    expect(g.outros.map((e) => e.id)).toEqual(["b", "d", "e"])
    expect(dividirEmGrupos([])).toEqual({ favoritos: [], outros: [] })
  })

  it("abre em Favoritos quando há algum, e em Apareceram nas pesquisas quando não há nenhum", () => {
    expect(grupoPadrao(todas)).toBe("favoritos")
    expect(grupoPadrao([todas[1]!, todas[3]!])).toBe("outros")
    expect(grupoPadrao([])).toBe("outros")
  })

  it("as contagens de cada grupo seguem o tipo e a busca", () => {
    const contar = (tipo: "todos" | "pessoa" | "negocio", busca: string) => {
      const g = dividirEmGrupos(filtrarPorTipoEBusca(todas, tipo, busca))
      return [g.favoritos.length, g.outros.length]
    }
    expect(contar("todos", "")).toEqual([2, 3])
    expect(contar("pessoa", "")).toEqual([2, 1])
    expect(contar("negocio", "")).toEqual([0, 2])
    expect(contar("todos", "sobral")).toEqual([1, 0])
    expect(contar("todos", "escola")).toEqual([0, 1])
  })

  it("diz por que um grupo está vazio", () => {
    const base = {
      grupo: "favoritos" as const,
      doGrupo: 0,
      visiveis: 0,
      total: 4,
    }
    expect(situacaoDoGrupo({ ...base, visiveis: 2, doGrupo: 2 })).toBe("lista")
    // há gente no grupo, mas o filtro escondeu todos
    expect(situacaoDoGrupo({ ...base, doGrupo: 2 })).toBe("semResultado")
    expect(situacaoDoGrupo({ ...base, grupo: "outros", doGrupo: 3 })).toBe(
      "semResultado"
    )
    // grupo vazio de verdade
    expect(situacaoDoGrupo(base)).toBe("semFavoritos")
    expect(situacaoDoGrupo({ ...base, grupo: "outros" })).toBe(
      "todosSaoFavoritos"
    )
    expect(situacaoDoGrupo({ ...base, grupo: "outros", total: 0 })).toBe(
      "semEtiquetas"
    )
    expect(situacaoDoGrupo({ ...base, total: 0 })).toBe("semFavoritos")
  })
})
