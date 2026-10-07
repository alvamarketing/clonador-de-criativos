/**
 * As rotas do funil, de ponta a ponta: validação, chaves, limite do dia, estimativa e a leitura do mapa montada pelo código.
 * Nada aqui chama o Apify nem um modelo: a tarefa que o POST enfileira não roda.
 * Como rodar: veja testes/ajuda-integracao.ts.
 */
import { beforeAll, beforeEach, describe, expect, it } from "vitest"
import { bancoLigado, exigirBancoDeTeste, iniciarApp, limparTabelas } from "../../testes/ajuda-integracao"

exigirBancoDeTeste()

// Nenhum teste fala com um serviço de verdade: as chaves que o ambiente desta máquina tiver (e que o app aceita como alternativa às
// guardadas) não valem aqui. As que o teste precisa são guardadas no banco de teste.
for (const nome of ["OPENROUTER_API_KEY", "TYPESAFE_API_KEY", "JEV_API_KEY", "APIFY_TOKEN", "IZI_API_KEY"]) delete process.env[nome]

describe.skipIf(!bancoLigado)("Funil: rotas", () => {
  let pedir: Awaited<ReturnType<typeof iniciarApp>>["pedir"]
  let db: Awaited<ReturnType<typeof iniciarApp>>["db"]
  let schema: typeof import("../../db/schema") & typeof import("../pesquisa/schema") & typeof import("./schema")
  let segredos: typeof import("../../segredos")
  let ajustes: typeof import("../../ajustes")
  let eq: typeof import("drizzle-orm").eq
  let ESPACO_PADRAO: string

  const json = async <T = Record<string, unknown>>(r: Response) => (await r.json()) as T
  const criar = async (corpo: Record<string, unknown> = {}) => {
    const r = await pedir("/funis", { method: "POST", body: JSON.stringify({ termo: "curso de hof online", ...corpo }) })
    return { status: r.status, corpo: await json<{ id?: string; erro?: string }>(r) }
  }
  const TABELAS = ["funis", "etiquetas", "paginas_google", "buscas_google", "pedido_anuncios", "pedidos", "publicacoes", "perfis", "tarefas", "custos"]

  beforeAll(async () => {
    ;({ pedir, db } = await iniciarApp(["pesquisa", "funil"]))
    schema = { ...(await import("../../db/schema")), ...(await import("../pesquisa/schema")), ...(await import("./schema")) }
    ;({ eq } = await import("drizzle-orm"))
    segredos = await import("../../segredos")
    ajustes = await import("../../ajustes")
    ;({ ESPACO_PADRAO } = await import("../../db"))
  })

  beforeEach(async () => {
    await limparTabelas(TABELAS)
    await ajustes.definirOrcamentoUsdDia(1000)
    await segredos.guardarSegredo("apify", "token-de-teste-123")
    await segredos.guardarSegredo("openrouter", "chave-de-teste-123")
    await segredos.removerSegredo("jev")
  })

  describe("POST /funis", () => {
    it("cria o funil com os padrões, guarda a estimativa e enfileira o primeiro passo (202)", async () => {
      const r = await criar()
      expect(r.status).toBe(202)
      const [funil] = await db.select().from(schema.funis)
      expect(funil).toMatchObject({
        id: r.corpo.id,
        termo: "curso de hof online",
        pais: "br",
        estado: "criado",
        etapa: null,
        buscaId: null,
        sinteseStatus: "nenhuma",
        opcoes: { concorrentes: 5, anuncios: true, anunciosPorConcorrente: 10, lerPaginas: true, sintese: true },
      })
      // cinco concorrentes com tudo ligado e 10 anúncios por concorrente: perto de US$ 0,75, abaixo do limite diário padrão (US$ 1)
      expect(Number(funil!.estimativaUsd)).toBeCloseTo(0.7543, 3)
      expect(funil!.gastoForaUsd).toBe("0.000000")
      const tarefas = await db.select().from(schema.tarefas)
      expect(tarefas).toHaveLength(1)
      expect(tarefas[0]).toMatchObject({ tipo: "funil_avancar", espacoId: funil!.espacoId, status: "pendente", carga: { funilId: funil!.id } })
      // nenhuma busca, nenhum pedido: nada é pago antes de a tarefa rodar
      expect(await db.select().from(schema.buscasGoogle)).toHaveLength(0)
      expect(await db.select().from(schema.pedidos)).toHaveLength(0)
    })

    it("aceita de 1 a 20 concorrentes (as opções da tela são 3, 5, 8 e 20), com a busca e a estimativa do tamanho certo", async () => {
      expect((await pedir("/funis", { method: "POST", body: JSON.stringify({ termo: "curso de hof online", concorrentes: 0 }) })).status).toBe(400)
      for (const concorrentes of [3, 5, 8, 20]) {
        await limparTabelas(TABELAS)
        await ajustes.definirOrcamentoUsdDia(1000)
        const r = await criar({ concorrentes })
        expect(r.status, `${concorrentes} concorrentes`).toBe(202)
        const [funil] = await db.select().from(schema.funis)
        expect((funil!.opcoes as { concorrentes: number }).concorrentes).toBe(concorrentes)
        // a estimativa guardada é a de quem escolheu: 20 concorrentes custam bem mais que 3
        expect(Number(funil!.estimativaUsd)).toBeCloseTo({ 3: 0.51, 5: 0.75, 8: 1.13, 20: 2.74 }[concorrentes]!, 1)
      }
      const [vinte] = await db.select().from(schema.funis)
      expect(Number(vinte!.estimativaUsd)).toBeCloseTo(2.7425, 3)
    })

    it("guarda o que a pessoa escolheu, e o país vale em qualquer caixa", async () => {
      const r = await criar({ termo: "  clínica de estética  ", pais: " US ", concorrentes: 8, anuncios: false, anunciosPorConcorrente: 30, lerPaginas: false, sintese: false })
      expect(r.status).toBe(202)
      const [funil] = await db.select().from(schema.funis)
      expect(funil).toMatchObject({ termo: "clínica de estética", pais: "us", opcoes: { concorrentes: 8, anuncios: false, anunciosPorConcorrente: 30, lerPaginas: false, sintese: false } })
    })

    it.each([
      ["sem palavra", { termo: undefined }],
      ["palavra curta demais", { termo: "a" }],
      ["palavra só de espaços", { termo: "    " }],
      ["zero concorrentes", { concorrentes: 0 }],
      ["concorrentes demais", { concorrentes: 21 }],
      ["concorrentes quebrados", { concorrentes: 2.5 }],
      ["poucos anúncios por concorrente", { anunciosPorConcorrente: 4 }],
      ["anúncios demais por concorrente", { anunciosPorConcorrente: 31 }],
      ["opção que não é verdadeiro ou falso", { lerPaginas: "sim" }],
    ])("corpo inválido: %s", async (_nome, extra) => {
      const r = await criar(extra as Record<string, unknown>)
      expect(r.status).toBe(400)
      expect(r.corpo.erro).toMatch(/Escreva a palavra/)
      expect(await db.select().from(schema.funis)).toHaveLength(0)
      expect(await db.select().from(schema.tarefas)).toHaveLength(0)
    })

    it("só um funil em andamento por projeto: outro POST é 409 enquanto o primeiro não terminou, e volta a valer quando ele acaba", async () => {
      const primeiro = await criar()
      expect(primeiro.status).toBe(202)
      const segundo = await criar({ termo: "outro funil" })
      expect(segundo.status).toBe(409)
      expect(segundo.corpo.erro).toBe("Já há um funil em andamento neste projeto. Cancele ou espere ele terminar.")
      expect(await db.select().from(schema.funis)).toHaveLength(1)
      expect(await db.select().from(schema.tarefas)).toHaveLength(1)
      // qualquer estado em andamento segura o projeto; qualquer estado final o solta
      for (const estado of ["buscando", "varrendo", "lendo", "anuncios", "sintetizando"] as const) {
        await db.update(schema.funis).set({ estado }).where(eq(schema.funis.id, primeiro.corpo.id!))
        expect((await criar()).status, estado).toBe(409)
      }
      for (const estado of ["pronto", "falhou", "cancelado"] as const) {
        await db.update(schema.funis).set({ estado, etapa: "buscando" }).where(eq(schema.funis.id, primeiro.corpo.id!))
        const novo = await criar({ termo: `depois de ${estado}` })
        expect(novo.status, estado).toBe(202)
        await db.update(schema.funis).set({ estado: "pronto" }).where(eq(schema.funis.id, novo.corpo.id!))
      }
    })

    it("cancelar o funil em andamento libera o projeto para um novo", async () => {
      const id = (await criar()).corpo.id!
      expect((await criar()).status).toBe(409)
      expect((await pedir(`/funis/${id}/cancelar`, { method: "POST" })).status).toBe(200)
      expect((await criar()).status).toBe(202)
    })

    it("quatro cliques ao mesmo tempo criam um funil só: o banco recusa os outros (índice único por projeto)", async () => {
      const respostas = await Promise.all([1, 2, 3, 4].map(() => criar()))
      expect(respostas.map((r) => r.status).sort()).toEqual([202, 409, 409, 409])
      for (const r of respostas.filter((x) => x.status === 409)) expect(r.corpo.erro).toBe("Já há um funil em andamento neste projeto. Cancele ou espere ele terminar.")
      expect(await db.select().from(schema.funis)).toHaveLength(1)
      expect(await db.select().from(schema.tarefas)).toHaveLength(1)
    })

    it("a corrida é segurada pelo índice único do banco, não só pela conferência: um funil ainda sem commit faz o segundo POST dar 409", async () => {
      let liberar: () => void = () => undefined
      const segurando = new Promise<void>((resolve) => (liberar = resolve))
      // outra chamada já gravou um funil no projeto, mas ainda não terminou a transação: a conferência do POST não o enxerga
      const aberta = db.transaction(async (tx) => {
        await tx.insert(schema.funis).values({ espacoId: ESPACO_PADRAO, termo: "funil que ainda não terminou de gravar", pais: "br", opcoes: { concorrentes: 5, anuncios: true, anunciosPorConcorrente: 10, lerPaginas: true, sintese: true }, estimativaUsd: "0.75" })
        await segurando
      })
      await new Promise((r) => setTimeout(r, 150))
      const segundo = criar({ termo: "o segundo funil" })
      await new Promise((r) => setTimeout(r, 300))
      liberar()
      await aberta
      const r = await segundo
      expect(r.status).toBe(409)
      expect(r.corpo.erro).toBe("Já há um funil em andamento neste projeto. Cancele ou espere ele terminar.")
      expect((await db.select().from(schema.funis)).map((f) => f.termo)).toEqual(["funil que ainda não terminou de gravar"])
      expect(await db.select().from(schema.tarefas)).toHaveLength(0)
    })

    it("o Continuar de um funil que falhou, com outro já em andamento no projeto, é 409", async () => {
      const antigo = (await criar()).corpo.id!
      await db.update(schema.funis).set({ estado: "falhou", etapa: "criado", erro: "parou", concluidoEm: new Date() }).where(eq(schema.funis.id, antigo))
      const novo = (await criar({ termo: "o funil novo" })).corpo.id!
      const r = await pedir(`/funis/${antigo}/continuar`, { method: "POST" })
      expect(r.status).toBe(409)
      expect((await json<{ erro: string }>(r)).erro).toMatch(/Já há um funil em andamento/)
      expect(await db.select({ estado: schema.funis.estado }).from(schema.funis).where(eq(schema.funis.id, antigo))).toEqual([{ estado: "falhou" }])
      expect((await db.select().from(schema.funis).where(eq(schema.funis.id, novo)))[0]!.estado).toBe("criado")
    })

    it("país que a busca não aceita é 400", async () => {
      const r = await criar({ pais: "xx" })
      expect(r.status).toBe(400)
      expect(await db.select().from(schema.funis)).toHaveLength(0)
    })

    it("sem a chave do Apify é 409; sem a do OpenRouter só é 409 quando há leitura ou síntese", async () => {
      await segredos.removerSegredo("apify")
      const semApify = await criar()
      expect(semApify.status).toBe(409)
      expect(semApify.corpo.erro).toBe("Falta a chave do Apify. Cole em Configurações.")
      expect((await criar({ lerPaginas: false, sintese: false, anuncios: false })).status).toBe(409)
      await segredos.guardarSegredo("apify", "token-de-teste-123")

      await segredos.removerSegredo("openrouter")
      for (const opcoes of [{}, { lerPaginas: false }, { sintese: false }]) {
        const r = await criar(opcoes)
        expect(r.status, JSON.stringify(opcoes)).toBe(409)
        expect(r.corpo.erro).toMatch(/OpenRouter/)
      }
      // sem leitura nem síntese, o funil só usa o Apify
      expect((await criar({ lerPaginas: false, sintese: false })).status).toBe(202)
      expect(await db.select().from(schema.funis)).toHaveLength(1)
    })

    it("limite do dia: o funil que não cabe no que sobra é 409, e nada é criado", async () => {
      await ajustes.definirOrcamentoUsdDia(1)
      await db.insert(schema.custos).values({ espacoId: ESPACO_PADRAO, provedor: "apify", operacao: "gasto_de_antes", usd: "0.50" })
      const r = await criar()
      expect(r.status).toBe(409)
      expect(r.corpo.erro).toMatch(/limite de gasto do dia \(US\$ 1\.00\)/)
      expect(await db.select().from(schema.funis)).toHaveLength(0)
      expect(await db.select().from(schema.tarefas)).toHaveLength(0)
      // desligando os anúncios o funil cabe (US$ 0,16 < US$ 0,50)
      expect((await criar({ anuncios: false })).status).toBe(202)
    })
  })

  describe("GET /funis/estimativa", () => {
    type Estimativa = { etapas: { id: string; rotulo: string; usd: number; detalhe: string }[]; totalUsd: number; hojeUsd: number; orcamentoUsdDia: number; chaves: { apify: boolean; openrouter: boolean; jev: boolean }; avisos: string[] }

    it("devolve o custo de cada etapa, o total, o gasto de hoje, o limite e as chaves", async () => {
      const e = await json<Estimativa>(await pedir("/funis/estimativa"))
      expect(e.etapas.map((x) => x.id)).toEqual(["buscando", "varrendo", "lendo", "anuncios", "sintetizando"])
      expect(e.etapas.every((x) => x.rotulo && typeof x.usd === "number" && x.detalhe)).toBe(true)
      expect(e.etapas.map((x) => x.usd)).toEqual([0.0385, 0.05, 0.0258, 0.58, 0.06])
      expect(e.totalUsd).toBeCloseTo(0.7543, 3)
      expect(e).toMatchObject({ hojeUsd: 0, orcamentoUsdDia: 1000, chaves: { apify: true, openrouter: true, jev: false } })
      // sem o Jev, o único aviso é o de que as páginas ficam sem tipo
      expect(e.avisos).toEqual(["Sem a chave do Jev, as páginas ficam sem tipo e os concorrentes são escolhidos só pela posição no Google."])
    })

    it("com 20 concorrentes: o custo de cada etapa é o da busca de 50 resultados, da varredura, da leitura, dos anúncios e da síntese de 20, e avisa que é o máximo", async () => {
      const e = await json<Estimativa>(await pedir("/funis/estimativa?concorrentes=20"))
      expect(e.etapas.map((x) => [x.id, x.usd])).toEqual([["buscando", 0.0635], ["varrendo", 0.16], ["lendo", 0.103], ["anuncios", 2.32], ["sintetizando", 0.096]])
      expect(e.totalUsd).toBeCloseTo(2.7425, 3)
      expect(e.etapas[0]!.detalhe).toBe("Busca de 50 resultados, com os anúncios pagos do Google, para até 20 concorrentes")
      expect(e.avisos).toContain("A busca pode trazer menos de 20 negócios diferentes (resultados repetidos, redes sociais, marketplaces e checkouts não entram): o funil mapeia os que existirem, até 20. O custo mostrado é o máximo.")
      // até 8 concorrentes a busca de 30 resultados quase sempre basta, e o aviso não aparece
      const oito = await json<Estimativa>(await pedir("/funis/estimativa?concorrentes=8"))
      expect(oito.avisos.some((a) => /pode trazer menos de/.test(a))).toBe(false)
      expect(oito.etapas[0]!.detalhe).toBe("Busca de 30 resultados, com os anúncios pagos do Google, para até 8 concorrentes")
      // e o limite do dia, que o padrão de US$ 1 não comporta para 20 concorrentes, também avisa
      await ajustes.definirOrcamentoUsdDia(1)
      expect((await json<Estimativa>(await pedir("/funis/estimativa?concorrentes=20"))).avisos.some((a) => /limite de gasto do dia \(US\$ 1\.00\)/.test(a))).toBe(true)
    })

    it("avisa, antes do clique, que já há um funil em andamento no projeto (e deixa de avisar quando ele termina)", async () => {
      const id = (await criar()).corpo.id!
      const aviso = "Já há um funil em andamento neste projeto. Cancele ou espere ele terminar."
      const e = await json<Estimativa>(await pedir("/funis/estimativa"))
      expect(e.avisos).toContain(aviso)
      await db.update(schema.funis).set({ estado: "pronto" }).where(eq(schema.funis.id, id))
      expect((await json<Estimativa>(await pedir("/funis/estimativa"))).avisos).not.toContain(aviso)
    })

    it("acompanha as opções: concorrentes, anúncios por concorrente e as três etapas que se desligam", async () => {
      const q = (p: Record<string, string>) => `/funis/estimativa?${new URLSearchParams(p)}`
      const base = await json<Estimativa>(await pedir("/funis/estimativa"))
      const sem = await json<Estimativa>(await pedir(q({ anuncios: "false" })))
      expect(sem.totalUsd).toBeCloseTo(0.1743, 3)
      expect(sem.etapas.find((x) => x.id === "anuncios")).toMatchObject({ usd: 0, detalhe: "Desligada" })
      const tres = await json<Estimativa>(await pedir(q({ concorrentes: "3", anunciosPorConcorrente: "5" })))
      expect(tres.totalUsd).toBeLessThan(base.totalUsd)
      const minimo = await json<Estimativa>(await pedir(q({ concorrentes: "1", anuncios: "false", lerPaginas: "false", sintese: "false" })))
      expect(minimo.totalUsd).toBeCloseTo(0.0385 + 0.05, 4)
      // a palavra e o país não mudam o custo, mas a tela pode mandá-los sem problema
      expect((await pedir(q({ termo: "qualquer coisa", pais: "br" }))).status).toBe(200)
    })

    it("avisa da chave que falta e do limite do dia que não comporta, e recusa quantidade fora do limite", async () => {
      await segredos.removerSegredo("apify")
      await segredos.removerSegredo("openrouter")
      await ajustes.definirOrcamentoUsdDia(0.5)
      const e = await json<Estimativa>(await pedir("/funis/estimativa"))
      expect(e.chaves).toEqual({ apify: false, openrouter: false, jev: false })
      expect(e.avisos).toHaveLength(4)
      expect(e.avisos[0]).toBe("Falta a chave do Apify. Cole em Configurações.")
      expect(e.avisos[1]).toMatch(/OpenRouter/)
      expect(e.avisos[2]).toMatch(/limite de gasto do dia \(US\$ 0\.50\)/)
      // sem leitura nem síntese, o OpenRouter não faz falta
      const so = await json<Estimativa>(await pedir("/funis/estimativa?lerPaginas=false&sintese=false&anuncios=false"))
      expect(so.avisos.some((a) => /OpenRouter/.test(a))).toBe(false)
      expect((await pedir("/funis/estimativa?concorrentes=21")).status).toBe(400)
      expect((await pedir("/funis/estimativa?concorrentes=0")).status).toBe(400)
      expect((await pedir("/funis/estimativa?anunciosPorConcorrente=2")).status).toBe(400)
      expect((await pedir("/funis/estimativa?sintese=talvez")).status).toBe(400)
    })
  })

  describe("GET /funis", () => {
    it("lista o funil do projeto, do mais novo para o mais antigo, com o gasto desde que ele começou", async () => {
      const primeiro = (await criar({ termo: "primeiro funil" })).corpo.id!
      // só um funil anda por vez: o primeiro termina antes de o segundo começar
      await db.update(schema.funis).set({ estado: "pronto", etapa: "sintetizando", concluidoEm: new Date() }).where(eq(schema.funis.id, primeiro))
      await new Promise((r) => setTimeout(r, 20))
      const segundo = (await criar({ termo: "segundo funil", concorrentes: 3 })).corpo.id!
      await db.insert(schema.custos).values({ espacoId: ESPACO_PADRAO, provedor: "apify", operacao: "gasto_depois", usd: "0.123456" })
      const lista = await json<{ id: string; termo: string; pais: string; estado: string; etapa: string | null; concorrentes: number; estimativaUsd: number; gastoUsd: number; criadoEm: string; erro: string | null }[]>(await pedir("/funis"))
      expect(lista.map((f) => f.id)).toEqual([segundo, primeiro])
      expect(lista[0]).toMatchObject({ termo: "segundo funil", pais: "br", modo: "google", estado: "criado", etapa: null, concorrentes: 0, erro: null })
      expect(lista.map((f) => f.estado)).toEqual(["criado", "pronto"])
      expect(Object.keys(lista[0]!).sort()).toEqual(["concorrentes", "criadoEm", "erro", "estado", "estimativaUsd", "etapa", "gastoUsd", "id", "modo", "pais", "termo"])
      expect(typeof lista[0]!.estimativaUsd).toBe("number")
      expect(lista[0]!.gastoUsd).toBeCloseTo(0.123456, 6)
      // o primeiro já tinha terminado quando o gasto entrou: não conta
      expect(lista[1]!.gastoUsd).toBe(0)
      // o funil que parou só conta o gasto até onde parou
      await db.update(schema.funis).set({ estado: "falhou", etapa: "buscando", erro: "parou", concluidoEm: new Date(Date.now() - 1000) }).where(eq(schema.funis.id, primeiro))
      const depois = await json<typeof lista>(await pedir("/funis"))
      expect(depois.find((f) => f.id === primeiro)).toMatchObject({ estado: "falhou", etapa: "buscando", erro: "parou", gastoUsd: 0 })
      // e o que o app gastou fora dele enquanto estava parado (`gasto_fora_usd`) nunca conta
      await db.update(schema.funis).set({ concluidoEm: null, estado: "pronto" }).where(eq(schema.funis.id, primeiro))
      await db.update(schema.funis).set({ gastoForaUsd: "0.100000" }).where(eq(schema.funis.id, segundo))
      const comFora = await json<typeof lista>(await pedir("/funis"))
      expect(comFora.find((f) => f.id === segundo)!.gastoUsd).toBeCloseTo(0.023456, 6)
      expect(comFora.find((f) => f.id === primeiro)!.gastoUsd).toBeCloseTo(0.123456, 6)
    })

    it("não conta o gasto de antes de o funil existir e conta os concorrentes dele", async () => {
      await db.insert(schema.custos).values({ espacoId: ESPACO_PADRAO, provedor: "apify", operacao: "gasto_antes", usd: "0.800000", criadoEm: new Date(Date.now() - 60 * 60 * 1000) })
      const id = (await criar({ termo: "funil com concorrentes" })).corpo.id!
      await db.insert(schema.funilConcorrentes).values([
        { funilId: id, dominio: "loja-a.com.br", posicao: 1, ordem: 0 },
        { funilId: id, dominio: "loja-b.com.br", posicao: 2, ordem: 1 },
        { funilId: id, dominio: "loja-c.com.br", posicao: 3, ordem: 2 },
      ])
      await db.insert(schema.custos).values({ espacoId: ESPACO_PADRAO, provedor: "apify", operacao: "gasto_durante", usd: "0.176454" })
      const [funil] = await json<{ gastoUsd: number; concorrentes: number }[]>(await pedir("/funis"))
      expect(funil!.gastoUsd).toBeCloseTo(0.176454, 6)
      expect(funil!.concorrentes).toBe(3)
      const detalhe = await json<{ funil: { gastoUsd: number } }>(await pedir(`/funis/${id}`))
      expect(detalhe.funil.gastoUsd).toBeCloseTo(funil!.gastoUsd, 6)
    })
  })

  describe("GET /funis/:id", () => {
    it("funil que não existe é 404, e id que não é uuid também não passa", async () => {
      expect((await pedir("/funis/99999999-9999-4999-8999-999999999999")).status).toBe(404)
      expect((await pedir("/funis/nao-e-um-id")).status).toBe(400)
    })

    it("funil recém-criado: etapas pendentes, nenhum concorrente e nenhuma síntese", async () => {
      const id = (await criar({ lerPaginas: false })).corpo.id!
      const d = await json<{ funil: Record<string, unknown>; etapas: { id: string; estado: string }[]; concorrentes: unknown[]; sintese: unknown }>(await pedir(`/funis/${id}`))
      expect(d.funil).toMatchObject({ id, termo: "curso de hof online", estado: "criado", etapa: null, erro: null, buscaId: null, sinteseStatus: "nenhuma", concluidoEm: null, gastoUsd: 0 })
      expect(d.funil.espacoId).toBeUndefined()
      expect(d.etapas.map((e) => [e.id, e.estado])).toEqual([["buscando", "pendente"], ["varrendo", "pendente"], ["lendo", "pulada"], ["anuncios", "pendente"], ["sintetizando", "pendente"]])
      expect(d.concorrentes).toEqual([])
      expect(d.sintese).toBeNull()
    })

    describe("o mapa de cada concorrente, montado por código", () => {
      const CAMINHO_DO_PRINT = "paginas/segredo-do-print.jpg"
      const TEXTO_SECRETO = `texto-secreto-da-pagina ${"x".repeat(250)}`

      /** Um funil pronto, escrito direto no banco: dois concorrentes (um com tudo, um só com a página) e um terceiro cuja página é de outra busca. */
      async function funilComMapa() {
        const [busca] = await db.insert(schema.buscasGoogle).values({ espacoId: ESPACO_PADRAO, termo: "curso de hof", pais: "br", idioma: "pt", resultados: 30, status: "buscado" }).returning()
        const [outraBusca] = await db.insert(schema.buscasGoogle).values({ espacoId: ESPACO_PADRAO, termo: "outra", pais: "br", idioma: "pt", resultados: 30, status: "buscado" }).returning()
        const leitura: import("../pesquisa/google-tipos").DescricaoPagina = { idioma: "pt", resumo: "r", promessaPrincipal: "Aprenda HOF", publico: "", oferta: { descricao: "Curso", preco: "12x de R$ 97", condicoes: [], garantia: "" }, provasSociais: [], objecoesTratadas: [], estrutura: [], chamadas: [{ texto: "Quero", destino: "formulario" }], urgencia: "", tomDeVoz: "", incerto: [], secoes: [{ funcao: "gancho", titulo: "Aprenda HOF", resumo: "", exemplo: "" }] }
        const [p1, p2, intrusa] = await db
          .insert(schema.paginasGoogle)
          .values([
            { buscaId: busca!.id, posicao: 1, url: "https://cursohof.com.br/", dominio: "cursohof.com.br", titulo: "Curso HOF", tipo: "venda_direta", statusLeitura: "lida", texto: TEXTO_SECRETO, capturaCaminho: CAMINHO_DO_PRINT, links: { checkout: [{ plataforma: "Hotmart", url: "https://pay.hotmart.com/A" }], whatsapp: ["https://wa.me/5511999998888"], redes: [{ rede: "instagram", url: "https://instagram.com/cursohof" }] }, precos: [{ texto: "R$ 97", valorCentavos: 9700, tipo: "parcela" }], sinalDeCompra: true, leitura },
            { buscaId: busca!.id, posicao: 4, url: "https://hofpro.com.br/", dominio: "hofpro.com.br", titulo: "HOF Pro", tipo: "captura", statusLeitura: "falhou", erro: "A página não abriu." },
            { buscaId: outraBusca!.id, posicao: 1, url: "https://intrusa.com.br/", dominio: "intrusa.com.br", titulo: "Intrusa", tipo: "venda_direta", statusLeitura: "lida", texto: TEXTO_SECRETO },
          ])
          .returning()
        const [pedido] = await db.insert(schema.pedidos).values({ espacoId: ESPACO_PADRAO, tipo: "site", termo: "cursohof.com.br", limite: 15, semLeitura: true, status: "coletado" }).returning()
        const [perfil] = await db.insert(schema.perfis).values({ espacoId: ESPACO_PADRAO, plataforma: "meta_ads", usuario: "101", nome: "Anunciante" }).returning()
        const dados = (destino: string, inicio: string, ativo: boolean) => ({ pageId: "101", pageName: "Anunciante", pageUrl: null, inicio, fim: null, ativo, plataformas: [], destino, dominio: "cursohof.com.br", dominioExibido: null, titulo: "t", texto: "x", cta: "", formatoMeta: null, duplicados: 1, grupoId: null })
        const pubs = await db
          .insert(schema.publicacoes)
          .values([
            { espacoId: ESPACO_PADRAO, perfilId: perfil!.id, externoId: "a1", formato: "video", anuncio: dados("https://cursohof.com.br/oferta", "2026-06-01T00:00:00Z", true), statusLeitura: "sem_leitor" },
            { espacoId: ESPACO_PADRAO, perfilId: perfil!.id, externoId: "a2", formato: "imagem", anuncio: dados("https://cursohof.com.br/oferta", "2026-09-20T00:00:00Z", true), statusLeitura: "sem_leitor" },
            { espacoId: ESPACO_PADRAO, perfilId: perfil!.id, externoId: "a3", formato: "carrossel", anuncio: dados("https://cursohof.com.br/outra", "2026-08-01T00:00:00Z", false), statusLeitura: "sem_leitor" },
          ])
          .returning()
        await db.insert(schema.pedidoAnuncios).values(pubs.map((p, i) => ({ pedidoId: pedido!.id, publicacaoId: p.id, posicao: i })))
        const [funil] = await db
          .insert(schema.funis)
          .values({ espacoId: ESPACO_PADRAO, termo: "curso de hof", pais: "br", opcoes: { concorrentes: 3, anuncios: true, anunciosPorConcorrente: 15, lerPaginas: true, sintese: true }, estado: "pronto", etapa: "sintetizando", buscaId: busca!.id, sinteseStatus: "pronta", estimativaUsd: "0.5", concluidoEm: new Date(), sintese: { modelo: "m", geradaEm: "2026-10-05T12:00:00.000Z", concorrentes: [{ indice: 1, dominio: "cursohof.com.br" }], padroes: [{ titulo: "t", descricao: "d", paginas: [1], confianca: "baixa" }], diferenciais: [], ressalvas: ["r"] } })
          .returning()
        await db.insert(schema.funilConcorrentes).values([
          { funilId: funil!.id, dominio: "cursohof.com.br", posicao: 1, paginaId: p1!.id, pedidoId: pedido!.id, ordem: 0 },
          { funilId: funil!.id, dominio: "hofpro.com.br", posicao: 4, paginaId: p2!.id, pedidoId: null, ordem: 1 },
          // a página dela é de outra busca: o mapa nunca a mostra
          { funilId: funil!.id, dominio: "intrusa.com.br", posicao: 9, paginaId: intrusa!.id, pedidoId: null, ordem: 2 },
        ])
        return { id: funil!.id, buscaId: busca!.id, paginaId: p1!.id }
      }

      it("página, destinos, anúncios e caminho de cada concorrente; o print vai por endereço da Pesquisa e nunca por caminho de arquivo", async () => {
        const { id, buscaId, paginaId } = await funilComMapa()
        const resposta = await pedir(`/funis/${id}`)
        expect(resposta.status).toBe(200)
        const texto = JSON.stringify(await resposta.clone().json())
        expect(texto).not.toContain("segredo-do-print")
        expect(texto).not.toContain("texto-secreto-da-pagina")
        const d = await json<{ funil: { buscaId: string }; concorrentes: Record<string, any>[]; sintese: { concorrentes: unknown[]; padroes: unknown[]; modelo: string; geradaEm: string; ressalvas: string[] } }>(resposta)

        const [hof, pro, intrusa] = d.concorrentes
        expect(d.concorrentes.map((c) => [c.indice, c.dominio, c.posicao])).toEqual([[1, "cursohof.com.br", 1], [2, "hofpro.com.br", 4], [3, "intrusa.com.br", 9]])
        expect(hof!.pagina).toMatchObject({
          id: paginaId,
          url: "https://cursohof.com.br/",
          titulo: "Curso HOF",
          tipo: "venda_direta",
          statusLeitura: "lida",
          leitura: { promessa: "Aprenda HOF", oferta: "Curso", preco: "12x de R$ 97", secoes: [{ funcao: "gancho", titulo: "Aprenda HOF" }], chamadas: [{ texto: "Quero", destino: "formulario" }] },
          precos: [{ texto: "R$ 97", valorCentavos: 9700, tipo: "parcela" }],
          sinalDeCompra: true,
          temCaptura: true,
          capturaUrl: `/api/buscas-google/${buscaId}/paginas/${paginaId}/captura`,
        })
        expect(hof!.destinos).toEqual({ checkout: [{ plataforma: "Hotmart", url: "https://pay.hotmart.com/A" }], whatsapp: ["https://wa.me/5511999998888"], redes: [{ rede: "instagram", url: "https://instagram.com/cursohof" }] })
        expect(hof!.anuncios).toMatchObject({ status: "coletado", total: 3, ativos: 2, formatos: { video: 1, imagem: 1, carrossel: 1 }, destinoMaisComum: "cursohof.com.br/oferta" })
        expect(hof!.anuncios.diasDoMaisAntigo).toBeGreaterThan(100)
        // a chamada dela leva a um formulário
        expect(hof!.caminho).toEqual(["anuncio", "pagina", "checkout", "whatsapp", "formulario", "redes"])

        // a página que não abriu fica sem leitura e sem destinos, e sem pedido não há anúncios
        expect(pro!.pagina).toMatchObject({ aberta: false, statusLeitura: "falhou", erro: "A página não abriu.", leitura: null, temCaptura: false, capturaUrl: null })
        expect(pro!.destinos).toEqual({ checkout: [], whatsapp: [], redes: [] })
        expect(pro!.anuncios).toBeNull()
        expect(pro!.caminho).toEqual([])
        // a página de outra busca nunca entra
        expect(intrusa!.pagina).toBeNull()
        expect(intrusa!.caminho).toEqual([])

        expect(d.funil.buscaId).toBe(buscaId)
        expect(d.sintese).toMatchObject({ modelo: "m", ressalvas: ["r"], concorrentes: [{ indice: 1, dominio: "cursohof.com.br" }] })
      })

      it("o print sai pela rota da Pesquisa, no endereço que o mapa dá", async () => {
        const { id } = await funilComMapa()
        const { mkdir, writeFile } = await import("node:fs/promises")
        const { join } = await import("node:path")
        await mkdir(join(process.env.STORAGE_DIR!, "paginas"), { recursive: true })
        const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from("print de teste")])
        await writeFile(join(process.env.STORAGE_DIR!, "paginas/segredo-do-print.jpg"), jpeg)
        const d = await json<{ concorrentes: { pagina: { capturaUrl: string } | null }[] }>(await pedir(`/funis/${id}`))
        const imagem = await pedir(d.concorrentes[0]!.pagina!.capturaUrl.replace(/^\/api/, ""))
        expect(imagem.status).toBe(200)
        expect(imagem.headers.get("content-type")).toBe("image/jpeg")
        expect(Buffer.from(await imagem.arrayBuffer()).equals(jpeg)).toBe(true)
      })
    })
  })

  describe("DELETE /funis/:id", () => {
    it("tira o funil e os concorrentes dele, mas a Pesquisa guarda a busca, as páginas e os pedidos", async () => {
      const [busca] = await db.insert(schema.buscasGoogle).values({ espacoId: ESPACO_PADRAO, termo: "x", pais: "br", idioma: "pt", resultados: 10, status: "buscado" }).returning()
      const [pagina] = await db.insert(schema.paginasGoogle).values({ buscaId: busca!.id, posicao: 1, url: "https://loja-a.com.br/", dominio: "loja-a.com.br" }).returning()
      const id = (await criar()).corpo.id!
      await db.update(schema.funis).set({ buscaId: busca!.id }).where(eq(schema.funis.id, id))
      await db.insert(schema.funilConcorrentes).values({ funilId: id, dominio: "loja-a.com.br", posicao: 1, paginaId: pagina!.id, ordem: 0 })

      expect((await pedir(`/funis/${id}`, { method: "DELETE" })).status).toBe(200)
      expect(await db.select().from(schema.funis)).toHaveLength(0)
      expect(await db.select().from(schema.funilConcorrentes)).toHaveLength(0)
      expect(await db.select().from(schema.buscasGoogle)).toHaveLength(1)
      expect(await db.select().from(schema.paginasGoogle)).toHaveLength(1)
      expect((await pedir(`/funis/${id}`, { method: "DELETE" })).status).toBe(404)
      expect((await pedir(`/funis/${id}`)).status).toBe(404)
    })
  })
})
