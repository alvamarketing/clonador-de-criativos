import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { definirIdioma, limparMensagens, registrarMensagens } from "@/lib/i18n"
import enPesquisa from "@/modulos/pesquisa/i18n/en"
import esPesquisa from "@/modulos/pesquisa/i18n/es"
import ptPesquisa from "@/modulos/pesquisa/i18n/pt"
import en from "../i18n/en"
import es from "../i18n/es"
import pt from "../i18n/pt"
import { textoDoMapa } from "./mapa-texto"
import type { ConcorrenteDoFunil, FunilDetalhe } from "./types"

beforeEach(() => {
  registrarMensagens({
    pt: { ...ptPesquisa, ...pt },
    en: { ...enPesquisa, ...en },
    es: { ...esPesquisa, ...es },
  })
})
afterEach(() => limparMensagens())

const completo: ConcorrenteDoFunil = {
  id: "c1",
  indice: 1,
  dominio: "alfa.com.br",
  posicao: 2,
  pagina: {
    id: "p1",
    url: "https://www.alfa.com.br/curso",
    titulo: "Curso de HOF",
    tipo: "venda_direta",
    statusLeitura: "lida",
    leitura: {
      promessaPrincipal: "Aprenda harmonização facial",
      oferta: {
        descricao: "Curso completo com certificado",
        preco: "R$ 1.497",
      },
    },
    precos: [],
    sinalDeCompra: true,
    temCaptura: true,
    capturaUrl: "/api/buscas-google/b1/paginas/p1/captura",
  },
  destinos: {
    checkout: [
      { plataforma: "Hotmart", url: "https://pay.hotmart.com/ABC123" },
    ],
    whatsapp: ["https://wa.me/5511999990000"],
    redes: [
      { rede: "instagram", url: "https://instagram.com/alfa" },
      { rede: "youtube", url: "https://youtube.com/@alfa" },
    ],
  },
  anuncios: {
    pedidoId: "ped1",
    status: "coletado",
    total: 12,
    ativos: 8,
    diasDoMaisAntigo: 90,
    formatos: { video: 5, imagem: 6, carrossel: 1 },
    destinoMaisComum: "https://alfa.com.br/oferta",
  },
  caminho: ["anuncio", "pagina", "whatsapp", "checkout"],
}

const vazio: ConcorrenteDoFunil = {
  id: "c2",
  indice: 2,
  dominio: "beta.com.br",
  posicao: 5,
  pagina: null,
  destinos: { checkout: [], whatsapp: [], redes: [] },
  anuncios: null,
  caminho: [],
}

function detalhe(extra: Partial<FunilDetalhe> = {}): FunilDetalhe {
  return {
    funil: {
      id: "f1",
      termo: "curso de hof online",
      pais: "br",
      estado: "pronto",
      etapa: null,
      erro: null,
      opcoes: {
        concorrentes: 5,
        anuncios: true,
        anunciosPorConcorrente: 15,
        lerPaginas: true,
        sintese: true,
      },
      estimativaUsd: 1.03,
      gastoUsd: 0.98,
      buscaId: "b1",
      criadoEm: "2026-10-05T15:00:00.000Z",
      atualizadoEm: "2026-10-05T15:20:00.000Z",
      concluidoEm: "2026-10-05T15:20:00.000Z",
      sinteseStatus: "pronta",
    },
    etapas: [],
    concorrentes: [completo, vazio],
    sintese: {
      modelo: "modelo-forte",
      geradaEm: "2026-10-05T15:19:00.000Z",
      padroes: [
        {
          titulo: "Página antes do checkout",
          descricao:
            "Quase todos mandam o cliente do anúncio para uma página de venda [1] e só depois ao checkout [2].",
          paginas: [1, 2],
          confianca: "alta",
        },
      ],
      diferenciais: [
        {
          titulo: "Garantia em vídeo",
          descricao: "Só o [1] mostra a garantia em vídeo.",
          paginas: [1],
          confianca: "baixa",
        },
      ],
      concorrentes: [
        { indice: 1, dominio: "alfa.com.br" },
        { indice: 2, dominio: "beta.com.br" },
      ],
      ressalvas: ["Só um concorrente tinha leitura completa."],
    },
    ...extra,
  }
}

describe("o texto do mapa do funil", () => {
  it("leva a palavra, a comparação e, por concorrente, os quatro degraus com os dados e os links", () => {
    const texto = textoDoMapa(detalhe())
    expect(texto.split("\n")).toEqual([
      "Mapa do funil: curso de hof online",
      `Brasil · ${new Date("2026-10-05T15:00:00.000Z").toLocaleDateString("pt-BR", { day: "2-digit", month: "short", year: "numeric" })} · 2 concorrentes`,
      "",
      "Comparação dos funis",
      `Feita por modelo-forte em ${new Date("2026-10-05T15:19:00.000Z").toLocaleDateString("pt-BR", { day: "2-digit", month: "short", year: "numeric" })}.`,
      "",
      "O que se repete",
      "- Página antes do checkout (confiança alta): Quase todos mandam o cliente do anúncio para uma página de venda (#1) e só depois ao checkout (#2). [#1 alfa.com.br, #2 beta.com.br]",
      "",
      "O que quase ninguém faz",
      "- Garantia em vídeo (confiança baixa): Só o (#1) mostra a garantia em vídeo. [#1 alfa.com.br]",
      "",
      "Ressalvas",
      "- Só um concorrente tinha leitura completa.",
      "",
      "Concorrentes",
      "",
      "1. alfa.com.br (posição 2 no Google)",
      "   Caminho: Anúncio, Página, WhatsApp, Checkout",
      "   Anúncios: 12 anúncios, 8 no ar, o mais antigo roda há 90 dias. Vídeo 5, Imagem 6, Carrossel 1. Destino mais comum: https://alfa.com.br/oferta",
      "   Página: Curso de HOF (Vende), https://www.alfa.com.br/curso. Promessa: Aprenda harmonização facial. Oferta: Curso completo com certificado. Preço: R$ 1.497",
      "   Chamada: Checkout Hotmart: https://pay.hotmart.com/ABC123. WhatsApp: https://wa.me/5511999990000",
      "   Redes: Instagram: https://instagram.com/alfa. YouTube: https://youtube.com/@alfa",
      "",
      "2. beta.com.br (posição 5 no Google)",
      "   Caminho: Nenhum degrau encontrado",
      "   Anúncios: Não encontrado",
      "   Página: Não encontrado",
      "   Chamada: Não encontrado",
      "   Redes: Não encontrado",
    ])
  })

  it("degrau sem dado nunca some do texto: diz por que não há", () => {
    const texto = textoDoMapa(
      detalhe({
        sintese: null,
        funil: {
          ...detalhe().funil,
          opcoes: { anuncios: false },
          estado: "pronto",
        },
        concorrentes: [vazio],
      })
    )
    expect(texto).toContain("   Anúncios: Não pedido neste funil")
    expect(texto).toContain("   Página: Não encontrado")
    const andando = textoDoMapa(
      detalhe({
        sintese: null,
        funil: { ...detalhe().funil, estado: "lendo" },
        concorrentes: [vazio],
      })
    )
    expect(andando).toContain("   Página: Ainda não chegou aqui")
    const parou = textoDoMapa(
      detalhe({
        sintese: null,
        funil: { ...detalhe().funil, estado: "falhou" },
        concorrentes: [vazio],
      })
    )
    expect(parou).toContain("   Redes: O funil parou antes desta etapa")
  })

  it("sem comparação, a seção não aparece", () => {
    const texto = textoDoMapa(detalhe({ sintese: null }))
    expect(texto).not.toContain("Comparação dos funis")
    expect(texto).not.toContain("O que se repete")
    expect(texto).toContain("Concorrentes")
  })

  it("comparação só com padrões não deixa título de seção vazia", () => {
    const base = detalhe()
    const texto = textoDoMapa({
      ...base,
      sintese: { ...base.sintese!, diferenciais: [], ressalvas: [] },
    })
    expect(texto).toContain("O que se repete")
    expect(texto).not.toContain("O que quase ninguém faz")
    expect(texto).not.toContain("Ressalvas")
  })

  it("sem concorrente ainda, só a palavra (e a comparação, se houver)", () => {
    const texto = textoDoMapa(detalhe({ concorrentes: [], sintese: null }))
    expect(texto.split("\n")).toHaveLength(2)
    expect(texto).toContain("0 concorrentes")
    expect(texto).not.toContain("Concorrentes\n")
  })

  it("formulário aparece na chamada quando o caminho o indica", () => {
    const texto = textoDoMapa(
      detalhe({
        sintese: null,
        concorrentes: [{ ...vazio, caminho: ["pagina", "formulario"] }],
      })
    )
    expect(texto).toContain("   Chamada: Formulário")
  })

  it("endereço que não é http nem https sai como texto, sem virar link, e o print (endereço local) nunca entra", () => {
    const perigoso: ConcorrenteDoFunil = {
      ...completo,
      destinos: {
        checkout: [{ plataforma: "X", url: "javascript:alert(1)" }],
        whatsapp: [],
        redes: [],
      },
    }
    const texto = textoDoMapa(
      detalhe({ sintese: null, concorrentes: [perigoso] })
    )
    expect(texto).toContain("Checkout X: javascript:alert(1)")
    expect(texto).not.toContain("/api/")
  })

  it("segue o idioma da tela, nos rótulos e nos números", () => {
    definirIdioma("en")
    const texto = textoDoMapa(detalhe())
    expect(texto).toContain("Funnel map: curso de hof online")
    expect(texto).toContain("Brazil")
    expect(texto).toContain("2 competitors")
    expect(texto).toContain("Path: Ad, Page, WhatsApp, Checkout")
    expect(texto).toContain("12 ads")
    expect(texto).toContain("Not found")
    expect(texto).not.toMatch(/funil\./)
  })

  it("nenhum travessão sai do que o app escreve", () => {
    for (const idioma of ["pt", "en", "es"] as const) {
      definirIdioma(idioma)
      expect(textoDoMapa(detalhe())).not.toMatch(/[\u2014\u2013]/)
    }
  })
})
