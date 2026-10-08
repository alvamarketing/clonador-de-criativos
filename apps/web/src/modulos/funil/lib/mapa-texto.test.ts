import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { definirIdioma, limparMensagens, registrarMensagens } from "@/lib/i18n"
import enPesquisa from "@/modulos/pesquisa/i18n/en"
import esPesquisa from "@/modulos/pesquisa/i18n/es"
import ptPesquisa from "@/modulos/pesquisa/i18n/pt"
import en from "../i18n/en"
import es from "../i18n/es"
import pt from "../i18n/pt"
import { textoDoMapa } from "./mapa-texto"
import type {
  AnuncianteDoConcorrente,
  ConcorrenteDoFunil,
  FunilDetalhe,
} from "./types"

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
    erro: null,
    chamadaPrincipal: null,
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
    erro: null,
    total: 12,
    ativos: 8,
    diasDoMaisAntigo: 90,
    formatos: { video: 5, imagem: 6, carrossel: 1 },
    destinoMaisComum: "https://alfa.com.br/oferta",
  },
  caminho: ["anuncio", "pagina", "whatsapp", "checkout"],
  anunciante: null,
  google: null,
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
  anunciante: null,
  google: null,
}

function detalhe(extra: Partial<FunilDetalhe> = {}): FunilDetalhe {
  return {
    funil: {
      id: "f1",
      termo: "curso de hof online",
      pais: "br",
      modo: "google",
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
    estudo: null,
    google: null,
    candidatos: [],
    descartados: 0,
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

describe("o texto do mapa no modo Anúncios", () => {
  const metricas: AnuncianteDoConcorrente["metricas"] = {
    criativosAtivos: 12,
    criativoDias: 2160,
    sustentados90: 8,
    maisAntigoDias: 210,
    copias: 14,
    distribuicao: {
      ate30: 2,
      de31a90: 2,
      de91a180: 4,
      de181a365: 4,
      acima365: 0,
    },
    formatos: { video: 8, imagem: 3, carrossel: 1 },
  }
  const doAnunciante = (
    extra: Partial<ConcorrenteDoFunil> = {},
    entrada: AnuncianteDoConcorrente["entrada"] = {
      tipo: "pagina",
      url: "https://alfa.com.br/oferta",
      dominio: "alfa.com.br",
    }
  ): ConcorrenteDoFunil => ({
    ...completo,
    posicao: 1,
    anuncios: null,
    anunciante: {
      anuncianteId: "100200300400501",
      nome: "Alfa Cursos",
      pageUrl: "https://www.facebook.com/alfacursos",
      metricas,
      entrada,
    },
    ...extra,
  })
  const SEM_DESTINOS = { checkout: [], whatsapp: [], redes: [] }
  const modo = (concorrentes: ConcorrenteDoFunil[]) =>
    textoDoMapa(
      detalhe({
        sintese: null,
        funil: {
          ...detalhe().funil,
          opcoes: { concorrentes: 5, modo: "anuncios" },
        },
        concorrentes,
      })
    )

  it("diz a posição no ranking, quem anuncia e a entrada", () => {
    const linhas = modo([doAnunciante()]).split("\n")
    expect(linhas).toContain("1. alfa.com.br (posição 1 no ranking)")
    expect(linhas).toContain(
      "   Anunciante: Alfa Cursos, https://www.facebook.com/alfacursos"
    )
    expect(linhas).toContain(
      "   Entrada do funil: alfa.com.br, https://alfa.com.br/oferta"
    )
  })

  it("as métricas entram na linha dos anúncios: criativos, criativo-dias, o mais antigo, os sustentados, as cópias, os formatos e a idade", () => {
    const linha = modo([doAnunciante()])
      .split("\n")
      .find((l) => l.startsWith("   Anúncios:"))
    expect(linha).toBe(
      "   Anúncios: 12 criativos ativos, 2.160 criativo-dias, mais antigo há 210 dias, 8 sustentados (90 dias ou mais), 14 cópias. Vídeo 8, Imagem 3, Carrossel 1. Idade dos criativos: Até 30 dias: 2, 31 a 90 dias: 2, 91 a 180 dias: 4, 181 a 365 dias: 4, Mais de 1 ano: 0"
    )
  })

  it("os selos do Google viram texto: anúncios pagos e posição", () => {
    const texto = modo([
      doAnunciante({ google: { anunciosPagos: true, posicao: 3 } }),
    ])
    expect(texto).toContain(
      "   Google: Aparece nos anúncios pagos do Google, Google: posição 3"
    )
  })

  it("com o cruzamento feito e nenhum sinal, o texto diz que não apareceu", () => {
    expect(
      modo([doAnunciante({ google: { anunciosPagos: false, posicao: null } })])
    ).toContain("   Google: Não apareceu no Google")
  })

  it("só a posição, ou só os anúncios pagos, também saem sozinhos", () => {
    expect(
      modo([doAnunciante({ google: { anunciosPagos: false, posicao: 7 } })])
    ).toContain("   Google: Google: posição 7")
    expect(
      modo([doAnunciante({ google: { anunciosPagos: true, posicao: null } })])
    ).toContain("   Google: Aparece nos anúncios pagos do Google")
  })

  it("modo Pessoa: a linha do Google diz quantos anúncios, quem anuncia, que vale para o domínio e leva o link de conferência", () => {
    const transparencia = {
      status: "ok" as const,
      dominio: "marca.com.br",
      anuncios: 12,
      maisAntigoDias: 210,
      formatos: { texto: 4, imagem: 5, video: 3, outros: 0 },
      anunciantes: [{ nome: "Marca", anuncios: 9 }, { nome: "Agência X", anuncios: 3 }],
      url: "https://adstransparency.google.com/?region=BR&domain=marca.com.br",
    }
    expect(modo([doAnunciante({ google: { anunciosPagos: false, posicao: null, transparencia } })])).toContain(
      "   Anúncios no Google: 12, o mais antigo há 210 dias. Quem anuncia: Marca (9), Agência X (3). Vale para o domínio marca.com.br, de qualquer página dele, e mostra no máximo 20 anúncios. (https://adstransparency.google.com/?region=BR&domain=marca.com.br)"
    )
    // não consultado nunca vira "sem anúncios", e não leva o aviso do domínio
    const naoConsultado = { ...transparencia, status: "falhou" as const, anuncios: 0, maisAntigoDias: null, anunciantes: [] }
    expect(modo([doAnunciante({ google: { anunciosPagos: false, posicao: null, transparencia: naoConsultado } })])).toContain("   Google: não consultado (https://adstransparency")
  })

  it("sem cruzamento (google nulo), a linha do Google não existe", () => {
    expect(modo([doAnunciante()])).not.toContain("   Google:")
  })

  it("entrada em WhatsApp direto diz que não há página, e o checkout direto diz que só foi registrado", () => {
    const whatsapp = modo([
      doAnunciante(
        { pagina: null, caminho: [], destinos: SEM_DESTINOS },
        {
          tipo: "whatsapp",
          url: "https://wa.me/5511999990000",
        }
      ),
    ])
    expect(whatsapp).toContain(
      "   Entrada do funil: WhatsApp direto, https://wa.me/5511999990000"
    )
    expect(whatsapp).toContain(
      "   Página: Sem página para ler: a entrada é direta"
    )
    const checkout = modo([
      doAnunciante(
        { pagina: null, caminho: [], destinos: SEM_DESTINOS },
        {
          tipo: "checkout",
          url: "https://pay.hotmart.com/ABC",
          plataforma: "Hotmart",
        }
      ),
    ])
    expect(checkout).toContain(
      "   Entrada do funil: Checkout direto (Hotmart), https://pay.hotmart.com/ABC (Só registrado, nunca aberto. Sem página para ler.)"
    )
  })

  it("funil do modo Google segue sem linha de anunciante, entrada nem Google", () => {
    const texto = textoDoMapa(detalhe())
    expect(texto).not.toContain("Anunciante:")
    expect(texto).not.toContain("Entrada do funil:")
    expect(texto).not.toContain("   Google:")
    expect(texto).toContain("1. alfa.com.br (posição 2 no Google)")
  })

  it("segue o idioma da tela e nenhum travessão sai", () => {
    for (const idioma of ["pt", "en", "es"] as const) {
      definirIdioma(idioma)
      const texto = modo([
        doAnunciante({ google: { anunciosPagos: true, posicao: 2 } }),
      ])
      expect(texto, idioma).not.toMatch(/[\u2014\u2013]/)
      expect(texto, idioma).not.toMatch(/funil\./)
    }
    definirIdioma("en")
    expect(modo([doAnunciante()])).toContain("12 active creatives")
  })
})

describe("o texto do mapa no modo Pessoa", () => {
  const metricas: AnuncianteDoConcorrente["metricas"] = {
    criativosAtivos: 12,
    criativoDias: 2160,
    sustentados90: 8,
    maisAntigoDias: 210,
    copias: 3,
    distribuicao: {
      ate30: 2,
      de31a90: 2,
      de91a180: 4,
      de181a365: 4,
      acima365: 0,
    },
    formatos: { video: 8, imagem: 3, carrossel: 1 },
  }
  const oferta = (
    extra: Partial<ConcorrenteDoFunil> = {},
    comFormulario = true
  ): ConcorrenteDoFunil => ({
    ...completo,
    dominio: "go.pedrosobral.com.br/lives-semanais/cadastro",
    posicao: 1,
    anuncios: null,
    pagina: {
      ...completo.pagina!,
      url: "https://go.pedrosobral.com.br/lives-semanais/cadastro",
      titulo: "Live semanal gratuita",
      tipo: "captura",
      leitura: {
        promessa: "Aprenda a vender todos os dias",
        oferta: "Live gratuita",
        ...(comFormulario
          ? {
              formulario: {
                campos: ["Nome", "E-mail", "WhatsApp"],
                botao: "Quero entrar",
              },
            }
          : {}),
      },
    },
    destinos: { checkout: [], whatsapp: [], redes: [] },
    caminho: ["anuncio", "pagina", "formulario"],
    anunciante: {
      anuncianteId: "738424242687707",
      nome: "go.pedrosobral.com.br/lives-semanais/cadastro",
      pageUrl:
        "https://www.facebook.com/ads/library/?view_all_page_id=738424242687707",
      metricas,
      entrada: {
        tipo: "pagina",
        url: "https://go.pedrosobral.com.br/lives-semanais/cadastro",
        dominio: "go.pedrosobral.com.br",
      },
    },
    ...extra,
  })
  const resumo: NonNullable<FunilDetalhe["sintese"]>["resumo"] = {
    lead: {
      quem: "Dono de negócio pequeno que quer vender mais",
      nivel: "Iniciante",
      consciencia: "Sabe o problema, não conhece a solução",
      dor: "Vende pouco e não sabe por quê",
      confianca: "media",
      ofertas: [1, 2],
    },
    argumentos: [
      {
        titulo: "Aula gratuita como porta de entrada",
        descricao: "A [1] e a [2] oferecem uma live sem custo.",
        paginas: [1, 2],
        confianca: "alta",
      },
    ],
    objecoes: [
      {
        titulo: "Garantia de 7 dias",
        descricao: "A [2] responde ao medo de errar a compra.",
        paginas: [2],
        confianca: "media",
      },
    ],
    estruturasDeAnuncio: [
      {
        titulo: "Gancho de dor",
        descricao: "Abre com a dor, depois a live.",
        paginas: [1],
        confianca: "alta",
      },
    ],
    estruturasDePagina: [],
    caminho: [
      {
        titulo: "Anúncio, página, formulário",
        descricao: "Quase tudo passa por formulário.",
        paginas: [1],
        confianca: "alta",
      },
    ],
  }
  const doFunil = (
    concorrentes: ConcorrenteDoFunil[],
    extra: Partial<FunilDetalhe> = {}
  ) =>
    detalhe({
      funil: {
        ...detalhe().funil,
        modo: "pessoa",
        termo: "Pedro Sobral - CST",
        opcoes: {
          modo: "pessoa",
          concorrentes: 5,
          anunciante: { id: "738424242687707", nome: "Pedro Sobral - CST" },
        },
      },
      sintese: null,
      concorrentes,
      ...extra,
    })
  const texto = (
    concorrentes: ConcorrenteDoFunil[],
    extra: Partial<FunilDetalhe> = {}
  ) => textoDoMapa(doFunil(concorrentes, extra))
  const com = (sintese: Partial<NonNullable<FunilDetalhe["sintese"]>>) => ({
    sintese: {
      ...detalhe().sintese!,
      concorrentes: [
        { indice: 1, dominio: "go.pedrosobral.com.br/lives-semanais/cadastro" },
        { indice: 2, dominio: "pay.hotmart.com/abc" },
      ],
      resumo,
      ...sintese,
    },
  })

  it("o topo diz de quem é o funil, com o link da página na Biblioteca, e conta ofertas no lugar de concorrentes", () => {
    const linhas = texto([oferta(), oferta({ id: "c2", indice: 2 })]).split(
      "\n"
    )
    expect(linhas[0]).toBe("Mapa do funil: Pedro Sobral - CST")
    expect(linhas[1]).toMatch(/Brasil · .* · 2 ofertas$/)
    expect(linhas[2]).toBe(
      "Página de anúncios: https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=ALL&view_all_page_id=738424242687707&search_type=page&media_type=all"
    )
    expect(linhas).toContain("Ofertas")
    expect(linhas).not.toContain("Concorrentes")
  })

  it("com uma oferta só, o contexto fala no singular", () => {
    expect(texto([oferta()]).split("\n")[1]).toMatch(/ · 1 oferta$/)
  })

  it("o resumo executivo vem primeiro: o lead, depois cada bloco com os achados e as ofertas que os sustentam", () => {
    const linhas = texto(
      [oferta(), oferta({ id: "c2", indice: 2 })],
      com({})
    ).split("\n")
    const i = linhas.indexOf("Resumo executivo")
    expect(i).toBeGreaterThan(0)
    expect(linhas.slice(i + 2, i + 11)).toEqual([
      "",
      "Quem é o lead (confiança média) [#1 go.pedrosobral.com.br/lives-semanais/cadastro, #2 pay.hotmart.com/abc]",
      "   Quem é: Dono de negócio pequeno que quer vender mais",
      "   Nível: Iniciante",
      "   Consciência: Sabe o problema, não conhece a solução",
      "   Dor: Vende pouco e não sabe por quê",
      "",
      "Principais argumentos",
      "- Aula gratuita como porta de entrada (confiança alta): A (#1) e a (#2) oferecem uma live sem custo. [#1 go.pedrosobral.com.br/lives-semanais/cadastro, #2 pay.hotmart.com/abc]",
    ])
    const resto = linhas.join("\n")
    expect(resto).toContain(
      "Quebras de objeção\n- Garantia de 7 dias (confiança média)"
    )
    expect(resto).toContain("Estruturas de anúncio\n- Gancho de dor")
    expect(resto).toContain("Caminho do funil\n- Anúncio, página, formulário")
    // bloco sem achado não aparece
    expect(resto).not.toContain("Estruturas de página")
  })

  it("depois do resumo vêm o que se repete entre as ofertas e as lacunas, com os títulos do modo", () => {
    const linhas = texto([oferta()], com({})).split("\n")
    expect(linhas).toContain("O que se repete entre as ofertas")
    expect(linhas).toContain("Lacunas")
    expect(linhas.indexOf("Resumo executivo")).toBeLessThan(
      linhas.indexOf("O que se repete entre as ofertas")
    )
    expect(linhas.indexOf("O que se repete entre as ofertas")).toBeLessThan(
      linhas.indexOf("Ofertas")
    )
  })

  it("lead sem resposta nenhuma não escreve o cartão do lead, e síntese sem resumo escreve só o que tem", () => {
    const vazio = {
      ...resumo!,
      lead: { ...resumo!.lead, quem: "", nivel: "", consciencia: "", dor: "" },
    }
    const sem = texto([oferta()], com({ resumo: vazio }))
    expect(sem).not.toContain("Quem é o lead")
    expect(sem).toContain("Principais argumentos")
    const semResumo = texto([oferta()], com({ resumo: undefined }))
    expect(semResumo).not.toContain("Principais argumentos")
    expect(semResumo).toContain("O que se repete entre as ofertas")
  })

  it("o formulário da página entra na linha da página: os campos e o botão, só texto", () => {
    const linha = texto([oferta()])
      .split("\n")
      .find((l) => l.startsWith("   Página:"))
    expect(linha).toContain(
      "Formulário da página (Campos: Nome, E-mail, WhatsApp; Botão: Quero entrar)"
    )
  })

  it("página sem formulário não ganha a frase do formulário", () => {
    expect(texto([oferta({}, false)])).not.toContain("Formulário da página")
  })

  it("na oferta o nome do anunciante, que é o destino, não repete como Anunciante", () => {
    const t = texto([oferta()])
    expect(t).not.toContain("   Anunciante:")
    expect(t).toContain(
      "   Entrada do funil: go.pedrosobral.com.br, https://go.pedrosobral.com.br/lives-semanais/cadastro"
    )
  })

  it("a entrada em WhatsApp ou checkout direto sai como texto, nunca como link aberto pelo app", () => {
    const t = texto(
      [
        oferta(
          {
            pagina: null,
            caminho: [],
            destinos: { checkout: [], whatsapp: [], redes: [] },
          },
          false
        ),
      ].map((o) => ({
        ...o,
        anunciante: {
          ...o.anunciante!,
          entrada: {
            tipo: "whatsapp" as const,
            url: "https://wa.me/5511999990000",
          },
        },
      }))
    )
    expect(t).toContain(
      "   Entrada do funil: WhatsApp direto, https://wa.me/5511999990000"
    )
  })

  it("nos três idiomas, sem travessão nem chave de tradução solta", () => {
    for (const idioma of ["pt", "en", "es"] as const) {
      definirIdioma(idioma)
      const t = texto([oferta()], com({}))
      expect(t, idioma).not.toMatch(/[—–]/)
      expect(t, idioma).not.toMatch(/funil\./)
    }
    definirIdioma("en")
    const t = texto([oferta()], com({}))
    expect(t).toContain("Executive summary")
    expect(t).toContain("Who the lead is")
    expect(t).toContain("1 offer")
  })

  it("o modo Anúncios e o Google seguem com a comparação de sempre, sem resumo executivo", () => {
    const t = textoDoMapa(detalhe())
    expect(t).toContain("Comparação dos funis")
    expect(t).not.toContain("Resumo executivo")
    expect(t).toContain("Concorrentes")
  })
})
