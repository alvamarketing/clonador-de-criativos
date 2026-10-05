/**
 * Leitura funda, parte A, de ponta a ponta: a releitura com a leitura v2 e o Modelo de página. API e banco de verdade, com o
 * Apify, o Jev e o OpenRouter de mentira (nenhum gasto real). As páginas são semeadas direto no banco, já lidas, porque o que se
 * prova aqui começa depois da leitura. Como rodar: veja testes/ajuda-integracao.ts.
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import { bancoLigado, exigirBancoDeTeste, iniciarApp, limparTabelas, rodarTarefa } from "../../testes/ajuda-integracao"

exigirBancoDeTeste()

const mocks = vi.hoisted(() => ({
  esperarColeta: vi.fn(),
  baixarItens: vi.fn(),
  iniciarBuscaGoogle: vi.fn(),
  iniciarLeituraDePaginas: vi.fn(),
  chamarJev: vi.fn(),
  gerarJson: vi.fn(),
  gerarSintese: vi.fn(),
}))
/**
 * Um portão no cálculo do gasto do dia, que as rotas consultam entre ler as páginas e reservá-las. Com ele fechado, dois cliques
 * chegam juntos ao UPDATE da reserva: é a única forma de provar de verdade que a reserva é atômica (sem o portão, o segundo clique
 * costuma ler as páginas só depois de o primeiro as ter reservado, e a corrida nunca acontece).
 */
const portao = vi.hoisted(() => ({ espera: null as Promise<void> | null, chegadas: 0 }))
vi.mock("../../custos", async (original) => {
  const real = await original<typeof import("../../custos")>()
  return {
    ...real,
    gastoDoDia: async () => {
      if (portao.espera) {
        portao.chegadas += 1
        await portao.espera
      }
      return real.gastoDoDia()
    },
  }
})
vi.mock("../../providers/apify", () => ({ esperarColeta: mocks.esperarColeta, baixarItens: mocks.baixarItens, chamar: vi.fn() }))
vi.mock("./providers/apify-google", () => ({ iniciarBuscaGoogle: mocks.iniciarBuscaGoogle, iniciarLeituraDePaginas: mocks.iniciarLeituraDePaginas }))
vi.mock("../../providers/jev", async (original) => ({ ...(await original<typeof import("../../providers/jev")>()), chamarJev: mocks.chamarJev }))
vi.mock("../../providers/openrouter", async (original) => ({ ...(await original<typeof import("../../providers/openrouter")>()), gerarJson: mocks.gerarJson, gerarSintese: mocks.gerarSintese }))

const MARCA_DO_TEXTO = "TEXTO-GUARDADO-DA-PAGINA"
const TEXTO_DA_PAGINA = `# Fale inglês em 6 meses\n${MARCA_DO_TEXTO}. ${"Texto da página de vendas. ".repeat(20)}\nDe R$ 997 por apenas R$ 97\n[Quero começar agora](https://pay.hotmart.com/ABC123)`

/** A leitura de antes da v2: sem seções, sem versão. É a que a releitura troca (e a que volta se a releitura falha). */
const DESCRICAO_V1 = {
  idioma: "pt",
  resumo: "Escola de inglês online",
  promessaPrincipal: "Fale inglês em 6 meses",
  publico: "Adultos",
  oferta: { descricao: "Curso", preco: "R$ 97/mês", condicoes: ["7 dias grátis"], garantia: "7 dias" },
  provasSociais: [{ tipo: "depoimento", texto: "Aprendi rápido" }],
  objecoesTratadas: [{ objecao: "Não tenho tempo", como: "Aulas de 15 minutos" }],
  estrutura: ["promessa", "método", "preço"],
  chamadas: [{ texto: "Começar agora", destino: "compra" }],
  urgencia: "",
  tomDeVoz: "direto",
  incerto: [],
}

/** A leitura v2 como o modelo de leitura a devolve: sem `estrutura`, com seções e a frase copiada de cada uma. */
const RESPOSTA_V2 = {
  idioma: "pt",
  resumo: "Escola de inglês online",
  promessaPrincipal: "Fale inglês em 6 meses, estudando 15 minutos por dia",
  titulosPrincipais: ["Fale inglês em 6 meses"],
  publico: "Adultos",
  oferta: { descricao: "Curso", preco: "R$ 97/mês", condicoes: ["7 dias grátis"], garantia: "7 dias" },
  ancoraDePreco: "De R$ 997 por apenas R$ 97",
  bonus: ["Guia de pronúncia"],
  provasSociais: [{ tipo: "depoimento", texto: "Em 4 meses já conversava com clientes" }],
  objecoesTratadas: [{ objecao: "Não tenho tempo", como: "Aulas de 15 minutos" }],
  perguntasFrequentes: [{ pergunta: "Preciso de nível básico?", resposta: "Não, começa do zero" }],
  secoes: [
    { funcao: "gancho", titulo: "Fale inglês em 6 meses", resumo: "Promessa com prazo", exemplo: "Fale inglês em 6 meses, estudando 15 minutos por dia" },
    { funcao: "prova", titulo: "Quem já aprendeu", resumo: "Depoimentos", exemplo: "Em 4 meses já conversava com clientes" },
    { funcao: "oferta", titulo: "Investimento", resumo: "Preço riscado", exemplo: "De R$ 997 por apenas R$ 97" },
    { funcao: "chamada", titulo: "Comece agora", resumo: "Botão de matrícula", exemplo: "Quero começar agora" },
  ],
  chamadas: [{ texto: "Quero começar agora", destino: "compra" }],
  urgencia: "",
  tomDeVoz: "direto",
  incerto: [],
}
/** O que fica guardado depois da releitura: a resposta mais a versão e a estrutura derivada das seções. */
const DESCRICAO_V2 = { ...RESPOSTA_V2, leituraVersao: 2, estrutura: ["Fale inglês em 6 meses", "Quem já aprendeu", "Investimento", "Comece agora"] }

const CLASSIFICACAO = { modelo: "jev-teste", labels: { prova: { valor: "depoimentos", confianca: 0.9 } } }

const resposta = (texto: string, usd = 0.0031) => ({ texto, modelo: "google/gemini-3.5-flash-lite", tokensEntrada: 5000, tokensSaida: 1200, usd })

/** O Modelo de página como o modelo forte o devolve: uma frase inventada, uma citação a página que não existe e o resto bom. */
const MODELO_BRUTO = {
  roteiro: [
    { ordem: 1, funcao: "gancho", titulo: "Promessa com prazo", oQueFaz: "Abre com o resultado e o prazo", porQue: "Prende a atenção", paginas: [1, 2, 3], exemplos: [{ texto: "Fale inglês em 6 meses, estudando 15 minutos por dia", pagina: 1 }, { texto: "Aprenda inglês dormindo, garantido", pagina: 2 }] },
    { ordem: 2, funcao: "prova", titulo: "Quem já aprendeu", oQueFaz: "Mostra depoimentos", porQue: "Reduz o medo de não funcionar", paginas: [1, 2], exemplos: [] },
    { ordem: 3, funcao: "oferta", titulo: "Oferta com preço de referência", oQueFaz: "Apresenta o preço riscado", porQue: "Ancora o valor", paginas: [1, 2, 3], exemplos: [{ texto: "De R$ 997 por apenas R$ 97", pagina: 3 }] },
    { ordem: 4, funcao: "garantia", titulo: "Garantia", oQueFaz: "Tira o risco", porQue: "Fecha a dúvida final", paginas: [1], exemplos: [] },
    { ordem: 5, funcao: "chamada", titulo: "Convite final", oQueFaz: "Chama para a matrícula", porQue: "Fecha a página", paginas: [1, 2, 3], exemplos: [{ texto: "Quero começar agora", pagina: 2 }] },
    { ordem: 6, funcao: "perguntas", titulo: "Dúvidas frequentes", oQueFaz: "Responde as dúvidas", porQue: "Tira as últimas objeções", paginas: [2], exemplos: [] },
    { ordem: 7, funcao: "outro", titulo: "Sustentada por página fantasma", oQueFaz: "Não deve entrar", porQue: "", paginas: [9], exemplos: [] },
  ],
  angulos: [{ titulo: "Resultado rápido", descricao: "Prazo curto como argumento", paginas: [1, 2, 3], confianca: "baixa" }],
  frasesDeReferencia: [
    { texto: "Fale inglês em 6 meses, estudando 15 minutos por dia", pagina: 1, funcao: "gancho" },
    { texto: "A única escola que ensina inglês em uma semana", pagina: 1, funcao: "gancho" },
  ],
  diferenciais: [{ titulo: "Mostrar o método em vídeo", descricao: "Em 0 de 3 páginas", paginas: [1, 2, 3], confianca: "alta" }],
  ressalvas: ["Só 3 páginas lidas"],
}
const MODELO_PRONTO = {
  texto: JSON.stringify(MODELO_BRUTO),
  modelo: "anthropic/claude-sonnet-5.5",
  tokensEntrada: 12_000,
  tokensSaida: 2_500,
  usd: 0.055,
}

interface SementeDePagina {
  dominio: string
  posicao?: number
  status?: string
  leitura?: object | null
  texto?: string | null
  classificacao?: object | null
  tipo?: string | null
}

describe.skipIf(!bancoLigado)("Pesquisa: leitura funda (releitura v2 e Modelo de página), de ponta a ponta", () => {
  let pedir: Awaited<ReturnType<typeof iniciarApp>>["pedir"]
  let db: Awaited<ReturnType<typeof iniciarApp>>["db"]
  let schema: typeof import("../../db/schema") & typeof import("./schema")
  let jobs: typeof import("./jobs/paginas-google") & typeof import("./jobs/gerar-modelo") & typeof import("./jobs/sintetizar-google")
  let segredos: typeof import("../../segredos")
  let ESPACO_PADRAO: string
  let eq: typeof import("drizzle-orm").eq
  let asc: typeof import("drizzle-orm").asc

  const json = async <T = Record<string, unknown>>(r: Response) => (await r.json()) as T

  /** Uma busca já feita, com as páginas dadas (por padrão lidas, com a leitura antiga, o texto guardado e a classificação do Jev). */
  const semear = async (paginas: SementeDePagina[], busca: Record<string, unknown> = {}) => {
    const [b] = await db
      .insert(schema.buscasGoogle)
      .values({ espacoId: ESPACO_PADRAO, termo: "curso de inglês online", pais: "br", idioma: "pt", resultados: 30, status: "buscado", ...busca })
      .returning()
    if (paginas.length === 0) return b!.id
    await db.insert(schema.paginasGoogle).values(
      paginas.map((p, i) => {
        const classificacao = p.classificacao === undefined ? CLASSIFICACAO : p.classificacao
        return {
          buscaId: b!.id,
          posicao: p.posicao ?? i + 1,
          url: `https://${p.dominio}/`,
          dominio: p.dominio,
          titulo: p.dominio,
          tipo: (p.tipo === undefined ? "venda_direta" : p.tipo) as never,
          statusLeitura: (p.status ?? "lida") as never,
          texto: p.texto === undefined ? TEXTO_DA_PAGINA : p.texto,
          leitura: (p.leitura === undefined ? DESCRICAO_V1 : p.leitura) as never,
          classificacao: classificacao as never,
          rotulos: classificacao ? ["prova: depoimentos"] : [],
        }
      }),
    )
    return b!.id
  }
  const tresLidas = () => semear([{ dominio: "escolaa.com.br" }, { dominio: "escolab.com.br" }, { dominio: "escolac.com.br" }])

  const detalhe = async (id: string) =>
    json<{
      busca: { sinteseStatus: string; sintese: unknown; modeloStatus: string; modeloErro: string | null; status: string }
      modelo: { modelo: string; geradaEm: string; paginasLidas: number; paginas: { indice: number; dominio: string }[]; roteiro: { ordem: number; funcao: string; titulo: string; paginas: number[]; exemplos: { texto: string; pagina: number }[] }[]; angulos: { titulo: string; confianca: string; paginas: number[] }[]; frasesDeReferencia: { texto: string; pagina: number; funcao: string }[]; diferenciais: { confianca: string }[]; ressalvas: string[] } | null
      paginas: { id: string; dominio: string; statusLeitura: string; erro: string | null; leitura: { leituraVersao?: number; secoes?: { funcao: string; exemplo: string }[]; estrutura: string[]; resumo: string } | null; classificacao: object | null; rotulos: string[] }[]
      progresso: { lendo: number; lidas: number; gerandoSintese: boolean }
    }>(await pedir(`/buscas-google/${id}`))
  const idDe = async (id: string, dominio: string) => (await detalhe(id)).paginas.find((p) => p.dominio === dominio)!.id
  const reler = (id: string, corpo?: Record<string, unknown>) => pedir(`/buscas-google/${id}/reler`, { method: "POST", body: corpo ? JSON.stringify(corpo) : undefined })
  const estimativaDaReleitura = async (id: string) => json<Record<string, unknown>>(await pedir(`/buscas-google/${id}/estimativa-releitura`))
  const gerarModelo = (id: string) => pedir(`/buscas-google/${id}/modelo`, { method: "POST" })
  const estimativaDoModelo = async (id: string) => json<Record<string, unknown>>(await pedir(`/buscas-google/${id}/estimativa-modelo`))
  const tarefasDe = (tipo: string) => db.select().from(schema.tarefas).where(eq(schema.tarefas.tipo, tipo)).orderBy(asc(schema.tarefas.criadoEm))
  const custosDe = async () => (await db.select().from(schema.custos)).map((c) => [c.provedor, c.operacao] as const)

  /** Roda, em ordem, as tarefas pendentes de um tipo e as tira da fila, como o operário faria. */
  const rodar = async (tipo: string, executar: (t: never) => Promise<void>) => {
    for (const tarefa of (await tarefasDe(tipo)).filter((x) => x.status === "pendente")) {
      await rodarTarefa(tarefa, executar as (t: typeof tarefa) => Promise<void>)
      await db.update(schema.tarefas).set({ status: "concluida" }).where(eq(schema.tarefas.id, tarefa.id))
    }
  }
  const rodarReleitura = () => rodar("descrever_pagina_google", jobs.descreverPaginaGoogle as never)
  const rodarModelo = () => rodar("gerar_modelo_google", jobs.gerarModeloGoogle as never)
  /** Diz à tarefa em que tentativa ela está, como a fila faz ao pegá-la (os testes chamam o job direto). */
  const naTentativa = (tipo: string, tentativas: number) => db.update(schema.tarefas).set({ tentativas }).where(eq(schema.tarefas.tipo, tipo))
  /** Dois cliques que chegam juntos à reserva: ambos já leram o estado e nenhum reservou ainda quando o portão abre. */
  const doisCliquesJuntos = async (clique: () => Response | Promise<Response>) => {
    let abrir!: () => void
    portao.espera = new Promise<void>((resolve) => (abrir = resolve))
    portao.chegadas = 0
    try {
      const cliques = [clique(), clique()]
      await vi.waitFor(() => expect(portao.chegadas).toBe(2))
      portao.espera = null
      abrir()
      return await Promise.all(cliques)
    } finally {
      portao.espera = null
      abrir()
    }
  }
  const nadaDeApifyNemJev = () => {
    expect(mocks.iniciarLeituraDePaginas).not.toHaveBeenCalled()
    expect(mocks.iniciarBuscaGoogle).not.toHaveBeenCalled()
    expect(mocks.esperarColeta).not.toHaveBeenCalled()
    expect(mocks.baixarItens).not.toHaveBeenCalled()
    expect(mocks.chamarJev).not.toHaveBeenCalled()
  }

  beforeAll(async () => {
    ;({ pedir, db } = await iniciarApp(["pesquisa"]))
    schema = { ...(await import("../../db/schema")), ...(await import("./schema")) }
    ;({ eq, asc } = await import("drizzle-orm"))
    ;({ ESPACO_PADRAO } = await import("../../db"))
    jobs = { ...(await import("./jobs/paginas-google")), ...(await import("./jobs/gerar-modelo")), ...(await import("./jobs/sintetizar-google")) }
    segredos = await import("../../segredos")
    await segredos.guardarSegredo("apify", "token-de-teste-123")
    await segredos.guardarSegredo("openrouter", "chave-de-teste-123")
    await segredos.guardarSegredo("jev", "chave-do-jev-123")
  })

  beforeEach(async () => {
    await limparTabelas(["etiquetas", "paginas_google", "buscas_google", "tarefas", "custos", "ajustes"])
    for (const m of Object.values(mocks)) m.mockReset()
    mocks.gerarJson.mockResolvedValue(resposta(JSON.stringify(RESPOSTA_V2)))
    mocks.gerarSintese.mockResolvedValue(MODELO_PRONTO)
    mocks.chamarJev.mockResolvedValue({ answers: {}, usage: { input_tokens: 4000 }, model: "jev-teste" })
  })

  // ---- releitura ----------------------------------------------------------------------------------------------------------

  it("releitura: usa só o texto guardado, sem Apify nem Jev, sem síntese nem Modelo, e custa só o modelo de leitura", async () => {
    const id = await semear([
      { dominio: "escolaa.com.br" },
      // sem classificação: com a chave do Jev configurada, uma leitura normal chamaria o Jev. A releitura não chama.
      { dominio: "escolab.com.br", classificacao: null },
      { dominio: "escolac.com.br" },
      // já tem a leitura nova: fica de fora
      { dominio: "nova.com.br", leitura: DESCRICAO_V2 },
      // não lida, e lida sem texto: não há de onde reler
      { dominio: "blog.com", status: "nao_lida", leitura: null, texto: null },
      { dominio: "sem-texto.com", texto: null },
    ])

    // a estimativa vem antes do clique: só o modelo de leitura, 3 páginas
    const estimativa = await estimativaDaReleitura(id)
    expect(estimativa).toMatchObject({ paginas: 3, leituraUsd: 0.012, totalUsd: 0.012 })
    expect(Object.keys(estimativa).sort()).toEqual(["chaves", "hojeUsd", "leituraUsd", "orcamentoUsdDia", "paginas", "totalUsd"])

    const pedido = await reler(id)
    expect(pedido.status).toBe(202)
    expect(await json(pedido)).toEqual({ ok: true, paginas: 3 })

    // reservadas na hora do clique: `lendo`, leitura zerada, classificação e rótulos mantidos
    let d = await detalhe(id)
    const por = Object.fromEntries(d.paginas.map((p) => [p.dominio, p]))
    for (const dominio of ["escolaa.com.br", "escolab.com.br", "escolac.com.br"]) expect(por[dominio], dominio).toMatchObject({ statusLeitura: "lendo", leitura: null })
    expect(por["escolaa.com.br"]).toMatchObject({ classificacao: CLASSIFICACAO, rotulos: ["prova: depoimentos"] })
    expect(por["nova.com.br"]).toMatchObject({ statusLeitura: "lida", leitura: DESCRICAO_V2 })
    expect(por["blog.com"]).toMatchObject({ statusLeitura: "nao_lida" })
    expect(por["sem-texto.com"]).toMatchObject({ statusLeitura: "lida", leitura: DESCRICAO_V1 })

    // uma tarefa por página, com no máximo 2 tentativas (cada uma é paga) e a leitura de antes guardada na carga
    const fila = await tarefasDe("descrever_pagina_google")
    expect(fila).toHaveLength(3)
    expect(fila.map((t) => t.maxTentativas)).toEqual([2, 2, 2])
    expect(fila.map((t) => (t.carga as { reler?: boolean; leituraAnterior?: unknown }).reler)).toEqual([true, true, true])
    expect(fila.map((t) => (t.carga as { leituraAnterior?: unknown }).leituraAnterior)).toEqual([DESCRICAO_V1, DESCRICAO_V1, DESCRICAO_V1])

    await rodarReleitura()

    // o modelo de leitura leu o texto que já estava no banco
    expect(mocks.gerarJson).toHaveBeenCalledTimes(3)
    const prompt = mocks.gerarJson.mock.calls[0]![0] as string
    expect(prompt).toContain(MARCA_DO_TEXTO)
    expect(prompt).toContain('"secoes"')
    nadaDeApifyNemJev()

    // a página volta a `lida`, agora com a leitura v2 (seções, versão, estrutura derivada), e conserva a classificação
    d = await detalhe(id)
    for (const dominio of ["escolaa.com.br", "escolab.com.br", "escolac.com.br"]) {
      const p = d.paginas.find((x) => x.dominio === dominio)!
      expect(p, dominio).toMatchObject({ statusLeitura: "lida", erro: null })
      expect(p.leitura).toEqual(DESCRICAO_V2)
    }
    expect(d.paginas.find((p) => p.dominio === "escolab.com.br")!.classificacao).toBeNull()
    expect(d.paginas.find((p) => p.dominio === "escolaa.com.br")!.rotulos).toEqual(["prova: depoimentos"])
    // 5 lidas: as 3 relidas, a que já era v2 e a que ficou sem texto
    expect(d.progresso).toMatchObject({ lendo: 0, lidas: 5 })

    // reler não dispara a síntese nem o Modelo, mesmo com 5 páginas lidas e a síntese ainda por fazer
    expect(await tarefasDe("sintetizar_google")).toHaveLength(0)
    expect(await tarefasDe("gerar_modelo_google")).toHaveLength(0)
    expect(mocks.gerarSintese).not.toHaveBeenCalled()
    expect(d.busca).toMatchObject({ sinteseStatus: "nenhuma", modeloStatus: "nenhum" })

    // só o modelo de leitura foi pago, uma vez por página, e nada além disso entrou em Custos
    expect(await custosDe()).toEqual([["openrouter", "ler_pagina_google"], ["openrouter", "ler_pagina_google"], ["openrouter", "ler_pagina_google"]])

    // já relidas: nada mais a reler, e pedir de novo é recusado sem enfileirar nem pagar
    expect(await estimativaDaReleitura(id)).toMatchObject({ paginas: 0, totalUsd: 0 })
    const outra = await reler(id)
    expect(outra.status).toBe(400)
    expect((await json<{ erro: string }>(outra)).erro).toMatch(/não há páginas para reler/i)
    expect(await tarefasDe("descrever_pagina_google")).toHaveLength(3)
  })

  it("releitura nunca dispara a síntese, nem quando a síntese falhou antes e a leitura de uma página nova a retomaria", async () => {
    const id = await semear([{ dominio: "escolaa.com.br" }, { dominio: "escolab.com.br" }, { dominio: "escolac.com.br" }], { sinteseStatus: "falhou", sinteseErro: "falhou antes, de teste" })
    expect((await reler(id)).status).toBe(202)
    await rodarReleitura()
    expect(await tarefasDe("sintetizar_google")).toHaveLength(0)
    expect(mocks.gerarSintese).not.toHaveBeenCalled()
    expect((await detalhe(id)).busca).toMatchObject({ sinteseStatus: "falhou" })
  })

  it("dois cliques seguidos em reler reservam as páginas uma vez só: um 202, um 400 e uma tarefa por página", async () => {
    const id = await tresLidas()
    const [a, b] = await doisCliquesJuntos(() => reler(id))
    expect([a!.status, b!.status].sort()).toEqual([202, 400])
    expect(await tarefasDe("descrever_pagina_google")).toHaveLength(3)
    await rodarReleitura()
    expect(mocks.gerarJson).toHaveBeenCalledTimes(3)
    expect(await custosDe()).toHaveLength(3)
  })

  it("com paginaIds, relê só as pedidas que são lidas com texto (mesmo já tendo a leitura nova) e ignora o resto em silêncio", async () => {
    const id = await semear([
      { dominio: "escolaa.com.br" },
      { dominio: "nova.com.br", leitura: DESCRICAO_V2 },
      { dominio: "blog.com", status: "nao_lida", leitura: null, texto: null },
      { dominio: "sem-texto.com", texto: null },
      { dominio: "outra.com" },
    ])
    const pedido = await reler(id, { paginaIds: [await idDe(id, "nova.com.br"), await idDe(id, "blog.com"), await idDe(id, "sem-texto.com"), "a0000000-0000-4000-8000-00000000ffff"] })
    expect(pedido.status).toBe(202)
    expect(await json(pedido)).toEqual({ ok: true, paginas: 1 })
    const d = await detalhe(id)
    expect(Object.fromEntries(d.paginas.map((p) => [p.dominio, p.statusLeitura]))).toEqual({ "escolaa.com.br": "lida", "nova.com.br": "lendo", "blog.com": "nao_lida", "sem-texto.com": "lida", "outra.com": "lida" })
    // a página de outra busca nem aparece: o id dela é só ignorado
    const [outraBusca] = [await semear([{ dominio: "de-outra-busca.com" }])]
    const intruso = await reler(id, { paginaIds: [await idDe(outraBusca, "de-outra-busca.com")] })
    expect(intruso.status).toBe(400)
    expect((await detalhe(outraBusca)).paginas[0]!.statusLeitura).toBe("lida")
    // corpo torto
    expect((await reler(id, { paginaIds: ["não é um uuid"] })).status).toBe(400)
  })

  it("releitura que falha esgotando as tentativas: a página volta a `lida` com a leitura de antes, o motivo fica em `erro`, a síntese não dispara e cada resposta paga foi cobrada", async () => {
    const id = await tresLidas()
    mocks.gerarJson.mockResolvedValue(resposta("não consegui ler essa página"))
    expect((await reler(id, { paginaIds: [await idDe(id, "escolaa.com.br")] })).status).toBe(202)

    // 1ª tentativa: resposta torta, ainda sobra uma. A página segue `lendo`, sem leitura, esperando.
    await naTentativa("descrever_pagina_google", 1)
    await expect(rodarReleitura()).rejects.toThrow(/não é um JSON válido/)
    expect((await detalhe(id)).paginas.find((p) => p.dominio === "escolaa.com.br")).toMatchObject({ statusLeitura: "lendo", leitura: null })

    // 2ª tentativa (a última): a leitura de antes volta inteira e o motivo explica
    await naTentativa("descrever_pagina_google", 2)
    await expect(rodarReleitura()).rejects.toThrow(/não é um JSON válido/)
    const pagina = (await detalhe(id)).paginas.find((p) => p.dominio === "escolaa.com.br")!
    expect(pagina.statusLeitura).toBe("lida")
    expect(pagina.leitura).toEqual(DESCRICAO_V1)
    expect(pagina.erro).toBe("A releitura falhou e a leitura anterior foi mantida. Motivo: a resposta do modelo não é um JSON válido")
    expect(pagina.classificacao).toEqual(CLASSIFICACAO)

    // cada resposta paga entrou em Custos, mesmo torta; nada de síntese; as outras páginas nem foram tocadas
    expect(mocks.gerarJson).toHaveBeenCalledTimes(2)
    expect(await custosDe()).toEqual([["openrouter", "ler_pagina_google"], ["openrouter", "ler_pagina_google"]])
    expect(await tarefasDe("sintetizar_google")).toHaveLength(0)
    nadaDeApifyNemJev()
    expect((await detalhe(id)).paginas.filter((p) => p.statusLeitura === "lida")).toHaveLength(3)

    // nenhuma das três tem a leitura nova (a falha deixou a de antes), então todas podem ser relidas; dá certo e limpa o erro
    expect(await estimativaDaReleitura(id)).toMatchObject({ paginas: 3 })
    mocks.gerarJson.mockResolvedValue(resposta(JSON.stringify(RESPOSTA_V2)))
    expect((await reler(id)).status).toBe(202)
    await rodarReleitura()
    expect((await detalhe(id)).paginas.find((p) => p.dominio === "escolaa.com.br")).toMatchObject({ statusLeitura: "lida", erro: null, leitura: DESCRICAO_V2 })
  })

  it("falha que não se resolve sozinha (OpenRouter sem crédito) já na 1ª tentativa também devolve a leitura de antes", async () => {
    const id = await tresLidas()
    mocks.gerarJson.mockRejectedValue(new Error("Sem créditos no OpenRouter, de teste"))
    expect((await reler(id, { paginaIds: [await idDe(id, "escolab.com.br")] })).status).toBe(202)
    await expect(rodarReleitura()).rejects.toThrow(/Sem créditos/)
    expect((await detalhe(id)).paginas.find((p) => p.dominio === "escolab.com.br")).toMatchObject({
      statusLeitura: "lida",
      leitura: DESCRICAO_V1,
      erro: "A releitura falhou e a leitura anterior foi mantida. Motivo: Sem créditos no OpenRouter, de teste",
    })
    // sem gasto registrado: a chamada nem terminou
    expect(await custosDe()).toEqual([])
  })

  it("releitura de página que já não tinha leitura (algo estranho) falha como uma leitura normal, sem leitura para devolver", async () => {
    const id = await semear([{ dominio: "escolaa.com.br", leitura: null }, { dominio: "escolab.com.br" }])
    mocks.gerarJson.mockRejectedValue(new Error("falhou, de teste"))
    expect((await reler(id, { paginaIds: [await idDe(id, "escolaa.com.br")] })).status).toBe(202)
    await expect(rodarReleitura()).rejects.toThrow(/falhou, de teste/)
    expect((await detalhe(id)).paginas.find((p) => p.dominio === "escolaa.com.br")).toMatchObject({ statusLeitura: "falhou", leitura: null, erro: "falhou, de teste" })
  })

  it("reler recusa o que não dá: busca desconhecida, sem chave do OpenRouter, nada a reler e limite do dia, sem enfileirar nem mudar página", async () => {
    const desconhecida = "a0000000-0000-4000-8000-00000000ffff"
    expect((await reler(desconhecida)).status).toBe(404)
    expect((await pedir(`/buscas-google/${desconhecida}/estimativa-releitura`)).status).toBe(404)

    const id = await tresLidas()
    // sem chave: o Apify e o Jev não importam, só o OpenRouter
    await segredos.removerSegredo("openrouter")
    const semChave = await reler(id)
    await segredos.guardarSegredo("openrouter", "chave-de-teste-123")
    expect(semChave.status).toBe(409)
    expect((await json<{ erro: string }>(semChave)).erro).toMatch(/OpenRouter/)

    // o limite do dia vale para a releitura; nada muda de estado quando ele barra
    await db.insert(schema.ajustes).values({ espacoId: ESPACO_PADRAO, chave: "orcamento_usd_dia", valor: "0.001" })
    const barrada = await reler(id)
    expect(barrada.status).toBe(409)
    expect((await json<{ erro: string }>(barrada)).erro).toMatch(/limite de gasto do dia/)
    await db.delete(schema.ajustes)
    expect((await detalhe(id)).paginas.every((p) => p.statusLeitura === "lida" && p.leitura !== null)).toBe(true)
    expect(await tarefasDe("descrever_pagina_google")).toHaveLength(0)

    // nada a reler: busca sem páginas lidas com texto
    const vazia = await semear([{ dominio: "blog.com", status: "nao_lida", leitura: null, texto: null }])
    expect((await reler(vazia)).status).toBe(400)
    expect(await estimativaDaReleitura(vazia)).toMatchObject({ paginas: 0, leituraUsd: 0, totalUsd: 0 })
  })

  // ---- Modelo de página ---------------------------------------------------------------------------------------------------

  it("Modelo de página: estimativa, clique, andamento, geração com o modelo forte, citações conferidas e custo registrado", async () => {
    const id = await semear([{ dominio: "escolaa.com.br", leitura: DESCRICAO_V2 }, { dominio: "escolab.com.br", leitura: DESCRICAO_V2 }, { dominio: "escolac.com.br", leitura: DESCRICAO_V2, classificacao: CLASSIFICACAO }])

    // antes de gerar: nada, e a estimativa diz o que custa
    let d = await detalhe(id)
    expect(d.busca).toMatchObject({ modeloStatus: "nenhum", modeloErro: null })
    expect(d.modelo).toBeNull()
    const estimativa = await estimativaDoModelo(id)
    expect(estimativa).toMatchObject({ paginas: 3, minimo: 2, modeloUsd: 0.06, totalUsd: 0.06 })
    expect(Object.keys(estimativa).sort()).toEqual(["chaves", "hojeUsd", "minimo", "modeloUsd", "orcamentoUsdDia", "paginas", "totalUsd"])
    expect((await json<{ modeloStatus: string }[]>(await pedir("/buscas-google")))[0]!.modeloStatus).toBe("nenhum")

    // o clique: 202, estado `gerando` na lista e no detalhe, uma tarefa de no máximo 2 tentativas
    const pedido = await gerarModelo(id)
    expect(pedido.status).toBe(202)
    expect(await json(pedido)).toEqual({ ok: true })
    expect((await detalhe(id)).busca).toMatchObject({ modeloStatus: "gerando", modeloErro: null })
    expect((await json<{ modeloStatus: string }[]>(await pedir("/buscas-google")))[0]!.modeloStatus).toBe("gerando")
    const fila = await tarefasDe("gerar_modelo_google")
    expect(fila).toHaveLength(1)
    expect(fila[0]).toMatchObject({ maxTentativas: 2, carga: { buscaId: id } })

    await rodarModelo()

    // uma chamada só ao modelo forte; as descrições v2 e as contagens entram no prompt; nada de Apify, Jev nem leitura
    expect(mocks.gerarSintese).toHaveBeenCalledTimes(1)
    const prompt = mocks.gerarSintese.mock.calls[0]![0] as string
    expect(prompt).toContain("[1] escolaa.com.br (posição 1 no Google, tipo venda_direta)")
    expect(prompt).toContain('2. [prova] Quem já aprendeu: Depoimentos | frase: "Em 4 meses já conversava com clientes"')
    expect(prompt).toContain("prova: depoimentos 3/3")
    expect(prompt).toContain("Inspiração, não cópia")
    expect(mocks.gerarJson).not.toHaveBeenCalled()
    nadaDeApifyNemJev()

    d = await detalhe(id)
    expect(d.busca).toMatchObject({ modeloStatus: "pronto", modeloErro: null, sinteseStatus: "nenhuma", sintese: null })
    const m = d.modelo!
    expect(m).toMatchObject({ modelo: "anthropic/claude-sonnet-5.5", paginasLidas: 3 })
    expect(m.paginas.map((p) => [p.indice, p.dominio])).toEqual([[1, "escolaa.com.br"], [2, "escolab.com.br"], [3, "escolac.com.br"]])
    // a seção que cita só página inexistente caiu; a ordem foi renumerada
    expect(m.roteiro.map((s) => [s.ordem, s.funcao, s.titulo])).toEqual([
      [1, "gancho", "Promessa com prazo"],
      [2, "prova", "Quem já aprendeu"],
      [3, "oferta", "Oferta com preço de referência"],
      [4, "garantia", "Garantia"],
      [5, "chamada", "Convite final"],
      [6, "perguntas", "Dúvidas frequentes"],
    ])
    // frase inventada fora; frase que consta na página citada, dentro
    expect(m.roteiro[0]!.exemplos).toEqual([{ texto: "Fale inglês em 6 meses, estudando 15 minutos por dia", pagina: 1 }])
    expect(m.frasesDeReferencia).toEqual([{ texto: "Fale inglês em 6 meses, estudando 15 minutos por dia", pagina: 1, funcao: "gancho" }])
    // confiança recalculada (3 páginas = média) e diferencial nunca passa de média
    expect(m.angulos).toEqual([{ titulo: "Resultado rápido", descricao: "Prazo curto como argumento", paginas: [1, 2, 3], confianca: "media" }])
    expect(m.diferenciais[0]!.confianca).toBe("media")
    expect(m.ressalvas).toEqual(["Só 3 páginas lidas"])

    // o gasto entrou em Custos, e a síntese não foi tocada
    const [custo] = await db.select().from(schema.custos)
    expect(custo).toMatchObject({ provedor: "openrouter", modelo: "anthropic/claude-sonnet-5.5", operacao: "modelo_pagina_google", usd: "0.055000", tokensEntrada: 12000, tokensSaida: 2500 })
    expect(await tarefasDe("sintetizar_google")).toHaveLength(0)
    expect((await json<{ modeloStatus: string }[]>(await pedir("/buscas-google")))[0]!.modeloStatus).toBe("pronto")

    // dá para refazer: o modelo antigo continua à vista enquanto o novo é gerado
    expect((await gerarModelo(id)).status).toBe(202)
    d = await detalhe(id)
    expect(d.busca.modeloStatus).toBe("gerando")
    expect(d.modelo!.roteiro).toHaveLength(6)
  })

  it("o Modelo exige 2 ou mais páginas lidas com leitura; a estimativa não cobra o que não dá para gerar", async () => {
    const id = await semear([
      { dominio: "escolaa.com.br", leitura: DESCRICAO_V2 },
      // varrida e lida sem leitura não contam
      { dominio: "escolab.com.br", status: "varrida", leitura: null },
      { dominio: "escolac.com.br", leitura: null },
    ])
    expect(await estimativaDoModelo(id)).toMatchObject({ paginas: 1, minimo: 2, modeloUsd: 0, totalUsd: 0 })
    const recusado = await gerarModelo(id)
    expect(recusado.status).toBe(409)
    expect((await json<{ erro: string }>(recusado)).erro).toBe("O modelo de página precisa de ao menos 2 páginas lidas.")
    expect(await tarefasDe("gerar_modelo_google")).toHaveLength(0)
    expect((await detalhe(id)).busca.modeloStatus).toBe("nenhum")

    await db.update(schema.paginasGoogle).set({ leitura: DESCRICAO_V1 as never }).where(eq(schema.paginasGoogle.dominio, "escolac.com.br"))
    expect(await estimativaDoModelo(id)).toMatchObject({ paginas: 2, modeloUsd: 0.06 })
    expect((await gerarModelo(id)).status).toBe(202)
  })

  it("o Modelo recusa o que não dá: busca desconhecida, sem chave do OpenRouter e limite do dia, sem enfileirar nem mudar o estado", async () => {
    const desconhecida = "a0000000-0000-4000-8000-00000000ffff"
    expect((await gerarModelo(desconhecida)).status).toBe(404)
    expect((await pedir(`/buscas-google/${desconhecida}/estimativa-modelo`)).status).toBe(404)

    const id = await tresLidas()
    await segredos.removerSegredo("openrouter")
    const semChave = await gerarModelo(id)
    await segredos.guardarSegredo("openrouter", "chave-de-teste-123")
    expect(semChave.status).toBe(409)
    expect((await json<{ erro: string }>(semChave)).erro).toMatch(/OpenRouter/)

    await db.insert(schema.ajustes).values({ espacoId: ESPACO_PADRAO, chave: "orcamento_usd_dia", valor: "0.05" })
    const barrada = await gerarModelo(id)
    expect(barrada.status).toBe(409)
    expect((await json<{ erro: string }>(barrada)).erro).toMatch(/limite de gasto do dia \(US\$ 0.05\) não comporta este modelo de página.*cerca de US\$ 0.06/)
    await db.delete(schema.ajustes)

    expect(await tarefasDe("gerar_modelo_google")).toHaveLength(0)
    expect((await detalhe(id)).busca).toMatchObject({ modeloStatus: "nenhum", modeloErro: null })
  })

  it("dois cliques seguidos em Gerar modelo geram (e cobram) uma vez só, e um clique com o Modelo em andamento é recusado", async () => {
    const id = await tresLidas()
    const [a, b] = await doisCliquesJuntos(() => gerarModelo(id))
    expect([a!.status, b!.status].sort()).toEqual([202, 409])
    expect((await json<{ erro: string }>(a!.status === 409 ? a! : b!)).erro).toBe("O modelo de página já está sendo gerado.")
    expect(await tarefasDe("gerar_modelo_google")).toHaveLength(1)
    await rodarModelo()
    expect(mocks.gerarSintese).toHaveBeenCalledTimes(1)
    expect(await custosDe()).toEqual([["openrouter", "modelo_pagina_google"]])
  })

  it("resposta torta: a 1ª tentativa é paga e a busca segue `gerando`; a 2ª acerta e é paga também (no máximo 2, cada uma registrada)", async () => {
    const id = await tresLidas()
    mocks.gerarSintese.mockResolvedValueOnce({ ...MODELO_PRONTO, texto: "Desculpe, não consegui montar o modelo.", usd: 0.05 }).mockResolvedValueOnce(MODELO_PRONTO)
    expect((await gerarModelo(id)).status).toBe(202)

    await naTentativa("gerar_modelo_google", 1)
    await expect(rodarModelo()).rejects.toThrow(/não é um JSON válido/)
    expect((await detalhe(id)).busca).toMatchObject({ modeloStatus: "gerando", modeloErro: null })
    expect(await custosDe()).toEqual([["openrouter", "modelo_pagina_google"]])

    await naTentativa("gerar_modelo_google", 2)
    await rodarModelo()
    expect(mocks.gerarSintese).toHaveBeenCalledTimes(2)
    expect((await detalhe(id)).busca).toMatchObject({ modeloStatus: "pronto", modeloErro: null })
    const custos = await db.select().from(schema.custos)
    expect(custos.map((c) => [c.operacao, c.usd])).toEqual([["modelo_pagina_google", "0.050000"], ["modelo_pagina_google", "0.055000"]])
  })

  it("duas respostas tortas: o Modelo fica `falhou` com o motivo, ninguém paga uma 3ª tentativa, e a pessoa pode tentar de novo", async () => {
    const id = await tresLidas()
    mocks.gerarSintese.mockResolvedValue({ ...MODELO_PRONTO, texto: "isto não é JSON" })
    expect((await gerarModelo(id)).status).toBe(202)
    // a fila só deixa 2 tentativas
    expect((await tarefasDe("gerar_modelo_google"))[0]!.maxTentativas).toBe(2)

    await naTentativa("gerar_modelo_google", 1)
    await expect(rodarModelo()).rejects.toThrow()
    await naTentativa("gerar_modelo_google", 2)
    await expect(rodarModelo()).rejects.toThrow()
    expect(mocks.gerarSintese).toHaveBeenCalledTimes(2)
    expect(await custosDe()).toHaveLength(2)
    const d = await detalhe(id)
    expect(d.busca).toMatchObject({ modeloStatus: "falhou", modeloErro: "a resposta do modelo de página não é um JSON válido" })
    expect(d.modelo).toBeNull()
    expect((await json<{ modeloStatus: string }[]>(await pedir("/buscas-google")))[0]!.modeloStatus).toBe("falhou")

    // outra resposta torta, mas de JSON sem nenhuma seção que se sustente: mesmo caminho, outro motivo
    await db.delete(schema.tarefas)
    mocks.gerarSintese.mockResolvedValue({ ...MODELO_PRONTO, texto: JSON.stringify({ roteiro: [{ titulo: "Só uma página fantasma", oQueFaz: "x", paginas: [9] }] }) })
    expect((await gerarModelo(id)).status).toBe(202)
    expect((await detalhe(id)).busca.modeloStatus).toBe("gerando")
    await naTentativa("gerar_modelo_google", 2)
    await expect(rodarModelo()).rejects.toThrow(/nenhuma seção de roteiro/)
    expect((await detalhe(id)).busca).toMatchObject({ modeloStatus: "falhou", modeloErro: expect.stringMatching(/nenhuma seção de roteiro/) })
  })

  it("achado inventado ou torto não derruba o Modelo nem faz pagar de novo: uma chamada, uma cobrança, estado `pronto`", async () => {
    const id = await tresLidas()
    mocks.gerarSintese.mockResolvedValue({
      ...MODELO_PRONTO,
      texto:
        "Aqui está o modelo:\n```json\n" +
        JSON.stringify({ ...MODELO_BRUTO, roteiro: ["texto solto", ...MODELO_BRUTO.roteiro], angulos: ["ruído", ...MODELO_BRUTO.angulos], ressalvas: [7, "uma só ressalva"] }) +
        "\n```\nEspero que ajude.",
    })
    expect((await gerarModelo(id)).status).toBe(202)
    await rodarModelo()
    expect(mocks.gerarSintese).toHaveBeenCalledTimes(1)
    expect(await custosDe()).toHaveLength(1)
    const d = await detalhe(id)
    expect(d.busca.modeloStatus).toBe("pronto")
    expect(d.modelo!.roteiro).toHaveLength(6)
    expect(d.modelo!.ressalvas).toEqual(["uma só ressalva"])
  })

  it("limite do dia estourado depois do clique: a tarefa espera sem gastar tentativa nem dinheiro, e a busca segue `gerando`", async () => {
    const id = await tresLidas()
    expect((await gerarModelo(id)).status).toBe(202)
    await db.insert(schema.ajustes).values({ espacoId: ESPACO_PADRAO, chave: "orcamento_usd_dia", valor: "0.01" })
    await expect(rodarModelo()).rejects.toMatchObject({ contaTentativa: false })
    expect(mocks.gerarSintese).not.toHaveBeenCalled()
    expect(await custosDe()).toEqual([])
    expect((await detalhe(id)).busca).toMatchObject({ modeloStatus: "gerando", modeloErro: null })
  })

  it("repetir uma busca falhada zera o Modelo (as páginas de onde ele saiu foram apagadas)", async () => {
    const id = await semear([], { status: "falhou", erro: "falhou, de teste", modeloStatus: "pronto", modelo: { modelo: "m", geradaEm: "2026-10-05T00:00:00.000Z", paginasLidas: 3, paginas: [], roteiro: [], angulos: [], frasesDeReferencia: [], diferenciais: [], ressalvas: [] } })
    expect((await pedir(`/buscas-google/${id}/repetir`, { method: "POST" })).status).toBe(202)
    const d = await detalhe(id)
    expect(d.busca).toMatchObject({ status: "buscando", modeloStatus: "nenhum", modeloErro: null })
    expect(d.modelo).toBeNull()
  })
})
