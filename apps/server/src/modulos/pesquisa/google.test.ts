import { describe, expect, it } from "vitest"
import {
  aplicaTiraRuido,
  chaveDaUrl,
  compactarMarkdown,
  consultaParaOGoogle,
  contarPadroes,
  dominioDe,
  ehHostDeCheckout,
  ehRedeSocial,
  escolhaInicial,
  estimarBuscaGoogle,
  estimarLeituraDePaginas,
  estimarModelo,
  estimarReleitura,
  estimarVarredura,
  extrairLinks,
  extrairPrecos,
  enderecoDoAnuncio,
  juntarPrecos,
  limparTermo,
  limparTextoDeAnuncio,
  normalizarBusca,
  paginasAReler,
  paginasAVarrer,
  PAGINAS_MINIMAS_DO_MODELO,
  leituraTemChamadaDeCompra,
  precosDaLeitura,
  separarTitulo,
  recortarTexto,
  temSinalDeCompra,
  USD,
} from "./google"
import { interpretarDescricaoPagina } from "./pagina-leitura"
import { interpretarSintese, montarPromptDaSintese, type PaginaParaSintese } from "./sintese"
import type { DescricaoPagina, StatusLeituraPagina, TipoDePagina } from "./google-tipos"

describe("estimativas", () => {
  it("busca de 30 resultados são 3 páginas do Google, com anúncios pagos por cima", () => {
    const sem = estimarBuscaGoogle(30, false)
    expect(sem.paginasSerp).toBe(3)
    expect(sem.buscaUsd).toBeCloseTo(0.001 + 3 * 0.0045, 6)
    expect(sem.anunciosUsd).toBe(0)
    const com = estimarBuscaGoogle(30, true)
    expect(com.totalUsd).toBeCloseTo(sem.totalUsd + 3 * 0.0065, 6)
  })

  it("a leitura soma coleta, descrição e síntese; sem páginas não há síntese", () => {
    const e = estimarLeituraDePaginas(10)
    expect(e.coletaUsd).toBeCloseTo(0.08, 6)
    expect(e.sinteseUsd).toBe(0.045)
    expect(e.totalUsd).toBeCloseTo(e.coletaUsd + e.leituraUsd + e.sinteseUsd, 4)
    expect(estimarLeituraDePaginas(0).totalUsd).toBe(0)
    expect(estimarLeituraDePaginas(5, false).sinteseUsd).toBe(0)
  })

  it("a varredura só paga a coleta: páginas vezes o preço da leitura, sem modelo nem síntese", () => {
    expect(estimarVarredura(12)).toEqual({ coletaUsd: 0.096, totalUsd: 0.096 })
    expect(estimarVarredura(0).totalUsd).toBe(0)
  })

  it("a descrição de uma página custa US$ 0,005 (texto mais imagem), a coleta segue em US$ 0,008 e o Modelo de página em US$ 0,06: palpites até o primeiro gasto real", () => {
    expect(USD.descricaoDePagina).toBe(0.005)
    expect(USD.leituraDePagina).toBe(0.008)
    expect(USD.modelo).toBe(0.06)
    // a leitura funda de 10 páginas usa o preço novo: 10 x (0,005 + 0,00015)
    expect(estimarLeituraDePaginas(10, false, 10).leituraUsd).toBeCloseTo(0.0515, 6)
  })

  it("a releitura só paga o modelo de leitura sobre o texto guardado: páginas vezes o preço da descrição, sem coleta, Jev, síntese nem Modelo", () => {
    expect(estimarReleitura(12)).toEqual({ leituraUsd: 0.06, totalUsd: 0.06 })
    expect(estimarReleitura(1)).toEqual({ leituraUsd: 0.005, totalUsd: 0.005 })
    expect(estimarReleitura(0)).toEqual({ leituraUsd: 0, totalUsd: 0 })
    expect(Object.keys(estimarReleitura(3)).sort()).toEqual(["leituraUsd", "totalUsd"])
  })

  it("o Modelo de página é uma chamada de preço fixo e só existe com 2 ou mais páginas lidas", () => {
    expect(PAGINAS_MINIMAS_DO_MODELO).toBe(2)
    expect(estimarModelo(2)).toEqual({ modeloUsd: 0.06, totalUsd: 0.06 })
    expect(estimarModelo(15)).toEqual({ modeloUsd: 0.06, totalUsd: 0.06 })
    expect(estimarModelo(1)).toEqual({ modeloUsd: 0, totalUsd: 0 })
    expect(estimarModelo(0).totalUsd).toBe(0)
  })

  it("a leitura funda não cobra a coleta das páginas que a varredura já abriu, mas cobra a descrição de todas", () => {
    const cheia = estimarLeituraDePaginas(10)
    const comVarridas = estimarLeituraDePaginas(10, true, 6)
    expect(comVarridas.coletaUsd).toBeCloseTo(0.032, 6)
    expect(comVarridas.leituraUsd).toBe(cheia.leituraUsd)
    expect(estimarLeituraDePaginas(4, false, 4).coletaUsd).toBe(0)
    // nunca negativo, mesmo com a conta errada de quem chama
    expect(estimarLeituraDePaginas(2, false, 5).coletaUsd).toBe(0)
  })
})

describe("limparTermo", () => {
  it("tira espaços sobrando e recusa vazio ou longo demais", () => {
    expect(limparTermo("  curso   de inglês  online ")).toBe("curso de inglês online")
    expect(limparTermo("a")).toBeNull()
    expect(limparTermo(Array.from({ length: 33 }, (_, i) => `p${i}`).join(" "))).toBeNull()
  })
})

describe("endereços", () => {
  it("o domínio perde o www e só vale para http e https", () => {
    expect(dominioDe("https://www.Exemplo.com.br/a?b=1")).toBe("exemplo.com.br")
    expect(dominioDe("ftp://exemplo.com")).toBeNull()
    expect(dominioDe("isto nao e endereco")).toBeNull()
  })

  it("a mesma página com rastreio, www ou barra final tem a mesma chave", () => {
    const a = chaveDaUrl("https://www.exemplo.com/curso/?utm_source=google&fbclid=1#topo")
    expect(a).toBe(chaveDaUrl("https://exemplo.com/curso"))
    expect(chaveDaUrl("https://exemplo.com/curso?id=2")).not.toBe(a)
  })

  it("reconhece rede social pelo domínio e pelos subdomínios", () => {
    expect(ehRedeSocial("instagram.com")).toBe(true)
    expect(ehRedeSocial("m.facebook.com")).toBe(true)
    expect(ehRedeSocial("facebook.com.golpe.net")).toBe(false)
    expect(ehRedeSocial("minhaescola.com.br")).toBe(false)
  })
})

describe("normalizarBusca", () => {
  const organico = (url: string, titulo: string) => ({ url, title: titulo, description: `trecho de ${titulo}` })

  it("junta as páginas de resultado em ordem, tira repetidas e respeita o limite", () => {
    const linhas = [
      { searchQuery: { page: 2 }, organicResults: [organico("https://c.com/", "C"), organico("https://a.com/?utm_source=x", "A repetida")] },
      { searchQuery: { page: 1 }, organicResults: [organico("https://a.com/", "A"), organico("https://www.b.com/p", "B")] },
    ]
    const { paginas } = normalizarBusca(linhas, 10)
    expect(paginas.map((p) => [p.posicao, p.dominio, p.titulo])).toEqual([
      [1, "a.com", "A"],
      [2, "b.com", "B"],
      [3, "c.com", "C"],
    ])
    expect(normalizarBusca(linhas, 2).paginas).toHaveLength(2)
  })

  it("guarda os anúncios pagos sem repetir o mesmo título do mesmo domínio", () => {
    const linhas = [
      {
        organicResults: [organico("https://a.com/", "A")],
        paidResults: [
          { title: "Curso de inglês", description: "Aprenda", url: "https://www.google.com/aclk?sa=L&gclid=abc", displayedUrl: "https://www.escola.com.br" },
          { title: "curso de inglês", description: "Aprenda", url: "https://www.google.com/aclk?sa=L&gclid=def", displayedUrl: "https://escola.com.br › outra" },
          { title: "Outro anúncio", description: "", displayedUrl: "https://outra.com" },
          { title: "Sem endereço público", description: "x", url: "https://www.google.com/aclk?sa=L&gclid=ghi" },
          { title: "", displayedUrl: "https://sem-titulo.com" },
        ],
      },
    ]
    const { anuncios } = normalizarBusca(linhas, 10)
    // o link de rastreio do Google nunca é guardado: o endereço é o que o anúncio mostra
    expect(anuncios.map((a) => [a.posicao, a.dominio, a.url, a.titulo])).toEqual([
      [1, "escola.com.br", "https://www.escola.com.br", "Curso de inglês"],
      [2, "outra.com", "https://outra.com", "Outro anúncio"],
    ])
  })

  it("ignora o que não é lista ou não é endereço da web", () => {
    expect(normalizarBusca([null, 3, { organicResults: "nada" }, { organicResults: [{ url: "mailto:a@b.c", title: "x" }] }], 10)).toEqual({ paginas: [], anuncios: [] })
  })
})

describe("anúncios pagos do Google (amostras reais do Apify, 4 de outubro de 2026)", () => {
  it("o endereço público vem do que o anúncio mostra, sem o caminho e sem o segundo endereço colado", () => {
    expect(enderecoDoAnuncio("https://www.unyleya.edu.br")).toBe("https://www.unyleya.edu.br")
    expect(enderecoDoAnuncio("https://www.institutoelainegranato.com.br › especialização › hofhttps://www.unyleya.edu.br")).toBe("https://www.institutoelainegranato.com.br")
    expect(enderecoDoAnuncio("sem endereço")).toBeNull()
    expect(enderecoDoAnuncio("")).toBeNull()
  })

  it("tira do texto o título, o nome e o endereço colados na frente", () => {
    const bruto = "Harmonização OrofacialUnyleyahttps://www.unyleya.edu.brUnyleyahttps://www.unyleya.edu.br        Formação online e pensada para sua evolução profissional. Conheça a Pós-Graduação EAD."
    expect(limparTextoDeAnuncio(bruto)).toBe("Formação online e pensada para sua evolução profissional. Conheça a Pós-Graduação EAD.")
  })

  it("descarta o bloco de JavaScript da página do Google que veio no meio do texto", () => {
    const bruto = `(function(){var h=function(){return 1};window.IMVCy=function(a){};}).call(this);Harmonização OrofacialUnyleyahttps://www.unyleya.edu.brUnyleyahttps://www.unyleya.edu.br        Formação online e pensada para sua evolução‎Pós 100% Online · ‎Reconhecidos Pelo MEC`
    const limpo = limparTextoDeAnuncio(bruto)
    expect(limpo).toBe("Formação online e pensada para sua evolução Pós 100% Online · Reconhecidos Pelo MEC")
    expect(limpo).not.toContain("function")
  })

  it("corta o começo de outro anúncio colado no fim", () => {
    const bruto = "Especialização HOF | Presencial no Rio de Janeiroinstitutoelainegranato.com.brhttps://www.institutoelainegranato.com.brinstitutoelainegranato.com.brhttps://www.institutoelainegranato.com.br        Curso 100% voltado para profissionais da área. Matricule-se Agora Harmonização OrofacialUnyleyahttps://www.unyleya.edu.br        Formação online."
    expect(limparTextoDeAnuncio(bruto, 400, { vizinhos: ["Harmonização Orofacial"] })).toBe("Curso 100% voltado para profissionais da área. Matricule-se Agora")
  })

  it("o texto acaba onde começam os títulos dos links extras do anúncio, e o texto da frase não é cortado à toa", () => {
    const bruto = "Harmonização OrofacialUnyleyahttps://www.unyleya.edu.brUnyleyahttps://www.unyleya.edu.br        Formação online e pensada para sua evolução profissional. Conheça a Pós-Graduação EAD em Harmonização Orofacial da Faculdade Unyleya.Pós 100% OnlineAtenção Individual Metodologia ExclusivaPós-Graduação OnlineÁrea da Saúde Reconhecido Pelo MEC"
    const limpo = limparTextoDeAnuncio(bruto, 400, {
      linksExtras: ["Pós 100% OnlineAtenção Individual Metodologia Exclusiva", "Pós-Graduação OnlineÁrea da Saúde Reconhecido Pelo MEC"],
      vizinhos: ["Harmonização Orofacial"],
    })
    // "Harmonização Orofacial" aparece no meio da frase e fica; só os links extras do fim saem
    expect(limpo).toBe("Formação online e pensada para sua evolução profissional. Conheça a Pós-Graduação EAD em Harmonização Orofacial da Faculdade Unyleya.")
  })

  it("links extras separados por pontos no fim saem um a um, mesmo quando um deles repete palavras do meio da frase", () => {
    const bruto = "Pós-Graduação EAD em Harmonização Orofacial | Faculdade...Unyleyahttps://www.unyleya.edu.brUnyleyahttps://www.unyleya.edu.br        Conheça a Pós-Graduação EAD em Harmonização Orofacial da Faculdade Unyleya. Formação online e pensada para sua evolução profissional. Reconhecido pelo MEC.\u200ePós 100% Online · \u200ePós-Graduação Online · \u200eReconhecidos Pelo MEC · \u200eHarmonização Orofacial"
    expect(limparTextoDeAnuncio(bruto, 400, { linksExtras: ["Pós 100% Online", "Pós-Graduação Online", "Reconhecidos Pelo MEC", "Harmonização Orofacial"] })).toBe(
      "Conheça a Pós-Graduação EAD em Harmonização Orofacial da Faculdade Unyleya. Formação online e pensada para sua evolução profissional. Reconhecido pelo MEC."
    )
  })

  it("tira do fim do texto o começo do título do anúncio vizinho que ficou colado na última palavra", () => {
    const bruto = "Curso do Instituto exemploinstituto.com.brhttps://www.instituto.com.br        Curso 100% voltado para profissionais da área. Matricule-se AgoraHarmonização"
    expect(limparTextoDeAnuncio(bruto, 400, { vizinhos: ["Harmonização Orofacial"] })).toBe("Curso 100% voltado para profissionais da área. Matricule-se Agora")
  })

  it("separa do título o título de outro anúncio que veio colado no fim", () => {
    expect(separarTitulo("Especialização HOF | Presencial no Rio de JaneiroHarmonização Orofacial", ["Harmonização Orofacial", "Outro"])).toBe("Especialização HOF | Presencial no Rio de Janeiro")
    expect(separarTitulo("Harmonização Orofacial", ["Harmonização Orofacial"])).toBe("Harmonização Orofacial")
    // título que só termina igual (com espaço antes) não é colagem: fica inteiro
    expect(separarTitulo("Curso de Harmonização Orofacial", ["Harmonização Orofacial"])).toBe("Curso de Harmonização Orofacial")
  })

  it("texto sem cabeçalho colado fica como está, e texto enorme é cortado", () => {
    expect(limparTextoDeAnuncio("Aula grátis hoje")).toBe("Aula grátis hoje")
    expect(limparTextoDeAnuncio("a ".repeat(500)).length).toBeLessThanOrEqual(400)
    expect(limparTextoDeAnuncio("")).toBe("")
  })
})

describe("escolhaInicial", () => {
  it("marca só as que vendem, na ordem do Google, até o máximo", () => {
    const paginas = [
      { id: "a", posicao: 3, tipo: "venda_direta" as const },
      { id: "b", posicao: 1, tipo: "conteudo" as const },
      { id: "c", posicao: 2, tipo: "captura" as const },
      { id: "d", posicao: 4, tipo: null },
      { id: "e", posicao: 5, tipo: "venda_direta" as const },
    ]
    expect(escolhaInicial(paginas)).toEqual(["c", "a", "e"])
    expect(escolhaInicial(paginas, 2)).toEqual(["c", "a"])
  })
})

describe("recortarTexto", () => {
  it("texto curto passa inteiro; longo mantém começo e fim e avisa do corte", () => {
    expect(recortarTexto("curto\n\n\n\nmesmo", 100)).toBe("curto\n\nmesmo")
    const longo = `INICIO${"x".repeat(5000)}FIM`
    const r = recortarTexto(longo, 1000)
    expect(r.length).toBeLessThan(1100)
    expect(r.startsWith("INICIO")).toBe(true)
    expect(r.endsWith("FIM")).toBe(true)
    expect(r).toContain("trecho do meio omitido")
  })
})

describe("extrairLinks", () => {
  const pagina = `
    Siga a gente: [Instagram](https://www.instagram.com/escolaingles/) e https://instagram.com/escolaingles?hl=pt-br
    Post: https://www.instagram.com/p/AbC123/ e https://www.facebook.com/sharer/sharer.php?u=x
    TikTok https://www.tiktok.com/@escolaingles, YouTube https://www.youtube.com/@escolaingles
    Compartilhe https://twitter.com/intent/tweet?text=oi
    Fale: https://wa.me/5511999998888?text=Oi e https://api.whatsapp.com/send?phone=5511988887777&text=oi
    Grupo https://chat.whatsapp.com/ABCdef123
    Comprar: https://pay.hotmart.com/A123456B?off=xyz e https://hotmart.com/pt-br/sobre
    Também https://pay.kiwify.com.br/AbCdE, https://buy.stripe.com/test_123 e https://stripe.com/br
    Cartão aceito: https://www.mercadopago.com.br/ajuda
  `
  const links = extrairLinks(pagina)

  it("acha os perfis das redes sociais sem repetir e sem posts nem botões de compartilhar", () => {
    expect(links.redes).toEqual([
      { rede: "instagram", url: "https://www.instagram.com/escolaingles" },
      { rede: "tiktok", url: "https://www.tiktok.com/@escolaingles" },
      { rede: "youtube", url: "https://www.youtube.com/@escolaingles" },
    ])
  })

  it("acha o WhatsApp pelo número e o grupo, sem o texto pré-escrito", () => {
    expect(links.whatsapp).toEqual(["https://wa.me/5511999998888", "https://wa.me/5511988887777", "https://chat.whatsapp.com/ABCdef123"])
  })

  it("só conta como checkout o endereço que tem cara de pagamento", () => {
    expect(links.checkout).toEqual([
      { plataforma: "Hotmart", url: "https://pay.hotmart.com/A123456B" },
      { plataforma: "Kiwify", url: "https://pay.kiwify.com.br/AbCdE" },
      { plataforma: "Stripe", url: "https://buy.stripe.com/test_123" },
    ])
  })

  it("página sem nenhum desses endereços devolve objeto vazio", () => {
    expect(extrairLinks("Texto sem endereço nenhum, ou com https://exemplo.com/sobre")).toEqual({})
  })

  it("lê o markdown de uma página com menu e rodapé: o WhatsApp de endereço longo, o link curto wa.me/message/CODIGO e os perfis (formas medidas em 5 de outubro de 2026)", () => {
    const markdown = [
      "[![logo](https://framerusercontent.com/images/AbC.png?scale-down-to=512)](https://www.facialacademy.com.br/)",
      "[Cursos](https://www.facialacademy.com.br/cursos \"Ver cursos\") [Fale conosco](https://api.whatsapp.com/send?phone=+5545991424455&text=Ol%C3%A1!%20Estou%20com%20d%C3%BAvidas%20e%20preciso%20de%20suporte)",
      "[Atendimento 1](https://wa.me/message/ZRHRCBWAFS2UM1) [Atendimento 2](https://wa.me/message/PY56YQMNSQTYH1/) [Fale pelo QR](https://wa.me/qr/QRCODE9X)",
      "[](https://www.instagram.com/facial.academy/) [](https://bit.ly/cursosdalets)",
    ].join("\n")
    const links = extrairLinks(markdown)
    // o link curto não traz número: o código inteiro, com a caixa que tem, é o contato
    expect(links.whatsapp).toEqual(["https://wa.me/5545991424455", "https://wa.me/message/ZRHRCBWAFS2UM1", "https://wa.me/message/PY56YQMNSQTYH1", "https://wa.me/qr/QRCODE9X"])
    expect(links.redes).toEqual([{ rede: "instagram", url: "https://www.instagram.com/facial.academy" }])
  })

  it("wa.me com número continua pelo número, e um wa.me qualquer sem número nem código não vira contato", () => {
    expect(extrairLinks("https://wa.me/5511999998888?text=oi https://wa.me/message/ABC123?x=1 https://wa.me/ https://wa.me/sobre").whatsapp).toEqual(["https://wa.me/5511999998888", "https://wa.me/message/ABC123"])
  })
})

describe("compactarMarkdown: o que vai ao modelo", () => {
  it("a imagem vira {imagem: texto alternativo} (ou {imagem}, sem texto) e perde o endereço", () => {
    expect(compactarMarkdown("![Foto da aluna na aula](https://framerusercontent.com/images/abc.jpg?scale-down-to=1024) e ![](https://x.com/a.png)")).toBe("{imagem: Foto da aluna na aula} e {imagem}")
    expect(compactarMarkdown(`![${"alt ".repeat(60)}](https://x.com/a.png)`).length).toBeLessThan(100)
  })

  it("o endereço do link perde o protocolo e o www, e passa a ter no máximo 80 caracteres; o rótulo e o resto do texto ficam como estão", () => {
    const longo = `https://api.whatsapp.com/send?phone=+5545991424455&text=${"Ol%C3%A1%20".repeat(20)}`
    const r = compactarMarkdown(`## Título\nTexto com [Fale conosco](${longo}) e [Cursos](https://www.facialacademy.com.br/cursos "Ver cursos") fim.`)
    expect(r).toContain("[Fale conosco](api.whatsapp.com/send?phone=+5545991424455&text=")
    // o número do WhatsApp mora no começo do endereço e sobrevive ao corte
    expect(r).toContain("phone=+5545991424455")
    expect(r).toContain("…)")
    expect(r).toContain("[Cursos](facialacademy.com.br/cursos)")
    expect(r.startsWith("## Título\nTexto com [Fale conosco]")).toBe(true)
    expect(r.endsWith(" fim.")).toBe(true)
    const endereco = /\[Fale conosco\]\(([^)]*)\)/.exec(r)![1]!
    expect(endereco.length).toBe(81)
  })

  it("link com rótulo vazio (ícone de rede social) e imagem dentro de link continuam links, com o endereço curto", () => {
    expect(compactarMarkdown("[](https://www.instagram.com/facial.academy/) [![logo](https://framerusercontent.com/images/AbC.png)](https://www.facialacademy.com.br/)")).toBe(
      "[](instagram.com/facial.academy/) [{imagem: logo}](facialacademy.com.br/)",
    )
  })

  it("endereço relativo, âncora e texto sem markdown passam como estão", () => {
    const texto = "Veja [o programa](#programa), [contato](/contato) e o preço: R$ 97,00 (à vista)."
    expect(compactarMarkdown(texto)).toBe(texto)
  })

  it("numa página de menu e rodapé pesados, o texto que vai ao modelo cabe muito mais no recorte (a medida de 29 mil caracteres de 5 de outubro de 2026, em miniatura)", () => {
    const menu = Array.from({ length: 60 }, (_, i) => `[Curso ${i}](https://www.facialacademy.com.br/cursos/curso-numero-${i}?utm_source=menu&utm_medium=site&utm_campaign=catalogo-2026 "Ver o curso ${i}")`).join("\n")
    const imagens = Array.from({ length: 30 }, (_, i) => `![](https://framerusercontent.com/images/Imagem${i}AbCdEfGhIjKlMnOp.jpg?scale-down-to=1024&width=1376&height=900)`).join("\n")
    const miolo = "# Aprenda harmonização facial\nA promessa da página, a oferta e a garantia ficam aqui no meio, onde o recorte do começo e do fim as jogaria fora.\n"
    const bruto = `${menu}\n${miolo}${imagens}\n${menu}`
    const enxuto = compactarMarkdown(bruto)
    expect(enxuto.length).toBeLessThan(bruto.length * 0.6)
    expect(enxuto).toContain("A promessa da página, a oferta e a garantia")
    // os endereços entram cortados, nunca inteiros
    expect(enxuto).not.toContain("utm_campaign")
    expect(enxuto).not.toContain("framerusercontent")
  })

  it("o texto guardado nunca é mexido por quem lê links, preços e compra: os endereços inteiros continuam valendo ali", () => {
    const bruto = "[Quero me inscrever](https://pay.hotmart.com/ABC123?off=xyz)"
    // a leitura por código roda no texto bruto (antes de guardar), onde o checkout ainda é reconhecido
    expect(extrairLinks(bruto).checkout).toEqual([{ plataforma: "Hotmart", url: "https://pay.hotmart.com/ABC123" }])
    expect(temSinalDeCompra(bruto)).toBe(true)
  })
})

describe("juntarPrecos", () => {
  const p = (texto: string, valorCentavos: number | null, tipo: "preco" | "parcela" | "avista" = "preco") => ({ texto, valorCentavos, tipo })

  it("os preços da varredura ficam primeiro, na ordem em que estavam, e os novos entram atrás sem repetir (mesmo tipo e mesmo valor)", () => {
    const existentes = [p("R$ 997,00", 99700), p("12x de R$ 9,70", 970, "parcela")]
    const novos = [p("R$ 97", 9700), p("R$ 997", 99700), p("R$ 97 à vista", 9700, "avista"), p("12x de R$ 9,70 no cartão", 970, "parcela")]
    expect(juntarPrecos(existentes, novos)).toEqual([p("R$ 997,00", 99700), p("12x de R$ 9,70", 970, "parcela"), p("R$ 97", 9700), p("R$ 97 à vista", 9700, "avista")])
  })

  it("no máximo 8, mantendo os mais antigos", () => {
    const existentes = Array.from({ length: 6 }, (_, i) => p(`R$ ${i + 1}`, (i + 1) * 100))
    const novos = Array.from({ length: 5 }, (_, i) => p(`R$ ${i + 10}`, (i + 10) * 100))
    const r = juntarPrecos(existentes, novos)
    expect(r).toHaveLength(8)
    expect(r.map((x) => x.valorCentavos)).toEqual([100, 200, 300, 400, 500, 600, 1000, 1100])
  })

  it("sem nada de novo (ou sem nada de antes) não inventa nem perde nada", () => {
    expect(juntarPrecos([], [])).toEqual([])
    expect(juntarPrecos([p("R$ 5", 500)], [])).toEqual([p("R$ 5", 500)])
    expect(juntarPrecos([], [p("R$ 5", 500)])).toEqual([p("R$ 5", 500)])
    // sem valor lido, o texto é a chave
    expect(juntarPrecos([p("a combinar", null)], [p("a combinar", null), p("sob consulta", null)])).toHaveLength(2)
  })

  it("o que a leitura escreveu na oferta, na âncora e nas condições entra nos preços da página, atrás dos que a varredura leu", () => {
    const daLeitura = precosDaLeitura({ oferta: { descricao: "", preco: "R$ 97,00 à vista", condicoes: ["12x de R$ 9,70", "R$ 197 no boleto"], garantia: "" }, ancoraDePreco: "De R$ 997 por R$ 97" })
    const r = juntarPrecos([p("R$ 997,00", 99700), p("R$ 97,00 à vista", 9700, "avista")], daLeitura)
    expect(r.map((x) => `${x.tipo}:${x.valorCentavos}`)).toEqual(["preco:99700", "avista:9700", "preco:9700", "parcela:970", "preco:19700"])
  })
})

describe("o preço e a compra que a leitura achou", () => {
  const leitura = (preco: string, ancoraDePreco: string | undefined, condicoes: string[]) => ({ oferta: { descricao: "", preco, condicoes, garantia: "" }, ancoraDePreco })

  it("cada campo é lido sozinho: o 'à vista' no fim de um não marca o preço que abre o seguinte", () => {
    const precos = precosDaLeitura(leitura("R$ 97 à vista", "De R$ 997 por R$ 97", []))
    expect(precos.map((x) => `${x.tipo}:${x.valorCentavos}`)).toEqual(["avista:9700", "preco:99700", "preco:9700"])
  })

  it("leitura sem preço, sem âncora (leitura antiga) e com texto sem número não acha nada", () => {
    expect(precosDaLeitura(leitura("", undefined, []))).toEqual([])
    expect(precosDaLeitura(leitura("sob consulta", "", ["parcelamento em até 12 vezes", "7 dias grátis"]))).toEqual([])
  })

  it("só o destino compra vale como chamada de compra, sem se importar com a caixa nem com espaços", () => {
    const c = (...destinos: string[]) => ({ chamadas: destinos.map((destino) => ({ texto: "Botão", destino })) })
    expect(leituraTemChamadaDeCompra(c("whatsapp", "formulario", "outro"))).toBe(false)
    expect(leituraTemChamadaDeCompra(c("whatsapp", "compra"))).toBe(true)
    expect(leituraTemChamadaDeCompra(c(" Compra "))).toBe(true)
    expect(leituraTemChamadaDeCompra(c("comprar agora"))).toBe(false)
    expect(leituraTemChamadaDeCompra(c())).toBe(false)
  })
})

describe("contarPadroes", () => {
  const p = (posicao: number, labels: Record<string, [string, number]>) => ({
    posicao,
    classificacao: { labels: Object.fromEntries(Object.entries(labels).map(([k, [valor, confianca]]) => [k, { valor, confianca }])) },
  })

  it("conta por pergunta, destaca as 5 primeiras e ignora incerto e baixa confiança", () => {
    const r = contarPadroes([
      p(1, { prova: ["depoimentos", 0.9], garantia: ["sim", 0.9] }),
      p(2, { prova: ["depoimentos", 0.8], garantia: ["sim", 0.7] }),
      p(7, { prova: ["depoimentos", 0.95], garantia: ["nao", 0.9] }),
      p(8, { prova: ["numeros", 0.55], garantia: ["incerto", 0.9] }),
      { posicao: 9, classificacao: null },
    ])
    expect(r.prova).toEqual([{ valor: "depoimentos", paginas: 3, nasCinco: 2 }])
    expect(r.garantia).toEqual([
      { valor: "sim", paginas: 2, nasCinco: 2 },
      { valor: "nao", paginas: 1, nasCinco: 0 },
    ])
  })
})

describe("interpretarDescricaoPagina", () => {
  it("aceita JSON com cerca de código, completa o que falta e corta listas compridas", () => {
    const r = interpretarDescricaoPagina('```json\n{"resumo":"Escola de inglês online","estrutura":' + JSON.stringify(Array.from({ length: 20 }, (_, i) => `s${i}`)) + "}\n```")
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.descricao.resumo).toBe("Escola de inglês online")
    expect(r.descricao.estrutura).toHaveLength(12)
    expect(r.descricao.oferta).toEqual({ descricao: "", preco: "", condicoes: [], garantia: "" })
    expect(r.descricao.provasSociais).toEqual([])
  })

  it("recusa o que não é JSON", () => {
    expect(interpretarDescricaoPagina("não consegui").ok).toBe(false)
  })
})

describe("síntese", () => {
  const descricao = (promessa: string): DescricaoPagina => ({
    idioma: "pt",
    resumo: "r",
    promessaPrincipal: promessa,
    publico: "",
    oferta: { descricao: "Curso", preco: "R$ 97", condicoes: ["12x"], garantia: "7 dias" },
    provasSociais: [{ tipo: "depoimento", texto: "Aprendi rápido" }],
    objecoesTratadas: [{ objecao: "Não tenho tempo", como: "Aulas curtas" }],
    estrutura: ["promessa", "preço"],
    chamadas: [{ texto: "Matricule-se", destino: "compra" }],
    urgencia: "",
    tomDeVoz: "direto",
    incerto: [],
  })
  const paginas: PaginaParaSintese[] = [
    { posicao: 1, dominio: "a.com", tipo: "venda_direta", descricao: descricao("Fale inglês em 6 meses") },
    { posicao: 2, dominio: "b.com", tipo: "venda_direta", descricao: descricao("Inglês sem decoreba") },
    { posicao: 4, dominio: "c.com", tipo: "captura", descricao: descricao("Teste grátis") },
  ]

  it("o prompt traz as páginas numeradas, o aviso de que posição é indício e as contagens", () => {
    const prompt = montarPromptDaSintese({
      termo: "curso de inglês online",
      pais: "br",
      paginas,
      contagens: { prova: [{ valor: "depoimentos", paginas: 3, nasCinco: 2 }] },
      anunciosPagos: [{ posicao: 1, titulo: "Inglês já", descricao: "Aula grátis", url: "https://d.com", dominio: "d.com" }],
    })
    expect(prompt).toContain('"curso de inglês online"')
    expect(prompt).toContain("[1] a.com (posição 1 no Google, tipo venda_direta)")
    expect(prompt).toContain("[3] c.com")
    expect(prompt).toContain("Não prova que vende")
    expect(prompt).toContain("prova: depoimentos 3/3 (2 nas 5 primeiras)")
    expect(prompt).toContain("[A1] d.com: Inglês já | Aula grátis")
  })

  const achado = (titulo: string, paginasCitadas: number[], confianca = "alta") => ({ titulo, descricao: `descrição de ${titulo}`, paginas: paginasCitadas, confianca })

  it("descarta achado sem página ou com página que não existe, e recalcula a confiança pelas páginas citadas", () => {
    const r = interpretarSintese(
      JSON.stringify({
        padroesVencedores: [achado("Promessa de prazo", [1, 2, 3, 9]), achado("Sem página", []), achado("Página inventada", [7])],
        ofertas: [achado("Preço de entrada", [1])],
        provasSociais: [],
        objecoes: [achado("Falta de tempo", [2, 3])],
        gaps: [achado("Ninguém mostra o método", [], "alta")],
        mensagensDosAnunciosPagos: [achado("Aula grátis", [1])],
        ressalvas: ["Só 3 páginas"],
      }),
      { paginasLidas: 3, paginas: [{ indice: 1, posicao: 1, dominio: "a.com", url: "https://a.com/" }], anunciosPagos: 1, modelo: "modelo-x", agora: new Date("2026-10-04T12:00:00Z") },
    )
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.descartados).toBe(2)
    expect(r.sintese.padroesVencedores).toEqual([
      { titulo: "Promessa de prazo", descricao: "descrição de Promessa de prazo", paginas: [1, 2, 3], confianca: "media" },
    ])
    expect(r.sintese.ofertas[0]!.confianca).toBe("baixa")
    expect(r.sintese.objecoes[0]!.confianca).toBe("media")
    // gap sem página é permitido, mas "alta" cai para "media": ausência nunca é certeza
    expect(r.sintese.gaps).toEqual([{ titulo: "Ninguém mostra o método", descricao: "descrição de Ninguém mostra o método", paginas: [], confianca: "media" }])
    expect(r.sintese.mensagensDosAnunciosPagos).toHaveLength(1)
    expect(r.sintese.geradaEm).toBe("2026-10-04T12:00:00.000Z")
    expect(r.sintese.paginasLidas).toBe(3)
    expect(r.sintese.paginas).toEqual([{ indice: 1, posicao: 1, dominio: "a.com", url: "https://a.com/" }])
  })

  it("aceita citação em formatos tortos (\"A1\", \"#2\", \"[3]\"), descarta só o achado torto e não falha a síntese inteira", () => {
    const r = interpretarSintese(
      JSON.stringify({
        padroesVencedores: [{ titulo: "Bom", descricao: "d", paginas: ["#1", "[2]", 3, "nenhuma", null, 2.5], confianca: "alta" }, "texto solto", { titulo: "Sem descrição" }, 42],
        mensagensDosAnunciosPagos: [{ titulo: "Aula grátis", descricao: "d", paginas: ["A1", "A2"], confianca: "baixa" }],
        ressalvas: ["só 3 páginas", 7, null],
      }),
      { paginasLidas: 3, anunciosPagos: 2, modelo: "m" }
    )
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.sintese.padroesVencedores).toEqual([{ titulo: "Bom", descricao: "d", paginas: [1, 2, 3], confianca: "media" }])
    expect(r.sintese.mensagensDosAnunciosPagos[0]!.paginas).toEqual([1, 2])
    expect(r.sintese.ressalvas).toEqual(["só 3 páginas"])
  })

  it("acha o JSON mesmo quando o modelo escreve uma frase antes ou depois", () => {
    const r = interpretarSintese('Claro! Aqui está a síntese:\n```json\n{"ofertas":[{"titulo":"T","descricao":"D","paginas":[1],"confianca":"baixa"}]}\n```\nEspero que ajude.', { paginasLidas: 2, anunciosPagos: 0, modelo: "m" })
    expect(r.ok && r.sintese.ofertas).toHaveLength(1)
  })

  it("sem anúncios pagos, a lista de mensagens fica vazia mesmo que o modelo invente", () => {
    const r = interpretarSintese(JSON.stringify({ mensagensDosAnunciosPagos: [achado("Inventado", [1])] }), { paginasLidas: 3, anunciosPagos: 0, modelo: "m" })
    expect(r.ok && r.sintese.mensagensDosAnunciosPagos).toEqual([])
  })

  it("recusa resposta que não é JSON", () => {
    expect(interpretarSintese("sem json", { paginasLidas: 3, anunciosPagos: 0, modelo: "m" }).ok).toBe(false)
  })
})

describe("consultaParaOGoogle", () => {
  it("no Brasil, com a opção ligada, tira governo, faculdade e tribunal; o termo digitado não muda", () => {
    expect(consultaParaOGoogle("curso de hof online", "br", true)).toBe("curso de hof online -site:gov.br -site:edu.br -site:jus.br")
  })

  it("sem a opção, ou fora do Brasil, a consulta é o termo como foi digitado", () => {
    expect(consultaParaOGoogle("curso de hof online", "br", false)).toBe("curso de hof online")
    for (const pais of ["pt", "us", "mx", "es"]) expect(consultaParaOGoogle("online english course", pais, true)).toBe("online english course")
  })

  it("aplicaTiraRuido diz se a consulta de fato ganha os -site: (é o valor que a busca guarda)", () => {
    const palavras = (n: number) => Array.from({ length: n }, (_, i) => `palavra${i}`).join(" ")
    expect(aplicaTiraRuido("curso de hof", "br", true)).toBe(true)
    expect(aplicaTiraRuido("curso de hof", "br", false)).toBe(false)
    expect(aplicaTiraRuido("curso de hof", "pt", true)).toBe(false)
    // 29 palavras mais 3 operadores cabem em 32; 30 palavras já não
    expect(aplicaTiraRuido(palavras(29), "br", true)).toBe(true)
    for (const n of [30, 31, 32]) expect(aplicaTiraRuido(palavras(n), "br", true)).toBe(false)
  })

  it("termo que já usa o limite de 32 palavras do Google fica como foi digitado, sem os -site", () => {
    const longo = Array.from({ length: 30 }, (_, i) => `palavra${i}`).join(" ")
    expect(consultaParaOGoogle(longo, "br", true)).toBe(longo)
    const cabe = Array.from({ length: 29 }, (_, i) => `palavra${i}`).join(" ")
    expect(consultaParaOGoogle(cabe, "br", true)).toBe(`${cabe} -site:gov.br -site:edu.br -site:jus.br`)
  })
})

describe("paginasAVarrer", () => {
  const pagina = (id: string, tipo: TipoDePagina | null, statusLeitura: StatusLeituraPagina = "nao_lida", temTexto = false) => ({ id, tipo, statusLeitura, temTexto })
  const todas = [
    pagina("venda", "venda_direta"),
    pagina("captura", "captura"),
    pagina("conteudo", "conteudo"),
    pagina("comparador", "comparador"),
    pagina("institucional", "institucional"),
    pagina("em-branco", null),
    pagina("rede", "rede_social"),
    pagina("fora", "fora_do_assunto"),
    pagina("loja", "marketplace"),
    pagina("varrida", "venda_direta", "varrida"),
    pagina("varrendo", "venda_direta", "varrendo"),
    pagina("lida", "venda_direta", "lida"),
    pagina("na-fila", "venda_direta", "na_fila"),
    pagina("falhou", "venda_direta", "falhou"),
    // caiu na descrição, não na coleta: o texto já está no banco e abrir de novo seria pagar outra vez por ele
    pagina("falhou-com-texto", "venda_direta", "falhou", true),
  ]

  it("pega as relevantes que ainda não foram abertas ou que falharam: rede social, fora do assunto e marketplace ficam de fora, e o tipo em branco entra", () => {
    expect(paginasAVarrer(todas)).toEqual(["venda", "captura", "conteudo", "comparador", "institucional", "em-branco", "falhou"])
  })

  it("página que falhou só volta à varredura se o texto dela não foi guardado", () => {
    expect(paginasAVarrer(todas)).toContain("falhou")
    expect(paginasAVarrer(todas)).not.toContain("falhou-com-texto")
    expect(paginasAVarrer([pagina("falhou-com-texto", null, "falhou", true)])).toEqual([])
  })

  it("com ids pedidos, só entram os que valem; o resto é ignorado em silêncio", () => {
    expect(paginasAVarrer(todas, ["captura", "rede", "lida", "varrida", "nao-existe", "em-branco", "falhou-com-texto"])).toEqual(["captura", "em-branco"])
    expect(paginasAVarrer(todas, [])).toEqual([])
  })
})

describe("extrairPrecos", () => {
  it("lê o preço cheio, o preço riscado, o à vista e a parcela de uma página de venda (markdown)", () => {
    const pagina = [
      "# Fale inglês com fluência em 6 meses",
      "Mais de 12.000 alunos já aprovaram o método.",
      "## Investimento",
      "~~De R$ 997,00~~ por apenas **R$ 97,00** à vista",
      "ou em 12x de R$ 9,70 no cartão",
      "[QUERO ME INSCREVER AGORA](https://pay.hotmart.com/A123?off=x)",
    ].join("\n")
    expect(extrairPrecos(pagina)).toEqual([
      { texto: "R$ 997,00", valorCentavos: 99700, tipo: "preco" },
      { texto: "R$ 97,00 à vista", valorCentavos: 9700, tipo: "avista" },
      { texto: "12x de R$ 9,70", valorCentavos: 970, tipo: "parcela" },
    ])
  })

  it("\"de R$ 997 por R$ 97\": os dois valores saem, na ordem em que a página os escreve", () => {
    expect(extrairPrecos("De R$ 997 por R$ 97 hoje")).toEqual([
      { texto: "R$ 997", valorCentavos: 99700, tipo: "preco" },
      { texto: "R$ 97", valorCentavos: 9700, tipo: "preco" },
    ])
  })

  it("milhar com ponto, centavos com vírgula e cifrão colado no número", () => {
    const precos = extrairPrecos("Plano anual R$1.497,00 ou R$ 2.997 no plano vitalício. Mensal por R$ 49,9 e R$ 1497,50 sem ponto.")
    expect(precos.map((p) => p.valorCentavos)).toEqual([149700, 299700, 4990, 149750])
    expect(precos.every((p) => p.tipo === "preco")).toBe(true)
  })

  it("parcela: \"12x de\", \"12 x\", \"10 parcelas sem juros de\"; o valor é o de uma parcela só", () => {
    const precos = extrairPrecos("Em 12x de R$ 9,70. Ou 6 x R$ 19,40. Ou em até 10 parcelas sem juros de R$ 59,90 no cartão.")
    expect(precos).toEqual([
      { texto: "12x de R$ 9,70", valorCentavos: 970, tipo: "parcela" },
      { texto: "6 x R$ 19,40", valorCentavos: 1940, tipo: "parcela" },
      { texto: "10 parcelas sem juros de R$ 59,90", valorCentavos: 5990, tipo: "parcela" },
    ])
  })

  it("à vista antes ou depois do valor, com ou sem acento", () => {
    expect(extrairPrecos("R$ 497 à vista ou em 12x de R$ 49,70")).toEqual([
      { texto: "R$ 497 à vista", valorCentavos: 49700, tipo: "avista" },
      { texto: "12x de R$ 49,70", valorCentavos: 4970, tipo: "parcela" },
    ])
    expect(extrairPrecos("Pagamento a vista por apenas R$ 297,00")[0]).toEqual({ texto: "a vista por apenas R$ 297,00", valorCentavos: 29700, tipo: "avista" })
    // o preço seguinte, em outra frase, não herda o "à vista" do anterior
    expect(extrairPrecos("À vista: R$ 297. Mensalidade de R$ 39 depois do primeiro ano.").map((p) => p.tipo)).toEqual(["avista", "preco"])
  })

  it("negrito e itálico do markdown entre o cifrão e o número não escondem o preço", () => {
    expect(extrairPrecos("Por apenas R$ **97** hoje")).toEqual([{ texto: "R$ 97", valorCentavos: 9700, tipo: "preco" }])
    expect(extrairPrecos("Ou 12x de R$ **9,70** no cartão")).toEqual([{ texto: "12x de R$ 9,70", valorCentavos: 970, tipo: "parcela" }])
    expect(extrairPrecos("Só R$ _197_ no plano anual")).toEqual([{ texto: "R$ 197", valorCentavos: 19700, tipo: "preco" }])
    expect(extrairPrecos("R$ **97** à vista")).toEqual([{ texto: "R$ 97 à vista", valorCentavos: 9700, tipo: "avista" }])
  })

  it("número que continua depois do que o regex leria não vira um preço menor (R$1.99700 não é R$ 1)", () => {
    for (const texto of ["Código R$1.99700 do pedido", "Total R$ 1.9975", "Valor R$ 12.3456", "Preço R$ 97,500", "Item R$ 1,2345"]) {
      expect(extrairPrecos(texto), texto).toEqual([])
    }
    // o ponto final da frase e a vírgula de uma lista não são continuação
    expect(extrairPrecos("O curso custa R$ 97. Garanta já.").map((p) => p.valorCentavos)).toEqual([9700])
    expect(extrairPrecos("Planos de R$ 97, R$ 197, R$ 297").map((p) => p.valorCentavos)).toEqual([9700, 19700, 29700])
  })

  it("renda por extenso não é preço: faturamento, ganho, salário, lucro e receita na mesma frase", () => {
    for (const texto of [
      "Faturei R$ 50.000 no primeiro mês",
      "Alunos que faturam R$ 30.000 por mês",
      "Ganhe até R$ 3.000 por procedimento",
      "Médicos ganham entre R$ 5.000 e R$ 20.000 por mês",
      "Entre R$ 5.000 e R$ 20.000 por mês",
      "Salário médio de R$ 8.000 na área",
      "Lucre R$ 4.500 com a primeira venda",
      "Uma receita de R$ 15.000 mensais",
      "Renda extra de R$ 2.500",
    ]) {
      expect(extrairPrecos(texto), texto).toEqual([])
    }
    // o que vem depois de um ponto final é outra frase: o preço dela vale
    expect(extrairPrecos("Ganhe dinheiro. Investimento: R$ 97")).toEqual([{ texto: "R$ 97", valorCentavos: 9700, tipo: "preco" }])
    expect(extrairPrecos("Alunos faturam alto!\nHoje por R$ 197")).toEqual([{ texto: "R$ 197", valorCentavos: 19700, tipo: "preco" }])
    // a mesma página mostra a promessa e o preço: só o preço fica
    expect(extrairPrecos("Aluno faturou R$ 50.000 em 3 meses.\n## Investimento: R$ 97\nDe R$ 997 por R$ 97").map((p) => p.valorCentavos)).toEqual([9700, 99700])
  })

  it("os casos de preço de sempre seguem certos", () => {
    expect(extrairPrecos("R$97")).toEqual([{ texto: "R$97", valorCentavos: 9700, tipo: "preco" }])
    expect(extrairPrecos("Apenas R$ 1.497,00")).toEqual([{ texto: "R$ 1.497,00", valorCentavos: 149700, tipo: "preco" }])
    expect(extrairPrecos("por 12x R$ 9,70")).toEqual([{ texto: "12x R$ 9,70", valorCentavos: 970, tipo: "parcela" }])
    expect(extrairPrecos("A partir de R$ 97 por mês")).toEqual([{ texto: "R$ 97", valorCentavos: 9700, tipo: "preco" }])
    expect(extrairPrecos("Investimento: R$ 97")).toEqual([{ texto: "R$ 97", valorCentavos: 9700, tipo: "preco" }])
    expect(extrairPrecos("De R$ 997 por R$ 97").map((p) => p.valorCentavos)).toEqual([99700, 9700])
    expect(extrairPrecos("R$ 297 à vista")).toEqual([{ texto: "R$ 297 à vista", valorCentavos: 29700, tipo: "avista" }])
  })

  it("não é preço: 12x sem valor, telefone, CEP, data, R$ 0, outras moedas e valor com \"mil\"", () => {
    for (const texto of [
      "Em até 12x sem juros no cartão",
      "Fale com a gente: (11) 99999-8888 ou 0800 123 4567",
      "Rua das Flores, 120, CEP 01310-100, São Paulo",
      "Turma começa em 12/10/2026 às 19h30",
      "Frete grátis: R$ 0 e R$ 0,00",
      "Custa US$ 97 ou € 89,90 ou £ 79",
      "Ganhos de R$ 10 mil por mês",
    ]) {
      expect(extrairPrecos(texto), texto).toEqual([])
    }
  })

  it("o markdown às vezes escapa o cifrão", () => {
    expect(extrairPrecos("Por apenas R\\$ 97,00 hoje")).toEqual([{ texto: "R$ 97,00", valorCentavos: 9700, tipo: "preco" }])
  })

  it("repetidos viram um só e ficam no máximo 8", () => {
    expect(extrairPrecos("R$ 97. De novo R$ 97,00. E mais uma vez R$ 97.")).toHaveLength(1)
    const muitos = Array.from({ length: 12 }, (_, i) => `Opção ${i + 1}: R$ ${100 + i}`).join("\n")
    const precos = extrairPrecos(muitos)
    expect(precos).toHaveLength(8)
    expect(precos[0]!.valorCentavos).toBe(10000)
    expect(precos[7]!.valorCentavos).toBe(10700)
  })

  it("texto de página que não vende ou que só cita faturamento não tem preço", () => {
    const blog = "Como escolher um curso de inglês. Compare métodos, leia a avaliação dos alunos e converse com a escola antes de decidir. Ninguém precisa pagar caro."
    expect(extrairPrecos(blog)).toEqual([])
    expect(extrairPrecos("Nossos alunos já faturaram R$ 10 mil por mês, R$ 2 milhões no total e R$ 5 mi em prêmios. Frete: R$ 0,00. Imposto de R$ 0.")).toEqual([])
    expect(extrairPrecos("Prêmio total de R$ 5.000.000,00 no sorteio")).toEqual([])
    expect(extrairPrecos("")).toEqual([])
  })
})

describe("temSinalDeCompra", () => {
  it("botão de compra: o verbo é o rótulo de um link", () => {
    expect(temSinalDeCompra("# Curso de inglês\nFale em 6 meses.\n[QUERO ME INSCREVER AGORA](https://pay.hotmart.com/A123)")).toBe(true)
    expect(temSinalDeCompra("Aulas ao vivo.\n[**Garanta sua vaga**](https://escola.com.br/checkout)")).toBe(true)
    expect(temSinalDeCompra("[Matricule-se](https://escola.com.br/matricula)")).toBe(true)
    expect(temSinalDeCompra("[Comprar agora](https://loja.com.br/p/1)")).toBe(true)
    expect(temSinalDeCompra("[Adquirir o curso](https://x.com/a)")).toBe(true)
    expect(temSinalDeCompra("[Inscreva-se](https://x.com/a)")).toBe(true)
  })

  it("botão que veio como texto solto, numa linha curta e sem pontuação de frase", () => {
    expect(temSinalDeCompra("Método comprovado\n\nGARANTIR MINHA VAGA\n\nDúvidas? Fale com a gente.")).toBe(true)
    expect(temSinalDeCompra("Quero começar agora")).toBe(true)
  })

  it("página que não vende não tem sinal: o verbo no meio da frase, no título ou numa lista é conteúdo", () => {
    const blog = [
      "# Como comprar um carro usado",
      "Antes de comprar, confira o histórico. Se você quero dizer sim, peça o laudo cautelar.",
      "- Comprar com calma é a melhor estratégia",
      "1. Garantir a procedência do veículo",
      "Quando for assinar o contrato, leia tudo.",
      "[Leia também: 5 erros ao negociar](https://blog.com/erros)",
      "[Voltar para o início](https://blog.com)",
    ].join("\n")
    expect(temSinalDeCompra(blog)).toBe(false)
    expect(temSinalDeCompra("")).toBe(false)
  })

  it("o verbo de compra sem compra: login, newsletter, canal, inscrição encerrada, saber mais, falar e \"como comprar\"", () => {
    for (const texto of [
      "Login\nAssinar\nSair",
      "[Assinar newsletter](https://site.com/news)",
      "[Assinar newsletter]",
      "Assine nossa newsletter",
      "[Inscreva-se no canal](https://www.youtube.com/@escola)",
      "Inscrições encerradas",
      "[Inscrições encerradas](https://escola.com.br/turma)",
      "[Quero saber mais](https://escola.com.br/sobre)",
      "[Quero falar no WhatsApp](https://wa.me/5511999998888)",
      "[Como comprar](https://loja.com.br/ajuda)",
      "[Inscreva-se na newsletter](https://site.com/n)",
    ]) {
      expect(temSinalDeCompra(texto), texto).toBe(false)
    }
  })

  it("assinar e assine só valem quando o link do próprio rótulo vai para um checkout conhecido", () => {
    expect(temSinalDeCompra("[Assinar agora](https://pay.kiwify.com.br/AbC123)")).toBe(true)
    expect(temSinalDeCompra("[Assine](https://pay.hotmart.com/A123?off=x)")).toBe(true)
    expect(temSinalDeCompra("[Assinar](https://escola.com.br/planos)")).toBe(false)
    expect(temSinalDeCompra("[Assine já](https://www.stripe.com/br)")).toBe(false)
    expect(temSinalDeCompra("[Assinar](/planos)")).toBe(false)
    // um link de checkout num rótulo qualquer não faz sinal por si: a palavra do botão é que conta
    expect(temSinalDeCompra("[Veja o programa](https://pay.hotmart.com/A123)")).toBe(false)
  })

  it("os botões de compra de sempre seguem verdadeiros", () => {
    expect(temSinalDeCompra("[QUERO ME INSCREVER AGORA](https://pay.hotmart.com/A123)")).toBe(true)
    expect(temSinalDeCompra("[Garanta sua vaga](https://escola.com.br/checkout)")).toBe(true)
    expect(temSinalDeCompra("[Comprar agora](https://loja.com.br/p/1)")).toBe(true)
    expect(temSinalDeCompra("GARANTIR MINHA VAGA")).toBe(true)
  })

  it("acento e caixa não atrapalham", () => {
    expect(temSinalDeCompra("[QUERO ME MATRICULAR](https://x.com)")).toBe(true)
    expect(temSinalDeCompra("[Faça sua inscrição](https://x.com)")).toBe(true)
  })
})

describe("paginasAReler", () => {
  const velha = { idioma: "pt", resumo: "r", estrutura: ["a"] }
  const nova = { ...velha, secoes: [], leituraVersao: 2 }
  const pagina = (id: string, statusLeitura: StatusLeituraPagina, temTexto: boolean, leitura: object | null) => ({ id, statusLeitura, temTexto, leitura })
  const todas = [
    pagina("velha", "lida", true, velha),
    pagina("velha-2", "lida", true, velha),
    // a v2 sempre grava `secoes`, mesmo vazia: página já relida não volta a ser escolhida sozinha (nem a cobrar de novo)
    pagina("nova", "lida", true, nova),
    pagina("nova-com-secoes", "lida", true, { ...nova, secoes: [{ funcao: "gancho" }] }),
    // lida, mas o texto não está mais guardado: não há de onde reler
    pagina("sem-texto", "lida", false, velha),
    pagina("lida-sem-leitura", "lida", true, null),
    pagina("varrida", "varrida", true, null),
    pagina("lendo", "lendo", true, velha),
    pagina("na-fila", "na_fila", true, null),
    pagina("falhou", "falhou", true, velha),
    pagina("nao-lida", "nao_lida", false, null),
  ]

  it("sem ids, pega as lidas com texto guardado e sem a leitura nova, na ordem em que vieram", () => {
    expect(paginasAReler(todas)).toEqual(["velha", "velha-2"])
    expect(paginasAReler([])).toEqual([])
  })

  it("com ids pedidos, vale até para quem já tem a leitura nova; o que não é lida com texto é ignorado em silêncio", () => {
    expect(paginasAReler(todas, ["nova", "velha-2", "sem-texto", "varrida", "lendo", "falhou", "nao-lida", "nao-existe"])).toEqual(["velha-2", "nova"])
    // lida e com texto, mesmo sem leitura (algo estranho), a pessoa pode pedir: a releitura a escreve
    expect(paginasAReler(todas, ["lida-sem-leitura"])).toEqual(["lida-sem-leitura"])
    expect(paginasAReler(todas, [])).toEqual([])
  })
})

describe("ehHostDeCheckout", () => {
  it("reconhece o host de qualquer plataforma de pagamento da lista de checkouts, com ou sem subdomínio e com ou sem www", () => {
    for (const host of [
      "pay.hotmart.com",
      "payfast.greenn.com.br",
      "pay.hub.la",
      "pay.kiwify.app",
      "pay.kiwify.com.br",
      "checkout.ticto.app",
      "seguro.yampi.com.br",
      "checkout.yampi.io",
      "checkout.stripe.com",
      "link.mercadopago.com.br",
      "www.mercadopago.com",
      "mpago.la",
      "sun.eduzz.com",
      "pay.cakto.com.br",
      "pagar.me",
      "PAY.Hotmart.com",
    ]) {
      expect(ehHostDeCheckout(host), host).toBe(true)
    }
  })

  it("olha só o host: o site de um negócio, uma rede social e um domínio parecido não são checkout", () => {
    for (const host of ["cursohof.com.br", "lp.cursohof.com.br", "instagram.com", "pay.google.com.evil.com", "hotmart.com.br.exemplo.com", "exemplohotmart.com", "meustripe.com.br", ""]) {
      expect(ehHostDeCheckout(host), host).toBe(false)
    }
    // o host da plataforma de pagamento do Google está na lista (a Pay), e o de um site que só a cita não
    expect(ehHostDeCheckout("pay.google.com")).toBe(true)
  })
})

