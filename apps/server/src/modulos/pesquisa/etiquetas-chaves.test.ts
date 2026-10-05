import { describe, expect, it } from "vitest"
import { acharEtiqueta, chaveDe, identificadorDeRede, marcaDoDominio, palavrasDe, prefixosDoNome } from "./etiquetas-chaves"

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

describe("prefixosDoNome", () => {
  it("duas palavras ou mais valem com 6 letras", () => {
    expect(prefixosDoNome("Gran Cursos Online - Concursos Públicos")).toEqual(["grancursos", "grancursosonline", "grancursosonlineconcursos", "grancursosonlineconcursospublicos"])
  })

  it("o primeiro nome de uma pessoa não vira chave", () => {
    expect(prefixosDoNome("Marcelo Silva")).toEqual(["marcelosilva"])
    expect(prefixosDoNome("Pedro Sobral")).toEqual(["pedrosobral"])
  })

  it("uma palavra só precisa de 9 letras", () => {
    expect(prefixosDoNome("Santander Open Academy")).toEqual(["santander", "santanderopen", "santanderopenacademy"])
    expect(prefixosDoNome("English Central")).toEqual(["englishcentral"])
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

describe("acharEtiqueta", () => {
  const pedro = { id: "e1", nome: "Pedro Sobral", chaves: ["pedrosobral"] }
  const gran = { id: "e2", nome: "Gran Cursos Online - Concursos Públicos", chaves: ["grancursosonlineconcursospublicos"] }
  const viva = { id: "e3", nome: "vivadehof.com.br", chaves: ["vivadehof"] }
  const todas = [pedro, gran, viva]

  it("chave igual junta: nome, usuário e site da mesma pessoa", () => {
    expect(acharEtiqueta({ nome: "pedrosobral", chaves: ["pedrosobral"] }, todas)).toBe("e1")
    expect(acharEtiqueta({ chaves: ["vivadehof"] }, todas)).toBe("e3")
  })

  it("o site com o começo do nome junta com a página de nome comprido", () => {
    expect(acharEtiqueta({ chaves: ["grancursosonline"] }, todas)).toBe("e2")
  })

  it("o nome comprido junta com a etiqueta nascida do site", () => {
    const soSite = [{ id: "e9", nome: "englishcentral.com", chaves: ["englishcentral"] }]
    expect(acharEtiqueta({ nome: "EnglishCentral Brasil", chaves: ["englishcentralbrasil"] }, soSite)).toBe("e9")
  })

  it("o primeiro nome de uma pessoa não junta com o site que tem só esse nome", () => {
    const marcelo = [{ id: "e5", nome: "Marcelo Silva", chaves: ["marcelosilva"] }]
    expect(acharEtiqueta({ chaves: ["marcelo"] }, marcelo)).toBeNull()
    expect(acharEtiqueta({ chaves: ["pedro"] }, todas)).toBeNull()
  })

  it("sem parecido, não junta; chave curta demais é ignorada", () => {
    expect(acharEtiqueta({ chaves: ["uninove"] }, todas)).toBeNull()
    expect(acharEtiqueta({ chaves: ["ab"] }, [{ id: "x", nome: "Ab", chaves: ["ab"] }])).toBeNull()
    expect(acharEtiqueta({ chaves: [] }, todas)).toBeNull()
  })

  it("em empate vale a primeira da lista", () => {
    const duas = [
      { id: "a", nome: "Alfa", chaves: ["comum"] },
      { id: "b", nome: "Beta", chaves: ["comum"] },
    ]
    expect(acharEtiqueta({ chaves: ["comum"] }, duas)).toBe("a")
  })
})
