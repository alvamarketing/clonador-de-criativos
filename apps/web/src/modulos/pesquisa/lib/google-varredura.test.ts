import { describe, expect, it } from "vitest"
import { buscaEmAndamento, podeMarcarParaLer, type BuscaDetalhe, type PaginaDaBusca, type PrecoDaPagina } from "./google"
import {
  contagemPorFiltro,
  filtrarPaginas,
  foiOlhada,
  formatarReais,
  idsComCheckout,
  menorPreco,
  mostrarBotaoDeVarrer,
  mostrarFiltros,
  paginasParaVarrer,
  plataformaDoCheckout,
  podeOferecerVarredura,
  temPreco,
} from "./google-varredura"

let n = 0
function pagina(extra: Partial<PaginaDaBusca> = {}): PaginaDaBusca {
  n += 1
  return {
    id: `p${n}`,
    posicao: n,
    url: `https://exemplo${n}.com.br`,
    dominio: `exemplo${n}.com.br`,
    titulo: `Página ${n}`,
    trecho: "",
    tipo: "venda_direta",
    tipoConfianca: 0.9,
    escolhida: false,
    statusLeitura: "nao_lida",
    erro: null,
    links: {},
    precos: [],
    sinalDeCompra: false,
    varridaEm: null,
    temTexto: false,
    temCaptura: false,
    leitura: null,
    rotulos: [],
    anunciosNoApp: { total: 0, ativos: 0 },
    ...extra,
  }
}

const varrida = (extra: Partial<PaginaDaBusca> = {}) => pagina({ statusLeitura: "varrida", varridaEm: "2026-10-05T12:00:00Z", ...extra })
const hotmart = { checkout: [{ plataforma: "Hotmart", url: "https://pay.hotmart.com/A1" }] }
const preco = (valorCentavos: number | null, tipo: PrecoDaPagina["tipo"] = "preco", texto = ""): PrecoDaPagina => ({ texto, valorCentavos, tipo })

const parado = { buscando: false, classificando: false, lendo: 0, lidas: 0, falhas: 0, gerandoSintese: false }
const busca = (paginas: PaginaDaBusca[], progresso: Partial<BuscaDetalhe["progresso"]> = {}): Pick<BuscaDetalhe, "paginas" | "progresso"> & { busca: { modeloStatus: "nenhum" } } => ({
  busca: { modeloStatus: "nenhum" },
  paginas,
  progresso: { ...parado, ...progresso },
})

describe("o que a varredura pega", () => {
  it("pega as relevantes que ninguém abriu, inclusive sem tipo, e pula rede social, marketplace e fora do assunto", () => {
    const lista = [
      pagina({ tipo: "venda_direta" }),
      pagina({ tipo: null }),
      pagina({ tipo: "conteudo" }),
      pagina({ tipo: "rede_social" }),
      pagina({ tipo: "marketplace" }),
      pagina({ tipo: "fora_do_assunto" }),
    ]
    expect(paginasParaVarrer(lista).map((p) => p.id)).toEqual([lista[0]!.id, lista[1]!.id, lista[2]!.id])
  })

  it("não pega as que já foram varridas, lidas ou estão em andamento", () => {
    const lista = [
      varrida(),
      pagina({ statusLeitura: "lida" }),
      pagina({ statusLeitura: "varrendo" }),
      pagina({ statusLeitura: "na_fila" }),
      pagina({ statusLeitura: "lendo" }),
    ]
    expect(paginasParaVarrer(lista)).toEqual([])
  })

  it("pega de novo a que falhou sem texto guardado (falhou ao abrir), mas não a que falhou na descrição e já tem o texto", () => {
    const semTexto = pagina({ statusLeitura: "falhou", temTexto: false })
    const comTexto = pagina({ statusLeitura: "falhou", temTexto: true })
    expect(paginasParaVarrer([semTexto, comTexto, varrida()]).map((p) => p.id)).toEqual([semTexto.id])
  })

  it("página que falhou com texto não faz o botão de varrer aparecer", () => {
    expect(mostrarBotaoDeVarrer(busca([pagina({ statusLeitura: "falhou", temTexto: true }), varrida()]))).toBe(false)
    expect(mostrarBotaoDeVarrer(busca([pagina({ statusLeitura: "falhou", temTexto: false })]))).toBe(true)
  })
})

describe("quando o botão de varrer aparece", () => {
  const ha = [pagina(), pagina()]

  it("aparece com a busca parada e página por abrir", () => {
    expect(podeOferecerVarredura(busca(ha))).toBe(true)
    expect(mostrarBotaoDeVarrer(busca(ha))).toBe(true)
  })

  it("não aparece quando não há nada a varrer", () => {
    expect(mostrarBotaoDeVarrer(busca([varrida(), pagina({ statusLeitura: "lida" }), pagina({ tipo: "rede_social" })]))).toBe(false)
    expect(mostrarBotaoDeVarrer(busca([]))).toBe(false)
  })

  it("não aparece enquanto algo anda: classificação, varredura, leitura, síntese ou a própria busca", () => {
    expect(podeOferecerVarredura(busca(ha, { classificando: true }))).toBe(false)
    expect(podeOferecerVarredura(busca(ha, { lendo: 2 }))).toBe(false)
    expect(podeOferecerVarredura(busca(ha, { gerandoSintese: true }))).toBe(false)
    expect(podeOferecerVarredura(busca(ha, { buscando: true }))).toBe(false)
    expect(podeOferecerVarredura(busca([...ha, pagina({ statusLeitura: "varrendo" })]))).toBe(false)
  })

  it("o servidor tem a última palavra: custo calculado sem página a abrir esconde o botão; sem custo ainda, ele aparece", () => {
    expect(mostrarBotaoDeVarrer(busca(ha), undefined)).toBe(true)
    expect(mostrarBotaoDeVarrer(busca(ha), { paginas: 2 })).toBe(true)
    expect(mostrarBotaoDeVarrer(busca(ha), { paginas: 0 })).toBe(false)
  })
})

describe("a varredura mantém a busca em andamento (para a tela olhar de novo sozinha)", () => {
  it("com página varrendo está andando; sem nada andando, parou", () => {
    expect(buscaEmAndamento(busca([pagina({ statusLeitura: "varrendo" })]))).toBe(true)
    expect(buscaEmAndamento(busca([varrida(), pagina()]))).toBe(false)
  })
})

describe("a leitura funda aceita as varridas", () => {
  it("nao_lida, varrida e falhou podem ser marcadas; lida e em andamento, não", () => {
    for (const s of ["nao_lida", "varrida", "falhou"] as const) expect(podeMarcarParaLer({ statusLeitura: s })).toBe(true)
    for (const s of ["varrendo", "na_fila", "lendo", "lida"] as const) expect(podeMarcarParaLer({ statusLeitura: s })).toBe(false)
  })
})

describe("filtros da aba Páginas", () => {
  const comCheckout = varrida({ links: hotmart, precos: [preco(9700)] })
  const comZap = varrida({ links: { whatsapp: ["https://wa.me/5511999999999"] } })
  const comPreco = varrida({ precos: [preco(49700)] })
  const nada = varrida()
  const naoVarrida = pagina()
  const lista = [comCheckout, comZap, comPreco, nada, naoVarrida]

  it("conta cada tipo de sinal sobre todas as páginas", () => {
    expect(contagemPorFiltro(lista)).toEqual({ todas: 5, checkout: 1, whatsapp: 1, preco: 2 })
  })

  it("filtra cada tipo, e Todas devolve a lista inteira", () => {
    expect(filtrarPaginas(lista, "todas")).toBe(lista)
    expect(filtrarPaginas(lista, "checkout")).toEqual([comCheckout])
    expect(filtrarPaginas(lista, "whatsapp")).toEqual([comZap])
    expect(filtrarPaginas(lista, "preco")).toEqual([comCheckout, comPreco])
  })

  it("um filtro sem página devolve lista vazia (a tela mostra o estado vazio com o botão de limpar)", () => {
    expect(filtrarPaginas([nada, naoVarrida], "checkout")).toEqual([])
  })

  it("checkout e WhatsApp com lista vazia no campo não contam", () => {
    expect(contagemPorFiltro([varrida({ links: { checkout: [], whatsapp: [] } })])).toEqual({ todas: 1, checkout: 0, whatsapp: 0, preco: 0 })
  })

  it("preço sem valor (ou zerado) não é preço", () => {
    expect(temPreco({ precos: [preco(null, "avista", "à vista")] })).toBe(false)
    expect(temPreco({ precos: [preco(0)] })).toBe(false)
    expect(temPreco({ precos: [preco(null, "avista", "à vista"), preco(9700)] })).toBe(true)
  })

  it("página lida pela leitura funda entra nos filtros e no selo do menor preço, como a varrida", () => {
    const lida = pagina({ statusLeitura: "lida", links: hotmart, precos: [preco(12700), preco(97000, "avista")] })
    expect(contagemPorFiltro([lida, naoVarrida])).toEqual({ todas: 2, checkout: 1, whatsapp: 0, preco: 1 })
    expect(filtrarPaginas([lida, naoVarrida], "preco")).toEqual([lida])
    expect(menorPreco(lida.precos)?.replaceAll(String.fromCharCode(160), " ")).toBe("R$ 127")
    expect(mostrarFiltros([lida, naoVarrida])).toBe(true)
  })

  it("os filtros só aparecem depois que existe página varrida ou lida", () => {
    expect(mostrarFiltros([pagina(), pagina()])).toBe(false)
    expect(mostrarFiltros([pagina(), varrida()])).toBe(true)
    expect(mostrarFiltros([pagina({ statusLeitura: "lida" })])).toBe(true)
    expect(mostrarFiltros([pagina({ varridaEm: "2026-10-05T12:00:00Z" })])).toBe(true)
    expect(foiOlhada(pagina({ statusLeitura: "varrendo" }))).toBe(false)
  })
})

describe("marcar as páginas com checkout para a leitura funda", () => {
  it("pega só as que têm checkout e ainda podem ser lidas, na ordem do Google", () => {
    const a = varrida({ posicao: 7, links: hotmart })
    const b = varrida({ posicao: 2, links: hotmart })
    const jaLida = pagina({ posicao: 1, statusLeitura: "lida", links: hotmart })
    const semCheckout = varrida({ posicao: 3 })
    const falhou = pagina({ posicao: 4, statusLeitura: "falhou", links: hotmart })
    expect(idsComCheckout([a, b, jaLida, semCheckout, falhou])).toEqual({ ids: [b.id, falhou.id, a.id], total: 3 })
  })

  it("corta no máximo de uma leitura e diz quantas havia", () => {
    const muitas = Array.from({ length: 5 }, (_, i) => varrida({ posicao: i + 1, links: hotmart }))
    const r = idsComCheckout(muitas, 3)
    expect(r.ids).toEqual(muitas.slice(0, 3).map((p) => p.id))
    expect(r.total).toBe(5)
  })

  it("sem nenhuma com checkout, devolve vazio", () => {
    expect(idsComCheckout([varrida(), pagina()])).toEqual({ ids: [], total: 0 })
  })
})

describe("selos da linha", () => {
  it("plataforma do primeiro checkout com nome; sem nome, vazio", () => {
    expect(plataformaDoCheckout({ links: { checkout: [{ plataforma: "Kiwify", url: "https://pay.kiwify.com.br/x" }, { plataforma: "Hotmart", url: "https://pay.hotmart.com/y" }] } })).toBe("Kiwify")
    expect(plataformaDoCheckout({ links: { checkout: [{ plataforma: " ", url: "https://pay.exemplo.com/z" }, { plataforma: "Eduzz", url: "https://sun.eduzz.com/w" }] } })).toBe("Eduzz")
    expect(plataformaDoCheckout({ links: {} })).toBe("")
  })
})

describe("menor preço em reais", () => {
  // O Intl separa o símbolo do número com espaço sem quebra; para comparar, vira espaço comum.
  const comum = (texto: string | null) => texto?.replaceAll(String.fromCharCode(160), " ")
  const reais = (centavos: number) => comum(formatarReais(centavos))

  it("valor redondo sai sem centavos; o resto, com duas casas e ponto de milhar", () => {
    expect(reais(9700)).toBe("R$ 97")
    expect(reais(970)).toBe("R$ 9,70")
    expect(reais(149700)).toBe("R$ 1.497")
    expect(reais(149790)).toBe("R$ 1.497,90")
  })

  it("escolhe o menor entre os preços e o à vista", () => {
    expect(comum(menorPreco([preco(149700), preco(9700), preco(49700, "avista")]))).toBe("R$ 97")
  })

  it("parcela não conta como preço quando há outro valor", () => {
    expect(comum(menorPreco([preco(970, "parcela", "12x de R$ 9,70"), preco(9700)]))).toBe("R$ 97")
  })

  it("só com parcelas, mostra o texto da menor, como a página escreve", () => {
    expect(menorPreco([preco(1990, "parcela", "6x de R$ 19,90"), preco(970, "parcela", "12x de R$ 9,70")])).toBe("12x de R$ 9,70")
  })

  it("sem valor nenhum, nada", () => {
    expect(menorPreco([])).toBeNull()
    expect(menorPreco([preco(null, "avista", "à vista"), preco(0)])).toBeNull()
  })
})
