import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { definirIdioma, limparMensagens, registrarMensagens, temChave } from "@/lib/i18n"
import en from "../i18n/en"
import es from "../i18n/es"
import pt from "../i18n/pt"
import {
  FUNCOES_DO_ROTEIRO,
  buscaEmAndamento,
  comCitacoes,
  type DescricaoPagina,
  type ModeloDePagina,
  type PaginaDaBusca,
  type StatusLeituraPagina,
  type StatusModelo,
} from "./google"
import { PAGINAS_MINIMAS_PARA_MODELO, acoesDoPainel, contagemDaSecao, funcaoConhecida, paginasNaLeituraAntiga, rotuloDaFuncao, roteiroOrdenado, temLeituraNova, textoDoRoteiro, type EntradaDasAcoes } from "./google-modelo"

beforeEach(() => {
  registrarMensagens({ pt, en, es })
})
afterEach(() => limparMensagens())

let n = 0
function leitura(extra: Partial<DescricaoPagina> = {}): DescricaoPagina {
  return {
    idioma: "pt",
    resumo: "",
    promessaPrincipal: "",
    publico: "",
    oferta: { descricao: "", preco: "", condicoes: [], garantia: "" },
    provasSociais: [],
    objecoesTratadas: [],
    estrutura: [],
    chamadas: [],
    urgencia: "",
    tomDeVoz: "",
    incerto: [],
    ...extra,
  }
}
const secao = { funcao: "gancho", titulo: "Promessa", resumo: "Diz o resultado", exemplo: "Resultado em 30 dias" }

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
const lidaAntiga = () => pagina({ statusLeitura: "lida", leitura: leitura() })
const lidaNova = () => pagina({ statusLeitura: "lida", leitura: leitura({ secoes: [secao] }) })

describe("a função de cada seção", () => {
  it("função conhecida mantém o nome; valor desconhecido, vazio ou com letra maiúscula vira o que dá para entender", () => {
    expect(funcaoConhecida("gancho")).toBe("gancho")
    expect(funcaoConhecida("  Prova ")).toBe("prova")
    expect(funcaoConhecida("depoimento_em_video")).toBe("outro")
    expect(funcaoConhecida("")).toBe("outro")
  })

  it("o rótulo vem traduzido, e função desconhecida usa o rótulo de outro", () => {
    expect(rotuloDaFuncao("solucao")).toBe("Solução")
    expect(rotuloDaFuncao("coisa-nova")).toBe("Outro")
    definirIdioma("en")
    expect(rotuloDaFuncao("gancho")).toBe("Hook")
    expect(rotuloDaFuncao("coisa-nova")).toBe("Other")
  })

  it("toda função tem rótulo nos três idiomas", () => {
    for (const idioma of ["pt", "en", "es"] as const) for (const f of FUNCOES_DO_ROTEIRO) expect(temChave(idioma, `pesquisa.google.modelo.funcao.${f}`), `${idioma}/${f}`).toBe(true)
  })
})

describe("páginas lidas na leitura antiga", () => {
  it("só a página lida sem seções conta; a que já tem seções, não", () => {
    expect(paginasNaLeituraAntiga([lidaAntiga(), lidaNova(), lidaAntiga()])).toHaveLength(2)
    expect(temLeituraNova(lidaNova())).toBe(true)
    expect(temLeituraNova(lidaAntiga())).toBe(false)
  })

  it("lista de seções vazia é leitura antiga, e lida sem leitura também", () => {
    expect(paginasNaLeituraAntiga([pagina({ statusLeitura: "lida", leitura: leitura({ secoes: [] }) }), pagina({ statusLeitura: "lida", leitura: null })])).toHaveLength(2)
  })

  it("página que ainda não foi lida, falhou ou está sendo lida agora não conta", () => {
    const status: StatusLeituraPagina[] = ["nao_lida", "varrendo", "varrida", "na_fila", "lendo", "falhou"]
    expect(paginasNaLeituraAntiga(status.map((s) => pagina({ statusLeitura: s, leitura: leitura() })))).toEqual([])
  })

  it("sem nenhuma página, zero", () => {
    expect(paginasNaLeituraAntiga([])).toEqual([])
  })
})

const parado = { buscando: false, classificando: false, lendo: 0, lidas: 0, falhas: 0, gerandoSintese: false }

function acoes(extra: Partial<EntradaDasAcoes> & { lidas?: number } = {}) {
  const { lidas, ...resto } = extra
  const paginas = resto.paginas ?? []
  return acoesDoPainel({
    paginas,
    progresso: { ...parado, lidas: lidas ?? paginas.filter((p) => p.statusLeitura === "lida").length, ...resto.progresso },
    modeloStatus: "nenhum",
    temModelo: false,
    marcadas: 0,
    ...resto,
  })
}

describe("quais botões a faixa de ação mostra", () => {
  it("busca nova, nada aberto ainda: varrer é o passo principal e os outros não aparecem", () => {
    expect(acoes({ paginas: [pagina(), pagina(), pagina()] })).toEqual({ varrer: true, ler: false, reler: false, gerarModelo: false, principal: "varrer" })
  })

  it("depois da varredura, ler passa a ser o principal e varrer o resto fica de lado", () => {
    const paginas = [pagina({ statusLeitura: "varrida" }), pagina()]
    expect(acoes({ paginas, marcadas: 1 })).toEqual({ varrer: true, ler: true, reler: false, gerarModelo: false, principal: "ler" })
  })

  it("tudo lido na leitura nova: gerar o modelo é o passo principal", () => {
    expect(acoes({ paginas: [lidaNova(), lidaNova(), lidaNova()] })).toEqual({ varrer: false, ler: false, reler: false, gerarModelo: true, principal: "modelo" })
  })

  it("páginas na leitura antiga: reler vem antes e o modelo fica à mão, sem destaque", () => {
    expect(acoes({ paginas: [lidaAntiga(), lidaAntiga(), lidaNova()] })).toEqual({ varrer: false, ler: false, reler: true, gerarModelo: true, principal: "reler" })
  })

  it("com páginas marcadas para ler, ler vem antes de reler", () => {
    const r = acoes({ paginas: [lidaAntiga(), lidaAntiga(), pagina({ statusLeitura: "varrida", escolhida: true })], marcadas: 1 })
    expect(r.ler).toBe(true)
    expect(r.reler).toBe(true)
    expect(r.principal).toBe("ler")
  })

  it("o servidor tem a última palavra sobre reler: nada a reler esconde o botão; sem custo ainda, ele aparece", () => {
    const paginas = [lidaAntiga(), lidaAntiga()]
    expect(acoes({ paginas, estimativaReleitura: { paginas: 0 } }).reler).toBe(false)
    expect(acoes({ paginas, estimativaReleitura: { paginas: 2 } }).reler).toBe(true)
    expect(acoes({ paginas, estimativaReleitura: undefined }).reler).toBe(true)
    expect(acoes({ paginas, estimativaReleitura: { paginas: 0 } }).principal).toBe("modelo")
  })

  it("o servidor tem a última palavra sobre varrer, como já tinha", () => {
    const paginas = [pagina(), pagina()]
    expect(acoes({ paginas, estimativaVarredura: { paginas: 0 } }).varrer).toBe(false)
    expect(acoes({ paginas, estimativaVarredura: { paginas: 2 } }).varrer).toBe(true)
  })

  it("já existe modelo: o botão vira gerar de novo e nenhum passo ganha destaque", () => {
    expect(acoes({ paginas: [lidaNova(), lidaNova()], temModelo: true, modeloStatus: "pronto" })).toEqual({ varrer: false, ler: false, reler: false, gerarModelo: true, principal: null })
  })

  it("modelo que falhou pode ser pedido de novo, com destaque se ainda não há nenhum", () => {
    expect(acoes({ paginas: [lidaNova(), lidaNova()], modeloStatus: "falhou" }).principal).toBe("modelo")
    expect(acoes({ paginas: [lidaNova(), lidaNova()], modeloStatus: "falhou", temModelo: true }).principal).toBeNull()
  })

  it(`com menos de ${PAGINAS_MINIMAS_PARA_MODELO} páginas lidas não há botão de modelo`, () => {
    expect(acoes({ paginas: [lidaNova()] }).gerarModelo).toBe(false)
    expect(acoes({ paginas: [lidaNova(), lidaNova()] }).gerarModelo).toBe(true)
  })

  it("com trabalho andando (modelo, leitura, síntese ou varredura) nenhum botão aparece", () => {
    const base = [lidaAntiga(), lidaAntiga(), pagina({ escolhida: true })]
    const nada = { varrer: false, ler: false, reler: false, gerarModelo: false, principal: null }
    expect(acoes({ paginas: base, marcadas: 1, modeloStatus: "gerando" })).toEqual(nada)
    expect(acoes({ paginas: base, marcadas: 1, progresso: { ...parado, lendo: 2 } })).toEqual(nada)
    expect(acoes({ paginas: base, marcadas: 1, progresso: { ...parado, gerandoSintese: true } })).toEqual(nada)
    expect(acoes({ paginas: [...base, pagina({ statusLeitura: "varrendo" })], marcadas: 1 })).toEqual(nada)
  })
})

const modelo: ModeloDePagina = {
  modelo: "modelo-forte",
  geradaEm: "2026-10-05T12:00:00Z",
  paginasLidas: 2,
  paginas: [
    { indice: 1, posicao: 3, dominio: "alfa.com.br", url: "https://alfa.com.br" },
    { indice: 2, posicao: 7, dominio: "beta.com.br", url: "https://beta.com.br" },
  ],
  roteiro: [
    { ordem: 2, funcao: "prova", titulo: "Depoimentos em vídeo", oQueFaz: "Mostra alunos reais [1].", porQue: "Reduz o medo de comprar.", paginas: [1, 2], exemplos: [{ texto: "Mudei de vida em 30 dias", pagina: 1 }] },
    { ordem: 1, funcao: "gancho", titulo: "Promessa direta", oQueFaz: "Diz o resultado no topo.", porQue: "Prende a atenção.", paginas: [1], exemplos: [] },
    { ordem: 3, funcao: "coisa-nova", titulo: "Rodapé", oQueFaz: "", porQue: "", paginas: [], exemplos: [] },
  ],
  angulos: [{ titulo: "Transformação rápida", descricao: "Promete resultado em poucos dias [2].", paginas: [2], confianca: "media" }],
  frasesDeReferencia: [{ texto: "Comece hoje mesmo", pagina: 2, funcao: "chamada" }],
  diferenciais: [{ titulo: "Garantia condicional", descricao: "Quase ninguém mostra as condições.", paginas: [], confianca: "baixa" }],
  ressalvas: ["Só duas páginas lidas."],
}

describe("o texto do roteiro copiado", () => {
  const SEM_FRASES = [
    "Roteiro de página: curso de tatuagem",
    "Baseado em 2 páginas lidas no Google.",
    "",
    "Roteiro sugerido",
    "1. Gancho: Promessa direta",
    "   O que faz: Diz o resultado no topo.",
    "   Por quê: Prende a atenção.",
    "2. Prova: Depoimentos em vídeo",
    "   O que faz: Mostra alunos reais (#3).",
    "   Por quê: Reduz o medo de comprar.",
    "3. Outro: Rodapé",
    "",
    "Ângulos de copy",
    "- Transformação rápida: Promete resultado em poucos dias (#7).",
    "",
    "O que quase nenhuma página faz (hipótese, não prova)",
    "- Garantia condicional: Quase ninguém mostra as condições.",
  ].join("\n")

  it("sem marcar a caixa: título, seções numeradas na ordem, ângulos e diferenciais, e nenhuma frase de outra página", () => {
    const texto = textoDoRoteiro(modelo, { termo: "curso de tatuagem", incluirFrases: false })
    expect(texto).toBe(SEM_FRASES)
    expect(texto).not.toContain("Mudei de vida")
    expect(texto).not.toContain("Comece hoje")
  })

  it("marcando a caixa: entram os exemplos de cada seção e as frases de referência, cada uma com a origem e a marca de referência", () => {
    const texto = textoDoRoteiro(modelo, { termo: "curso de tatuagem", incluirFrases: true })
    expect(texto).toContain('   Exemplos (referência, não copie):\n   - "Mudei de vida em 30 dias" (#3, alfa.com.br)')
    expect(texto).toContain("Frases de referência (de páginas de outras pessoas: referência, não copie)\n- \"Comece hoje mesmo\" (#7, beta.com.br), chamada para ação")
    expect(texto.startsWith(SEM_FRASES.split("\n").slice(0, 8).join("\n"))).toBe(true)
  })

  it("frase que cita uma página que não está na lista sai sem origem, e não quebra", () => {
    const solto: ModeloDePagina = { ...modelo, frasesDeReferencia: [{ texto: "Sem dono", pagina: 99, funcao: "gancho" }] }
    expect(textoDoRoteiro(solto, { termo: "x", incluirFrases: true })).toContain('- "Sem dono", gancho')
  })

  it("blocos vazios ficam de fora, com ou sem a caixa", () => {
    const enxuto: ModeloDePagina = { ...modelo, roteiro: [], angulos: [], diferenciais: [], frasesDeReferencia: [] }
    expect(textoDoRoteiro(enxuto, { termo: "x", incluirFrases: true })).toBe("Roteiro de página: x\nBaseado em 2 páginas lidas no Google.")
  })

  it("segue o idioma da tela e nunca leva travessão", () => {
    definirIdioma("en")
    const texto = textoDoRoteiro(modelo, { termo: "tattoo course", incluirFrases: true })
    expect(texto).toContain("Page outline: tattoo course")
    // Os rótulos mudam de idioma; o texto escrito pelo modelo fica como veio.
    expect(texto).toContain("What it does: Mostra alunos reais (#3).")
    expect(texto).not.toMatch(/[\u2014\u2013]/)
    definirIdioma("pt")
    expect(textoDoRoteiro(modelo, { termo: "x", incluirFrases: true })).not.toMatch(/[\u2014\u2013]/)
  })
})

describe("ordem e contagem do roteiro", () => {
  it("a ordem vem do número que o modelo deu, não da posição na lista", () => {
    expect(roteiroOrdenado(modelo).map((s) => s.titulo)).toEqual(["Promessa direta", "Depoimentos em vídeo", "Rodapé"])
    expect(modelo.roteiro[0]!.titulo).toBe("Depoimentos em vídeo")
  })

  it("em quantas páginas a seção aparece: página repetida conta uma vez, e o total nunca fica abaixo do contado", () => {
    expect(contagemDaSecao({ paginas: [1, 2] }, 5)).toEqual({ n: 2, total: 5 })
    expect(contagemDaSecao({ paginas: [3, 3, 3] }, 5)).toEqual({ n: 1, total: 5 })
    expect(contagemDaSecao({ paginas: [1, 2, 3] }, 2)).toEqual({ n: 3, total: 3 })
    expect(contagemDaSecao({ paginas: [] }, 4)).toEqual({ n: 0, total: 4 })
  })

  it("o número citado vira a posição do Google, e o que não existe fica como está", () => {
    expect(comCitacoes("Veja [1] e [2], mas não [9].", modelo.paginas)).toBe("Veja (#3) e (#7), mas não [9].")
  })
})

describe("o modelo mantém a busca em andamento (para a tela olhar de novo sozinha)", () => {
  const estado = (modeloStatus: StatusModelo) => ({ busca: { modeloStatus }, paginas: [lidaNova()], progresso: parado })
  it("gerando é andamento; os outros estados, não", () => {
    expect(buscaEmAndamento(estado("gerando"))).toBe(true)
    for (const s of ["nenhum", "pronto", "falhou"] as const) expect(buscaEmAndamento(estado(s))).toBe(false)
  })
})
