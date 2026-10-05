import { describe, expect, it } from "vitest"
import {
  alternarEtiqueta,
  candidatasDaLista,
  chaveComEtiqueta,
  contagemNaLista,
  contagensComItens,
  ehIdDeEtiqueta,
  enderecoComEtiqueta,
  escreverEtiquetaNaUrl,
  etiquetaParaServidor,
  filtrarPorTipoEBusca,
  lerEtiquetaDaUrl,
  limitarChips,
  montarChips,
  normalizar,
  ordenarPorContagem,
  selosDoCartao,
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
  oculta = false
): Etiqueta {
  return { id, nome, tipo, oculta, contagens: { ...vazias, ...contagens } }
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
    expect(ordenarPorContagem(candidatasDaLista(todas, "pedidos"), "pedidos").map((e) => e.id)).toEqual(["b", "c", "d", "a"])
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
    const ordem = ordenarPorContagem(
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
  const selo = (n: number): EtiquetaResumo => ({
    id: `s${n}`,
    nome: `Etiqueta ${n}`,
    tipo: "pessoa",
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
    const seis = [1, 2, 3, 4, 5, 6].map(selo)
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
