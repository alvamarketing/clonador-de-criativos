import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { definirIdioma, limparMensagens, registrarMensagens } from "@/lib/i18n"
import enPesquisa from "@/modulos/pesquisa/i18n/en"
import esPesquisa from "@/modulos/pesquisa/i18n/es"
import ptPesquisa from "@/modulos/pesquisa/i18n/pt"
import en from "../i18n/en"
import es from "../i18n/es"
import pt from "../i18n/pt"
import { contagensEmTexto, frasesDaBase, resumoEmMarkdown } from "./resumo"
import type { AnaliseGosto } from "./types"

beforeEach(() =>
  registrarMensagens({
    pt: { ...ptPesquisa, ...pt },
    en: { ...enPesquisa, ...en },
    es: { ...esPesquisa, ...es },
  })
)
afterEach(() => limparMensagens())

function analise(extra: Partial<AnaliseGosto> = {}): AnaliseGosto {
  return {
    base: {
      interacoes: 612,
      contas: 301,
      contasSemDecisao: 87,
      periodoInicio: "2025-10-07T12:00:00Z",
      periodoFim: "2026-10-06T12:00:00Z",
    },
    porTipo: { curtida: 278, salvo: 107, story_curtido: 0, comentario: 1 },
    porFormato: { reel: 60, post: 30, story: 0, outro: 10 },
    porMes: [
      { mes: "2026-09", curtidas: 40, salvos: 7 },
      { mes: "2026-08", curtidas: 30, salvos: 3 },
    ],
    topContas: [
      {
        usuario: "maria.exemplo",
        nome: "Maria Exemplo | Marketing",
        seguidores: 2_300_000,
        pontos: 40,
        contagens: { curtida: 18, salvo: 1 },
      },
      {
        usuario: "sem.nome",
        nome: null,
        seguidores: null,
        pontos: 10,
        contagens: {},
      },
    ],
    hashtags: [
      { tag: "marketingdigital", n: 12 },
      { tag: "vendas", n: 5 },
    ],
    natureza: [
      { valor: "ensina", n: 30, salvos: 12 },
      { valor: "relato_pessoal", n: 10, salvos: 1 },
    ],
    dimensoes: {
      tema: [
        { valor: "dica_pratica", n: 20 },
        { valor: "mito_erro", n: 10 },
      ],
      cta: [{ valor: "salvar", n: 8 }],
    },
    classificados: 40,
    elegiveis: 500,
    aberturas: [
      {
        usuario: "joao",
        tipo: "salvo",
        texto: "Você ainda faz isso\ndo jeito antigo?",
        url: "https://www.instagram.com/reel/AbC123/",
      },
    ],
    ...extra,
  }
}

describe("a base do retrato", () => {
  it("diz quantas interações e contas entram, com o período, e o que fica de fora", () => {
    const f = frasesDaBase(analise().base, true)
    expect(f.base).toBe(
      "Baseado em 612 interações de 301 contas, de 7 de outubro de 2025 a 6 de outubro de 2026."
    )
    expect(f.fora).toBe(
      "Ficam de fora as contas marcadas ou sugeridas como Relação e as marcadas como Ignorar."
    )
    expect(f.semDecisao).toBe(
      "87 contas sem decisão entram: marque para refinar."
    )
  })

  it("com o interruptor desligado, as contas sem decisão ficam de fora", () => {
    expect(frasesDaBase(analise().base, false).semDecisao).toBe(
      "87 contas sem decisão ficam de fora."
    )
  })

  it("sem conta sem decisão, não fala delas; com uma só, usa o singular", () => {
    const base = analise().base
    expect(
      frasesDaBase({ ...base, contasSemDecisao: 0 }, true).semDecisao
    ).toBeNull()
    expect(
      frasesDaBase({ ...base, contasSemDecisao: 1 }, true).semDecisao
    ).toBe("1 conta sem decisão entra: marque para refinar.")
  })

  it("sem período, a frase não deixa lacuna", () => {
    const base = { ...analise().base, periodoInicio: null, periodoFim: null }
    expect(frasesDaBase(base, true).base).toBe(
      "Baseado em 612 interações de 301 contas."
    )
  })

  it("as contagens por tipo saem na ordem do desenho e sem os zeros", () => {
    expect(
      contagensEmTexto({ comentario: 3, salvo: 1, curtida: 18, visto: 0 })
    ).toBe("18 curtidas, 1 salvo, 3 comentários")
    expect(contagensEmTexto({})).toBe("")
  })
})

describe("o resumo em Markdown", () => {
  const md = () => resumoEmMarkdown(analise(), true)

  it("começa pelo título, a base e a frase de limite", () => {
    const linhas = md().split("\n")
    expect(linhas[0]).toBe("# Meu gosto no Instagram")
    expect(md()).toContain("Baseado em 612 interações de 301 contas")
    expect(md()).toContain(
      "> O que a pessoa consome não é o que o público dos clientes dela consome."
    )
  })

  it("lista os formatos com porcentagem e total, sem os que têm zero", () => {
    expect(md()).toContain("## Formatos")
    expect(md()).toContain("- Reels: 60% (60)")
    expect(md()).toContain("- Posts: 30% (30)")
    expect(md()).toContain("- Outros: 10% (10)")
    expect(md()).not.toContain("Stories: 0%")
  })

  it("lista as interações por tipo, sem os zeros", () => {
    expect(md()).toContain(
      "Interações: 278 curtidas, 107 salvos, 1 comentário."
    )
  })

  it("lista a natureza com os salvos e as dimensões com os rótulos traduzidos", () => {
    expect(md()).toContain("## O que você salva e o que você curte")
    expect(md()).toContain("- Ensina: 75% (12 salvos)")
    expect(md()).toContain("- Relato pessoal: 25% (1 salvo)")
    expect(md()).toContain("## Tema")
    expect(md()).toContain("- dica prática: 50% (20)")
    expect(md()).toContain("## Chamada final")
    expect(md()).toContain("- salvar: 20% (8)")
  })

  it("lista hashtags, contas que mais pesam e meses do mais antigo ao mais novo", () => {
    const texto = md()
    expect(texto).toContain("- #marketingdigital: 12")
    expect(texto).toContain(
      "- @maria.exemplo (Maria Exemplo \\| Marketing): 2,3 mi seguidores. 18 curtidas, 1 salvo"
    )
    expect(texto).toContain("- @sem.nome\n")
    expect(texto.indexOf("ago. de 2026")).toBeGreaterThan(-1)
    expect(texto.indexOf("ago. de 2026")).toBeLessThan(
      texto.indexOf("set. de 2026")
    )
  })

  it("as aberturas levam o aviso de referência e viram uma linha só", () => {
    expect(md()).toContain("## Aberturas de exemplo (referência, não copie)")
    expect(md()).toContain(
      '- "Você ainda faz isso do jeito antigo?" (@joao, salvo)'
    )
  })

  it("sem classificação, diz que a natureza e as dimensões não entram", () => {
    const texto = resumoEmMarkdown(
      analise({ classificados: 0, natureza: [], dimensoes: {} }),
      true
    )
    expect(texto).toContain("O conteúdo ainda não foi classificado")
    expect(texto).not.toContain("## Tema")
    expect(texto).not.toContain("O que você salva")
  })

  it("bloco sem dados não deixa título solto", () => {
    const texto = resumoEmMarkdown(
      analise({ hashtags: [], porMes: [], aberturas: [], topContas: [] }),
      true
    )
    expect(texto).not.toContain("## Hashtags")
    expect(texto).not.toContain("## Mês a mês")
    expect(texto).not.toContain("## Aberturas")
    expect(texto).not.toContain("## Contas que mais pesam")
  })

  it("nunca sai travessão, undefined nem NaN, em nenhum idioma", () => {
    for (const idioma of ["pt", "en", "es"] as const) {
      definirIdioma(idioma)
      const texto = md()
      expect(texto, idioma).not.toMatch(/[\u2014\u2013]/)
      expect(texto, idioma).not.toContain("undefined")
      expect(texto, idioma).not.toContain("NaN")
      expect(texto, idioma).not.toContain("gosto.")
    }
  })

  it("segue o idioma da tela", () => {
    definirIdioma("en")
    const texto = md()
    expect(texto).toContain("# My taste on Instagram")
    expect(texto).toContain("## Formats")
    expect(texto).toContain("- Teaches: 75% (12 saves)")
  })

  it("@usuario, nome, hashtag e abertura do Instagram não viram formatação no Markdown", () => {
    const texto = resumoEmMarkdown(
      analise({
        topContas: [
          {
            usuario: "maria_exemplo.*",
            nome: "Maria *Exemplo* | [Marketing]",
            seguidores: null,
            pontos: 1,
            contagens: {},
          },
        ],
        hashtags: [{ tag: "marketing_digital", n: 3 }],
        aberturas: [
          {
            usuario: "joao_silva",
            tipo: "salvo",
            texto: "Pare de `fazer` isso | agora <já>",
            url: "https://www.instagram.com/reel/AbC123/",
          },
        ],
      }),
      true
    )
    expect(texto).toContain(
      "- @maria\\_exemplo.\\* (Maria \\*Exemplo\\* \\| \\[Marketing\\])"
    )
    expect(texto).toContain("- #marketing\\_digital: 3")
    expect(texto).toContain(
      '- "Pare de \\`fazer\\` isso \\| agora \\<já\\>" (@joao\\_silva, salvo)'
    )
  })

  it("os números saem no formato do idioma, e não crus", () => {
    const grande = analise({
      porFormato: { reel: 1486, post: 0, story: 0, outro: 0 },
      hashtags: [{ tag: "vendas", n: 12345 }],
      dimensoes: { tema: [{ valor: "dica_pratica", n: 1200 }] },
      classificados: 2400,
    })
    const pt = resumoEmMarkdown(grande, true)
    expect(pt).toContain("- Reels: 100% (1.486)")
    expect(pt).toContain("- #vendas: 12.345")
    expect(pt).toContain("- dica prática: 50% (1.200)")
    definirIdioma("en")
    const en = resumoEmMarkdown(grande, true)
    expect(en).toContain("- Reels: 100% (1,486)")
    expect(en).toContain("- #vendas: 12,345")
  })

  it("termina com uma quebra de linha", () => {
    expect(md().endsWith("\n")).toBe(true)
  })
})
