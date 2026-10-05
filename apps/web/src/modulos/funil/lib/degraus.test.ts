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
    ] as const
    for (const idioma of ["pt", "en", "es"] as const) {
      definirIdioma(idioma)
      for (const m of motivos)
        expect(textoDaFalta(m), `${idioma}:${m}`).not.toMatch(/^funil\./)
    }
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
      dados: { checkout: [], whatsapp: [], formulario: true },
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
