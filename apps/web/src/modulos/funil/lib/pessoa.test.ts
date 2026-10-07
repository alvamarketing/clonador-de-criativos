import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { definirIdioma, limparMensagens, registrarMensagens } from "@/lib/i18n"
import en from "../i18n/en"
import es from "../i18n/es"
import pt from "../i18n/pt"
import {
  anuncianteDoFavorito,
  anuncianteLimpo,
  anunciosDoCandidato,
  desenhoDoFunil,
  favoritosParaEscolher,
  interpretarPagina,
  LINHAS_DO_DESENHO,
  mesmaPagina,
  type DesenhoDoFunil,
} from "./pessoa"
import type {
  CandidatoDoFunil,
  EntradaDoFunil,
  MetricasDoAnunciante,
  PaginaConhecida,
} from "./types"

beforeEach(() => {
  registrarMensagens({ pt, en, es })
  definirIdioma("pt")
})
afterEach(() => limparMensagens())

describe("o número da página colado", () => {
  it("o número de 5 a 25 dígitos vale, com os espaços das pontas arrumados", () => {
    expect(interpretarPagina("738424242687707")).toEqual({
      ok: true,
      id: "738424242687707",
    })
    expect(interpretarPagina("  738424242687707 \n")).toEqual({
      ok: true,
      id: "738424242687707",
    })
    expect(interpretarPagina("12345")).toEqual({ ok: true, id: "12345" })
    expect(interpretarPagina("1".repeat(25))).toMatchObject({ ok: true })
  })

  it("número curto ou longo demais diz que o tamanho está errado", () => {
    expect(interpretarPagina("1234")).toEqual({ ok: false, motivo: "numero" })
    expect(interpretarPagina("1".repeat(26))).toEqual({
      ok: false,
      motivo: "numero",
    })
    expect(interpretarPagina("0")).toEqual({ ok: false, motivo: "numero" })
  })

  it("campo em branco é vazio, sem erro de formato", () => {
    expect(interpretarPagina("")).toEqual({ ok: false, motivo: "vazio" })
    expect(interpretarPagina("   \n ")).toEqual({ ok: false, motivo: "vazio" })
  })
})

describe("o link da Biblioteca de Anúncios colado", () => {
  const LINK =
    "https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=ALL&view_all_page_id=738424242687707&search_type=page&media_type=all"

  it("tira o número de view_all_page_id", () => {
    expect(interpretarPagina(LINK)).toEqual({ ok: true, id: "738424242687707" })
  })

  it("vale sem o https, com subdomínio e com o parâmetro em qualquer lugar da consulta", () => {
    expect(
      interpretarPagina(
        "facebook.com/ads/library/?view_all_page_id=738424242687707"
      )
    ).toEqual({ ok: true, id: "738424242687707" })
    expect(
      interpretarPagina(
        "http://web.facebook.com/ads/library/?country=BR&view_all_page_id=12345&media_type=all"
      )
    ).toEqual({ ok: true, id: "12345" })
  })

  it("link da Biblioteca sem a página (busca por palavra, por exemplo) não vale: mostra a orientação", () => {
    expect(
      interpretarPagina(
        "https://www.facebook.com/ads/library/?active_status=active&q=hof&search_type=keyword_unordered"
      )
    ).toEqual({ ok: false, motivo: "outro" })
    expect(interpretarPagina("https://www.facebook.com/pedrosobral")).toEqual({
      ok: false,
      motivo: "outro",
    })
  })

  it("link de outro lugar não vale, mesmo com o parâmetro", () => {
    expect(
      interpretarPagina(
        "https://exemplo.com/ads/library/?view_all_page_id=738424242687707"
      )
    ).toEqual({ ok: false, motivo: "outro" })
    // um endereço que só termina parecido com o do Facebook não é o do Facebook
    expect(
      interpretarPagina(
        "https://notfacebook.com/?view_all_page_id=738424242687707"
      )
    ).toEqual({ ok: false, motivo: "outro" })
    expect(
      interpretarPagina(
        "https://facebook.com.evil.example/?view_all_page_id=738424242687707"
      )
    ).toEqual({ ok: false, motivo: "outro" })
  })

  it("endereço que não é http nem https não vale", () => {
    expect(
      interpretarPagina(
        "javascript://facebook.com/?view_all_page_id=738424242687707"
      )
    ).toEqual({ ok: false, motivo: "outro" })
    expect(
      interpretarPagina("ftp://facebook.com/?view_all_page_id=738424242687707")
    ).toEqual({ ok: false, motivo: "outro" })
  })

  it("número de página de tamanho errado dentro do link diz que o tamanho está errado", () => {
    expect(
      interpretarPagina(
        "https://www.facebook.com/ads/library/?view_all_page_id=1234"
      )
    ).toEqual({ ok: false, motivo: "numero" })
  })

  it("parâmetro que não é número não vale", () => {
    expect(
      interpretarPagina(
        "https://www.facebook.com/ads/library/?view_all_page_id=abc"
      )
    ).toEqual({ ok: false, motivo: "outro" })
  })

  it("um nome, um @ ou uma frase não valem: o caminho é procurar pelo nome", () => {
    for (const texto of ["Pedro Sobral", "@pedrosobral", "pedro sobral cst"])
      expect(interpretarPagina(texto)).toEqual({ ok: false, motivo: "outro" })
  })

  it("texto com espaço no meio não é um link, mesmo que comece como um", () => {
    expect(
      interpretarPagina(
        "https://www.facebook.com/ads/library/?view_all_page_id=738424242687707 e mais"
      )
    ).toEqual({ ok: false, motivo: "outro" })
  })
})

describe("a página que vai ao pedido", () => {
  it("o nome vem com os espaços arrumados e no máximo 200 letras", () => {
    expect(
      anuncianteLimpo({ id: " 12345 ", nome: "  Pedro   Sobral \t CST " })
    ).toEqual({ id: "12345", nome: "Pedro Sobral CST" })
    expect(
      anuncianteLimpo({ id: "12345", nome: "a".repeat(300) })?.nome
    ).toHaveLength(200)
  })

  it("sem nome que valha, é Página e o número, no idioma da tela", () => {
    expect(anuncianteLimpo({ id: "12345", nome: "" })?.nome).toBe(
      "Página 12345"
    )
    expect(anuncianteLimpo({ id: "12345", nome: " x " })?.nome).toBe(
      "Página 12345"
    )
    definirIdioma("en")
    expect(anuncianteLimpo({ id: "12345", nome: "" })?.nome).toBe("Page 12345")
    definirIdioma("es")
    expect(anuncianteLimpo({ id: "12345", nome: "" })?.nome).toBe(
      "Página 12345"
    )
  })

  it("número que não vale, ou página nenhuma, não vira pedido", () => {
    expect(anuncianteLimpo(null)).toBeNull()
    expect(anuncianteLimpo(undefined)).toBeNull()
    expect(anuncianteLimpo({ id: "1234", nome: "Fulano" })).toBeNull()
    expect(anuncianteLimpo({ id: "abc12", nome: "Fulano" })).toBeNull()
  })

  it("o favorito vira a página escolhida: número e nome; sem número que valha, nada", () => {
    expect(
      anuncianteDoFavorito({ anuncianteId: "738424242687707", nome: "Pedro" })
    ).toEqual({ id: "738424242687707", nome: "Pedro" })
    expect(
      anuncianteDoFavorito({ anuncianteId: "sem-numero", nome: "Quebrada" })
    ).toBeNull()
  })

  it("duas escolhas são a mesma página quando o número é o mesmo; sem escolha, nunca", () => {
    const a = { id: "12345", nome: "A" }
    expect(mesmaPagina(a, { id: "12345", nome: "outro nome" })).toBe(true)
    expect(mesmaPagina(a, { id: "54321", nome: "A" })).toBe(false)
    expect(mesmaPagina(a, null)).toBe(false)
    expect(mesmaPagina(null, null)).toBe(false)
  })
})

const conhecida = (extra: Partial<PaginaConhecida>): PaginaConhecida => ({
  etiquetaId: "e1",
  etiquetaNome: "Pedro Sobral",
  favorita: false,
  anuncianteId: "738424242687707",
  nome: "Pedro Sobral - CST",
  anunciosVistos: 10,
  ...extra,
})

describe("a lista dos meus favoritos", () => {
  it("os favoritos vêm primeiro, e dentro de cada grupo quem tem mais anúncios já vistos; a ordem do servidor desempata", () => {
    const lista = favoritosParaEscolher([
      conhecida({ etiquetaId: "a", anuncianteId: "11111", anunciosVistos: 3 }),
      conhecida({ etiquetaId: "b", anuncianteId: "22222", anunciosVistos: 9 }),
      conhecida({
        etiquetaId: "c",
        anuncianteId: "33333",
        anunciosVistos: 1,
        favorita: true,
      }),
      conhecida({ etiquetaId: "d", anuncianteId: "44444", anunciosVistos: 9 }),
    ])
    expect(lista.map((p) => p.etiquetaId)).toEqual(["c", "b", "d", "a"])
  })

  it("página sem número válido fica de fora: não há o que escolher", () => {
    const lista = favoritosParaEscolher([
      conhecida({ etiquetaId: "a", anuncianteId: "" }),
      conhecida({ etiquetaId: "b", anuncianteId: "123" }),
      conhecida({ etiquetaId: "c", anuncianteId: "55555" }),
    ])
    expect(lista.map((p) => p.etiquetaId)).toEqual(["c"])
  })

  it("duas etiquetas na mesma página aparecem uma vez só, a primeira da ordem", () => {
    const lista = favoritosParaEscolher([
      conhecida({ etiquetaId: "a", anuncianteId: "11111" }),
      conhecida({
        etiquetaId: "b",
        anuncianteId: "11111",
        favorita: true,
        etiquetaNome: "Apelido",
      }),
    ])
    expect(lista).toHaveLength(1)
    expect(lista[0]?.etiquetaId).toBe("b")
  })

  it("lista vazia dá lista vazia", () => {
    expect(favoritosParaEscolher([])).toEqual([])
  })
})

const metricas = (
  criativosAtivos: number,
  copias = 0,
  extra: Partial<MetricasDoAnunciante> = {}
): MetricasDoAnunciante => ({
  criativosAtivos,
  criativoDias: criativosAtivos * 30,
  sustentados90: 0,
  maisAntigoDias: 30,
  copias,
  distribuicao: {
    ate30: criativosAtivos,
    de31a90: 0,
    de91a180: 0,
    de181a365: 0,
    acima365: 0,
  },
  formatos: { video: criativosAtivos, imagem: 0, carrossel: 0 },
  ...extra,
})

type CandidatoDoDesenho = Pick<
  CandidatoDoFunil,
  "nome" | "entrada" | "metricas" | "posicao"
>

const pagina = (
  nome: string,
  ativos: number,
  copias = 0,
  posicao = 1
): CandidatoDoDesenho => ({
  nome,
  posicao,
  metricas: metricas(ativos, copias),
  entrada: {
    tipo: "pagina",
    url: `https://${nome}`,
    dominio: nome.split("/")[0]!,
  },
})
const whatsapp = (
  ativos: number,
  posicao: number,
  numero = "5511999990000"
): CandidatoDoDesenho => ({
  nome: `wa.me/${numero}`,
  posicao,
  metricas: metricas(ativos),
  entrada: { tipo: "whatsapp", url: `https://wa.me/${numero}` },
})
const checkout = (
  ativos: number,
  posicao: number,
  plataforma: string | null = "Hotmart"
): CandidatoDoDesenho => ({
  nome: "pay.hotmart.com/abc",
  posicao,
  metricas: metricas(ativos),
  entrada: { tipo: "checkout", url: "https://pay.hotmart.com/abc", plataforma },
})

const rotulos = (d: DesenhoDoFunil) => d.linhas.map((l) => l.rotulo)

describe("os anúncios de um candidato", () => {
  it("são os criativos distintos mais as cópias para outros públicos: o que a página de fato rodou", () => {
    expect(anunciosDoCandidato({ criativosAtivos: 10, copias: 2 })).toBe(12)
    expect(anunciosDoCandidato({ criativosAtivos: 3, copias: 0 })).toBe(3)
    expect(anunciosDoCandidato({ criativosAtivos: 0, copias: 0 })).toBe(0)
  })
})

describe("o micro-desenho do funil", () => {
  it("uma linha por destino, do que recebe mais anúncios ao que recebe menos, com a parte de cada um no total", () => {
    const d = desenhoDoFunil([
      pagina("go.x.com/lives", 10, 2, 1),
      whatsapp(5, 2),
      checkout(2, 3),
      pagina("x.com/blog", 1, 0, 4),
    ])
    expect(d.total).toBe(20)
    expect(d.linhas.map((l) => [l.rotulo, l.anuncios])).toEqual([
      ["go.x.com/lives", 12],
      ["WhatsApp direto", 5],
      ["Checkout direto (Hotmart)", 2],
      ["x.com/blog", 1],
    ])
    expect(d.linhas.map((l) => l.pct)).toEqual([60, 25, 10, 5])
    expect(d.outros).toBeNull()
  })

  it("as partes somam 100 por cento", () => {
    const d = desenhoDoFunil([
      pagina("a.com/1", 7, 0, 1),
      pagina("a.com/2", 3, 0, 2),
      whatsapp(2, 3),
    ])
    const soma = d.linhas.reduce((s, l) => s + l.pct, 0)
    expect(soma).toBeCloseTo(100, 6)
  })

  it("WhatsApp e checkout direto são destinos como os outros, e o tipo de cada linha diz o que é", () => {
    const d = desenhoDoFunil([
      whatsapp(5, 1),
      checkout(2, 2),
      pagina("a.com/x", 1, 0, 3),
    ])
    expect(d.linhas.map((l) => l.tipo)).toEqual([
      "whatsapp",
      "checkout",
      "pagina",
    ])
  })

  it("vários números de WhatsApp juntam numa linha só, e o checkout junta por plataforma", () => {
    const d = desenhoDoFunil([
      whatsapp(4, 1, "5511111110000"),
      whatsapp(3, 2, "5511222220000"),
      checkout(2, 3, "Hotmart"),
      checkout(1, 4, "Kiwify"),
      checkout(1, 5, "hotmart"),
    ])
    expect(d.linhas.map((l) => [l.rotulo, l.anuncios])).toEqual([
      ["WhatsApp direto", 7],
      ["Checkout direto (Hotmart)", 3],
      ["Checkout direto (Kiwify)", 1],
    ])
  })

  it("checkout sem plataforma conhecida diz só checkout direto", () => {
    const d = desenhoDoFunil([checkout(3, 1, null)])
    expect(rotulos(d)).toEqual(["Checkout direto"])
  })

  it("empate no número de anúncios segue a ordem do ranking", () => {
    const d = desenhoDoFunil([
      pagina("b.com/2", 4, 0, 2),
      pagina("a.com/1", 4, 0, 1),
      pagina("c.com/3", 4, 0, 3),
    ])
    expect(rotulos(d)).toEqual(["a.com/1", "b.com/2", "c.com/3"])
  })

  it("sem candidato, ou com todos sem anúncio, o total é zero e não há linha", () => {
    expect(desenhoDoFunil([])).toEqual({ total: 0, linhas: [], outros: null })
    const d = desenhoDoFunil([pagina("a.com/1", 0, 0, 1), whatsapp(0, 2)])
    expect(d).toEqual({ total: 0, linhas: [], outros: null })
  })

  it("um destino com anúncio e outro sem: só o que tem anúncio aparece, com 100 por cento", () => {
    const d = desenhoDoFunil([
      pagina("a.com/1", 6, 0, 1),
      pagina("b.com/2", 0, 0, 2),
    ])
    expect(d.linhas).toHaveLength(1)
    expect(d.linhas[0]).toMatchObject({
      rotulo: "a.com/1",
      anuncios: 6,
      pct: 100,
    })
  })

  it("passando do limite de linhas, o resto vira uma linha de outros destinos, com a soma e a parte", () => {
    const candidatos = Array.from({ length: 12 }, (_, i) =>
      pagina(`d${i}.com/x`, 12 - i, 0, i + 1)
    )
    const d = desenhoDoFunil(candidatos)
    expect(LINHAS_DO_DESENHO).toBe(8)
    expect(d.linhas).toHaveLength(8)
    // os 4 menores: 4 + 3 + 2 + 1
    expect(d.outros).toMatchObject({ destinos: 4, anuncios: 10 })
    expect(d.outros!.pct).toBeCloseTo((10 / 78) * 100, 6)
    expect(d.total).toBe(78)
  })

  it("sobrando só um destino além do limite, ele mesmo aparece em vez de 1 outro destino", () => {
    const candidatos = Array.from({ length: 9 }, (_, i) =>
      pagina(`d${i}.com/x`, 9 - i, 0, i + 1)
    )
    const d = desenhoDoFunil(candidatos)
    expect(d.linhas).toHaveLength(9)
    expect(d.outros).toBeNull()
  })

  it("o limite de linhas pode ser outro, e nunca menor que uma", () => {
    const candidatos = [
      pagina("a.com/1", 5, 0, 1),
      pagina("b.com/2", 4, 0, 2),
      pagina("c.com/3", 3, 0, 3),
      pagina("d.com/4", 2, 0, 4),
    ]
    expect(desenhoDoFunil(candidatos, 2).linhas).toHaveLength(2)
    expect(desenhoDoFunil(candidatos, 2).outros).toMatchObject({
      destinos: 2,
      anuncios: 5,
    })
    expect(desenhoDoFunil(candidatos, 0).linhas).toHaveLength(1)
  })

  it("não depende da ordem em que os candidatos chegam", () => {
    const entrada: CandidatoDoDesenho[] = [
      pagina("a.com/1", 5, 0, 1),
      whatsapp(5, 2),
      pagina("b.com/2", 5, 0, 3),
    ]
    expect(rotulos(desenhoDoFunil([...entrada].reverse()))).toEqual(
      rotulos(desenhoDoFunil(entrada))
    )
  })

  it("a entrada de uma página sem nome escreve o domínio", () => {
    const entrada: EntradaDoFunil = {
      tipo: "pagina",
      url: "https://go.x.com/lives",
      dominio: "go.x.com",
    }
    const d = desenhoDoFunil([
      { nome: "  ", posicao: 1, metricas: metricas(3), entrada },
    ])
    expect(rotulos(d)).toEqual(["go.x.com"])
  })
})
