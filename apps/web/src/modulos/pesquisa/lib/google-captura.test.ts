import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { definirIdioma, limparMensagens, registrarMensagens, t } from "@/lib/i18n"
import en from "../i18n/en"
import es from "../i18n/es"
import pt from "../i18n/pt"
import { ITENS_NA_LISTA_CURTA, blocosDaImagem, enderecoDaCaptura, listaCurta, resumoDaMidia } from "./google-captura"
import type { MidiaDaPagina } from "./google"

beforeEach(() => {
  registrarMensagens({ pt, en, es })
})
afterEach(() => limparMensagens())

const midia = (extra: Partial<MidiaDaPagina> = {}): MidiaDaPagina => ({ temVideo: null, quantidadeDeImagens: "", observacao: "", ...extra })

describe("o endereço do print", () => {
  it("aponta para a rota da captura da página, por id, sem projeto no caminho", () => {
    expect(enderecoDaCaptura("b1", "p9")).toBe("/api/buscas-google/b1/paginas/p9/captura")
  })

  it("protege o caminho de um id com barra ou espaço", () => {
    expect(enderecoDaCaptura("b/1", "p 9")).toBe("/api/buscas-google/b%2F1/paginas/p%209/captura")
  })
})

describe("as listas curtas", () => {
  it("tira vazio, espaço sobrando e repetido (sem diferenciar maiúscula), na ordem em que vieram", () => {
    expect(listaCurta([" (11) 99999-0000 ", "", "   ", "contato@loja.com.br", "CONTATO@loja.com.br", "(11) 99999-0000"])).toEqual(["(11) 99999-0000", "contato@loja.com.br"])
  })

  it("corta no limite, e lista ausente ou vazia vira vazia", () => {
    const muitos = Array.from({ length: 20 }, (_, i) => `contato ${i}`)
    expect(listaCurta(muitos)).toHaveLength(ITENS_NA_LISTA_CURTA)
    expect(listaCurta(muitos, 3)).toEqual(["contato 0", "contato 1", "contato 2"])
    expect(listaCurta(undefined)).toEqual([])
    expect(listaCurta(null)).toEqual([])
    expect(listaCurta([])).toEqual([])
  })

  it("item que não é texto (a leitura veio torta) é ignorado, sem quebrar", () => {
    expect(listaCurta(["ok", 5, null, { a: 1 }] as unknown as string[])).toEqual(["ok"])
  })
})

describe("o texto da mídia", () => {
  it("muitas imagens e vídeo viram dois selos, e a observação vai à parte", () => {
    expect(resumoDaMidia(midia({ quantidadeDeImagens: "muitas", temVideo: true, observacao: "Fotos de alunas no topo." }))).toEqual({
      selos: ["Muitas imagens", "Tem vídeo"],
      observacao: "Fotos de alunas no topo.",
    })
  })

  it("as três quantidades conhecidas têm texto próprio, também com maiúscula e espaço sobrando", () => {
    expect(resumoDaMidia(midia({ quantidadeDeImagens: "nenhuma" }))?.selos).toEqual(["Sem imagens"])
    expect(resumoDaMidia(midia({ quantidadeDeImagens: "poucas" }))?.selos).toEqual(["Poucas imagens"])
    expect(resumoDaMidia(midia({ quantidadeDeImagens: " Muitas " }))?.selos).toEqual(["Muitas imagens"])
  })

  it("quantidade que a tela não conhece aparece como a leitura escreveu, nunca como chave interna", () => {
    expect(resumoDaMidia(midia({ quantidadeDeImagens: "várias" }))?.selos).toEqual(["Imagens: várias"])
    expect(resumoDaMidia(midia({ quantidadeDeImagens: "constructor" }))?.selos).toEqual(["Imagens: constructor"])
  })

  it("vídeo só aparece quando a leitura afirmou: falso e 'não deu para ver' não dizem nada", () => {
    expect(resumoDaMidia(midia({ quantidadeDeImagens: "poucas", temVideo: false }))?.selos).toEqual(["Poucas imagens"])
    expect(resumoDaMidia(midia({ quantidadeDeImagens: "poucas", temVideo: null }))?.selos).toEqual(["Poucas imagens"])
    expect(resumoDaMidia(midia({ temVideo: true }))?.selos).toEqual(["Tem vídeo"])
  })

  it("só a observação já basta para o bloco existir; sem selo nem observação, o bloco some", () => {
    expect(resumoDaMidia(midia({ observacao: "  Só ícones pequenos.  " }))).toEqual({ selos: [], observacao: "Só ícones pequenos." })
    expect(resumoDaMidia(midia())).toBeNull()
    expect(resumoDaMidia(midia({ temVideo: false, quantidadeDeImagens: "  ", observacao: "  " }))).toBeNull()
    expect(resumoDaMidia(undefined)).toBeNull()
    expect(resumoDaMidia(null)).toBeNull()
  })

  it("fala o idioma da tela", () => {
    definirIdioma("en")
    expect(resumoDaMidia(midia({ quantidadeDeImagens: "muitas", temVideo: true }))?.selos).toEqual(["Many images", "Has video"])
    definirIdioma("es")
    expect(resumoDaMidia(midia({ quantidadeDeImagens: "poucas", temVideo: true }))?.selos).toEqual(["Pocas imágenes", "Tiene video"])
  })
})

describe("quais blocos a leitura ganha", () => {
  it("leitura antiga, sem nenhum campo do print, não ganha bloco nem selo", () => {
    expect(blocosDaImagem({})).toEqual({ midia: null, contatos: [], ilegivel: [], comImagem: false })
  })

  it("leitura com o print traz cada bloco que tem conteúdo", () => {
    const blocos = blocosDaImagem({
      leituraComImagem: true,
      midia: midia({ quantidadeDeImagens: "muitas" }),
      contatos: ["(11) 3000-0000", "contato@loja.com.br"],
      ilegivel: ["Letras miúdas dos cartões"],
    })
    expect(blocos.comImagem).toBe(true)
    expect(blocos.midia?.selos).toEqual(["Muitas imagens"])
    expect(blocos.contatos).toEqual(["(11) 3000-0000", "contato@loja.com.br"])
    expect(blocos.ilegivel).toEqual(["Letras miúdas dos cartões"])
  })

  it("bloco sem conteúdo fica de fora, mesmo com os outros presentes", () => {
    const blocos = blocosDaImagem({ leituraComImagem: true, midia: midia(), contatos: [], ilegivel: ["", "  "] })
    expect(blocos).toEqual({ midia: null, contatos: [], ilegivel: [], comImagem: true })
  })

  it("o selo só vale quando leituraComImagem é verdadeiro", () => {
    expect(blocosDaImagem({ leituraComImagem: false }).comImagem).toBe(false)
    expect(blocosDaImagem({ leituraComImagem: undefined }).comImagem).toBe(false)
    expect(blocosDaImagem({ leituraComImagem: true }).comImagem).toBe(true)
  })
})

describe("a miniatura do print", () => {
  it("o texto alternativo leva o título da página nos três idiomas", () => {
    for (const idioma of ["pt", "en", "es"] as const) {
      definirIdioma(idioma)
      expect(t("pesquisa.google.pagina.captura.alt", { titulo: "Curso X" })).toContain("Curso X")
    }
  })
})
