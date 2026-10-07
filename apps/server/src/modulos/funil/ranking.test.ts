import { describe, expect, it } from "vitest"
import type { DadosAnuncio } from "../pesquisa/schema"
import { anunciosQueContam, classificarDestino, dominioDaEntrada, dominiosDosConcorrentes, metricasDosCriativos, rankearAnunciantes, type AnuncioParaRanking } from "./ranking"
import type { EntradaDoFunil } from "./schema"

type EntradaParaTeste = EntradaDoFunil

const AGORA = new Date("2026-10-06T12:00:00Z")
const DIA = 86_400_000
/** O início de um anúncio que está no ar há `dias` dias. */
const hA = (dias: number) => new Date(AGORA.getTime() - dias * DIA).toISOString()

let sequencia = 0
interface Extra {
  pageName?: string | null
  pageUrl?: string | null
  ativo?: boolean
  inicio?: string | null
  fim?: string | null
  grupoId?: string | null
  duplicados?: number
  formato?: AnuncioParaRanking["formato"]
  externoId?: string
}
/** Um anúncio de um anunciante (`pageId`), no ar há `dias` dias, levando a `destino`. */
function anuncio(pageId: string, dias: number | null, destino: string | null, extra: Extra = {}): AnuncioParaRanking {
  const externoId = extra.externoId ?? `7${String(++sequencia).padStart(12, "0")}`
  const dados: DadosAnuncio = {
    pageId,
    pageName: extra.pageName === undefined ? `Anunciante ${pageId}` : extra.pageName,
    pageUrl: extra.pageUrl ?? null,
    inicio: extra.inicio !== undefined ? extra.inicio : dias === null ? null : hA(dias),
    fim: extra.fim ?? null,
    ativo: extra.ativo ?? true,
    plataformas: ["facebook"],
    destino,
    dominio: null,
    dominioExibido: null,
    titulo: "Curso",
    texto: "Inscrições abertas.",
    cta: "Saiba mais",
    formatoMeta: null,
    duplicados: extra.duplicados ?? 1,
    grupoId: extra.grupoId === undefined ? `g${externoId}` : extra.grupoId,
  }
  return { formato: extra.formato ?? "imagem", externoId, dados }
}
/** `n` criativos distintos do anunciante, todos com a mesma idade e o mesmo destino. */
const criativos = (pageId: string, n: number, dias: number, destino: string | null, extra: Extra = {}) => Array.from({ length: n }, () => anuncio(pageId, dias, destino, extra))

const rankear = (anuncios: AnuncioParaRanking[]) => rankearAnunciantes(anuncios, AGORA)
const nomes = (anuncios: AnuncioParaRanking[]) => rankear(anuncios).candidatos.map((c) => c.anuncianteId)

describe("criativo distinto", () => {
  it("cópias do mesmo criativo (mesmo grupoId) contam uma vez, e o número de cópias aparece à parte", () => {
    const anuncios = [
      anuncio("1", 40, "https://loja.com.br/a", { grupoId: "G1", duplicados: 4 }),
      anuncio("1", 40, "https://loja.com.br/a", { grupoId: "G1", duplicados: 4 }),
      anuncio("1", 10, "https://loja.com.br/a", { grupoId: "G2", duplicados: 2 }),
    ]
    const [c] = rankear(anuncios).candidatos
    expect(c!.metricas.criativosAtivos).toBe(2)
    // só as cópias EXTRAS para outros públicos: (4 - 1) + (2 - 1)
    expect(c!.metricas.copias).toBe(3 + 1)
    expect(c!.metricas.criativoDias).toBe(40 + 10)
  })

  it("sem grupoId vale o externoId: cada anúncio é um criativo", () => {
    const [c] = rankear([anuncio("1", 20, "https://loja.com.br/", { grupoId: null }), anuncio("1", 20, "https://loja.com.br/", { grupoId: null })]).candidatos
    expect(c!.metricas.criativosAtivos).toBe(2)
  })

  it("o criativo vale pela cópia mais antiga, e o mesmo grupoId em anunciantes diferentes não se mistura", () => {
    const anuncios = [
      anuncio("1", 5, "https://loja.com.br/", { grupoId: "G" }),
      anuncio("1", 70, "https://loja.com.br/", { grupoId: "G" }),
      anuncio("2", 8, "https://outra.com.br/", { grupoId: "G" }),
    ]
    const { candidatos } = rankear(anuncios)
    const um = candidatos.find((c) => c.anuncianteId === "1")!
    expect(um.metricas).toMatchObject({ criativosAtivos: 1, criativoDias: 70, maisAntigoDias: 70 })
    expect(candidatos.find((c) => c.anuncianteId === "2")!.metricas.criativosAtivos).toBe(1)
  })

  it("quantas cópias o criativo tem: as EXTRAS, ou seja, o maior entre o `duplicados` da Meta e as linhas que chegaram, menos o próprio criativo", () => {
    const tres = [anuncio("1", 5, "https://loja.com.br/", { grupoId: "G" }), anuncio("1", 5, "https://loja.com.br/", { grupoId: "G" }), anuncio("1", 5, "https://loja.com.br/", { grupoId: "G" })]
    expect(rankear(tres).candidatos[0]!.metricas.copias).toBe(2)
    expect(rankear([anuncio("1", 5, "https://loja.com.br/", { duplicados: 5 })]).candidatos[0]!.metricas.copias).toBe(4)
  })

  it("criativo sem cópia não soma nada: cópias nunca é menor que zero nem passa a ser a conta dos criativos", () => {
    const [c] = rankear(criativos("1", 8, 30, "https://loja.com.br/")).candidatos
    expect(c!.metricas.criativosAtivos).toBe(8)
    expect(c!.metricas.copias).toBe(0)
    // `duplicados` zero ou estranho da Meta também não derruba a soma abaixo de zero
    expect(rankear([anuncio("1", 5, "https://loja.com.br/", { duplicados: 0 })]).candidatos[0]!.metricas.copias).toBe(0)
  })
})

describe("dias no ar e criativo-dias", () => {
  it("12 criativos há 30 dias somam 360; 12 há 180 dias somam 2.160, e o segundo vem muito antes", () => {
    const novos = criativos("1", 12, 30, "https://novos.com.br/")
    const antigos = criativos("2", 12, 180, "https://antigos.com.br/")
    const { candidatos } = rankear([...novos, ...antigos])
    expect(candidatos.map((c) => [c.anuncianteId, c.metricas.criativoDias])).toEqual([["2", 2160], ["1", 360]])
    expect(candidatos.map((c) => c.posicao)).toEqual([1, 2])
  })

  it("o teto de 365 dias vale por criativo: um anúncio esquecido não domina a conta, mas o mais antigo mostra a idade verdadeira", () => {
    const [c] = rankear([anuncio("1", 900, "https://loja.com.br/"), anuncio("1", 400, "https://loja.com.br/"), anuncio("1", 365, "https://loja.com.br/")]).candidatos
    expect(c!.metricas.criativoDias).toBe(365 * 3)
    expect(c!.metricas.maisAntigoDias).toBe(900)
    // um anunciante com 4 criativos de 100 dias passa o dos 3 criativos esquecidos
    expect(nomes([anuncio("1", 900, "https://alfa.com.br/"), anuncio("1", 900, "https://alfa.com.br/"), anuncio("1", 900, "https://alfa.com.br/"), ...criativos("2", 4, 300, "https://beta.com.br/")])).toEqual(["2", "1"])
  })

  it("só conta anúncio ativo e com data de início", () => {
    const anuncios = [
      anuncio("1", 100, "https://loja.com.br/"),
      anuncio("1", 500, "https://loja.com.br/", { ativo: false, fim: hA(10) }),
      anuncio("1", null, "https://loja.com.br/", { inicio: null }),
      anuncio("1", 50, "https://loja.com.br/", { inicio: "isto não é uma data" }),
      anuncio("2", 200, "https://so-inativo.com.br/", { ativo: false }),
    ]
    const { candidatos } = rankear(anuncios)
    // o anunciante 2 só tem anúncio parado: nem é candidato, nem é descartado
    expect(candidatos.map((c) => c.anuncianteId)).toEqual(["1"])
    expect(candidatos[0]!.metricas).toMatchObject({ criativosAtivos: 1, criativoDias: 100, maisAntigoDias: 100 })
    expect(rankear(anuncios).descartados).toBe(0)
    expect(anunciosQueContam(anuncios, AGORA)).toBe(1)
  })

  it("um anúncio que começa hoje tem zero dias e entra na primeira faixa", () => {
    expect(rankear([anuncio("1", 0, "https://loja.com.br/")]).candidatos[0]!.metricas).toMatchObject({ criativoDias: 0, distribuicao: { ate30: 1 } })
  })
})

describe("distribuição por idade", () => {
  it("separa em até 30, 31 a 90, 91 a 180, 181 a 365 e acima de 365, com os limites exatos", () => {
    const idades = [0, 30, 31, 90, 91, 180, 181, 365, 366, 1000]
    const [c] = rankear(idades.flatMap((d) => criativos("1", 1, d, "https://loja.com.br/"))).candidatos
    expect(c!.metricas.distribuicao).toEqual({ ate30: 2, de31a90: 2, de91a180: 2, de181a365: 2, acima365: 2 })
    expect(c!.metricas.criativosAtivos).toBe(10)
  })

  it("os sustentados são os de 90 dias ou mais, e os formatos contam criativos, não linhas", () => {
    const anuncios = [
      anuncio("1", 89, "https://loja.com.br/", { formato: "video" }),
      anuncio("1", 90, "https://loja.com.br/", { formato: "video" }),
      anuncio("1", 200, "https://loja.com.br/", { formato: "imagem" }),
      anuncio("1", 5, "https://loja.com.br/", { formato: "carrossel", grupoId: "C" }),
      anuncio("1", 5, "https://loja.com.br/", { formato: "carrossel", grupoId: "C" }),
    ]
    const { metricas } = rankear(anuncios).candidatos[0]!
    expect(metricas.sustentados90).toBe(2)
    expect(metricas.formatos).toEqual({ video: 2, imagem: 1, carrossel: 1 })
    expect(metricas.criativosAtivos).toBe(4)
  })

  it("as métricas de uma lista vazia ficam zeradas, sem mais antigo", () => {
    expect(metricasDosCriativos([])).toEqual({ criativosAtivos: 0, criativoDias: 0, sustentados90: 0, maisAntigoDias: null, copias: 0, distribuicao: { ate30: 0, de31a90: 0, de91a180: 0, de181a365: 0, acima365: 0 }, formatos: { video: 0, imagem: 0, carrossel: 0 } })
  })
})

describe("desempate e estabilidade", () => {
  it("com o mesmo criativo-dias, vence quem tem mais criativos sustentados", () => {
    // 1: um criativo de 200 dias (200). 2: dois de 100 dias (200), os dois sustentados. 3: quatro de 50 dias (200), nenhum sustentado.
    const anuncios = [...criativos("1", 1, 200, "https://alfa.com.br/"), ...criativos("2", 2, 100, "https://beta.com.br/"), ...criativos("3", 4, 50, "https://gama.com.br/")]
    expect(rankear(anuncios).candidatos.map((c) => [c.anuncianteId, c.metricas.criativoDias, c.metricas.sustentados90])).toEqual([["2", 200, 2], ["1", 200, 1], ["3", 200, 0]])
  })

  it("com os sustentados iguais, vence quem tem mais criativos ativos; depois, o nome, e a ordem de chegada não muda nada", () => {
    // 1 e 2: 2 criativos de 40 dias (80), nenhum sustentado. 3: 4 criativos de 20 dias (80), nenhum sustentado.
    const a = [...criativos("1", 2, 40, "https://alfa.com.br/", { pageName: "Zeta" }), ...criativos("2", 2, 40, "https://beta.com.br/", { pageName: "Alfa" }), ...criativos("3", 4, 20, "https://gama.com.br/", { pageName: "Meio" })]
    expect(nomes(a)).toEqual(["3", "2", "1"])
    expect(nomes([...a].reverse())).toEqual(["3", "2", "1"])
    expect(rankear([...a].reverse())).toEqual(rankear(a))
  })
})

describe("a entrada do funil", () => {
  it("é o destino usado por mais criativos ativos, e os parâmetros de rastreio não separam o mesmo destino", () => {
    const anuncios = [
      anuncio("1", 10, "https://www.loja.com.br/oferta?utm_source=fb&utm_campaign=x&fbclid=abc"),
      anuncio("1", 20, "https://loja.com.br/oferta/?utm_source=ig&gclid=zzz#topo"),
      anuncio("1", 30, "https://loja.com.br/oferta?utm_medium=cpc"),
      anuncio("1", 400, "https://loja.com.br/outra"),
    ]
    const [c] = rankear(anuncios).candidatos
    expect(c!.entrada).toEqual({ tipo: "pagina", url: "https://loja.com.br/oferta", dominio: "loja.com.br" })
    expect(c!.entrada.tipo === "pagina" && c!.entrada.url).not.toMatch(/utm_|fbclid|gclid|#/)
  })

  it("os parâmetros que não são de rastreio ficam, porque podem decidir a página", () => {
    const [c] = rankear([anuncio("1", 10, "https://loja.com.br/p?id=42&utm_source=fb&ref=ad")]).candidatos
    expect(c!.entrada).toEqual({ tipo: "pagina", url: "https://loja.com.br/p?id=42", dominio: "loja.com.br" })
  })

  it("no empate de criativos, vale o destino com mais criativo-dias", () => {
    const [c] = rankear([anuncio("1", 10, "https://loja.com.br/nova"), anuncio("1", 200, "https://loja.com.br/velha")]).candidatos
    expect(c!.entrada).toMatchObject({ url: "https://loja.com.br/velha" })
  })

  it("WhatsApp vira 'WhatsApp direto', sem página para ler", () => {
    for (const destino of ["https://wa.me/5511999998888?text=Ol%C3%A1&utm_source=fb", "https://api.whatsapp.com/send?phone=5511999998888&text=oi", "https://web.whatsapp.com/send?phone=5511999998888", "https://chat.whatsapp.com/ABCdef123"]) {
      const [c] = rankear([anuncio("1", 10, destino)]).candidatos
      expect(c!.entrada.tipo, destino).toBe("whatsapp")
    }
    expect(rankear([anuncio("1", 10, "https://wa.me/5511999998888?utm_source=fb&text=oi")]).candidatos[0]!.entrada).toEqual({ tipo: "whatsapp", url: "https://wa.me/5511999998888?text=oi" })
  })

  it("checkout (host de plataforma de pagamento) é só registrado, com o nome da plataforma", () => {
    const [c] = rankear([anuncio("1", 10, "https://pay.hotmart.com/ABC123?off=1&utm_source=fb"), anuncio("1", 10, "https://pay.hotmart.com/ABC123?off=1")]).candidatos
    expect(c!.entrada).toEqual({ tipo: "checkout", url: "https://pay.hotmart.com/ABC123?off=1", plataforma: "Hotmart" })
    expect(rankear([anuncio("1", 10, "https://payfast.greenn.com.br/12345")]).candidatos[0]!.entrada).toMatchObject({ tipo: "checkout", plataforma: "Greenn" })
  })

  it("a página, o WhatsApp e o checkout disputam pelo número de criativos", () => {
    const anuncios = [anuncio("1", 10, "https://loja.com.br/"), anuncio("1", 10, "https://wa.me/5511999998888"), anuncio("1", 10, "https://wa.me/5511999998888")]
    expect(rankear(anuncios).candidatos[0]!.entrada.tipo).toBe("whatsapp")
  })

  it("rede social, loja de aplicativo, sem destino, plataforma e endereço de IP não são entrada, e o anunciante é descartado", () => {
    const anuncios = [
      anuncio("1", 100, "https://www.instagram.com/clinica"),
      anuncio("2", 100, "https://www.facebook.com/clinica"),
      anuncio("3", 100, "https://play.google.com/store/apps/details?id=x"),
      anuncio("4", 100, null),
      anuncio("5", 100, "https://linktr.ee/clinica"),
      anuncio("6", 100, "http://203.0.113.9/oferta"),
      anuncio("7", 100, "https://m.me/clinica"),
      anuncio("8", 100, "https://loja.com.br/"),
    ]
    const r = rankear(anuncios)
    expect(r.candidatos.map((c) => c.anuncianteId)).toEqual(["8"])
    expect(r.descartados).toBe(7)
  })

  it("o anunciante que também aponta para o próprio site fica com o site, e a rede social não disputa a entrada", () => {
    const anuncios = [anuncio("1", 10, "https://www.instagram.com/x"), anuncio("1", 10, "https://www.instagram.com/x"), anuncio("1", 10, "https://www.instagram.com/x"), anuncio("1", 10, "https://loja.com.br/")]
    const r = rankear(anuncios)
    expect(r.descartados).toBe(0)
    expect(r.candidatos[0]!.entrada).toMatchObject({ tipo: "pagina", dominio: "loja.com.br" })
    // o criativo que leva à rede social continua contando nas métricas do anunciante
    expect(r.candidatos[0]!.metricas.criativosAtivos).toBe(4)
  })

  it("o destino que a Meta mandou pelo redirecionador já vem limpo, e endereço que não é http não conta", () => {
    expect(classificarDestino("ftp://loja.com.br/")).toBeNull()
    expect(classificarDestino("isto não é um endereço")).toBeNull()
    expect(classificarDestino("https://l.facebook.com/l.php?u=https%3A%2F%2Floja.com.br%2Foferta%3Futm_source%3Dfb")?.entrada).toEqual({ tipo: "pagina", url: "https://loja.com.br/oferta", dominio: "loja.com.br" })
  })

  it("o nome de cada entrada na lista de concorrentes: o domínio da página, ou o endereço curto do WhatsApp e do checkout", () => {
    expect(dominioDaEntrada({ tipo: "pagina", url: "https://lp.loja.com.br/x", dominio: "lp.loja.com.br" })).toBe("lp.loja.com.br")
    expect(dominioDaEntrada({ tipo: "whatsapp", url: "https://wa.me/5511999998888?text=oi" })).toBe("wa.me/5511999998888")
    expect(dominioDaEntrada({ tipo: "whatsapp", url: "https://api.whatsapp.com/send?phone=5511999998888&text=oi" })).toBe("api.whatsapp.com/send?phone=5511999998888")
    expect(dominioDaEntrada({ tipo: "checkout", url: "https://pay.hotmart.com/ABC123/?off=1", plataforma: "Hotmart" })).toBe("pay.hotmart.com/abc123")
  })
})

describe("junção por domínio registrável", () => {
  const dois = () => [
    ...criativos("100", 3, 120, "https://lp.cursohof.com.br/oferta?utm_source=fb", { pageName: "Curso HOF" }),
    ...criativos("200", 5, 60, "https://cursohof.com.br/inscricao", { pageName: "Curso HOF Oficial", pageUrl: "https://www.facebook.com/cursohof" }),
  ]

  it("anunciantes que levam ao mesmo negócio viram um candidato só: o de mais criativos dá o nome, os outros pageId ficam à parte", () => {
    const r = rankear(dois())
    expect(r.candidatos).toHaveLength(1)
    const [c] = r.candidatos
    expect(c).toMatchObject({ anuncianteId: "200", nome: "Curso HOF Oficial", pageUrl: "https://www.facebook.com/cursohof", outrosAnunciantes: ["100"] })
    // as métricas somam os criativos dos dois
    expect(c!.metricas).toMatchObject({ criativosAtivos: 8, criativoDias: 3 * 120 + 5 * 60, sustentados90: 3, maisAntigoDias: 120 })
    // a entrada é o destino que mais criativos do negócio usam
    expect(c!.entrada).toEqual({ tipo: "pagina", url: "https://cursohof.com.br/inscricao", dominio: "cursohof.com.br" })
  })

  it("não junta negócios diferentes, nem páginas de construtores diferentes, nem dois WhatsApp de números diferentes", () => {
    const anuncios = [
      anuncio("1", 10, "https://loja.com.br/"),
      anuncio("2", 10, "https://outra.com.br/"),
      anuncio("3", 10, "https://joao.lowify.com.br/"),
      anuncio("4", 10, "https://maria.lowify.com.br/"),
      anuncio("5", 10, "https://wa.me/5511111111111"),
      anuncio("6", 10, "https://wa.me/5522222222222"),
      anuncio("7", 10, "https://pay.hotmart.com/AAA"),
      anuncio("8", 10, "https://pay.hotmart.com/BBB"),
    ]
    expect(rankear(anuncios).candidatos).toHaveLength(8)
  })

  it("quem leva ao mesmo número de WhatsApp ou à mesma oferta de checkout NÃO é juntado: cada anunciante fica como candidato próprio", () => {
    const anuncios = [anuncio("1", 10, "https://wa.me/5511999998888?text=a"), anuncio("2", 10, "https://wa.me/5511999998888?text=b"), anuncio("3", 10, "https://pay.hotmart.com/AAA?off=1"), anuncio("4", 10, "https://pay.hotmart.com/AAA?off=2")]
    const { candidatos } = rankear(anuncios)
    expect(candidatos.map((c) => c.anuncianteId).sort()).toEqual(["1", "2", "3", "4"])
    expect(candidatos.every((c) => c.outrosAnunciantes.length === 0)).toBe(true)
  })

  it("com o mesmo número de criativos, o anunciante com mais criativo-dias dá o nome", () => {
    const anuncios = [...criativos("1", 2, 20, "https://loja.com.br/", { pageName: "Novo" }), ...criativos("2", 2, 200, "https://www.loja.com.br/x", { pageName: "Antigo" })]
    expect(rankear(anuncios).candidatos[0]).toMatchObject({ anuncianteId: "2", nome: "Antigo", outrosAnunciantes: ["1"] })
  })

  it("o anunciante sem nome fica com o pageId, e a junção não depende da ordem dos anúncios", () => {
    const sem = [anuncio("999", 30, "https://loja.com.br/", { pageName: null })]
    expect(rankear(sem).candidatos[0]!.nome).toBe("999")
    const todos = dois()
    expect(rankear([...todos].reverse())).toEqual(rankear(todos))
  })
})

describe("o que sobra quando nada serve", () => {
  it("sem anúncios, não há candidato nem descartado", () => {
    expect(rankear([])).toEqual({ candidatos: [], descartados: 0 })
  })

  it("todos descartados: nenhum candidato, e a contagem diz quantos", () => {
    const r = rankear([anuncio("1", 10, "https://www.instagram.com/a"), anuncio("2", 10, null)])
    expect(r).toEqual({ candidatos: [], descartados: 2 })
    expect(anunciosQueContam([anuncio("1", 10, "https://www.instagram.com/a")], AGORA)).toBe(1)
  })
})

describe("link encurtado e checkout em domínio próprio nunca são página (a função compartilhada vale no ranking)", () => {
  const entrada = (destino: string, extra: Extra = {}) => rankear([anuncio("1", 100, destino, extra)])

  it.each([
    ["https://abre.ai/clinicazap"],
    ["https://hotm.art/xyz123"],
    ["https://tinyurl.com/yc8abc"],
    ["https://cutt.ly/Abc123"],
    ["https://bit.ly/3abcDEF"],
    ["https://wa.link/abc123"],
    ["https://linktr.ee/clinica"],
    ["https://lnk.bio/clinica"],
    ["https://encurtador.com.br/abcde"],
  ])("%s é descartado: não dá para saber para onde leva, e o funil nunca segue redirecionamento", (destino) => {
    const r = entrada(destino)
    expect(r.candidatos).toEqual([])
    expect(r.descartados).toBe(1)
  })

  it.each([
    ["https://pay.cursoproprio.com.br/checkout/abc", null],
    ["https://checkout.lojaalfa.com.br/p/abc", null],
    ["https://pagar.marca.com.br/oferta", null],
    ["https://comprar.marca.com.br/", null],
    ["https://secure.marca.com.br/x", null],
    ["https://marca.com.br/checkout/abc", null],
    ["https://marca.com.br/pagamento?id=1", null],
    ["https://marca.com.br/carrinho", null],
    ["https://loja.com.br/oferta?pref_id=123-abc", null],
    ["https://loja.com.br/oferta?preference_id=123-abc", null],
    ["https://loja.com.br/oferta?checkout_id=abc", null],
    ["https://www.mercadopago.com.br/checkout/v1/redirect?pref_id=111-aaa", "Mercado Pago"],
    ["https://pay.hotmart.com/ABC123", "Hotmart"],
  ])("%s vira checkout, só registrado, e nunca página", (destino, plataforma) => {
    const [c] = entrada(destino).candidatos
    expect(c!.entrada).toMatchObject({ tipo: "checkout", plataforma })
  })

  it.each([["https://curso.com.br/"], ["https://lp.marca.com.br/oferta"], ["https://marca.com.br/aula-gratis"], ["https://marca.com.br/pagina-de-vendas"], ["https://www.marca.com.br/inscricao?utm_source=fb"]])("%s continua sendo página", (destino) => {
    const [c] = entrada(destino).candidatos
    expect(c!.entrada.tipo).toBe("pagina")
  })

  it("M5: a página `pay.<marca>` com a maioria dos criativos NÃO vira a entrada de página: o funil registra o checkout e não abre nada", () => {
    const anuncios = [...criativos("1", 5, 100, "https://pay.marca.com.br/checkout/abc"), ...criativos("1", 2, 100, "https://marca.com.br/oferta")]
    const [c] = rankear(anuncios).candidatos
    expect(c!.entrada).toEqual({ tipo: "checkout", url: "https://pay.marca.com.br/checkout/abc", plataforma: null })
    // se a página de verdade tem mais criativos, ela é a entrada, e o checkout não disputa como página
    const maisPagina = [...criativos("1", 1, 100, "https://pay.marca.com.br/checkout/abc"), ...criativos("1", 3, 100, "https://marca.com.br/oferta")]
    expect(rankear(maisPagina).candidatos[0]!.entrada).toEqual({ tipo: "pagina", url: "https://marca.com.br/oferta", dominio: "marca.com.br" })
  })

  it("a classificação de um destino único: encurtador e checkout não têm junção nem chave de página", () => {
    expect(classificarDestino("https://abre.ai/clinicazap")).toBeNull()
    expect(classificarDestino("https://pay.cursoproprio.com.br/checkout/abc")?.entrada.tipo).toBe("checkout")
    expect(classificarDestino("https://lp.marca.com.br/oferta")?.entrada.tipo).toBe("pagina")
  })
})

describe("junção só por marca própria: plataforma compartilhada nunca soma anunciantes diferentes", () => {
  it("formulários do mesmo typeform viram candidatos separados, e o negócio real de 750 passa à frente dos três de 300", () => {
    const anuncios = [
      ...criativos("1", 3, 100, "https://form.typeform.com/to/AAA", { pageName: "Clínica A" }),
      ...criativos("2", 3, 100, "https://form.typeform.com/to/BBB", { pageName: "Clínica B" }),
      ...criativos("3", 3, 100, "https://form.typeform.com/to/CCC", { pageName: "Clínica C" }),
      ...criativos("4", 5, 150, "https://negocioreal.com.br/oferta", { pageName: "Negócio Real" }),
    ]
    const { candidatos } = rankear(anuncios)
    // antes, os três formulários viravam um candidato de 900 criativo-dias, à frente de um negócio real de 750
    expect(candidatos.map((c) => [c.anuncianteId, c.metricas.criativoDias, c.outrosAnunciantes])).toEqual([["4", 750, []], ["1", 300, []], ["2", 300, []], ["3", 300, []]])
    expect(candidatos[1]!.entrada).toEqual({ tipo: "pagina", url: "https://form.typeform.com/to/AAA", dominio: "form.typeform.com" })
  })

  it.each([["https://forms.gle/AAA", "https://forms.gle/BBB"], ["https://form.typeform.com/to/AAA", "https://form.typeform.com/to/BBB"], ["https://tally.so/r/AAA", "https://tally.so/r/BBB"], ["https://form.jotform.com/AAA", "https://form.jotform.com/BBB"]])("%s e %s ficam separados", (a, b) => {
    const { candidatos } = rankear([...criativos("1", 2, 50, a), ...criativos("2", 2, 50, b)])
    expect(candidatos.map((c) => c.anuncianteId).sort()).toEqual(["1", "2"])
    expect(candidatos.every((c) => c.outrosAnunciantes.length === 0)).toBe(true)
  })

  it("encurtadores e link na bio são descartados antes da junção, então não somam nada a ninguém", () => {
    const anuncios = ["https://lnk.bio/a", "https://abre.ai/b", "https://tinyurl.com/c", "https://cutt.ly/d"].flatMap((d, i) => criativos(String(i + 1), 3, 100, d))
    expect(rankear(anuncios)).toEqual({ candidatos: [], descartados: 4 })
  })

  it("lojas diferentes no mesmo gateway (Mercado Pago, com a oferta na query) ficam separadas, cada uma com a própria entrada", () => {
    const anuncios = [
      ...criativos("1", 3, 100, "https://www.mercadopago.com.br/checkout/v1/redirect?pref_id=111-aaa"),
      ...criativos("2", 3, 100, "https://www.mercadopago.com.br/checkout/v1/redirect?pref_id=222-bbb"),
    ]
    const { candidatos } = rankear(anuncios)
    expect(candidatos).toHaveLength(2)
    expect(candidatos.map((c) => c.entrada.tipo)).toEqual(["checkout", "checkout"])
    expect(candidatos.every((c) => c.outrosAnunciantes.length === 0)).toBe(true)
  })

  it("dois pageId com o MESMO domínio de marca própria continuam juntando (também por subdomínio de construtor de página)", () => {
    const marca = rankear([...criativos("1", 3, 100, "https://lp.cursohof.com.br/a"), ...criativos("2", 2, 100, "https://cursohof.com.br/b")])
    expect(marca.candidatos).toHaveLength(1)
    expect(marca.candidatos[0]).toMatchObject({ anuncianteId: "1", outrosAnunciantes: ["2"] })
    const construtor = rankear([...criativos("1", 3, 100, "https://joao.lowify.com.br/a"), ...criativos("2", 2, 100, "https://joao.lowify.com.br/b")])
    expect(construtor.candidatos).toHaveLength(1)
    expect(construtor.candidatos[0]).toMatchObject({ outrosAnunciantes: ["2"] })
  })

  it("o identificador de cada concorrente na lista: o domínio da marca, ou o endereço curto da plataforma, com o anunciante quando o endereço se repete", () => {
    const pagina = (url: string): EntradaParaTeste => ({ tipo: "pagina", url, dominio: new URL(url).hostname })
    expect(dominiosDosConcorrentes([{ anuncianteId: "1", entrada: pagina("https://lp.cursohof.com.br/x") }])).toEqual(["lp.cursohof.com.br"])
    expect(dominiosDosConcorrentes([{ anuncianteId: "1", entrada: pagina("https://form.typeform.com/to/AAA") }, { anuncianteId: "2", entrada: pagina("https://form.typeform.com/to/BBB") }])).toEqual(["form.typeform.com/to/aaa", "form.typeform.com/to/bbb"])
    // o mesmo endereço em dois anunciantes (o WhatsApp do mesmo número): ninguém fica com o identificador puro, e o resultado é estável
    const zap = (id: string) => ({ anuncianteId: id, entrada: { tipo: "whatsapp", url: "https://wa.me/5511999998888?text=oi" } as EntradaParaTeste })
    expect(dominiosDosConcorrentes([zap("1001"), zap("1002")])).toEqual(["wa.me/5511999998888#1001", "wa.me/5511999998888#1002"])
    expect(dominiosDosConcorrentes([zap("1002"), zap("1001")])).toEqual(["wa.me/5511999998888#1002", "wa.me/5511999998888#1001"])
    // sempre únicos
    const todos = dominiosDosConcorrentes([zap("1"), zap("2"), zap("3"), { anuncianteId: "4", entrada: pagina("https://marca.com.br/") }])
    expect(new Set(todos).size).toBe(4)
  })
})
