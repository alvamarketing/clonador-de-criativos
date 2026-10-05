import { describe, expect, it } from "vitest"
import { acharEtiqueta, chaveDe, chavesDoNome, identificadorDeRede, marcaDoDominio, palavrasDe } from "./etiquetas-chaves"

describe("chaveDe e palavrasDe", () => {
  it("tira acento, espaço e pontuação", () => {
    expect(chaveDe("Pedro Sobral")).toBe("pedrosobral")
    expect(chaveDe("pedro_sobral")).toBe("pedrosobral")
    expect(chaveDe("Concursos Públicos - Gran!")).toBe("concursospublicosgran")
    expect(chaveDe("Açaí & Cia")).toBe("acaicia")
  })

  it("palavras sem acento e sem pontuação", () => {
    expect(palavrasDe("Gran Cursos Online - Concursos Públicos")).toEqual(["gran", "cursos", "online", "concursos", "publicos"])
  })
})

describe("chavesDoNome", () => {
  it("o nome inteiro é sempre a primeira chave", () => {
    expect(chavesDoNome("Pedro Sobral")).toEqual(["pedrosobral"])
    expect(chavesDoNome("pedro_sobral")).toEqual(["pedrosobral"])
    expect(chavesDoNome("")).toEqual([])
  })

  it("o trecho antes do primeiro separador também é chave (duas palavras ou mais)", () => {
    expect(chavesDoNome("Thiago Nigro | O Primo Rico")).toEqual(["thiagonigrooprimorico", "thiagonigro"])
    expect(chavesDoNome("Pedro Sobral | Tráfego Pago")).toEqual(["pedrosobraltrafegopago", "pedrosobral"])
    expect(chavesDoNome("Gran Cursos Online - Concursos Públicos")).toEqual(["grancursosonlineconcursospublicos", "grancursosonline"])
  })

  it.each([
    ["Fulano Silva | Mentor", "fulanosilva"],
    ["Fulano Silva - Mentor", "fulanosilva"],
    ["Fulano Silva \u2013 Mentor", "fulanosilva"],
    ["Fulano Silva \u2014 Mentor", "fulanosilva"],
    ["Fulano Silva: Mentor", "fulanosilva"],
    ["Fulano Silva \u2022 Mentor", "fulanosilva"],
    ["Fulano Silva (Mentor)", "fulanosilva"],
    ["Fulano Silva / Mentor", "fulanosilva"],
  ])("separador em %j", (nome, esperada) => {
    expect(chavesDoNome(nome)[1]).toBe(esperada)
  })

  it("hífen, ponto e barra sem espaço não separam: fazem parte do nome", () => {
    expect(chavesDoNome("Jean-Luc Picard")).toEqual(["jeanlucpicard"])
    expect(chavesDoNome("Dra. Ana Paula")).toEqual(["draanapaula"])
    expect(chavesDoNome("Tv/Radio Brasil Central")).toEqual(["tvradiobrasilcentral"])
  })

  it("palavra descritiva no fim sai da chave derivada (repetível)", () => {
    expect(chavesDoNome("EnglishCentral Brasil")).toEqual(["englishcentralbrasil", "englishcentral"])
    expect(chavesDoNome("Pedro Sobral Oficial")).toEqual(["pedrosobraloficial", "pedrosobral"])
    expect(chavesDoNome("Pedro Sobral Official Brazil")).toEqual(["pedrosobralofficialbrazil", "pedrosobral"])
    expect(chavesDoNome("Santander Online BR")).toEqual(["santanderonlinebr", "santander"])
  })

  it("chave derivada de uma palavra com menos de 9 letras não vale: 'Studio | Maria' e 'Clínica | Y' ficam só com a inteira", () => {
    expect(chavesDoNome("Studio | Maria")).toEqual(["studiomaria"])
    expect(chavesDoNome("Studio | João")).toEqual(["studiojoao"])
    expect(chavesDoNome("Clínica | Recife")).toEqual(["clinicarecife"])
    expect(chavesDoNome("Escola Brasil")).toEqual(["escolabrasil"])
    expect(chavesDoNome("Loja Online")).toEqual(["lojaonline"])
  })

  it("uma palavra de 9 letras ou mais vale sozinha", () => {
    expect(chavesDoNome("Universidade | Cursos")).toEqual(["universidadecursos", "universidade"])
  })

  it("sem separador nem palavra descritiva não há chave derivada: 'João Pedro' não é começo de ninguém", () => {
    expect(chavesDoNome("João Pedro")).toEqual(["joaopedro"])
    expect(chavesDoNome("João Pedro Alves")).toEqual(["joaopedroalves"])
    expect(chavesDoNome("Clínica Sorriso Recife")).toEqual(["clinicasorrisorecife"])
    expect(chavesDoNome("Dra. Fernanda Lima")).toEqual(["drafernandalima"])
  })

  it("o nome que é só uma palavra descritiva continua com a chave dele", () => {
    expect(chavesDoNome("Brasil")).toEqual(["brasil"])
    expect(chavesDoNome("Oficial Brasil")).toEqual(["oficialbrasil"])
  })
})

describe("marcaDoDominio", () => {
  it("usa o nome antes do .com, .com.br e parecidos", () => {
    expect(marcaDoDominio("vivadehof.com.br")).toEqual({ chave: "vivadehof", nome: "vivadehof.com.br" })
    expect(marcaDoDominio("www.estetus.com.br")).toEqual({ chave: "estetus", nome: "estetus.com.br" })
    expect(marcaDoDominio("barra.unigranrio.edu.br")).toEqual({ chave: "unigranrio", nome: "unigranrio.edu.br" })
    expect(marcaDoDominio("blog.pedrosobral.com.br")).toEqual({ chave: "pedrosobral", nome: "pedrosobral.com.br" })
    expect(marcaDoDominio("esri.com")).toEqual({ chave: "esri", nome: "esri.com" })
    expect(marcaDoDominio("empresa.co.uk")).toEqual({ chave: "empresa", nome: "empresa.co.uk" })
  })

  it("em construtor de página, o nome é o subdomínio", () => {
    expect(marcaDoDominio("meunegocio.vercel.app")).toEqual({ chave: "meunegocio", nome: "meunegocio" })
    expect(marcaDoDominio("curso-x.lovable.app")).toEqual({ chave: "cursox", nome: "curso-x" })
    expect(marcaDoDominio("vercel.app")).toBeNull()
    expect(marcaDoDominio("paginas.lowify.com.br")).toBeNull()
  })

  it("plataforma, rede social e governo não são negócio", () => {
    expect(marcaDoDominio("pay.hotmart.com")).toBeNull()
    expect(marcaDoDominio("wa.me")).toBeNull()
    expect(marcaDoDominio("instagram.com")).toBeNull()
    expect(marcaDoDominio("sp156.prefeitura.sp.gov.br")).toBeNull()
    expect(marcaDoDominio("pcdf.df.gov.br")).toBeNull()
    expect(marcaDoDominio("pc.es.gov.br")).toBeNull()
    expect(marcaDoDominio("trf1.jus.br")).toBeNull()
  })

  it("nome curto demais não identifica ninguém", () => {
    expect(marcaDoDominio("ab.com.br")).toBeNull()
    expect(marcaDoDominio("x.com")).toBeNull()
  })

  it("endereço sem ponto não é domínio", () => {
    expect(marcaDoDominio("localhost")).toBeNull()
  })
})

describe("marcaDoDominio: setores, governos e plataformas", () => {
  it("dois escritórios .adv.br não dão a mesma marca", () => {
    const silva = marcaDoDominio("silvaadvogados.adv.br")
    const souza = marcaDoDominio("www.souzaadvocacia.adv.br")
    expect(silva).toEqual({ chave: "silvaadvogados", nome: "silvaadvogados.adv.br" })
    expect(souza).toEqual({ chave: "souzaadvocacia", nome: "souzaadvocacia.adv.br" })
    expect(silva!.chave).not.toBe(souza!.chave)
  })

  it.each(["med", "psi", "odo", "eng", "arq", "ind", "inf", "tur", "nom"])("o segundo nível .%s.br fica fora do nome da marca", (nivel) => {
    expect(marcaDoDominio(`clinicaalfa.${nivel}.br`)).toEqual({ chave: "clinicaalfa", nome: `clinicaalfa.${nivel}.br` })
    expect(marcaDoDominio(`clinicabeta.${nivel}.br`)!.chave).not.toBe(marcaDoDominio(`clinicaalfa.${nivel}.br`)!.chave)
  })

  it("governo de fora (gob.mx e parecidos) não vira negócio, e o sufixo sozinho também não", () => {
    expect(marcaDoDominio("portal.gob.mx")).toBeNull()
    expect(marcaDoDominio("sat.gob.mx")).toBeNull()
    expect(marcaDoDominio("gob.mx")).toBeNull()
    expect(marcaDoDominio("minsa.gob.pe")).toBeNull()
    expect(marcaDoDominio("adv.br")).toBeNull()
    expect(marcaDoDominio("med.br")).toBeNull()
    expect(marcaDoDominio("com.br")).toBeNull()
  })

  it.each([
    ["negocio.rds.land", "negocio"],
    ["minhaloja.myshopify.com", "minhaloja"],
    ["lojadaana.nuvemshop.com.br", "lojadaana"],
    ["curso-do-ze.greatpages.com.br", "cursodoze"],
    ["oferta.klickpages.com.br", "oferta"],
    ["casadobolo.lojaintegrada.com.br", "casadobolo"],
    ["produtox.hotmart.host", "produtox"],
    ["meuprojeto.web.app", "meuprojeto"],
    ["meuprojeto.firebaseapp.com", "meuprojeto"],
    ["meuapp123.herokuapp.com", "meuapp123"],
    ["servicoalfa.onrender.com", "servicoalfa"],
  ])("construtor %s: o nome é o subdomínio", (dominio, chave) => {
    expect(marcaDoDominio(dominio)?.chave).toBe(chave)
  })

  it("duas lojas na mesma plataforma são marcas diferentes, e a plataforma sozinha não é marca", () => {
    expect(marcaDoDominio("lojaum.myshopify.com")!.chave).not.toBe(marcaDoDominio("lojadois.myshopify.com")!.chave)
    for (const plataforma of ["myshopify.com", "rds.land", "web.app", "firebaseapp.com", "herokuapp.com", "onrender.com", "nuvemshop.com.br", "hotmart.host"]) {
      expect(marcaDoDominio(plataforma), plataforma).toBeNull()
    }
  })

  it("rede de segurança: palavra de sufixo ou plataforma nunca vira marca, mesmo fora das listas", () => {
    // `app` e `host` seriam o subdomínio de um construtor; `cloud`, `shop` e `online` o nome antes do sufixo
    expect(marcaDoDominio("app.herokuapp.com")).toBeNull()
    expect(marcaDoDominio("host.onrender.com")).toBeNull()
    expect(marcaDoDominio("cloud.com.br")).toBeNull()
    expect(marcaDoDominio("shop.com")).toBeNull()
    expect(marcaDoDominio("online.com.br")).toBeNull()
    expect(marcaDoDominio("tech.io")).toBeNull()
    expect(marcaDoDominio("dev.org")).toBeNull()
    // domínio de verdade que só contém a palavra continua valendo
    expect(marcaDoDominio("techcorp.com.br")?.chave).toBe("techcorp")
    expect(marcaDoDominio("webdesign.com.br")?.chave).toBe("webdesign")
  })
})

describe("marcaDoDominio: sufixo de categoria desconhecido, construtores e plataformas novas", () => {
  it("segundo nível conhecido: o nome é o rótulo antes dele, e setores diferentes não colidem", () => {
    expect(marcaDoDominio("clinicapet.vet.br")).toEqual({ chave: "clinicapet", nome: "clinicapet.vet.br" })
    expect(marcaDoDominio("hospitalvet.vet.br")).toEqual({ chave: "hospitalvet", nome: "hospitalvet.vet.br" })
    expect(marcaDoDominio("imobiliariaalfa.imb.br")!.chave).toBe("imobiliariaalfa")
    expect(marcaDoDominio("lopesimoveis.imb.br")!.chave).toBe("lopesimoveis")
    expect(marcaDoDominio("joaosilva.pro.br")!.chave).toBe("joaosilva")
    expect(marcaDoDominio("mariasouza.pro.br")!.chave).toBe("mariasouza")
    for (const nivel of ["cnt", "ong", "far", "eti", "agr", "mus", "jor", "coop", "wiki"]) {
      expect(marcaDoDominio(`primeiro.${nivel}.br`)!.chave, nivel).toBe("primeiro")
      expect(marcaDoDominio(`segundo.${nivel}.br`)!.chave, nivel).not.toBe(marcaDoDominio(`primeiro.${nivel}.br`)!.chave)
    }
  })

  it("segundo nível desconhecido de 3 letras ou menos é provável sufixo de categoria: sem marca, nunca um setor inteiro", () => {
    expect(marcaDoDominio("clinica.xyz.br")).toBeNull()
    expect(marcaDoDominio("fulano.abc.br")).toBeNull()
    expect(marcaDoDominio("fulano.zz.br")).toBeNull()
    expect(marcaDoDominio("app.exemplo.pt")?.chave).toBe("exemplo")
    // com 2 rótulos o nome é o primeiro, como sempre
    expect(marcaDoDominio("cna.br")).toEqual({ chave: "cna", nome: "cna.br" })
    expect(marcaDoDominio("uninove.br")).toEqual({ chave: "uninove", nome: "uninove.br" })
    expect(marcaDoDominio("blog.uninove.br")).toEqual({ chave: "uninove", nome: "uninove.br" })
  })

  it("governo de outros países (gouv.fr, govt.nz) fica sem marca", () => {
    expect(marcaDoDominio("impots.gouv.fr")).toBeNull()
    expect(marcaDoDominio("service-public.gouv.fr")).toBeNull()
    expect(marcaDoDominio("beehive.govt.nz")).toBeNull()
  })

  it("os escritórios .adv.br continuam sendo marcas diferentes", () => {
    expect(marcaDoDominio("silvaadvogados.adv.br")!.chave).toBe("silvaadvogados")
    expect(marcaDoDominio("souzaadvocacia.adv.br")!.chave).toBe("souzaadvocacia")
  })

  it.each([
    ["lojadaana.lojavirtualnuvem.com.br", "casadobolo.lojavirtualnuvem.com.br", "lojadaana"],
    ["lojadaana.mitiendanube.com", "casadobolo.mitiendanube.com", "lojadaana"],
    ["clinicaalfa.my.canva.site", "dentistabeta.my.canva.site", "clinicaalfa"],
    ["clinicaalfa.canva.site", "dentistabeta.canva.site", "clinicaalfa"],
    ["clinicaalfa.webnode.com.br", "dentistabeta.webnode.com.br", "clinicaalfa"],
    ["clinicaalfa.webnode.page", "dentistabeta.webnode.page", "clinicaalfa"],
    ["cursoalfa.systeme.io", "mentoriabeta.systeme.io", "cursoalfa"],
    ["clinicaalfa.godaddysites.com", "dentistabeta.godaddysites.com", "clinicaalfa"],
    ["fulano.substack.com", "ciclano.substack.com", "fulano"],
    ["fulano.typeform.com", "ciclano.typeform.com", "fulano"],
    ["fulano.blogspot.com.br", "ciclano.blogspot.com.br", "fulano"],
  ])("construtor: %s e %s são marcas diferentes", (a, b, chaveDoPrimeiro) => {
    expect(marcaDoDominio(a)!.chave).toBe(chaveDoPrimeiro)
    expect(marcaDoDominio(b)!.chave).not.toBe(marcaDoDominio(a)!.chave)
  })

  it("o construtor mais específico vence (my.canva.site) e o construtor sozinho não é marca", () => {
    expect(marcaDoDominio("clinicaalfa.my.canva.site")).toEqual({ chave: "clinicaalfa", nome: "clinicaalfa" })
    for (const construtor of ["lojavirtualnuvem.com.br", "mitiendanube.com", "my.canva.site", "webnode.com.br", "webnode.page", "systeme.io", "godaddysites.com", "substack.com", "typeform.com", "blogspot.com.br"]) {
      expect(marcaDoDominio(construtor), construtor).toBeNull()
    }
  })

  it.each(["sympla.com.br", "ingresso.sympla.com.br", "pay.cakto.com.br", "cakto.com.br", "lastlink.com", "pay.lastlink.com", "calendly.com", "beacons.ai"])("plataforma %s nunca vira etiqueta", (dominio) => {
    expect(marcaDoDominio(dominio)).toBeNull()
  })
})

describe("identificadorDeRede", () => {
  it("acha a conta no endereço de cada rede", () => {
    expect(identificadorDeRede("https://www.instagram.com/pedrosobral/")).toBe("pedrosobral")
    expect(identificadorDeRede("https://instagram.com/pedro.sobral/reels/")).toBe("pedrosobral")
    expect(identificadorDeRede("https://www.tiktok.com/@pedrosobral/video/123")).toBe("pedrosobral")
    expect(identificadorDeRede("https://www.youtube.com/@PedroSobral")).toBe("pedrosobral")
    expect(identificadorDeRede("https://www.youtube.com/c/PedroSobral")).toBe("pedrosobral")
    expect(identificadorDeRede("https://www.facebook.com/pedrosobraloficial")).toBe("pedrosobraloficial")
    expect(identificadorDeRede("https://www.linkedin.com/company/uninove")).toBe("uninove")
  })

  it("página que não é conta fica sem identificador", () => {
    expect(identificadorDeRede("https://www.instagram.com/p/ABC123/")).toBeNull()
    expect(identificadorDeRede("https://www.instagram.com/explore/tags/hof/")).toBeNull()
    expect(identificadorDeRede("https://www.youtube.com/watch?v=abc")).toBeNull()
    expect(identificadorDeRede("https://www.facebook.com/groups/123")).toBeNull()
    expect(identificadorDeRede("https://www.youtube.com/channel/UCabc123")).toBeNull()
    expect(identificadorDeRede("https://exemplo.com.br/pedrosobral")).toBeNull()
    expect(identificadorDeRede("isso nao e endereco")).toBeNull()
  })
})

describe("acharEtiqueta: só chave igual liga", () => {
  const pedro = { id: "e1", chaves: ["pedrosobral"] }
  const gran = { id: "e2", chaves: ["grancursosonlineconcursospublicos", "grancursosonline"] }
  const viva = { id: "e3", chaves: ["vivadehof"] }
  const todas = [pedro, gran, viva]

  it("chave igual junta: nome, usuário e site da mesma pessoa", () => {
    expect(acharEtiqueta({ chaves: ["pedrosobral"] }, todas)).toBe("e1")
    expect(acharEtiqueta({ chaves: ["vivadehof"] }, todas)).toBe("e3")
    expect(acharEtiqueta({ chaves: ["outra", "grancursosonline"] }, todas)).toBe("e2")
  })

  it("começar igual não junta: o começo de um nome nunca é chave", () => {
    expect(acharEtiqueta({ chaves: ["grancursos"] }, todas)).toBeNull()
    expect(acharEtiqueta({ chaves: ["pedrosobraloficial"] }, todas)).toBeNull()
    expect(acharEtiqueta({ chaves: ["joaopedro"] }, [{ id: "x", chaves: ["joaopedroalves"] }])).toBeNull()
    expect(acharEtiqueta({ chaves: ["joaopedroalves"] }, [{ id: "x", chaves: ["joaopedro"] }])).toBeNull()
  })

  it("sem parecido, não junta; chave curta demais é ignorada", () => {
    expect(acharEtiqueta({ chaves: ["uninove"] }, todas)).toBeNull()
    expect(acharEtiqueta({ chaves: ["ab"] }, [{ id: "x", chaves: ["ab"] }])).toBeNull()
    expect(acharEtiqueta({ chaves: [] }, todas)).toBeNull()
  })

  it("em empate vale a primeira da lista", () => {
    const duas = [
      { id: "a", chaves: ["comum"] },
      { id: "b", chaves: ["comum"] },
    ]
    expect(acharEtiqueta({ chaves: ["comum"] }, duas)).toBe("a")
  })

  it("as chaves derivadas do nome ligam o nome com título ao nome limpo, ao usuário e ao domínio", () => {
    const thiago = [{ id: "t", chaves: ["thiagonigro"] }]
    expect(acharEtiqueta({ chaves: chavesDoNome("Thiago Nigro | O Primo Rico") }, thiago)).toBe("t")
    expect(acharEtiqueta({ chaves: chavesDoNome("Pedro Sobral | Tráfego Pago") }, todas)).toBe("e1")
    expect(acharEtiqueta({ chaves: chavesDoNome("Pedro Sobral Oficial") }, todas)).toBe("e1")
    expect(acharEtiqueta({ chaves: chavesDoNome("Gran Cursos Online - Concursos Públicos") }, [{ id: "d", chaves: ["grancursosonline"] }])).toBe("d")
    expect(acharEtiqueta({ chaves: chavesDoNome("EnglishCentral Brasil") }, [{ id: "ec", chaves: ["englishcentral"] }])).toBe("ec")
  })

  it("pessoas e negócios parecidos NÃO se juntam", () => {
    const joaoPedro = (nome: string) => ({ chaves: chavesDoNome(nome) })
    const etiquetas: { id: string; chaves: string[] }[] = []
    for (const [i, nome] of ["João Pedro Alves", "João Pedro", "João Pedro Barbosa"].entries()) {
      expect(acharEtiqueta(joaoPedro(nome), etiquetas), nome).toBeNull()
      etiquetas.push({ id: `e${i}`, chaves: joaoPedro(nome).chaves })
    }
    expect(etiquetas).toHaveLength(3)

    const fernanda = [{ id: "f", chaves: [...chavesDoNome("Dra. Fernanda Lima"), "drafernanda"] }]
    expect(acharEtiqueta({ chaves: chavesDoNome("Dra. Fernanda Costa") }, fernanda)).toBeNull()
    expect(acharEtiqueta({ chaves: chavesDoNome("Dra Fernanda Harmonização Facial") }, fernanda)).toBeNull()
    expect(acharEtiqueta({ chaves: chavesDoNome("Dra. Fernanda Lima Odontologia") }, fernanda)).toBeNull()

    const sorriso = [{ id: "s", chaves: chavesDoNome("Clínica Sorriso Recife") }]
    expect(acharEtiqueta({ chaves: chavesDoNome("Clínica Sorriso Campinas") }, sorriso)).toBeNull()
    expect(acharEtiqueta({ chaves: [marcaDoDominio("clinicasorriso.com.br")!.chave] }, sorriso)).toBeNull()

    const studioMaria = [{ id: "m", chaves: chavesDoNome("Studio | Maria") }]
    expect(acharEtiqueta({ chaves: chavesDoNome("Studio | João") }, studioMaria)).toBeNull()
  })
})

describe("marcaDoDominio: plataformas de pagamento não são negócio", () => {
  it("nenhuma plataforma de checkout vira marca (e etiqueta), com ou sem subdomínio", () => {
    for (const host of ["greenn.com.br", "payfast.greenn.com.br", "kiwify.app", "pay.kiwify.app", "ticto.app", "checkout.ticto.app", "yampi.io", "checkout.yampi.io", "yampi.com.br", "seguro.yampi.com.br", "hub.la", "pay.hub.la", "stripe.com", "checkout.stripe.com", "pagar.me", "mercadopago.com", "mercadopago.com.br", "link.mercadopago.com.br", "mpago.la", "hotmart.com", "pay.hotmart.com", "kiwify.com.br", "pay.kiwify.com.br"]) {
      expect(marcaDoDominio(host), host).toBeNull()
    }
  })

  it("e um negócio de verdade, ao lado delas, continua sendo marca", () => {
    expect(marcaDoDominio("cursohof.com.br")).toEqual({ chave: "cursohof", nome: "cursohof.com.br" })
  })
})

