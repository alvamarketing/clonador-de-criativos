import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { definirIdioma, limparMensagens, registrarMensagens } from "@/lib/i18n"
import enPesquisa from "@/modulos/pesquisa/i18n/en"
import esPesquisa from "@/modulos/pesquisa/i18n/es"
import ptPesquisa from "@/modulos/pesquisa/i18n/pt"
import en from "../i18n/en"
import es from "../i18n/es"
import pt from "../i18n/pt"
import {
  degrausDoConcorrente,
  enderecoCurto,
  enderecoDe,
  enderecoDoPrint,
  formatosPresentes,
  nomeDaRede,
  resumoDaLeitura,
  rotuloDoTipo,
  textoDaFalta,
  type ContextoDosDegraus,
} from "./degraus"
import type {
  AnuncianteDoConcorrente,
  AnunciosDoConcorrente,
  ConcorrenteDoFunil,
  PaginaDoConcorrente,
} from "./types"

beforeEach(() => {
  // O funil lê os rótulos de tipo de página da Pesquisa.
  registrarMensagens({
    pt: { ...ptPesquisa, ...pt },
    en: { ...enPesquisa, ...en },
    es: { ...esPesquisa, ...es },
  })
})
afterEach(() => limparMensagens())

const PRONTO: ContextoDosDegraus = {
  opcoes: { anuncios: true, lerPaginas: true, sintese: true },
  estado: "pronto",
}

function pagina(extra: Partial<PaginaDoConcorrente> = {}): PaginaDoConcorrente {
  return {
    id: "p1",
    url: "https://www.loja.com.br/curso?utm_source=google",
    titulo: "Curso de HOF online",
    tipo: "venda_direta",
    statusLeitura: "lida",
    erro: null,
    chamadaPrincipal: null,
    leitura: null,
    precos: [],
    sinalDeCompra: true,
    temCaptura: true,
    capturaUrl: "/api/buscas-google/b1/paginas/p1/captura",
    ...extra,
  }
}

function anuncios(
  extra: Partial<AnunciosDoConcorrente> = {}
): AnunciosDoConcorrente {
  return {
    pedidoId: "ped1",
    status: "coletado",
    erro: null,
    total: 12,
    ativos: 8,
    diasDoMaisAntigo: 90,
    formatos: { video: 5, imagem: 6, carrossel: 1 },
    destinoMaisComum: "https://loja.com.br/oferta?x=1",
    ...extra,
  }
}

function concorrente(
  extra: Partial<ConcorrenteDoFunil> = {}
): ConcorrenteDoFunil {
  return {
    id: "c1",
    indice: 1,
    dominio: "loja.com.br",
    posicao: 3,
    pagina: pagina(),
    destinos: { checkout: [], whatsapp: [], redes: [] },
    anuncios: anuncios(),
    caminho: ["anuncio", "pagina"],
    anunciante: null,
    google: null,
    ...extra,
  }
}

/** Um anunciante do modo Anúncios, com as métricas que o ranking calculou. */
function anunciante(
  extra: Partial<AnuncianteDoConcorrente> = {}
): AnuncianteDoConcorrente {
  return {
    anuncianteId: "100200300400500",
    nome: "Loja de Cursos",
    pageUrl: "https://www.facebook.com/lojadecursos",
    metricas: {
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
    },
    entrada: {
      tipo: "pagina",
      url: "https://loja.com.br/oferta",
      dominio: "loja.com.br",
    },
    ...extra,
  }
}

const SEM_DADO = concorrente({ pagina: null, anuncios: null, caminho: [] })

describe("o funil completo de um concorrente", () => {
  const c = concorrente({
    pagina: pagina({
      leitura: {
        promessaPrincipal: " Faça harmonização facial ",
        oferta: { descricao: "Curso com certificado", preco: "R$ 1.497" },
      },
    }),
    destinos: {
      checkout: [
        { plataforma: "Hotmart", url: "https://pay.hotmart.com/ABC123?off=x" },
      ],
      whatsapp: ["https://wa.me/5511999990000"],
      redes: [{ rede: "instagram", url: "https://instagram.com/loja" }],
    },
    caminho: ["anuncio", "pagina", "whatsapp", "formulario"],
  })
  const g = degrausDoConcorrente(c, PRONTO)

  it("anúncios: quantos, quantos no ar, o mais antigo, os formatos e o destino mais comum", () => {
    expect(g.anuncios).toEqual({
      achado: true,
      dados: {
        pedidoId: "ped1",
        total: 12,
        ativos: 8,
        diasDoMaisAntigo: 90,
        formatos: { video: 5, imagem: 6, carrossel: 1 },
        destino: {
          texto: "loja.com.br/oferta",
          url: "https://loja.com.br/oferta?x=1",
        },
        metricas: null,
      },
    })
  })

  it("página: título, endereço curto, tipo, promessa, oferta, preço e o print", () => {
    expect(g.pagina).toEqual({
      achado: true,
      dados: {
        titulo: "Curso de HOF online",
        endereco: {
          texto: "loja.com.br/curso",
          url: "https://www.loja.com.br/curso?utm_source=google",
        },
        tipo: "venda_direta",
        promessa: "Faça harmonização facial",
        oferta: "Curso com certificado",
        preco: "R$ 1.497",
        capturaUrl: "/api/buscas-google/b1/paginas/p1/captura",
        formulario: null,
      },
    })
  })

  it("chamada: cada checkout com a plataforma, cada WhatsApp, e o formulário quando o caminho o indica", () => {
    expect(g.chamada).toEqual({
      achado: true,
      dados: {
        checkout: [
          {
            plataforma: "Hotmart",
            texto: "pay.hotmart.com/ABC123",
            url: "https://pay.hotmart.com/ABC123?off=x",
          },
        ],
        whatsapp: [
          { texto: "wa.me/5511999990000", url: "https://wa.me/5511999990000" },
        ],
        formulario: true,
        soRegistrado: false,
      },
    })
  })

  it("redes: cada rede com o endereço", () => {
    expect(g.redes).toEqual({
      achado: true,
      dados: {
        redes: [
          {
            rede: "instagram",
            texto: "instagram.com/loja",
            url: "https://instagram.com/loja",
          },
        ],
      },
    })
  })
})

describe("degrau sem dado nunca some: volta com o motivo", () => {
  it("funil pronto e nada achado: os quatro degraus dizem 'não encontrado'", () => {
    const g = degrausDoConcorrente(SEM_DADO, PRONTO)
    expect(g).toEqual({
      anuncios: { achado: false, motivo: "nao_encontrado" },
      pagina: { achado: false, motivo: "nao_encontrado" },
      chamada: { achado: false, motivo: "nao_encontrado" },
      redes: { achado: false, motivo: "nao_encontrado" },
    })
    expect(textoDaFalta("nao_encontrado")).toBe("Não encontrado")
  })

  it("anúncios desligados ao pedir o funil dizem 'não pedido', e não 'não encontrado'", () => {
    const g = degrausDoConcorrente(SEM_DADO, {
      opcoes: { anuncios: false },
      estado: "pronto",
    })
    expect(g.anuncios).toEqual({ achado: false, motivo: "nao_pedido" })
    expect(textoDaFalta("nao_pedido")).toBe("Não pedido neste funil")
  })

  it("funil que ainda anda diz que o dado ainda não chegou", () => {
    for (const estado of [
      "criado",
      "buscando",
      "varrendo",
      "lendo",
      "anuncios",
      "sintetizando",
    ] as const) {
      const g = degrausDoConcorrente(SEM_DADO, { opcoes: {}, estado })
      expect([g.anuncios, g.pagina, g.chamada, g.redes], estado).toEqual(
        Array(4).fill({ achado: false, motivo: "andando" })
      )
    }
  })

  it("funil que falhou ou foi cancelado diz que parou antes desta etapa", () => {
    for (const estado of ["falhou", "cancelado"] as const) {
      const g = degrausDoConcorrente(SEM_DADO, { opcoes: {}, estado })
      expect([g.anuncios, g.pagina, g.chamada, g.redes], estado).toEqual(
        Array(4).fill({ achado: false, motivo: "interrompido" })
      )
    }
  })

  it("anúncios: coletando anda, falhou falha e zero anúncios é 'não encontrado'", () => {
    expect(
      degrausDoConcorrente(
        concorrente({ anuncios: anuncios({ status: "coletando", total: 0 }) }),
        PRONTO
      ).anuncios
    ).toEqual({ achado: false, motivo: "andando" })
    expect(
      degrausDoConcorrente(
        concorrente({ anuncios: anuncios({ status: "falhou", total: 0 }) }),
        PRONTO
      ).anuncios
    ).toEqual({ achado: false, motivo: "falhou" })
    expect(
      degrausDoConcorrente(
        concorrente({
          anuncios: anuncios({ total: 0, ativos: 0, diasDoMaisAntigo: null }),
        }),
        PRONTO
      ).anuncios
    ).toEqual({ achado: false, motivo: "nao_encontrado" })
  })

  it("chamada e redes: página varrida sem nada é 'não encontrado'; página ainda não varrida, com o funil andando, é 'andando'", () => {
    const varrida = degrausDoConcorrente(
      concorrente({ pagina: pagina({ statusLeitura: "varrida" }) }),
      PRONTO
    )
    expect(varrida.chamada).toEqual({ achado: false, motivo: "nao_encontrado" })
    expect(varrida.redes).toEqual({ achado: false, motivo: "nao_encontrado" })
    const aindaNao = degrausDoConcorrente(
      concorrente({ pagina: pagina({ statusLeitura: "nao_lida" }) }),
      { opcoes: {}, estado: "varrendo" }
    )
    expect(aindaNao.chamada).toEqual({ achado: false, motivo: "andando" })
    expect(aindaNao.redes).toEqual({ achado: false, motivo: "andando" })
    expect(aindaNao.pagina.achado).toBe(true)
  })

  it("página cuja leitura falhou, sem links, diz que falhou", () => {
    const g = degrausDoConcorrente(
      concorrente({ pagina: pagina({ statusLeitura: "falhou" }) }),
      PRONTO
    )
    expect(g.chamada).toEqual({ achado: false, motivo: "falhou" })
    expect(g.redes).toEqual({ achado: false, motivo: "falhou" })
  })

  it("todo motivo tem texto nos três idiomas", () => {
    const motivos = [
      "nao_encontrado",
      "nao_pedido",
      "andando",
      "interrompido",
      "falhou",
      "sem_pagina",
    ] as const
    for (const idioma of ["pt", "en", "es"] as const) {
      definirIdioma(idioma)
      for (const m of motivos)
        expect(textoDaFalta(m), `${idioma}:${m}`).not.toMatch(/^funil\./)
    }
  })
})

describe("o modo Anúncios: o degrau dos anúncios vem das métricas do anunciante", () => {
  const doAnunciante = concorrente({
    anuncios: null,
    anunciante: anunciante(),
  })

  it("sem pedido por concorrente, as métricas formam o degrau: criativos ativos, o mais antigo, os formatos e as métricas inteiras", () => {
    const g = degrausDoConcorrente(doAnunciante, PRONTO)
    expect(g.anuncios).toEqual({
      achado: true,
      dados: {
        pedidoId: null,
        total: 12,
        ativos: 12,
        diasDoMaisAntigo: 210,
        formatos: { video: 8, imagem: 3, carrossel: 1 },
        destino: null,
        metricas: anunciante().metricas,
      },
    })
  })

  it("não há link para um pedido que não existe: o pedidoId vem nulo", () => {
    const g = degrausDoConcorrente(doAnunciante, PRONTO)
    expect(g.anuncios.achado && g.anuncios.dados.pedidoId).toBeNull()
  })

  it("anunciante sem criativo ativo é 'não encontrado'", () => {
    const sem = concorrente({
      anuncios: null,
      anunciante: anunciante({
        metricas: { ...anunciante().metricas, criativosAtivos: 0 },
      }),
    })
    expect(degrausDoConcorrente(sem, PRONTO).anuncios).toEqual({
      achado: false,
      motivo: "nao_encontrado",
    })
  })

  it("o 'anúncios' do funil Google não vira 'não pedido' no modo Anúncios, mesmo com a opção desligada", () => {
    const g = degrausDoConcorrente(doAnunciante, {
      opcoes: { anuncios: false, modo: "anuncios" },
      estado: "pronto",
    })
    expect(g.anuncios.achado).toBe(true)
  })

  it("com o pedido por concorrente também presente (funil antigo), ele vale, e as métricas vão junto", () => {
    const g = degrausDoConcorrente(
      concorrente({ anunciante: anunciante() }),
      PRONTO
    )
    expect(g.anuncios.achado && g.anuncios.dados.pedidoId).toBe("ped1")
    expect(g.anuncios.achado && g.anuncios.dados.metricas).not.toBeNull()
  })

  it("entrada WhatsApp ou checkout: sem página para ler, e os degraus Página e Redes dizem isso, não 'não encontrado'", () => {
    for (const entrada of [
      { tipo: "whatsapp", url: "https://wa.me/5511999990000" },
      {
        tipo: "checkout",
        url: "https://pay.hotmart.com/ABC",
        plataforma: "Hotmart",
      },
    ] as const) {
      const g = degrausDoConcorrente(
        concorrente({
          pagina: null,
          anuncios: null,
          caminho: [],
          anunciante: anunciante({ entrada }),
        }),
        PRONTO
      )
      expect(g.pagina, entrada.tipo).toEqual({
        achado: false,
        motivo: "sem_pagina",
      })
      expect(g.redes, entrada.tipo).toEqual({
        achado: false,
        motivo: "sem_pagina",
      })
    }
    expect(textoDaFalta("sem_pagina")).toBe(
      "Sem página para ler: a entrada é direta"
    )
  })

  it("entrada em página que o funil ainda não abriu continua sendo 'andando', e não 'sem página'", () => {
    const g = degrausDoConcorrente(
      concorrente({ pagina: null, anunciante: anunciante() }),
      { opcoes: { modo: "anuncios" }, estado: "varrendo" }
    )
    expect(g.pagina).toEqual({ achado: false, motivo: "andando" })
  })
})

describe("a chamada da entrada direta é só registro: nunca link", () => {
  const semPagina = (
    entrada: AnuncianteDoConcorrente["entrada"],
    extra: Partial<ConcorrenteDoFunil> = {}
  ) =>
    concorrente({
      pagina: null,
      anuncios: null,
      caminho: [],
      anunciante: anunciante({ entrada }),
      ...extra,
    })

  it("entrada em checkout: o endereço inteiro e a plataforma saem como texto, sem url clicável", () => {
    const g = degrausDoConcorrente(
      semPagina({
        tipo: "checkout",
        url: "https://pay.hotmart.com/ABC123?off=x",
        plataforma: "Hotmart",
      }),
      PRONTO
    )
    expect(g.chamada).toEqual({
      achado: true,
      dados: {
        checkout: [
          {
            plataforma: "Hotmart",
            texto: "https://pay.hotmart.com/ABC123?off=x",
            url: null,
          },
        ],
        whatsapp: [],
        formulario: false,
        soRegistrado: true,
      },
    })
  })

  it("entrada em WhatsApp: o endereço sai como texto, sem url clicável", () => {
    const g = degrausDoConcorrente(
      semPagina({ tipo: "whatsapp", url: "https://wa.me/5511999990000" }),
      PRONTO
    )
    expect(g.chamada).toEqual({
      achado: true,
      dados: {
        checkout: [],
        whatsapp: [{ texto: "https://wa.me/5511999990000", url: null }],
        formulario: false,
        soRegistrado: true,
      },
    })
  })

  it("entrada sem plataforma conhecida: a plataforma vem em branco, e o endereço continua só texto", () => {
    const g = degrausDoConcorrente(
      semPagina({
        tipo: "checkout",
        url: "https://pay.exemplo.com/x",
        plataforma: null,
      }),
      PRONTO
    )
    expect(g.chamada.achado && g.chamada.dados.checkout).toEqual([
      { plataforma: "", texto: "https://pay.exemplo.com/x", url: null },
    ])
  })

  it("os destinos que o servidor mandou para a entrada direta também viram só texto, e o endereço da entrada não se repete", () => {
    const g = degrausDoConcorrente(
      semPagina(
        { tipo: "whatsapp", url: "https://wa.me/5511999990000" },
        {
          destinos: {
            checkout: [
              { plataforma: "Kiwify", url: "https://pay.kiwify.com.br/Z" },
            ],
            whatsapp: ["https://wa.me/5511999990000"],
            redes: [],
          },
        }
      ),
      PRONTO
    )
    expect(g.chamada.achado).toBe(true)
    if (!g.chamada.achado) return
    expect(g.chamada.dados.whatsapp).toEqual([
      { texto: "https://wa.me/5511999990000", url: null },
    ])
    expect(g.chamada.dados.checkout).toEqual([
      { plataforma: "Kiwify", texto: "https://pay.kiwify.com.br/Z", url: null },
    ])
    for (const e of [...g.chamada.dados.checkout, ...g.chamada.dados.whatsapp])
      expect(e.url).toBeNull()
  })

  it("endereço perigoso da entrada também fica só como texto", () => {
    const g = degrausDoConcorrente(
      semPagina({ tipo: "whatsapp", url: "javascript:alert(1)" }),
      PRONTO
    )
    expect(g.chamada.achado && g.chamada.dados.whatsapp).toEqual([
      { texto: "javascript:alert(1)", url: null },
    ])
  })

  it("concorrente sem página, mesmo com a entrada em página, não oferece link na chamada", () => {
    const g = degrausDoConcorrente(
      concorrente({
        pagina: null,
        caminho: [],
        destinos: {
          checkout: [],
          whatsapp: ["https://wa.me/5511999990000"],
          redes: [],
        },
        anunciante: anunciante(),
      }),
      PRONTO
    )
    expect(g.chamada.achado && g.chamada.dados.soRegistrado).toBe(true)
    expect(g.chamada.achado && g.chamada.dados.whatsapp[0]?.url).toBeNull()
  })

  it("os links lidos de uma PÁGINA continuam clicáveis, no modo Anúncios também", () => {
    const g = degrausDoConcorrente(
      concorrente({
        anunciante: anunciante(),
        destinos: {
          checkout: [
            { plataforma: "Hotmart", url: "https://pay.hotmart.com/ABC123" },
          ],
          whatsapp: ["https://wa.me/5511999990000"],
          redes: [],
        },
      }),
      PRONTO
    )
    expect(g.chamada.achado).toBe(true)
    if (!g.chamada.achado) return
    expect(g.chamada.dados.soRegistrado).toBe(false)
    expect(g.chamada.dados.checkout[0]?.url).toBe(
      "https://pay.hotmart.com/ABC123"
    )
    expect(g.chamada.dados.whatsapp[0]?.url).toBe("https://wa.me/5511999990000")
  })

  it("entrada direta sem nada além dela: a chamada existe só com o endereço dela (não é 'sem página')", () => {
    const g = degrausDoConcorrente(
      semPagina({ tipo: "whatsapp", url: "https://wa.me/5511999990000" }),
      PRONTO
    )
    expect(g.chamada.achado).toBe(true)
  })
})

describe("o que cada degrau mostra com dado pela metade", () => {
  it("só o formulário já é uma chamada", () => {
    const g = degrausDoConcorrente(
      concorrente({ caminho: ["pagina", "formulario"] }),
      PRONTO
    )
    expect(g.chamada).toEqual({
      achado: true,
      dados: {
        checkout: [],
        whatsapp: [],
        formulario: true,
        soRegistrado: false,
      },
    })
  })

  it("sem leitura, o preço vem da varredura (o menor valor da página) e promessa e oferta ficam vazias", () => {
    const g = degrausDoConcorrente(
      concorrente({
        pagina: pagina({
          precos: [
            { texto: "R$ 997", valorCentavos: 99700, tipo: "preco" },
            { texto: "R$ 497", valorCentavos: 49700, tipo: "preco" },
          ],
        }),
      }),
      PRONTO
    )
    expect(g.pagina).toMatchObject({
      achado: true,
      dados: { preco: "R$ 497", promessa: null, oferta: null },
    })
  })

  it("o preço que a leitura entendeu vale mais que o da varredura", () => {
    const g = degrausDoConcorrente(
      concorrente({
        pagina: pagina({
          precos: [{ texto: "R$ 497", valorCentavos: 49700, tipo: "preco" }],
          leitura: { oferta: { descricao: "", preco: "12x de R$ 97" } },
        }),
      }),
      PRONTO
    )
    expect(g.pagina).toMatchObject({
      dados: { preco: "12x de R$ 97", oferta: null },
    })
  })

  it("página sem título usa o domínio do concorrente, e sem tipo diz 'tipo incerto'", () => {
    const g = degrausDoConcorrente(
      concorrente({ pagina: pagina({ titulo: "  ", tipo: null }) }),
      PRONTO
    )
    expect(g.pagina).toMatchObject({
      dados: { titulo: "loja.com.br", tipo: null },
    })
    expect(rotuloDoTipo(null)).toBe("Tipo incerto")
  })

  it("sem print guardado, não há miniatura mesmo com endereço", () => {
    const g = degrausDoConcorrente(
      concorrente({ pagina: pagina({ temCaptura: false }) }),
      PRONTO
    )
    expect(g.pagina).toMatchObject({ dados: { capturaUrl: null } })
  })

  it("só um checkout, ou só um WhatsApp, já é uma chamada", () => {
    const soCheckout = degrausDoConcorrente(
      concorrente({
        destinos: {
          checkout: [{ plataforma: "", url: "https://pay.kiwify.com.br/x" }],
          whatsapp: [],
          redes: [],
        },
      }),
      PRONTO
    )
    expect(soCheckout.chamada).toMatchObject({
      achado: true,
      dados: {
        checkout: [{ plataforma: "" }],
        whatsapp: [],
        formulario: false,
      },
    })
    const soWhats = degrausDoConcorrente(
      concorrente({
        destinos: { checkout: [], whatsapp: ["(11) 99999-0000"], redes: [] },
      }),
      PRONTO
    )
    expect(soWhats.chamada).toMatchObject({
      achado: true,
      dados: { whatsapp: [{ texto: "(11) 99999-0000", url: null }] },
    })
  })
})

describe("a leitura da página, resumida", () => {
  it("na forma do servidor: promessa, oferta e preço em texto solto", () => {
    expect(
      resumoDaLeitura({
        promessa: " Aprenda em 30 dias ",
        oferta: "Curso completo",
        preco: "R$ 497",
      })
    ).toEqual({
      promessa: "Aprenda em 30 dias",
      oferta: "Curso completo",
      preco: "R$ 497",
    })
  })

  it("na forma da Pesquisa: promessaPrincipal e oferta com descrição e preço", () => {
    expect(
      resumoDaLeitura({
        promessaPrincipal: "Aprenda em 30 dias",
        oferta: { descricao: "Curso completo", preco: "R$ 497" },
      })
    ).toEqual({
      promessa: "Aprenda em 30 dias",
      oferta: "Curso completo",
      preco: "R$ 497",
    })
  })

  it("sem leitura, ou com campos vazios, não há o que mostrar", () => {
    const nada = { promessa: null, oferta: null, preco: null }
    expect(resumoDaLeitura(null)).toEqual(nada)
    expect(resumoDaLeitura(undefined)).toEqual(nada)
    expect(resumoDaLeitura({})).toEqual(nada)
    expect(resumoDaLeitura({ promessa: "  ", oferta: "", preco: "" })).toEqual(
      nada
    )
  })

  it("o preço em reais perde o espaço duro, para o texto copiado não levar caractere invisível", () => {
    expect(resumoDaLeitura({ preco: "R$\u00a0497" }).preco).toBe("R$ 497")
  })

  it("a coluna mostra a promessa, a oferta e o preço da leitura no formato do servidor", () => {
    const g = degrausDoConcorrente(
      concorrente({
        pagina: pagina({
          leitura: {
            promessa: "Faça a sua marca",
            oferta: "Mentoria de 12 semanas",
            preco: "12x de R$ 97",
          },
        }),
      }),
      PRONTO
    )
    expect(g.pagina).toMatchObject({
      dados: {
        promessa: "Faça a sua marca",
        oferta: "Mentoria de 12 semanas",
        preco: "12x de R$ 97",
      },
    })
  })
})

describe("o servidor diz se a página abriu", () => {
  it("página aberta que não tem link nem rede é 'não encontrado', mesmo com o funil andando", () => {
    const g = degrausDoConcorrente(
      concorrente({ pagina: pagina({ aberta: true, statusLeitura: "lendo" }) }),
      { opcoes: {}, estado: "lendo" }
    )
    expect(g.chamada).toEqual({ achado: false, motivo: "nao_encontrado" })
    expect(g.redes).toEqual({ achado: false, motivo: "nao_encontrado" })
  })

  it("página que ainda não abriu, com o funil andando, é 'andando'; com o funil pronto, é 'não encontrado'", () => {
    const fechada = pagina({ aberta: false, statusLeitura: "nao_lida" })
    expect(
      degrausDoConcorrente(concorrente({ pagina: fechada }), {
        opcoes: {},
        estado: "varrendo",
      }).chamada
    ).toEqual({ achado: false, motivo: "andando" })
    expect(
      degrausDoConcorrente(concorrente({ pagina: fechada }), PRONTO).chamada
    ).toEqual({ achado: false, motivo: "nao_encontrado" })
  })

  it("página que falhou ao abrir diz que falhou; a que abriu e falhou só na leitura funda não", () => {
    const naoAbriu = degrausDoConcorrente(
      concorrente({
        pagina: pagina({ aberta: false, statusLeitura: "falhou" }),
      }),
      PRONTO
    )
    expect(naoAbriu.chamada).toEqual({ achado: false, motivo: "falhou" })
    const abriuELeituraFalhou = degrausDoConcorrente(
      concorrente({
        pagina: pagina({ aberta: true, statusLeitura: "falhou" }),
      }),
      PRONTO
    )
    expect(abriuELeituraFalhou.chamada).toEqual({
      achado: false,
      motivo: "nao_encontrado",
    })
  })
})

describe("endereço de terceiros só vira link se for http ou https", () => {
  it("javascript:, data: e ftp: aparecem como texto e nunca como link", () => {
    for (const perigoso of [
      "javascript:alert(1)",
      "data:text/html;base64,PHNjcmlwdD4=",
      "ftp://servidor.com/arquivo",
    ]) {
      expect(enderecoDe(perigoso)).toEqual({ texto: perigoso, url: null })
    }
    const g = degrausDoConcorrente(
      concorrente({
        destinos: {
          checkout: [{ plataforma: "X", url: "javascript:alert(1)" }],
          whatsapp: [],
          redes: [{ rede: "instagram", url: "data:text/html,oi" }],
        },
      }),
      PRONTO
    )
    expect(g.chamada).toMatchObject({
      dados: { checkout: [{ texto: "javascript:alert(1)", url: null }] },
    })
    expect(g.redes).toMatchObject({ dados: { redes: [{ url: null }] } })
  })

  it("página com endereço perigoso mostra o domínio e nenhum link", () => {
    const g = degrausDoConcorrente(
      concorrente({ pagina: pagina({ url: "javascript:void(0)" }) }),
      PRONTO
    )
    expect(g.pagina).toMatchObject({
      dados: { endereco: { texto: "loja.com.br", url: null } },
    })
  })

  it("vazio não é endereço", () => {
    expect(enderecoDe("")).toBeNull()
    expect(enderecoDe("   ")).toBeNull()
    expect(enderecoDe(null)).toBeNull()
    const g = degrausDoConcorrente(
      concorrente({
        destinos: {
          checkout: [{ plataforma: "Hotmart", url: "" }],
          whatsapp: [" "],
          redes: [{ rede: "instagram", url: "" }],
        },
      }),
      PRONTO
    )
    expect(g.chamada.achado).toBe(false)
    expect(g.redes.achado).toBe(false)
  })

  it("o print só vale se for caminho do próprio servidor", () => {
    expect(enderecoDoPrint("/api/buscas-google/b1/paginas/p1/captura")).toBe(
      "/api/buscas-google/b1/paginas/p1/captura"
    )
    expect(enderecoDoPrint("https://evil.com/print.png")).toBeNull()
    expect(enderecoDoPrint("//evil.com/api/x")).toBeNull()
    expect(enderecoDoPrint("javascript:alert(1)")).toBeNull()
    expect(enderecoDoPrint("/outra/rota")).toBeNull()
    expect(enderecoDoPrint(null)).toBeNull()
    expect(enderecoDoPrint("")).toBeNull()
    const g = degrausDoConcorrente(
      concorrente({
        pagina: pagina({ capturaUrl: "https://evil.com/print.png" }),
      }),
      PRONTO
    )
    expect(g.pagina).toMatchObject({ dados: { capturaUrl: null } })
  })
})

describe("os pequenos formatadores", () => {
  it("o endereço curto tira o protocolo, o www, os parâmetros e a barra do fim", () => {
    expect(enderecoCurto("https://www.pay.hotmart.com/abc/?utm=1")).toBe(
      "pay.hotmart.com/abc"
    )
    expect(enderecoCurto("https://loja.com.br/")).toBe("loja.com.br")
    expect(enderecoCurto("http://loja.com.br:8080/a/b#topo")).toBe(
      "loja.com.br:8080/a/b"
    )
    expect(enderecoCurto("não é endereço")).toBe("não é endereço")
  })

  it("os formatos que aparecem saem na ordem vídeo, imagem e carrossel, sem os que têm zero", () => {
    expect(formatosPresentes({ video: 5, imagem: 6, carrossel: 1 })).toEqual([
      { formato: "video", n: 5 },
      { formato: "imagem", n: 6 },
      { formato: "carrossel", n: 1 },
    ])
    expect(formatosPresentes({ video: 0, imagem: 4, carrossel: 0 })).toEqual([
      { formato: "imagem", n: 4 },
    ])
    expect(formatosPresentes({ video: 0, imagem: 0, carrossel: 0 })).toEqual([])
  })

  it("o tipo da página sai no idioma da tela; tipo que a tela não conhece sai como o servidor o escreveu", () => {
    expect(rotuloDoTipo("venda_direta")).toBe("Vende")
    expect(rotuloDoTipo("captura")).toBe("Pede contato")
    expect(rotuloDoTipo("pagina_longa")).toBe("pagina longa")
    definirIdioma("en")
    expect(rotuloDoTipo("venda_direta")).not.toBe("Vende")
  })

  it("a rede conhecida leva o nome da marca, e a outra a primeira letra maiúscula", () => {
    expect(nomeDaRede("instagram")).toBe("Instagram")
    expect(nomeDaRede("tiktok")).toBe("TikTok")
    expect(nomeDaRede("linkedin")).toBe("Linkedin")
  })
})

describe("o formulário que a página mostra (modo Pessoa)", () => {
  const comFormulario = (formulario: unknown) =>
    concorrente({
      pagina: pagina({
        leitura: {
          promessa: "Aprenda a vender",
          formulario: formulario as never,
        },
      }),
    })
  const formularioDa = (c: ConcorrenteDoFunil) => {
    const g = degrausDoConcorrente(c, PRONTO)
    return g.pagina.achado ? g.pagina.dados.formulario : "sem página"
  }

  it("os campos e o botão vão ao degrau da página, só como texto", () => {
    expect(
      formularioDa(
        comFormulario({
          campos: ["Nome", "E-mail", "WhatsApp"],
          botao: "Quero entrar",
        })
      )
    ).toEqual({ campos: ["Nome", "E-mail", "WhatsApp"], botao: "Quero entrar" })
  })

  it("espaço de sobra sai, campo em branco some, e nada passa de 20 campos", () => {
    const f = formularioDa(
      comFormulario({
        campos: ["  Nome   completo ", "", "   ", "E-mail"],
        botao: "  Quero   entrar ",
      })
    ) as { campos: string[]; botao: string }
    expect(f).toEqual({
      campos: ["Nome completo", "E-mail"],
      botao: "Quero entrar",
    })
    const muitos = formularioDa(
      comFormulario({
        campos: Array.from({ length: 30 }, (_, i) => `Campo ${i + 1}`),
        botao: "",
      })
    ) as { campos: string[] }
    expect(muitos.campos).toHaveLength(20)
    expect(muitos.campos[19]).toBe("Campo 20")
  })

  it("só o botão, ou só os campos, já é um formulário", () => {
    expect(
      formularioDa(comFormulario({ campos: [], botao: "Enviar" }))
    ).toEqual({
      campos: [],
      botao: "Enviar",
    })
    expect(
      formularioDa(comFormulario({ campos: ["Nome"], botao: "" }))
    ).toEqual({
      campos: ["Nome"],
      botao: "",
    })
  })

  it("formulário vazio, ausente ou torto não aparece e não quebra a coluna", () => {
    expect(formularioDa(comFormulario({ campos: [], botao: "" }))).toBeNull()
    expect(formularioDa(comFormulario({ campos: [], botao: "  " }))).toBeNull()
    expect(formularioDa(comFormulario(undefined))).toBeNull()
    expect(formularioDa(comFormulario(null))).toBeNull()
    expect(formularioDa(comFormulario("texto"))).toBeNull()
    expect(formularioDa(comFormulario({ campos: "Nome", botao: 3 }))).toBeNull()
    expect(
      formularioDa(comFormulario({ campos: [1, null, "Nome"], botao: null }))
    ).toEqual({ campos: ["Nome"], botao: "" })
  })

  it("leitura antiga, sem o campo do formulário, segue válida", () => {
    expect(formularioDa(concorrente())).toBeNull()
    expect(
      formularioDa(concorrente({ pagina: pagina({ leitura: null }) }))
    ).toBeNull()
  })

  it("a página que mostra um formulário também leva a ele, mesmo que o caminho não o tenha marcado", () => {
    const c = comFormulario({ campos: ["Nome"], botao: "Enviar" })
    expect(c.caminho).not.toContain("formulario")
    const g = degrausDoConcorrente(c, PRONTO)
    expect(g.chamada).toMatchObject({
      achado: true,
      dados: { formulario: true, checkout: [], whatsapp: [] },
    })
  })

  it("sem formulário e sem passo no caminho, a chamada continua sem formulário", () => {
    const g = degrausDoConcorrente(concorrente(), PRONTO)
    expect(g.chamada.achado).toBe(false)
  })
})

describe("a oferta do modo Pessoa nos degraus", () => {
  it("o degrau dos anúncios vem das métricas da oferta, com a amostra, sem pedido por concorrente", () => {
    const amostra = [
      {
        id: "1234567890123456",
        url: "https://www.facebook.com/ads/library/?id=1234567890123456",
        formato: "video" as const,
        diasNoAr: 40,
        titulo: "Live gratuita",
        texto: "Aprenda",
        cta: "Cadastre-se",
      },
    ]
    const base = anunciante()
    const c = concorrente({
      anuncios: null,
      anunciante: {
        ...base,
        metricas: { ...base.metricas, amostra },
      },
    })
    const g = degrausDoConcorrente(c, {
      opcoes: { modo: "pessoa", anuncios: true },
      estado: "pronto",
    })
    expect(g.anuncios).toMatchObject({
      achado: true,
      dados: { pedidoId: null, metricas: { amostra } },
    })
  })
})
