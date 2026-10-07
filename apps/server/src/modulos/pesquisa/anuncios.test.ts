import { describe, expect, it } from "vitest"
import {
  anunciantesDoPedido,
  agruparPorDestino,
  notaDeAnuncio,
  resumirAnuncios,
  textosMaisUsados,
  type AnuncioParaAnalise,
} from "./anuncios-analise"
import {
  anunciosBuscados,
  chaveDeDestino,
  destinoLimpo,
  diasNoAr,
  dominioDe,
  ehNumeroDePagina,
  estimarPedidoUsd,
  levaAoSite,
  limparDominio,
  normalizarAnuncio,
  normalizarAnuncios,
  paisDoPedido,
  palavrasDoPedido,
  urlDaBibliotecaDaPagina,
  urlsDaBusca,
} from "./anuncios"

const AGORA = new Date("2026-10-03T12:00:00Z")
const segundos = (iso: string) => Math.floor(new Date(iso).getTime() / 1000)

/** Anúncio dinâmico só com vídeos, no formato do exemplo da documentação do ator do Apify. */
const DINAMICO = {
  adArchiveID: "1229350099285014",
  pageID: "16453004404",
  pageName: "Sephora",
  collationCount: 3,
  collationId: "936389910871080",
  isActive: true,
  startDate: segundos("2026-03-16T10:00:00Z"),
  endDate: segundos("2026-07-09T10:00:00Z"),
  publisherPlatform: ["FACEBOOK", "INSTAGRAM"],
  snapshot: {
    pageName: "Sephora",
    pageProfileUri: "https://www.facebook.com/sephora/",
    caption: "sephora.com",
    ctaText: "Download",
    displayFormat: "DCO",
    title: "{{product.name}}",
    body: { text: "{{product.brand}}" },
    linkUrl: "https://www.sephora.com/beauty/app",
    images: [],
    videos: [],
    cards: [
      { body: "Major beauty benefits 💞", title: "Our App = Your Beauty BFF", ctaText: "Download", linkUrl: "https://www.sephora.com/beauty/app", videoHdUrl: "https://video.xx.fbcdn.net/o1/v/hd1.mp4", videoSdUrl: "https://video.xx.fbcdn.net/o1/v/sd1.mp4", videoPreviewImageUrl: "https://scontent.xx.fbcdn.net/prev1.jpg", originalImageUrl: null, resizedImageUrl: null },
      { body: "Major beauty benefits 💞", title: "Our App = Your Beauty BFF", videoHdUrl: "https://video.xx.fbcdn.net/o1/v/hd2.mp4", videoPreviewImageUrl: "https://scontent.xx.fbcdn.net/prev2.jpg", originalImageUrl: null, resizedImageUrl: null },
    ],
  },
}

const IMAGEM = {
  adArchiveID: "7000000000001",
  pageID: "111222333",
  pageName: "Clínica Sol",
  isActive: true,
  startDateFormatted: "2026-09-01T10:00:00.000Z",
  snapshot: {
    caption: "clinicasol.com.br",
    ctaText: "Saiba mais",
    displayFormat: "IMAGE",
    title: "Botox com avaliação grátis",
    body: { text: "Agende sua avaliação esta semana." },
    linkUrl: "https://l.facebook.com/l.php?u=https%3A%2F%2Fclinicasol.com.br%2Fbotox%3Futm_source%3Dfb&h=abc",
    images: [{ originalImageUrl: "https://scontent.xx.fbcdn.net/img1.jpg", resizedImageUrl: "https://scontent.xx.fbcdn.net/img1s.jpg" }],
    videos: [],
    cards: [],
  },
}

const CARROSSEL = {
  adArchiveID: "7000000000002",
  pageID: "111222334",
  snapshot: {
    pageName: "Café Norte",
    displayFormat: "CAROUSEL",
    body: { text: "Três cafés para o seu domingo" },
    cards: [1, 2, 3, 4].map((i) => ({ title: `Café ${i}`, originalImageUrl: `https://scontent.xx.fbcdn.net/c${i}.jpg`, linkUrl: "https://cafenorte.com/loja" })),
    images: [],
    videos: [],
  },
}

const VIDEO = {
  adArchiveID: "7000000000003",
  pageID: "111222335",
  isActive: false,
  startDate: segundos("2026-08-01T10:00:00Z"),
  endDate: segundos("2026-08-31T10:00:00Z"),
  snapshot: {
    pageName: "Academia Ponto",
    displayFormat: "VIDEO",
    body: { text: "Treino de 20 minutos" },
    videos: [{ videoHdUrl: "https://video.xx.fbcdn.net/o1/v/hd.mp4", videoSdUrl: "https://video.xx.fbcdn.net/o1/v/sd.mp4", videoPreviewImageUrl: "https://scontent.xx.fbcdn.net/p.jpg" }],
    cards: [],
    images: [],
  },
}

describe("normalizarAnuncio", () => {
  it("lê o anúncio dinâmico só com vídeos como vídeo e tira o molde ({{...}}) do texto", () => {
    const a = normalizarAnuncio(DINAMICO)!
    expect(a.formato).toBe("video")
    expect(a.videoUrl).toBe("https://video.xx.fbcdn.net/o1/v/sd1.mp4")
    expect(a.capaUrl).toBe("https://scontent.xx.fbcdn.net/prev1.jpg")
    // o título de molde some e o do primeiro cartão entra no lugar
    expect(a.dados.titulo).toBe("Our App = Your Beauty BFF")
    expect(a.dados.texto).toBe("Major beauty benefits 💞")
    expect(a.dados.duplicados).toBe(3)
    expect(a.dados.plataformas).toEqual(["facebook", "instagram"])
    expect(a.dados.dominio).toBe("sephora.com")
    expect(a.dados.cta).toBe("Download")
    expect(a.url).toBe("https://www.facebook.com/ads/library/?id=1229350099285014")
    expect(a.publicadoEm?.toISOString()).toBe("2026-03-16T10:00:00.000Z")
  })

  it("lê imagem, desfaz o redirecionador da Meta e junta título e texto na legenda", () => {
    const a = normalizarAnuncio(IMAGEM)!
    expect(a.formato).toBe("imagem")
    expect(a.capaUrl).toBe("https://scontent.xx.fbcdn.net/img1.jpg")
    expect(a.dados.destino).toBe("https://clinicasol.com.br/botox?utm_source=fb")
    expect(a.dados.dominio).toBe("clinicasol.com.br")
    expect(a.dados.dominioExibido).toBe("clinicasol.com.br")
    expect(a.legenda).toBe("Botox com avaliação grátis\n\nAgende sua avaliação esta semana.")
    expect(a.dados.inicio).toBe("2026-09-01T10:00:00.000Z")
  })

  it("lê carrossel pelas imagens dos cartões, em ordem", () => {
    const a = normalizarAnuncio(CARROSSEL)!
    expect(a.formato).toBe("carrossel")
    expect(a.laminasUrls).toHaveLength(4)
    expect(a.laminasUrls[0]).toBe("https://scontent.xx.fbcdn.net/c1.jpg")
    expect(a.slides).toBe(4)
    expect(a.capaUrl).toBe(a.laminasUrls[0])
    expect(a.dados.pageName).toBe("Café Norte")
  })

  it("lê vídeo comum (versão menor) e marca como encerrado", () => {
    const a = normalizarAnuncio(VIDEO)!
    expect(a.formato).toBe("video")
    expect(a.dados.ativo).toBe(false)
    expect(a.videoUrl).toBe("https://video.xx.fbcdn.net/o1/v/sd.mp4")
  })

  it("descarta o que não dá para ler ou é inseguro", () => {
    expect(normalizarAnuncio(null)).toBeNull()
    expect(normalizarAnuncio({})).toBeNull()
    expect(normalizarAnuncio({ ...IMAGEM, adArchiveID: "../../x" })).toBeNull()
    expect(normalizarAnuncio({ ...IMAGEM, pageID: "abc" })).toBeNull()
    // só texto, sem mídia
    expect(normalizarAnuncio({ ...IMAGEM, snapshot: { ...IMAGEM.snapshot, images: [] } })).toBeNull()
    // mídia em endereço que não é https não entra
    expect(normalizarAnuncio({ ...IMAGEM, snapshot: { ...IMAGEM.snapshot, images: [{ originalImageUrl: "http://x.com/a.jpg" }] } })).toBeNull()
    expect(normalizarAnuncio({ ...VIDEO, snapshot: { ...VIDEO.snapshot, videos: [{ videoHdUrl: "file:///etc/passwd" }] } })).toBeNull()
  })

  it("não deixa instrução escondida no texto virar nada além de texto, e limita o tamanho", () => {
    const a = normalizarAnuncio({ ...IMAGEM, snapshot: { ...IMAGEM.snapshot, body: { text: "x".repeat(5000) } } })!
    expect(a.dados.texto.length).toBe(2000)
  })

  it("ignora anúncios repetidos na lista", () => {
    expect(normalizarAnuncios([IMAGEM, IMAGEM, VIDEO, { lixo: true }])).toHaveLength(2)
  })
})

describe("destinos, domínios e dias no ar", () => {
  it("destinoLimpo só aceita http e https e tira o redirecionador", () => {
    expect(destinoLimpo("https://l.facebook.com/l.php?u=https%3A%2F%2Fa.com%2Fx")).toBe("https://a.com/x")
    expect(destinoLimpo("javascript:alert(1)")).toBeNull()
    expect(destinoLimpo("https://l.facebook.com/l.php")).toBeNull()
    expect(destinoLimpo("não é endereço")).toBeNull()
  })

  it("dominioDe tira www; chaveDeDestino ignora parâmetros, barra final e caixa", () => {
    expect(dominioDe("https://www.Loja.com.br/x")).toBe("loja.com.br")
    expect(chaveDeDestino("https://www.loja.com.br/Oferta/?utm=1")).toBe("loja.com.br/oferta")
    expect(chaveDeDestino("https://loja.com.br/oferta")).toBe("loja.com.br/oferta")
    expect(chaveDeDestino(null)).toBeNull()
  })

  it("diasNoAr conta até hoje se está ativo e até o fim se terminou", () => {
    expect(diasNoAr({ inicio: "2026-09-23T12:00:00Z", fim: null, ativo: true }, AGORA)).toBe(10)
    expect(diasNoAr({ inicio: "2026-08-01T00:00:00Z", fim: "2026-08-31T00:00:00Z", ativo: false }, AGORA)).toBe(30)
    expect(diasNoAr({ inicio: null, fim: null, ativo: true }, AGORA)).toBeNull()
  })

  it("levaAoSite vale para o domínio e subdomínios, não para quem só termina igual", () => {
    expect(levaAoSite({ dominio: "loja.com.br", dominioExibido: null }, "loja.com.br")).toBe(true)
    expect(levaAoSite({ dominio: "pay.loja.com.br", dominioExibido: null }, "loja.com.br")).toBe(true)
    expect(levaAoSite({ dominio: "naoloja.com.br", dominioExibido: null }, "loja.com.br")).toBe(false)
    expect(levaAoSite({ dominio: null, dominioExibido: "loja.com.br" }, "loja.com.br")).toBe(true)
  })
})

describe("busca e estimativa", () => {
  it("limparDominio aceita endereço completo e recusa lixo", () => {
    expect(limparDominio(" https://www.Loja.com.br/oferta?x=1 ")).toBe("loja.com.br")
    expect(limparDominio("loja.com.br")).toBe("loja.com.br")
    expect(limparDominio("não é site")).toBeNull()
    expect(limparDominio("localhost")).toBeNull()
  })

  it("palavrasDoPedido separa por vírgula e limita a três", () => {
    expect(palavrasDoPedido("botox, lipo de papada; massa  artesanal, quarta, quinta")).toEqual(["botox", "lipo de papada", "massa artesanal"])
  })

  it("urlsDaBusca monta uma busca da Ad Library por palavra, só imagem quando vídeo fica de fora", () => {
    const [u] = urlsDaBusca("palavra", "lipo de papada", { apenasAtivos: true, incluirVideos: false })
    const p = new URL(u!).searchParams
    expect(new URL(u!).origin + new URL(u!).pathname).toBe("https://www.facebook.com/ads/library/")
    expect(p.get("q")).toBe("lipo de papada")
    expect(p.get("country")).toBe("BR")
    expect(p.get("active_status")).toBe("active")
    expect(p.get("media_type")).toBe("image")
    expect(urlsDaBusca("palavra", "a, botox, lipo", { apenasAtivos: false, incluirVideos: true })).toHaveLength(2)
    expect(new URL(urlsDaBusca("palavra", "botox", { apenasAtivos: false, incluirVideos: true })[0]!).searchParams.get("active_status")).toBe("all")
  })

  it("urlsDaBusca manda o país para a Ad Library em maiúsculas, e sem país busca no Brasil", () => {
    const pais = (opcoes: { pais?: string }) =>
      new URL(urlsDaBusca("palavra", "botox", { apenasAtivos: true, incluirVideos: true, ...opcoes })[0]!).searchParams.get("country")
    expect(pais({})).toBe("BR")
    expect(pais({ pais: "pt" })).toBe("PT")
    expect(pais({ pais: "gb" })).toBe("GB")
    expect(pais({ pais: "MX" })).toBe("MX")
    // vale também para a busca por site
    expect(new URL(urlsDaBusca("site", "loja.com.br", { apenasAtivos: true, incluirVideos: true, pais: "us" })[0]!).searchParams.get("country")).toBe("US")
  })

  it("paisDoPedido: o país do pedido, ou Brasil quando não há (pedido antigo) ou quando o valor guardado não é um país da lista", () => {
    expect(paisDoPedido(null)).toBe("br")
    expect(paisDoPedido(undefined)).toBe("br")
    expect(paisDoPedido("pt")).toBe("pt")
    expect(paisDoPedido("fr")).toBe("fr")
    expect(paisDoPedido("xx")).toBe("br")
    expect(paisDoPedido("PT")).toBe("br")
  })

  it("urlsDaBusca por site usa só o domínio e não monta busca com site inválido", () => {
    expect(new URL(urlsDaBusca("site", "https://www.Loja.com.br/x", { apenasAtivos: true, incluirVideos: true })[0]!).searchParams.get("q")).toBe("loja.com.br")
    expect(urlsDaBusca("site", "não é site", { apenasAtivos: true, incluirVideos: true })).toEqual([])
  })

  it("a estimativa soma coleta (US$ 0,0058 por anúncio) e leitura; site busca o dobro", () => {
    const palavra = estimarPedidoUsd("palavra", 50, false)
    expect(palavra.coletaUsd).toBeCloseTo(0.29, 4)
    expect(palavra.leituraUsd).toBeCloseTo(0.275, 4)
    expect(palavra.totalUsd).toBeCloseTo(0.565, 4)
    expect(estimarPedidoUsd("site", 50, false).coletaUsd).toBeCloseTo(0.58, 4)
    expect(estimarPedidoUsd("site", 150, true).coletaUsd).toBeCloseTo(200 * 0.0058, 4)
    expect(estimarPedidoUsd("palavra", 50, true).leituraUsd).toBeGreaterThan(palavra.leituraUsd)
  })

  it("sem leitura, o pedido só paga a coleta: a leitura de cada anúncio custa zero", () => {
    const site = estimarPedidoUsd("site", 15, true, true)
    expect(site).toEqual({ coletaUsd: expect.closeTo(15 * 2 * 0.0058, 4), leituraUsd: 0, totalUsd: site.coletaUsd })
    // o padrão continua sendo ler (as chamadas de antes não passam o quarto argumento)
    expect(estimarPedidoUsd("site", 15, true).leituraUsd).toBeGreaterThan(0)
    expect(estimarPedidoUsd("site", 15, true, false)).toEqual(estimarPedidoUsd("site", 15, true))
  })
})

function anuncio(id: string, resto: Partial<AnuncioParaAnalise["dados"]> = {}, formato: AnuncioParaAnalise["formato"] = "imagem"): AnuncioParaAnalise {
  return {
    id,
    formato,
    confiancas: [0.8, 1],
    dados: {
      pageId: "1",
      pageName: "Anunciante A",
      pageUrl: null,
      inicio: "2026-09-23T12:00:00Z",
      fim: null,
      ativo: true,
      plataformas: ["facebook"],
      destino: "https://loja.com.br/oferta",
      dominio: "loja.com.br",
      dominioExibido: null,
      titulo: "",
      texto: "",
      cta: "",
      formatoMeta: null,
      duplicados: 1,
      grupoId: null,
      ...resto,
    },
  }
}

describe("notaDeAnuncio", () => {
  const todos = [1, 5, 10, 30, 60]
  it("quem está há mais tempo no ar tem a nota maior, de 0 a 100", () => {
    const menor = notaDeAnuncio(1, todos, [1])!
    const maior = notaDeAnuncio(60, todos, [1])!
    expect(maior).toBeGreaterThan(menor)
    expect(maior).toBe(100)
    expect(menor).toBe(20)
  })
  it("sem ao menos 3 anúncios com data, ou sem data do próprio anúncio, não há nota", () => {
    expect(notaDeAnuncio(5, [5, 10], [1])).toBeNull()
    expect(notaDeAnuncio(null, todos, [1])).toBeNull()
  })
  it("sem confiança do Jev usa clareza média; empate fica no meio", () => {
    expect(notaDeAnuncio(10, [10, 10, 10], [])).toBe(Math.round(0.5 * 80 + 0.5 * 20))
  })
})

describe("análise do pedido", () => {
  const lista = [
    anuncio("a", { destino: "https://loja.com.br/oferta?utm=1", titulo: "Aprenda em 7 dias o método completo", inicio: "2026-08-01T00:00:00Z" }),
    anuncio("b", { destino: "https://www.loja.com.br/oferta/", titulo: "Aprenda em 7 dias o método completo", pageId: "2", pageName: "Anunciante B", duplicados: 4 }),
    anuncio("c", { destino: "https://outra.com/x", dominio: "outra.com", ativo: false, fim: "2026-09-10T00:00:00Z", plataformas: ["instagram"] }, "video"),
    anuncio("d", { destino: null, dominio: null }),
  ]

  it("agrupa por página de destino, ignora parâmetros e mostra o mais antigo", () => {
    const grupos = agruparPorDestino(lista, AGORA)
    expect(grupos).toHaveLength(2)
    expect(grupos[0]).toMatchObject({ chave: "loja.com.br/oferta", anuncios: 2, ativos: 2, maisAntigoDias: 63 })
    expect(grupos[0]!.anunciantes).toEqual(["Anunciante A", "Anunciante B"])
    expect(grupos[1]).toMatchObject({ chave: "outra.com/x", anuncios: 1, ativos: 0 })
  })

  it("acha títulos repetidos e ignora os curtos ou únicos", () => {
    const repetidos = textosMaisUsados(lista, "titulo", { agora: AGORA })
    expect(repetidos).toEqual([{ texto: "Aprenda em 7 dias o método completo", anuncios: 2, maisAntigoDias: 63 }])
  })

  it("conta anunciantes, formatos, plataformas e variações", () => {
    expect(anunciantesDoPedido(lista).map((a) => [a.nome, a.anuncios])).toEqual([["Anunciante A", 3], ["Anunciante B", 1]])
    const r = resumirAnuncios(lista, AGORA)
    expect(r).toMatchObject({ total: 4, ativos: 3, comVariacoes: 1, variacoesTotal: 4 })
    expect(r.porFormato).toEqual({ video: 1, imagem: 3, carrossel: 0 })
    expect(r.porPlataforma).toEqual({ facebook: 3, instagram: 1 })
    expect(r.mediaDiasNoAr).not.toBeNull()
  })
})

describe("pedido por página (Pesquisa 1.12.0)", () => {
  const OPCOES = { apenasAtivos: true, incluirVideos: true }

  it("o endereço da Biblioteca é exatamente o que o ator aceitou no teste real, com a página, só ativos e todos os países", () => {
    expect(urlsDaBusca("pagina", "738424242687707", OPCOES)).toEqual([
      "https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=ALL&view_all_page_id=738424242687707&search_type=page&media_type=all",
    ])
    expect(urlDaBibliotecaDaPagina("738424242687707")).toBe(urlsDaBusca("pagina", "738424242687707", OPCOES)[0])
  })

  it("é um endereço só, sem dobrar nem filtrar: o país do pedido não entra (a página anuncia onde quiser), e o termo é aparado", () => {
    expect(urlsDaBusca("pagina", " 738424242687707 ", { ...OPCOES, pais: "pt" })).toEqual(urlsDaBusca("pagina", "738424242687707", OPCOES))
    expect(new URL(urlsDaBusca("pagina", "738424242687707", { ...OPCOES, pais: "us" })[0]!).searchParams.get("country")).toBe("ALL")
  })

  it("com todos os anúncios (não só os ativos) e sem vídeos, os dois filtros da Biblioteca mudam e o resto fica igual", () => {
    const p = new URL(urlsDaBusca("pagina", "738424242687707", { apenasAtivos: false, incluirVideos: false })[0]!).searchParams
    expect(p.get("active_status")).toBe("all")
    expect(p.get("media_type")).toBe("image")
    expect([p.get("ad_type"), p.get("country"), p.get("view_all_page_id"), p.get("search_type")]).toEqual(["all", "ALL", "738424242687707", "page"])
  })

  it("termo que não é um número de página não monta busca nenhuma", () => {
    for (const termo of ["", "abc", "1234", "12 34 567", "738424242687707, 111111", "pedro sobral", "https://www.facebook.com/pedro", "1".repeat(26), "73842424268770a"]) {
      expect(urlsDaBusca("pagina", termo, OPCOES), JSON.stringify(termo)).toEqual([])
    }
  })

  it("o número da página tem só dígitos, de 5 a 25", () => {
    for (const ok of ["12345", "738424242687707", "1".repeat(25)]) expect(ehNumeroDePagina(ok), ok).toBe(true)
    for (const ruim of ["1234", "1".repeat(26), "12 345", "+12345", "12.345", "", " 12345", "1234a"]) expect(ehNumeroDePagina(ruim), JSON.stringify(ruim)).toBe(false)
  })

  it("a estimativa não dobra o pedido como no tipo `site`: a coleta é o limite pedido a US$ 0,0058 cada, e sem leitura custa só a coleta", () => {
    expect(anunciosBuscados("pagina", 50)).toBe(50)
    expect(anunciosBuscados("site", 50)).toBe(100)
    expect(estimarPedidoUsd("pagina", 50, true, true)).toEqual({ coletaUsd: expect.closeTo(0.29, 4), leituraUsd: 0, totalUsd: expect.closeTo(0.29, 4) })
    expect(estimarPedidoUsd("pagina", 50, true, true).totalUsd).toBe(estimarPedidoUsd("palavra", 50, true, true).totalUsd)
    expect(estimarPedidoUsd("pagina", 100, true, true).coletaUsd).toBeCloseTo(0.58, 4)
    // sem o quarto argumento a leitura de cada anúncio entra, como nos outros tipos
    expect(estimarPedidoUsd("pagina", 50, true).leituraUsd).toBeGreaterThan(0)
  })
})
