import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { definirIdioma, limparMensagens, registrarMensagens, temChave, type Idioma } from "@/lib/i18n"
import en from "../i18n/en"
import es from "../i18n/es"
import pt from "../i18n/pt"
import {
  avisoDoQueNaoSeGuarda,
  chipsDaConta,
  cortarLegenda,
  hashtagsDoItem,
  HASHTAGS_NO_ITEM,
  LEGENDA_CURTA_MAX,
  motivoDoVazio,
  ORDEM_DOS_TIPOS,
  passouDoLimite,
  semConteudoDe,
} from "./itens"
import { nomeDaAcao, nomeDoFormatoDoItem } from "./rotulos"
import { TIPOS_DE_INTERACAO, type Contagens, type TipoInteracao } from "./types"

beforeEach(() => registrarMensagens({ pt, en, es }))
afterEach(() => limparMensagens())

const IDIOMAS: readonly Idioma[] = ["pt", "en", "es"]

describe("a ordem dos rótulos do painel", () => {
  it("é salvo, comentário, curtida, vídeo assistido, post visto, visto e story curtido, e cobre os sete tipos", () => {
    expect([...ORDEM_DOS_TIPOS]).toEqual([
      "salvo",
      "comentario",
      "curtida",
      "video_assistido",
      "post_visto",
      "visto",
      "story_curtido",
    ])
    expect([...ORDEM_DOS_TIPOS].sort()).toEqual([...TIPOS_DE_INTERACAO].sort())
  })

  it("os chips mostram só os tipos que a conta tem, nessa ordem, com a contagem", () => {
    const porTipo: Contagens = { visto: 3, salvo: 2, curtida: 5, story_curtido: 79, comentario: 1 }
    expect(chipsDaConta(porTipo)).toEqual([
      { tipo: "salvo", n: 2 },
      { tipo: "comentario", n: 1 },
      { tipo: "curtida", n: 5 },
      { tipo: "visto", n: 3 },
      { tipo: "story_curtido", n: 79 },
    ])
  })

  it("tipo com zero ou ausente não vira chip, e conta sem nada não tem chip algum", () => {
    expect(chipsDaConta({ salvo: 0, curtida: 2 })).toEqual([{ tipo: "curtida", n: 2 }])
    expect(chipsDaConta({})).toEqual([])
  })
})

describe("cortar a legenda", () => {
  it("legenda que cabe volta inteira, sem os espaços das pontas", () => {
    expect(cortarLegenda("  Uma legenda curta.  ")).toEqual({ curta: "Uma legenda curta.", cortada: false })
    expect(cortarLegenda("a".repeat(LEGENDA_CURTA_MAX))).toEqual({ curta: "a".repeat(LEGENDA_CURTA_MAX), cortada: false })
  })

  it("legenda vazia ou só de espaços não é cortada", () => {
    expect(cortarLegenda("")).toEqual({ curta: "", cortada: false })
    expect(cortarLegenda("   \n  ")).toEqual({ curta: "", cortada: false })
  })

  it("legenda maior que o limite é cortada nos primeiros 280 caracteres, com reticências", () => {
    const r = cortarLegenda("a".repeat(500))
    expect(r.cortada).toBe(true)
    expect(r.curta).toBe(`${"a".repeat(LEGENDA_CURTA_MAX)}…`)
  })

  it("recua até o fim da palavra anterior quando o corte pegaria uma palavra ao meio", () => {
    const palavras = Array.from({ length: 80 }, (_, i) => `palavra${i}`).join(" ")
    const r = cortarLegenda(palavras)
    expect(r.cortada).toBe(true)
    const semReticencias = r.curta.slice(0, -1)
    expect(Array.from(r.curta).length).toBeLessThanOrEqual(LEGENDA_CURTA_MAX + 1)
    // termina numa palavra inteira, não no pedaço dela
    expect(palavras.startsWith(semReticencias)).toBe(true)
    expect(palavras.charAt(semReticencias.length)).toBe(" ")
  })

  it("sem espaço por perto, corta no limite mesmo (uma palavra enorme)", () => {
    const r = cortarLegenda(`${"x".repeat(100)} ${"y".repeat(400)}`)
    expect(r.curta).toBe(`${"x".repeat(100)} ${"y".repeat(179)}…`)
  })

  it("conta por caractere, não por byte: um emoji vale um", () => {
    const r = cortarLegenda("😀".repeat(300), 280)
    expect(r.cortada).toBe(true)
    expect(Array.from(r.curta)).toHaveLength(281)
    expect(r.curta.startsWith("😀".repeat(280))).toBe(true)
    expect(cortarLegenda("😀".repeat(280)).cortada).toBe(false)
  })

  it("respeita um limite dado", () => {
    expect(cortarLegenda("um dois três quatro cinco", 12)).toEqual({ curta: "um dois…", cortada: true })
  })
})

describe("as hashtags à vista", () => {
  const tags = (n: number) => Array.from({ length: n }, (_, i) => `tag${i}`)

  it("mostra até 6 e diz quantas ficaram de fora", () => {
    expect(HASHTAGS_NO_ITEM).toBe(6)
    expect(hashtagsDoItem(tags(4))).toEqual({ visiveis: tags(4), restantes: 0 })
    expect(hashtagsDoItem(tags(6))).toEqual({ visiveis: tags(6), restantes: 0 })
    expect(hashtagsDoItem(tags(9))).toEqual({ visiveis: tags(6), restantes: 3 })
  })

  it("tira o # do começo, as repetidas e as vazias", () => {
    expect(hashtagsDoItem(["#vendas", "vendas", " ", "", "##marketing", "conteúdo"])).toEqual({ visiveis: ["vendas", "marketing", "conteúdo"], restantes: 0 })
  })

  it("sem hashtags, nada", () => {
    expect(hashtagsDoItem([])).toEqual({ visiveis: [], restantes: 0 })
  })
})

describe("o que o app não guarda", () => {
  it("conta os stories curtidos e os comentários à parte", () => {
    expect(semConteudoDe({ story_curtido: 79, comentario: 3, salvo: 2 })).toEqual({ stories: 79, comentarios: 3 })
    expect(semConteudoDe({})).toEqual({ stories: 0, comentarios: 0 })
  })

  it("com stories e comentários: a lista, o motivo e o aviso de que stories somem", () => {
    expect(avisoDoQueNaoSeGuarda({ porTipo: { story_curtido: 79, comentario: 3 }, semConteudo: 82 })).toBe(
      "79 stories curtidos e 3 comentários: o app não guarda o conteúdo deles. Stories somem em 24 horas."
    )
  })

  it("só stories: fala dos stories e dos 24 horas", () => {
    expect(avisoDoQueNaoSeGuarda({ porTipo: { story_curtido: 1 }, semConteudo: 1 })).toBe("1 story curtido: o app não guarda o conteúdo dele. Stories somem em 24 horas.")
    expect(avisoDoQueNaoSeGuarda({ porTipo: { story_curtido: 12 }, semConteudo: 12 })).toBe("12 stories curtidos: o app não guarda o conteúdo deles. Stories somem em 24 horas.")
  })

  it("só comentários: não fala de stories", () => {
    expect(avisoDoQueNaoSeGuarda({ porTipo: { comentario: 2 }, semConteudo: 2 })).toBe("2 comentários: o app não guarda o conteúdo deles.")
    expect(avisoDoQueNaoSeGuarda({ porTipo: { comentario: 1 }, semConteudo: 1 })).toBe("1 comentário: o app não guarda o conteúdo dele.")
  })

  it("sem nenhum dos dois, não há aviso", () => {
    expect(avisoDoQueNaoSeGuarda({ porTipo: { salvo: 4 }, semConteudo: 0 })).toBeNull()
  })

  it("o 'e' e o plural seguem o idioma da tela", () => {
    const r = { porTipo: { story_curtido: 2, comentario: 1 } as Contagens, semConteudo: 3 }
    definirIdioma("en")
    expect(avisoDoQueNaoSeGuarda(r)).toBe("2 liked stories and 1 comment: the app does not keep their content. Stories disappear after 24 hours.")
    definirIdioma("es")
    expect(avisoDoQueNaoSeGuarda(r)).toBe("2 stories con me gusta y 1 comentario: la app no guarda su contenido. Los stories desaparecen en 24 horas.")
  })
})

describe("por que a lista veio vazia", () => {
  it("só stories, só comentários, os dois, ou nada guardado", () => {
    expect(motivoDoVazio({ story_curtido: 5 })).toBe("so_stories")
    expect(motivoDoVazio({ comentario: 2 })).toBe("so_comentarios")
    expect(motivoDoVazio({ story_curtido: 5, comentario: 2 })).toBe("stories_e_comentarios")
    expect(motivoDoVazio({})).toBe("nada")
  })

  it("cada motivo tem a frase no dicionário de cada idioma", () => {
    for (const idioma of IDIOMAS)
      for (const m of ["so_stories", "so_comentarios", "stories_e_comentarios", "nada"])
        expect(temChave(idioma, `gosto.itens.vazio.${m}`), `${idioma}: ${m}`).toBe(true)
  })
})

describe("o limite da lista", () => {
  it("avisa só quando a conta tem mais itens do que a lista traz", () => {
    expect(passouDoLimite(200, 340)).toBe(true)
    expect(passouDoLimite(200, 200)).toBe(false)
    expect(passouDoLimite(12, 12)).toBe(false)
    expect(passouDoLimite(0, 0)).toBe(false)
  })

  it("o texto diz 'mostrando 200 de N'", async () => {
    const { t } = await import("@/lib/i18n")
    expect(t("gosto.itens.mostrando", { mostrados: "200", total: "340" })).toContain("Mostrando 200 de 340")
  })
})

describe("os rótulos de cada item", () => {
  const ACOES: Record<TipoInteracao, string> = {
    salvo: "Salvou",
    curtida: "Curtiu",
    visto: "Viu",
    post_visto: "Viu",
    video_assistido: "Viu o vídeo",
    comentario: "Comentou",
    story_curtido: "Curtiu o story",
  }

  it("a ação diz o que a pessoa fez: Salvou, Curtiu, Viu, Viu o vídeo", () => {
    for (const tipo of TIPOS_DE_INTERACAO) expect(nomeDaAcao(tipo)).toBe(ACOES[tipo])
  })

  it("o formato é de uma publicação só, no singular: Reel e Post", () => {
    expect(nomeDoFormatoDoItem("reel")).toBe("Reel")
    expect(nomeDoFormatoDoItem("post")).toBe("Post")
    expect(nomeDoFormatoDoItem("story")).toBe("Story")
    expect(nomeDoFormatoDoItem("outro")).toBe("Outro formato")
    expect(nomeDoFormatoDoItem("carrossel_novo")).toBe("carrossel novo")
  })

  it("as sete ações e os quatro formatos têm texto em cada idioma (sem cair no português)", () => {
    for (const idioma of IDIOMAS) {
      for (const tipo of TIPOS_DE_INTERACAO) expect(temChave(idioma, `gosto.itens.acao.${tipo}`), `${idioma}: ${tipo}`).toBe(true)
      for (const f of ["reel", "post", "story", "outro"]) expect(temChave(idioma, `gosto.itens.formato.${f}`), `${idioma}: ${f}`).toBe(true)
    }
  })

  it("a ação muda de idioma com a tela", () => {
    definirIdioma("en")
    expect(nomeDaAcao("salvo")).toBe("Saved")
    expect(nomeDaAcao("video_assistido")).toBe("Watched the video")
    definirIdioma("es")
    expect(nomeDaAcao("curtida")).toBe("Marcó con me gusta")
  })
})

describe("a dica do botão da linha", () => {
  it("diz o que o painel mostra, nos três idiomas, sem travessão", async () => {
    const { t } = await import("@/lib/i18n")
    expect(t("gosto.itens.dica")).toBe("Ver os conteúdos desta conta: o que você viu, curtiu e salvou")
    definirIdioma("en")
    expect(t("gosto.itens.dica")).toBe("See this account's content: what you watched, liked and saved")
    definirIdioma("es")
    expect(t("gosto.itens.dica")).toMatch(/Ver los contenidos de esta cuenta: lo que viste/)
    for (const dicionario of [pt, en, es])
      for (const [chave, texto] of Object.entries(dicionario)) if (chave.startsWith("gosto.itens.")) expect(texto, chave).not.toMatch(/[\u2014\u2013]/)
  })
})
