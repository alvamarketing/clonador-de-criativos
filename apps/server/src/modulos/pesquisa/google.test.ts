import { describe, expect, it } from "vitest"
import {
  chaveDaUrl,
  contarPadroes,
  dominioDe,
  ehRedeSocial,
  escolhaInicial,
  estimarBuscaGoogle,
  estimarLeituraDePaginas,
  extrairLinks,
  enderecoDoAnuncio,
  limparTermo,
  limparTextoDeAnuncio,
  normalizarBusca,
  separarTitulo,
  recortarTexto,
} from "./google"
import { interpretarDescricaoPagina } from "./pagina-leitura"
import { interpretarSintese, montarPromptDaSintese, type PaginaParaSintese } from "./sintese"
import type { DescricaoPagina } from "./google-tipos"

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
    expect(e.coletaUsd).toBeCloseTo(0.03, 6)
    expect(e.sinteseUsd).toBe(0.045)
    expect(e.totalUsd).toBeCloseTo(e.coletaUsd + e.leituraUsd + e.sinteseUsd, 4)
    expect(estimarLeituraDePaginas(0).totalUsd).toBe(0)
    expect(estimarLeituraDePaginas(5, false).sinteseUsd).toBe(0)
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
