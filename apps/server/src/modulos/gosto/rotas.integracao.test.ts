/**
 * As rotas do Meu gosto, de ponta a ponta: API e banco de verdade, com a exportação do Instagram INVENTADA (fixture.ts). Para cada rota:
 * o caminho que dá certo, os erros em português e o outro projeto (que nunca enxerga nem mexe no que é do primeiro).
 * Nada aqui chama o Apify nem o Jev: as duas tarefas que os POSTs enfileiram não rodam (o que elas fazem está em tarefas.integracao.test.ts).
 * Como rodar: veja testes/ajuda-integracao.ts.
 */
import { Hono } from "hono"
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import { bancoLigado, exigirBancoDeTeste, iniciarApp, limparTabelas, noProjeto } from "../../testes/ajuda-integracao"
import { em, montarZipDeTeste, posicaoDoRegistroCentral, zipDaExportacao, zipGrande, ESPERADO, quebrarTudo, itemDeAtividade } from "./fixture"

exigirBancoDeTeste()

// Nenhum teste fala com um serviço de verdade: as chaves que o ambiente desta máquina tiver não valem aqui.
for (const nome of ["OPENROUTER_API_KEY", "TYPESAFE_API_KEY", "JEV_API_KEY", "APIFY_TOKEN", "IZI_API_KEY"]) delete process.env[nome]

// Mesmo que uma rota tentasse sair para a internet, daria erro aqui.
vi.mock("../../providers/apify", () => ({ chamar: vi.fn(), esperarColeta: vi.fn(), baixarItens: vi.fn() }))
vi.mock("../../providers/jev", async (original) => ({ ...(await original<typeof import("../../providers/jev")>()), chamarJev: vi.fn() }))

const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaa0901"
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbb0901"
const TABELAS = ["gosto_itens", "gosto_contas", "gosto_arquivos", "perfis", "acompanhados", "etiquetas", "tarefas", "custos"]

describe.skipIf(!bancoLigado)("Meu gosto: rotas", () => {
  let app: Awaited<ReturnType<typeof iniciarApp>>["app"]
  let db: Awaited<ReturnType<typeof iniciarApp>>["db"]
  let schema: typeof import("./schema") & typeof import("../../db/schema")
  let segredos: typeof import("../../segredos")
  let ajustes: typeof import("../../ajustes")
  let zipLib: typeof import("./zip")
  let drizzle: typeof import("drizzle-orm")
  let limitesOriginais: { arquivoBytes: number; jsonBytes: number; totalBytes: number }
  let importador: typeof import("./importar")
  let limitesDaImportacaoOriginais: { itens: number; contas: number; chaves: number }

  const json = async <T = Record<string, unknown>>(r: Response) => (await r.json()) as T
  const como = (projeto: string) => (caminho: string, init: RequestInit = {}) =>
    app.request(`/api${caminho}`, { ...init, headers: { Host: "localhost", "Content-Type": "application/json", "X-Projeto": projeto, ...init.headers } })
  const comoA = como(A)
  const comoB = como(B)
  const patch = (usado: typeof comoA, caminho: string, corpo: unknown) => usado(caminho, { method: "PATCH", body: JSON.stringify(corpo) })
  const post = (usado: typeof comoA, caminho: string, corpo?: unknown) => usado(caminho, { method: "POST", body: corpo === undefined ? undefined : JSON.stringify(corpo) })

  /** Sobe um arquivo pelo multipart, como a tela faz. */
  const enviar = (projeto: string, conteudo: Buffer | string, nome = "instagram-teste.zip", campo = "arquivo") => {
    const form = new FormData()
    form.set(campo, new File([typeof conteudo === "string" ? Buffer.from(conteudo) : conteudo], nome, { type: "application/zip" }))
    return app.request("/api/gosto/importar", { method: "POST", body: form, headers: { Host: "localhost", "X-Projeto": projeto } })
  }
  const importar = async (projeto = A, zip: Buffer = zipDaExportacao()) => {
    const r = await enviar(projeto, zip)
    expect(r.status, JSON.stringify(await r.clone().json())).toBe(200)
    return json<{ arquivoId: string; itens: { total: number; novos: number }; contas: { total: number; novas: number }; periodo: { inicio: string; fim: string }; ignorados: string[] }>(r)
  }
  const contaDe = async (projeto: string, usuario: string) => {
    const [linha] = await db.select().from(schema.gostoContas).where(drizzle.and(drizzle.eq(schema.gostoContas.espacoId, projeto), drizzle.eq(schema.gostoContas.usuario, usuario)))
    return linha!
  }
  const contas = async (projeto = A, consulta = "") => json<{ contas: { id: string; usuario: string; seguidores: number | null; classe: string | null; decisao: string | null; sugestao: string | null; motivos: string[]; pontos: number; interacoes: number }[]; total: number }>(await como(projeto)(`/gosto/contas${consulta}`))
  const contagemDe = async (tabela: string, projeto: string) => ((await db.execute(drizzle.sql.raw(`select count(*)::int as n from ${tabela} where espaco_id = '${projeto}'`))) as unknown as { n: number }[])[0]!.n

  beforeAll(async () => {
    ;({ app, db } = await iniciarApp(["pesquisa", "gosto"]))
    schema = { ...(await import("../../db/schema")), ...(await import("./schema")) }
    segredos = await import("../../segredos")
    ajustes = await import("../../ajustes")
    zipLib = await import("./zip")
    limitesOriginais = { ...zipLib.LIMITES }
    importador = await import("./importar")
    limitesDaImportacaoOriginais = { ...importador.LIMITES_DA_IMPORTACAO }
    drizzle = await import("drizzle-orm")
    await limparTabelas(TABELAS)
    await db.execute(drizzle.sql`delete from espacos where id in (${A}, ${B})`)
    await db.execute(drizzle.sql`insert into espacos (id, nome) values (${A}, 'Projeto A do Meu gosto'), (${B}, 'Projeto B do Meu gosto')`)
  })

  afterAll(async () => {
    await limparTabelas(TABELAS)
    await db.execute(drizzle.sql`delete from espacos where id in (${A}, ${B})`)
  })

  beforeEach(async () => {
    await limparTabelas(TABELAS)
    await ajustes.definirOrcamentoUsdDia(1000)
    await segredos.removerSegredo("apify")
    await segredos.removerSegredo("jev")
    Object.assign(zipLib.LIMITES, limitesOriginais)
    Object.assign(importador.LIMITES_DA_IMPORTACAO, limitesDaImportacaoOriginais)
  })

  it("a migração do módulo está registrada e as três tabelas existem, com o único de cada uma", async () => {
    const { migracoesAplicadas } = await import("../../migrador")
    expect((await migracoesAplicadas()).gosto).toContain("0001_gosto.sql")
    const indices = (await db.execute(drizzle.sql`select indexname from pg_indexes where tablename like 'gosto_%' order by indexname`)) as unknown as { indexname: string }[]
    expect(indices.map((i) => i.indexname)).toEqual(expect.arrayContaining(["gosto_contas_usuario_unico", "gosto_itens_unico", "gosto_itens_conta_idx", "gosto_arquivos_espaco_idx"]))
    const fks = (await db.execute(drizzle.sql`select conname from pg_constraint where contype = 'f' and conname like 'gosto_%' order by conname`)) as unknown as { conname: string }[]
    expect(fks.map((f) => f.conname)).toEqual(["gosto_arquivos_espaco_id_espacos_id_fk", "gosto_contas_espaco_id_espacos_id_fk", "gosto_itens_conta_id_gosto_contas_id_fk", "gosto_itens_espaco_id_espacos_id_fk"])
  })

  // ---- POST /gosto/importar ----------------------------------------------------------------------------------------------------

  describe("POST /gosto/importar", () => {
    it("importa a exportação inventada: itens, contas, período, ignorados em palavras, e as contagens e os pontos de cada conta", async () => {
      const r = await importar()
      expect(r.itens).toEqual({ total: ESPERADO.total, novos: ESPERADO.total })
      expect(r.contas).toEqual({ total: ESPERADO.contas, novas: ESPERADO.contas })
      expect(r.periodo).toEqual({ inicio: "2026-08-20T12:00:00.000Z", fim: "2026-10-02T09:00:00.000Z" })
      expect(r.ignorados.sort()).toEqual(["1 comentário sem a conta dona da publicação.", "1 interação repetida (a mesma publicação, a mesma ação), contada uma vez só.", "2 itens sem a conta dona da publicação."].sort())
      expect(r.arquivoId).toMatch(/^[0-9a-f-]{36}$/)

      const maria = await contaDe(A, "maria.exemplo")
      expect(maria).toMatchObject({ nome: "Maria Exemplo | Marketing", contagens: { curtida: 2, salvo: 1, comentario: 1 }, pontos: "9.50", seguidores: null, decisao: null })
      expect(maria.ultimaInteracao).toEqual(new Date("2026-09-20T12:00:00Z"))
      expect(await contaDe(A, "ana.amiga")).toMatchObject({ contagens: { story_curtido: 6, comentario: 1 }, pontos: "11.50" })
      expect(await contaDe(A, "joao.silva")).toMatchObject({ nome: "João Silva", contagens: { curtida: 1, salvo: 1, video_assistido: 1, comentario: 1 }, pontos: "8.00" })
      expect(await contaDe(A, "criador.famoso")).toMatchObject({ contagens: { visto: 2 }, pontos: "2.00" })
      expect(await contagemDe("gosto_itens", A)).toBe(ESPERADO.total)
    })

    it("guarda o histórico da importação (nome, tamanho e totais), e o zip nunca é guardado nem o texto dos comentários", async () => {
      const zip = zipDaExportacao()
      const r = await enviar(A, zip, "C:\\Downloads\\instagram-maria-2026.zip")
      expect(r.status).toBe(200)
      const [arquivo] = await db.select().from(schema.gostoArquivos)
      expect(arquivo).toMatchObject({ espacoId: A, nome: "instagram-maria-2026.zip", tamanhoBytes: zip.length, itensTotal: ESPERADO.total, itensNovos: ESPERADO.total })
      expect(arquivo!.periodoInicio).toEqual(new Date("2026-08-20T12:00:00Z"))
      const tudo = JSON.stringify(await db.select().from(schema.gostoItens))
      for (const texto of ["Adorei a dica", "Muito bom", "Que lindo", "ninguém sabe"]) expect(tudo).not.toContain(texto)
      // os comentários entram só como "comentou, onde e quando"
      const comentarios = await db.select().from(schema.gostoItens).where(drizzle.eq(schema.gostoItens.tipo, "comentario"))
      expect(comentarios).toHaveLength(3)
      for (const c of comentarios) expect(c).toMatchObject({ legenda: "", hashtags: [] })
      // a chave do comentário é o instante e o dono, nunca algo derivado do texto
      expect(comentarios.map((c) => c.url).sort()).toEqual(
        [`comentario:${em("2026-09-15T14:00:00Z")}:maria.exemplo:0`, `comentario:${em("2026-09-17T14:00:00Z")}:joao.silva:0`, `comentario:${em("2026-09-18T14:00:00Z")}:ana.amiga:0`].sort(),
      )
    })

    it("guarda legenda e hashtags já com a acentuação certa", async () => {
      await importar()
      const [post] = await db.select().from(schema.gostoItens).where(drizzle.and(drizzle.eq(schema.gostoItens.tipo, "curtida"), drizzle.eq(schema.gostoItens.url, "https://www.instagram.com/p/CBBB222/")))
      expect(post).toMatchObject({ formato: "post", legenda: "Há 14 anos eu comecei do zero 😀 e hoje ensino o que aprendi", hashtags: ["empreendedorismo", "conteúdo"], classificacao: null, classificandoEm: null })
    })

    it("é idempotente: importar de novo o mesmo arquivo não duplica nada", async () => {
      await importar()
      const segunda = await importar()
      expect(segunda.itens).toEqual({ total: ESPERADO.total, novos: 0 })
      expect(segunda.contas).toEqual({ total: ESPERADO.contas, novas: 0 })
      expect(await contagemDe("gosto_itens", A)).toBe(ESPERADO.total)
      expect(await contagemDe("gosto_contas", A)).toBe(ESPERADO.contas)
      // cada importação é uma linha no histórico
      expect(await contagemDe("gosto_arquivos", A)).toBe(2)
      expect(await contaDe(A, "maria.exemplo")).toMatchObject({ contagens: { curtida: 2, salvo: 1, comentario: 1 }, pontos: "9.50" })
    })

    it("reimportar preserva a decisão da pessoa, os seguidores lidos e a classificação, e recalcula as contagens a partir dos itens", async () => {
      await importar()
      const maria = await contaDe(A, "maria.exemplo")
      await db.update(schema.gostoContas).set({ decisao: "ignorar", decididaEm: new Date(), seguidores: 4200, seguidoresEm: new Date(), seguidoresStatus: "ok", empresa: true, nome: "Nome do Apify" }).where(drizzle.eq(schema.gostoContas.id, maria.id))
      const classificacao = { natureza: "ensina", labels: { tema: { valor: "dica_pratica", confianca: 0.9 } }, modelo: "jev-teste" }
      await db.update(schema.gostoItens).set({ classificacao, classificadoEm: new Date(), classificandoEm: new Date() }).where(drizzle.eq(schema.gostoItens.url, "https://www.instagram.com/reel/CCCC333/"))
      // contagens estragadas à mão: o recálculo vem dos itens, nunca soma por cima
      await db.update(schema.gostoContas).set({ contagens: { curtida: 99 }, pontos: "999.00" }).where(drizzle.eq(schema.gostoContas.id, maria.id))

      const segunda = await importar()
      expect(segunda.itens.novos).toBe(0)
      expect(await contaDe(A, "maria.exemplo")).toMatchObject({ decisao: "ignorar", seguidores: 4200, seguidoresStatus: "ok", empresa: true, nome: "Nome do Apify", contagens: { curtida: 2, salvo: 1, comentario: 1 }, pontos: "9.50" })
      const [cccc] = await db.select().from(schema.gostoItens).where(drizzle.eq(schema.gostoItens.url, "https://www.instagram.com/reel/CCCC333/"))
      expect(cccc!.classificacao).toEqual(classificacao)
      expect(cccc!.classificandoEm).not.toBeNull()
    })

    it("um arquivo novo soma o que é novo: itens e contas novos entram, os de antes ficam, e a data mais recente vale", async () => {
      await importar()
      const novo = {
        "instagram-teste/your_instagram_activity/likes/liked_posts.json": [
          itemDeAtividade({ quando: "2026-10-05T12:00:00Z", url: "https://www.instagram.com/reel/CAAA111/", legenda: "Como cobrar mais caro sem perder clientes\nUm passo a passo curto, sem enrolação", hashtags: ["MarketingDigital"], dono: { usuario: "maria.exemplo", nome: "Maria Exemplo | Marketing" } }),
          itemDeAtividade({ quando: "2026-10-04T12:00:00Z", url: "https://www.instagram.com/reel/CNOVA01/", legenda: "Um conteúdo novo, de uma conta nova", hashtags: [], dono: { usuario: "conta.nova", nome: "Conta Nova" } }),
        ],
      }
      const r = await importar(A, montarZipDeTeste(Object.entries(novo).map(([nome, c]) => ({ nome, dados: JSON.stringify(quebrarTudo(c)) }))))
      expect(r.itens).toEqual({ total: 2, novos: 1 })
      expect(r.contas).toEqual({ total: 2, novas: 1 })
      expect(await contagemDe("gosto_itens", A)).toBe(ESPERADO.total + 1)
      expect(await contagemDe("gosto_contas", A)).toBe(ESPERADO.contas + 1)
      expect((await contaDe(A, "maria.exemplo")).ultimaInteracao).toEqual(new Date("2026-10-05T12:00:00Z"))
      expect(await contaDe(A, "conta.nova")).toMatchObject({ contagens: { curtida: 1 }, pontos: "2.00" })
    })

    it("roda a sugestão de todas as contas no fim: quem curte os stories e comentou vira relação, com os motivos", async () => {
      await importar()
      expect(await contaDe(A, "ana.amiga")).toMatchObject({ sugestao: "relacao", sugestaoMotivos: ["curte_os_stories", "voce_comentou"], decisao: null })
      expect(await contaDe(A, "maria.exemplo")).toMatchObject({ sugestao: null, sugestaoMotivos: [] })
    })

    it.each([
      ["sem o campo arquivo", async () => enviar(A, zipDaExportacao(), "x.zip", "outro"), 400, /campo "arquivo"/],
      ["o que não é zip", async () => enviar(A, "isto é só um texto, não um zip de verdade", "texto.zip"), 400, /não é um \.zip/],
      ["um arquivo vazio", async () => enviar(A, Buffer.alloc(0), "vazio.zip"), 400, /não é um \.zip/],
      ["um zip sem arquivos de atividade", async () => enviar(A, montarZipDeTeste([{ nome: "outra/coisa.json", dados: "{}" }])), 400, /Não achei arquivos de atividade.*JSON/],
      ["um zip vazio", async () => enviar(A, montarZipDeTeste([])), 400, /Não achei arquivos de atividade/],
      ["uma exportação em HTML", async () => enviar(A, montarZipDeTeste([{ nome: "x/your_instagram_activity/likes/liked_posts.html", dados: "<html></html>" }, { nome: "x/start_here.html", dados: "<html></html>" }])), 400, /veio em HTML.*formato JSON/],
      ["um zip só com arquivos de atividade que não têm interação legível", async () => enviar(A, montarZipDeTeste([{ nome: "x/likes/liked_posts.json", dados: "[]" }])), 400, /nenhuma interação que eu consiga ler/],
      ["um zip com caminho suspeito", async () => enviar(A, montarZipDeTeste([{ nome: "../fora.json", dados: "{}" }])), 400, /caminhos suspeitos/],
      ["um zip corrompido", async () => enviar(A, (() => { const z = Buffer.from(zipDaExportacao()); z.writeUInt32LE(0xdeadbeef, posicaoDoRegistroCentral(z, 0) + 16); return z })()), 400, /cortado ou corrompido/],
      ["um zip cortado no meio do download", async () => enviar(A, zipDaExportacao().subarray(0, 300)), 400, /cortado ou corrompido/],
      ["um zip do formato antigo (string_list_data), que o app não lê", async () => enviar(A, montarZipDeTeste([{ nome: "x/likes/liked_posts.json", dados: JSON.stringify({ likes_media_likes: [{ title: "maria", string_list_data: [{ href: "https://www.instagram.com/p/OLD/", timestamp: 1 }] }] }) }])), 400, /formato antigo do Instagram.*Exporte de novo.*JSON/],
    ])("recusa em português claro: %s", async (_nome, fazer, status, mensagem) => {
      const r = await fazer()
      expect(r.status).toBe(status)
      expect((await json<{ erro: string }>(r)).erro).toMatch(mensagem)
      expect(await contagemDe("gosto_itens", A)).toBe(0)
      expect(await contagemDe("gosto_arquivos", A)).toBe(0)
    })

    it("recusa o que passa do limite de 150 MB com a mensagem de escolher só \"Suas atividades\" (limite baixado só para o teste)", async () => {
      const zip = zipDaExportacao()
      zipLib.LIMITES.arquivoBytes = zip.length - 1
      const r = await enviar(A, zip)
      expect(r.status).toBe(413)
      expect((await json<{ erro: string }>(r)).erro).toMatch(/grande demais.*Suas atividades no Instagram.*JSON/)
      expect(await contagemDe("gosto_arquivos", A)).toBe(0)
    })

    it("recusa pelo tamanho do corpo antes de ler, quando ele passa do limite com folga", async () => {
      zipLib.LIMITES.arquivoBytes = 1000
      const r = await enviar(A, Buffer.alloc(2 * 1024 * 1024, 1), "gigante.zip")
      expect(r.status).toBe(413)
      expect((await json<{ erro: string }>(r)).erro).toMatch(/grande demais/)
    })

    it("recusa logo pelo Content-Length que o navegador manda, sem ler o corpo", async () => {
      const form = new FormData()
      form.set("arquivo", new File([zipDaExportacao()], "x.zip"))
      const r = await app.request("/api/gosto/importar", { method: "POST", body: form, headers: { Host: "localhost", "X-Projeto": A, "Content-Length": String(zipLib.LIMITES.arquivoBytes + 5 * 1024 * 1024) } })
      expect(r.status).toBe(413)
      expect((await json<{ erro: string }>(r)).erro).toMatch(/grande demais/)
      expect(await contagemDe("gosto_arquivos", A)).toBe(0)
    })

    it("um ZIP64, mesmo pequeno, diz que o formato não é lido (e não que o arquivo é grande demais); um JSON de dentro grande demais é grande demais", async () => {
      const zip64 = Buffer.from(zipDaExportacao())
      zip64.writeUInt16LE(0xffff, zip64.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06])) + 10)
      expect(zip64.length).toBeLessThan(1024 * 1024)
      const r = await enviar(A, zip64)
      expect(r.status).toBe(400)
      const { erro } = await json<{ erro: string }>(r)
      expect(erro).toMatch(/formato \(ZIP64\) que o app não lê/)
      expect(erro).not.toMatch(/grande demais/)

      zipLib.LIMITES.jsonBytes = 200
      const grande = await enviar(A, zipDaExportacao())
      expect(grande.status).toBe(413)
      expect((await json<{ erro: string }>(grande)).erro).toMatch(/grande demais/)
    })

    it("zip hostil pequeno: 150 mil itens vazios passam do teto de 100 mil e são recusados rápido, com a mensagem do limite", async () => {
      const hostil = montarZipDeTeste([{ nome: "x/your_instagram_activity/likes/liked_posts.json", dados: `[${Array.from({ length: 150_000 }, () => "{}").join(",")}]` }])
      expect(hostil.length).toBeLessThan(200 * 1024)
      const inicio = Date.now()
      const r = await enviar(A, hostil)
      expect(Date.now() - inicio).toBeLessThan(3000)
      expect(r.status).toBe(413)
      expect((await json<{ erro: string }>(r)).erro).toBe("Este arquivo tem interações demais para importar de uma vez (o limite é 100.000). Na exportação do Instagram, escolha um período menor.")
      for (const tabela of ["gosto_itens", "gosto_contas", "gosto_arquivos"]) expect(await contagemDe(tabela, A), tabela).toBe(0)
    })

    it("contas demais para uma importação (teto baixado só para o teste) é 413 com a mensagem do limite, sem gravar nada", async () => {
      importador.LIMITES_DA_IMPORTACAO.contas = 3
      const r = await enviar(A, zipDaExportacao())
      expect(r.status).toBe(413)
      expect((await json<{ erro: string }>(r)).erro).toBe("Este arquivo tem contas demais para importar de uma vez (o limite é 3). Na exportação do Instagram, escolha um período menor.")
      expect(await contagemDe("gosto_contas", A)).toBe(0)
    })

    it("um arquivo com 2.500 itens e 1.000 contas importa em blocos e é idempotente", async () => {
      const itens = Array.from({ length: 2500 }, (_, i) => itemDeAtividade({ quando: "2026-09-01T10:00:00Z", url: `https://www.instagram.com/reel/M${i}/`, legenda: `Legenda do item número ${i}`, hashtags: ["lote"], dono: { usuario: `conta.${i % 1000}`, nome: `Conta ${i % 1000}` } }))
      const r = await importar(A, montarZipDeTeste([{ nome: "x/your_instagram_activity/likes/liked_posts.json", dados: JSON.stringify(quebrarTudo(itens)) }]))
      expect(r.itens).toEqual({ total: 2500, novos: 2500 })
      expect(r.contas).toEqual({ total: 1000, novas: 1000 })
      expect(await contaDe(A, "conta.7")).toMatchObject({ contagens: { curtida: 3 }, pontos: "6.00" })
      // reimportar não duplica nada e deixa as mesmas contagens
      expect((await importar(A, montarZipDeTeste([{ nome: "x/your_instagram_activity/likes/liked_posts.json", dados: JSON.stringify(quebrarTudo(itens)) }]))).itens.novos).toBe(0)
      expect(await contaDe(A, "conta.7")).toMatchObject({ contagens: { curtida: 3 }, pontos: "6.00" })
    })

    it("um corpo que não é multipart é um pedido sem arquivo (400), não um erro do servidor", async () => {
      const r = await comoA("/gosto/importar", { method: "POST", body: JSON.stringify({ arquivo: "oi" }) })
      expect(r.status).toBe(400)
      expect((await json<{ erro: string }>(r)).erro).toMatch(/campo "arquivo"/)
    })

    it("um JSON de atividade ilegível entra em ignorados com o nome do arquivo, e o resto é importado", async () => {
      const r = await importar(A, zipDaExportacao({ "instagram-teste/your_instagram_activity/comments/post_comments_2.json": "{ não é json" }))
      expect(r.itens.total).toBe(ESPERADO.total)
      expect(r.ignorados).toContain("post_comments_2.json: não consegui ler este arquivo.")
    })

    it("importar ao mesmo tempo que outras escritas em várias contas termina sem travar nem dar deadlock", async () => {
      await importar()
      const dados = await import("./dados")
      const respostas = await Promise.all([
        enviar(A, zipDaExportacao()),
        post(comoA, "/gosto/contas/decisao", { aceitarSugestoes: true }),
        noProjeto(() => dados.recalcularSugestoes(), A),
        enviar(A, zipDaExportacao()),
        noProjeto(() => dados.recalcularSugestoes(), A),
        comoA("/gosto/contas"),
      ])
      expect(respostas.filter((r) => r instanceof Response).map((r) => (r as Response).status)).toEqual([200, 200, 200, 200])
      expect(await contagemDe("gosto_itens", A)).toBe(ESPERADO.total)
      expect(await contagemDe("gosto_contas", A)).toBe(ESPERADO.contas)
    })

    it("reimportar com a publicação em outro dono: o item muda de conta, as duas contas são recalculadas, e a que ficou sem item e sem decisão some", async () => {
      await importar()
      // o joão tem uma decisão da pessoa; a loja do bairro, não
      await db.update(schema.gostoContas).set({ decisao: "interesse", decididaEm: new Date() }).where(drizzle.eq(schema.gostoContas.usuario, "joao.silva"))
      const antesDoJoao = (await contaDe(A, "joao.silva")).contagens
      const novo = [
        // a reel da maria agora é da ana
        itemDeAtividade({ quando: "2026-09-10T12:00:00Z", url: "https://www.instagram.com/reel/CCCC333/", legenda: "Mito: precisa de muito dinheiro para anunciar", dono: { usuario: "ana.amiga", nome: "Ana Amiga" } }),
        // a única curtida da loja do bairro agora é do joão
        itemDeAtividade({ quando: "2026-09-12T12:00:00Z", url: "https://www.instagram.com/p/CDDD444/", legenda: "Promoção da semana: leve 2 e pague 1", dono: { usuario: "joao.silva", nome: "João Silva" } }),
        // e uma curtida nova, de uma conta nova
        itemDeAtividade({ quando: "2026-09-14T12:00:00Z", url: "https://www.instagram.com/reel/CNOVA02/", legenda: "Uma curtida nova de uma conta nova", dono: { usuario: "conta.nova", nome: "Conta Nova" } }),
      ]
      const r = await importar(A, montarZipDeTeste([{ nome: "x/your_instagram_activity/likes/liked_posts.json", dados: JSON.stringify(quebrarTudo(novo)) }]))
      expect(r.itens).toEqual({ total: 3, novos: 1 })
      expect(r.contas).toEqual({ total: 3, novas: 1 })

      const [cccc] = await db.select().from(schema.gostoItens).where(drizzle.and(drizzle.eq(schema.gostoItens.url, "https://www.instagram.com/reel/CCCC333/"), drizzle.eq(schema.gostoItens.tipo, "curtida")))
      expect(cccc!.contaId).toBe((await contaDe(A, "ana.amiga")).id)
      // a maria perdeu a curtida da CCCC333 (ficou com a da CAAA111): contagens e pontos refeitos
      expect(await contaDe(A, "maria.exemplo")).toMatchObject({ contagens: { curtida: 1, salvo: 1, comentario: 1 }, pontos: "7.50" })
      expect(await contaDe(A, "ana.amiga")).toMatchObject({ contagens: { story_curtido: 6, comentario: 1, curtida: 1 }, pontos: "13.50" })
      // o joão ganhou a curtida da CDDD444 e a decisão dele continua
      expect(await contaDe(A, "joao.silva")).toMatchObject({ decisao: "interesse", contagens: { ...antesDoJoao, curtida: 2 } })
      // a loja do bairro perdeu o único item e não tinha decisão: a conta não existe mais
      expect(await db.select().from(schema.gostoContas).where(drizzle.and(drizzle.eq(schema.gostoContas.espacoId, A), drizzle.eq(schema.gostoContas.usuario, "loja.do.bairro")))).toHaveLength(0)
      expect(await contaDe(A, "conta.nova")).toMatchObject({ contagens: { curtida: 1 } })
      // nenhuma conta sobrou sem item: sete antes, menos a loja, mais a conta nova
      expect(await contagemDe("gosto_contas", A)).toBe(ESPERADO.contas)
      const semItem = await db.execute(drizzle.sql`select count(*)::int as n from gosto_contas c where c.espaco_id = ${A} and not exists (select 1 from gosto_itens i where i.conta_id = c.id)`)
      expect((semItem as unknown as { n: number }[])[0]!.n).toBe(0)
    })

    it("a conta que perdeu todos os itens mas tem decisão da pessoa fica, com contagens zeradas", async () => {
      await importar()
      await db.update(schema.gostoContas).set({ decisao: "ignorar", decididaEm: new Date() }).where(drizzle.eq(schema.gostoContas.usuario, "loja.do.bairro"))
      const novo = [itemDeAtividade({ quando: "2026-09-12T12:00:00Z", url: "https://www.instagram.com/p/CDDD444/", legenda: "Promoção da semana: leve 2 e pague 1", dono: { usuario: "joao.silva", nome: "João Silva" } })]
      await importar(A, montarZipDeTeste([{ nome: "x/your_instagram_activity/likes/liked_posts.json", dados: JSON.stringify(quebrarTudo(novo)) }]))
      expect(await contaDe(A, "loja.do.bairro")).toMatchObject({ decisao: "ignorar", contagens: {}, pontos: "0.00", ultimaInteracao: null })
    })

    it("reimportar em duas ordens, pedir a classificação e apagar tudo ao mesmo tempo termina sem deadlock, em várias rodadas", async () => {
      await segredos.guardarSegredo("jev", "chave-do-jev-123")
      const dados = await import("./dados")
      const normal = zipGrande(1500)
      const invertido = zipGrande(1500, { invertido: true })
      await importar(A, normal)
      const statuses: number[] = []
      for (let rodada = 0; rodada < 6; rodada++) {
        // cada rodada começa com os itens livres para um novo pedido
        await db.update(schema.gostoItens).set({ classificandoEm: null }).where(drizzle.eq(schema.gostoItens.espacoId, A))
        await db.delete(schema.tarefas).where(drizzle.eq(schema.tarefas.tipo, "gosto_classificar_item"))
        const respostas = await Promise.all([
          enviar(A, normal),
          enviar(A, invertido),
          post(comoA, "/gosto/classificacao"),
          enviar(A, invertido),
          post(comoA, "/gosto/classificacao"),
          rodada % 2 === 0 ? comoA("/gosto", { method: "DELETE" }) : noProjeto(() => dados.recalcularSugestoes(), A),
        ])
        for (const r of respostas) if (r instanceof Response) statuses.push(r.status)
        // sem apagar de uma rodada para a seguinte, o que sobrou é importado de novo
        await importar(A, normal)
      }
      // 5 respostas por rodada, mais o DELETE das rodadas pares
      expect(statuses.length).toBe(6 * 5 + 3)
      expect(statuses.filter((st) => st >= 500)).toEqual([])
      expect(statuses.every((st) => [200, 202].includes(st))).toBe(true)
    })

    it("o projeto B importa as mesmas contas sem tocar nas do A", async () => {
      await importar(A)
      const maria = await contaDe(A, "maria.exemplo")
      await db.update(schema.gostoContas).set({ decisao: "interesse" }).where(drizzle.eq(schema.gostoContas.id, maria.id))
      const doB = await importar(B)
      expect(doB.itens).toEqual({ total: ESPERADO.total, novos: ESPERADO.total })
      expect(await contagemDe("gosto_itens", A)).toBe(ESPERADO.total)
      expect(await contagemDe("gosto_itens", B)).toBe(ESPERADO.total)
      expect(await contagemDe("gosto_contas", B)).toBe(ESPERADO.contas)
      expect((await contaDe(B, "maria.exemplo")).id).not.toBe(maria.id)
      expect((await contaDe(B, "maria.exemplo")).decisao).toBeNull()
      expect((await contaDe(A, "maria.exemplo")).decisao).toBe("interesse")
    })
  })

  // ---- itens de natureza incerta e a sugestão -------------------------------------------------------------------------------------------

  describe("itens classificados como `incerto`", () => {
    const dados = () => import("./dados")
    const contaCom = async (usuario: string, naturezas: string[], extra: Partial<typeof import("./schema").gostoContas.$inferInsert> = {}) => {
      const [conta] = await db.insert(schema.gostoContas).values({ espacoId: A, usuario, contagens: { curtida: naturezas.length }, pontos: "1", ...extra }).returning()
      for (const [i, natureza] of naturezas.entries()) {
        await db.insert(schema.gostoItens).values({ espacoId: A, contaId: conta!.id, tipo: "curtida", formato: "reel", url: `https://www.instagram.com/reel/${usuario}${i}/`, interagiuEm: new Date("2026-09-10T12:00:00Z"), legenda: "uma legenda longa o bastante", classificacao: { natureza, labels: {}, modelo: "m" }, classificadoEm: new Date() })
      }
      return conta!
    }

    it("saem do denominador do conteúdo pessoal: 2 pessoais e 5 incertos ainda são 100% pessoais (relação), mas 1 pessoal e 2 incertos não bastam", async () => {
      const muitos = await contaCom("dois.pessoais", ["relato_pessoal", "relato_pessoal", "incerto", "incerto", "incerto", "incerto", "incerto"])
      const poucos = await contaCom("um.pessoal", ["relato_pessoal", "incerto", "incerto"])
      await noProjeto(async () => (await dados()).recalcularSugestoes(), A)
      expect(await json<{ id: string }>(await comoA("/gosto/contas?q=dois.pessoais")).then(() => contaDe(A, "dois.pessoais"))).toMatchObject({ id: muitos.id, sugestao: "relacao", sugestaoMotivos: ["conteudo_pessoal"] })
      expect(await contaDe(A, "um.pessoal")).toMatchObject({ id: poucos.id, sugestao: null, sugestaoMotivos: [] })
      const lista = (await contas(A)).contas as unknown as { usuario: string; classificados: number; pessoalPct: number | null }[]
      // `classificados` continua contando todos os itens classificados; a porcentagem é só entre os de natureza definida
      expect(lista.find((c) => c.usuario === "dois.pessoais")).toMatchObject({ classificados: 7, pessoalPct: 100 })
      expect(lista.find((c) => c.usuario === "um.pessoal")).toMatchObject({ classificados: 3, pessoalPct: 100 })
    })

    it("também saem do denominador do conteúdo profissional: 3 itens dão o sinal, 2 mais 1 incerto não", async () => {
      await contaCom("tres.ensinam", ["ensina", "ensina", "ensina"], { contagens: { salvo: 1 } })
      await contaCom("duas.e.uma.incerta", ["ensina", "ensina", "incerto"], { contagens: { salvo: 1 } })
      await contaCom("so.incertos", ["incerto", "incerto", "incerto"], { contagens: { salvo: 1 } })
      await noProjeto(async () => (await dados()).recalcularSugestoes(), A)
      // -1 do conteúdo profissional: interesse
      expect(await contaDe(A, "tres.ensinam")).toMatchObject({ sugestao: "interesse", sugestaoMotivos: ["conteudo_profissional"] })
      expect(await contaDe(A, "duas.e.uma.incerta")).toMatchObject({ sugestao: null })
      expect(await contaDe(A, "so.incertos")).toMatchObject({ sugestao: null })
      expect(((await contas(A)).contas as unknown as { usuario: string; pessoalPct: number | null; classificados: number }[]).find((c) => c.usuario === "so.incertos")).toMatchObject({ classificados: 3, pessoalPct: null })
    })
  })

  // ---- GET /gosto/estado -------------------------------------------------------------------------------------------------------

  describe("GET /gosto/estado", () => {
    it("sem nada importado: arquivo nulo, tudo zerado, nada rodando e as chaves como estão", async () => {
      const e = await json(await comoA("/gosto/estado"))
      expect(e).toEqual({
        arquivo: null,
        resumo: { contas: 0, interesse: 0, relacao: 0, ignorar: 0, semDecisao: 0, comSugestao: 0, comSeguidores: 0, semSeguidoresLidos: 0, recorrentesSemSeguidores: 0, acompanhadas: 0, interesseSemAcompanhar: 0 },
        classificacao: { elegiveis: 0, feitos: 0 },
        trabalhando: { seguidores: false, classificacao: false },
        chaves: { apify: false, jev: false },
      })
    })

    it("depois de importar: o arquivo, o resumo, a classificação e as chaves", async () => {
      await segredos.guardarSegredo("apify", "token-de-teste-123")
      await importar()
      const e = await json<{ arquivo: Record<string, unknown>; resumo: Record<string, number>; classificacao: Record<string, number>; chaves: Record<string, boolean> }>(await comoA("/gosto/estado"))
      expect(e.arquivo).toMatchObject({ nome: "instagram-teste.zip", periodoInicio: "2026-08-20T12:00:00.000Z", periodoFim: "2026-10-02T09:00:00.000Z", itens: ESPERADO.total, contas: ESPERADO.contas })
      expect(typeof e.arquivo.id).toBe("string")
      expect(typeof e.arquivo.importadoEm).toBe("string")
      // ana.amiga tem sugestão de relação; as outras seis não têm nada
      expect(e.resumo).toEqual({ contas: 7, interesse: 0, relacao: 1, ignorar: 0, semDecisao: 6, comSugestao: 1, comSeguidores: 0, semSeguidoresLidos: 7, recorrentesSemSeguidores: 5, acompanhadas: 0, interesseSemAcompanhar: 0 })
      // legendas com 15 caracteres ou mais: 10 de 21 itens
      expect(e.classificacao).toEqual({ elegiveis: 10, feitos: 0 })
      expect(e.chaves).toEqual({ apify: true, jev: false })
    })

    it("o resumo acompanha as decisões, os seguidores lidos e a classificação", async () => {
      await importar()
      const ana = await contaDe(A, "ana.amiga")
      const maria = await contaDe(A, "maria.exemplo")
      const joao = await contaDe(A, "joao.silva")
      await db.update(schema.gostoContas).set({ decisao: "ignorar" }).where(drizzle.eq(schema.gostoContas.id, ana.id))
      await db.update(schema.gostoContas).set({ decisao: "interesse" }).where(drizzle.eq(schema.gostoContas.id, maria.id))
      await db.update(schema.gostoContas).set({ seguidores: 800, seguidoresEm: new Date(), seguidoresStatus: "ok" }).where(drizzle.eq(schema.gostoContas.id, joao.id))
      await db.update(schema.gostoContas).set({ seguidores: null, seguidoresEm: new Date(), seguidoresStatus: "nao_encontrada" }).where(drizzle.eq(schema.gostoContas.usuario, "bia.prima"))
      await db.update(schema.gostoItens).set({ classificacao: { natureza: "ensina", labels: {}, modelo: "m" }, classificadoEm: new Date() }).where(drizzle.eq(schema.gostoItens.url, "https://www.instagram.com/reel/CCCC333/"))
      const e = await json<{ resumo: Record<string, number>; classificacao: Record<string, number> }>(await comoA("/gosto/estado"))
      // ana: decisão ignorar (vence a sugestão de relação); maria: interesse; as outras cinco sem nada
      expect(e.resumo).toEqual({ contas: 7, interesse: 1, relacao: 0, ignorar: 1, semDecisao: 5, comSugestao: 0, comSeguidores: 1, semSeguidoresLidos: 5, recorrentesSemSeguidores: 4, acompanhadas: 0, interesseSemAcompanhar: 1 })
      expect(e.classificacao).toEqual({ elegiveis: 10, feitos: 1 })
    })

    it("trabalhando: há tarefa na fila ou rodando de cada tipo; concluída ou de outro projeto não conta", async () => {
      await db.insert(schema.tarefas).values([
        { espacoId: A, tipo: "gosto_ler_seguidores", carga: {}, status: "rodando" },
        { espacoId: A, tipo: "gosto_classificar_item", carga: {}, status: "concluida" },
        { espacoId: B, tipo: "gosto_classificar_item", carga: {}, status: "pendente" },
      ])
      expect((await json<{ trabalhando: unknown }>(await comoA("/gosto/estado"))).trabalhando).toEqual({ seguidores: true, classificacao: false })
      expect((await json<{ trabalhando: unknown }>(await comoB("/gosto/estado"))).trabalhando).toEqual({ seguidores: false, classificacao: true })
    })

    it("o projeto B não enxerga nada do A", async () => {
      await importar(A)
      const doB = await json<{ arquivo: unknown; resumo: { contas: number } }>(await comoB("/gosto/estado"))
      expect(doB.arquivo).toBeNull()
      expect(doB.resumo.contas).toBe(0)
    })
  })

  // ---- GET /gosto/contas -------------------------------------------------------------------------------------------------------

  describe("GET /gosto/contas", () => {
    beforeEach(async () => {
      await importar()
      const seguidores: Record<string, number | null> = { "maria.exemplo": 2300, "joao.silva": 800, "agencia.top": 150_000, "loja.do.bairro": 12, "ana.amiga": 310 }
      for (const [usuario, n] of Object.entries(seguidores)) await db.update(schema.gostoContas).set({ seguidores: n, seguidoresEm: new Date(), seguidoresStatus: "ok" }).where(drizzle.eq(schema.gostoContas.usuario, usuario))
    })

    it("a ordem padrão é por seguidores, da maior para a menor, e o seguidor desconhecido vai para o fim", async () => {
      const r = await contas()
      expect(r.total).toBe(7)
      expect(r.contas.map((c) => c.usuario)).toEqual(["agencia.top", "maria.exemplo", "joao.silva", "ana.amiga", "loja.do.bairro", "criador.famoso", "bia.prima"])
      expect(r.contas[0]).toMatchObject({ seguidores: 150_000, interacoes: 2 })
    })

    it("ordena por pontos, por interações e pelos mais recentes", async () => {
      expect((await contas(A, "?ordem=pontos")).contas.map((c) => c.usuario)).toEqual(["ana.amiga", "maria.exemplo", "joao.silva", "agencia.top", "criador.famoso", "loja.do.bairro", "bia.prima"])
      expect((await contas(A, "?ordem=interacoes")).contas.slice(0, 3).map((c) => c.usuario)).toEqual(["ana.amiga", "maria.exemplo", "joao.silva"])
      expect((await contas(A, "?ordem=recentes")).contas.slice(0, 3).map((c) => c.usuario)).toEqual(["joao.silva", "agencia.top", "criador.famoso"])
    })

    it("filtra pela classe efetiva (decisão ou sugestão), e `sem_decisao` é a que não tem nem decisão nem sugestão", async () => {
      const maria = await contaDe(A, "maria.exemplo")
      await patch(comoA, `/gosto/contas/${maria.id}`, { decisao: "interesse" })
      expect((await contas(A, "?classe=relacao")).contas.map((c) => c.usuario)).toEqual(["ana.amiga"])
      expect((await contas(A, "?classe=interesse")).contas.map((c) => c.usuario)).toEqual(["maria.exemplo"])
      expect((await contas(A, "?classe=ignorar")).total).toBe(0)
      const sem = await contas(A, "?classe=sem_decisao")
      expect(sem.total).toBe(5)
      expect(sem.contas.every((c) => c.classe === null)).toBe(true)
      expect((await contas(A, "?classe=todas")).total).toBe(7)
    })

    it("busca no @ e no nome, e o limite corta a lista sem mudar o total", async () => {
      expect((await contas(A, "?q=MARIA")).contas.map((c) => c.usuario)).toEqual(["maria.exemplo"])
      expect((await contas(A, "?q=%40joao")).contas.map((c) => c.usuario)).toEqual(["joao.silva"])
      expect((await contas(A, "?q=joão")).contas.map((c) => c.usuario)).toEqual(["joao.silva"])
      const limitado = await contas(A, "?limite=2")
      expect(limitado.contas).toHaveLength(2)
      expect(limitado.total).toBe(7)
      // acima de 1.000 vale 1.000, e não é erro
      expect((await comoA("/gosto/contas?limite=5000")).status).toBe(200)
    })

    it("traz tudo o que a tela precisa de cada conta, inclusive os itens classificados e a porcentagem de conteúdo pessoal", async () => {
      const maria = await contaDe(A, "maria.exemplo")
      await db.update(schema.gostoItens).set({ classificacao: { natureza: "relato_pessoal", labels: {}, modelo: "m" }, classificadoEm: new Date() }).where(drizzle.and(drizzle.eq(schema.gostoItens.contaId, maria.id), drizzle.eq(schema.gostoItens.tipo, "curtida")))
      const { contas: lista } = await json<{ contas: Record<string, unknown>[] }>(await comoA("/gosto/contas?q=maria"))
      expect(lista[0]).toEqual({
        id: maria.id,
        usuario: "maria.exemplo",
        nome: "Maria Exemplo | Marketing",
        seguidores: 2300,
        seguidoresStatus: "ok",
        empresa: null,
        verificada: null,
        contagens: { curtida: 2, salvo: 1, comentario: 1 },
        interacoes: 4,
        pontos: 9.5,
        ultimaInteracao: "2026-09-20T12:00:00.000Z",
        classificados: 2,
        pessoalPct: 100,
        sugestao: null,
        motivos: [],
        decisao: null,
        classe: null,
        acompanhadoId: null,
        etiquetaId: null,
      })
    })

    it("consulta inválida é 400 em português", async () => {
      for (const consulta of ["?ordem=aleatoria", "?classe=todos", "?limite=0", "?limite=abc"]) {
        const r = await comoA(`/gosto/contas${consulta}`)
        expect(r.status, consulta).toBe(400)
        expect((await json<{ erro: string }>(r)).erro).toMatch(/Pedido inválido/)
      }
    })

    it("o projeto B vê a própria lista, vazia, e o A continua inteiro", async () => {
      expect(await contas(B)).toEqual({ contas: [], total: 0 })
      expect((await contas(A)).total).toBe(7)
      await importar(B)
      expect((await contas(B)).total).toBe(7)
    })
  })

  // ---- PATCH /gosto/contas/:id e POST /gosto/contas/decisao ---------------------------------------------------------------------------

  describe("PATCH /gosto/contas/:id", () => {
    it("grava a decisão, troca por outra e a apaga com null; devolve a conta e guarda a data da decisão", async () => {
      await importar()
      const maria = await contaDe(A, "maria.exemplo")
      const r = await patch(comoA, `/gosto/contas/${maria.id}`, { decisao: "interesse" })
      expect(r.status).toBe(200)
      expect(await json(r)).toMatchObject({ id: maria.id, usuario: "maria.exemplo", decisao: "interesse", classe: "interesse" })
      expect((await contaDe(A, "maria.exemplo")).decididaEm).not.toBeNull()
      expect(await json(await patch(comoA, `/gosto/contas/${maria.id}`, { decisao: "ignorar" }))).toMatchObject({ decisao: "ignorar", classe: "ignorar" })
      const apagada = await json<{ decisao: unknown; classe: unknown }>(await patch(comoA, `/gosto/contas/${maria.id}`, { decisao: null }))
      expect(apagada).toMatchObject({ decisao: null, classe: null })
      expect((await contaDe(A, "maria.exemplo")).decididaEm).toBeNull()
    })

    it("a decisão vence a sugestão: a conta que o app sugeriu como relação, decidida como interesse, é interesse", async () => {
      await importar()
      const ana = await contaDe(A, "ana.amiga")
      expect(await json(await patch(comoA, `/gosto/contas/${ana.id}`, { decisao: "interesse" }))).toMatchObject({ sugestao: "relacao", decisao: "interesse", classe: "interesse" })
    })

    it("pedido inválido é 400, e id que não é uuid também", async () => {
      await importar()
      const maria = await contaDe(A, "maria.exemplo")
      for (const corpo of [{}, { decisao: "talvez" }, { decisao: 1 }, { decisao: undefined }]) {
        const r = await patch(comoA, `/gosto/contas/${maria.id}`, corpo)
        expect(r.status, JSON.stringify(corpo)).toBe(400)
        expect((await json<{ erro: string }>(r)).erro).toMatch(/Pedido inválido/)
      }
      expect((await patch(comoA, "/gosto/contas/nao-e-uuid", { decisao: "interesse" })).status).toBe(400)
      expect((await contaDe(A, "maria.exemplo")).decisao).toBeNull()
    })

    it("id que não existe é 404, e conta de outro projeto também: nunca se revela que existe lá, e nada muda", async () => {
      await importar(A)
      const doA = await contaDe(A, "maria.exemplo")
      const inexistente = "11111111-1111-4111-8111-111111111111"
      const r = await patch(comoA, `/gosto/contas/${inexistente}`, { decisao: "interesse" })
      expect(r.status).toBe(404)
      expect((await json<{ erro: string }>(r)).erro).toBe("Conta não encontrada.")
      const doOutro = await patch(comoB, `/gosto/contas/${doA.id}`, { decisao: "ignorar" })
      expect(doOutro.status).toBe(404)
      expect(await json(doOutro)).toEqual({ erro: "Conta não encontrada." })
      expect((await contaDe(A, "maria.exemplo")).decisao).toBeNull()
    })
  })

  describe("POST /gosto/contas/decisao", () => {
    it("grava a sugestão como decisão só nas contas sem decisão que têm sugestão, e devolve quantas mudaram", async () => {
      await importar()
      const joao = await contaDe(A, "joao.silva")
      await db.update(schema.gostoContas).set({ sugestao: "interesse", sugestaoMotivos: ["salvou_conteudo"] }).where(drizzle.eq(schema.gostoContas.id, joao.id))
      const maria = await contaDe(A, "maria.exemplo")
      await db.update(schema.gostoContas).set({ sugestao: "relacao", decisao: "interesse" }).where(drizzle.eq(schema.gostoContas.id, maria.id))

      const r = await post(comoA, "/gosto/contas/decisao", { aceitarSugestoes: true })
      expect(r.status).toBe(200)
      // ana (relação, sem decisão) e joão (interesse, sem decisão) mudam; maria já decidiu e não muda
      expect(await json(r)).toEqual({ alteradas: 2 })
      expect(await contaDe(A, "ana.amiga")).toMatchObject({ decisao: "relacao" })
      expect(await contaDe(A, "joao.silva")).toMatchObject({ decisao: "interesse" })
      expect((await contaDe(A, "ana.amiga")).decididaEm).not.toBeNull()
      expect(await contaDe(A, "maria.exemplo")).toMatchObject({ decisao: "interesse", sugestao: "relacao" })
      expect(await contaDe(A, "bia.prima")).toMatchObject({ decisao: null })
      // de novo, não há mais o que aceitar
      expect(await json(await post(comoA, "/gosto/contas/decisao", { aceitarSugestoes: true }))).toEqual({ alteradas: 0 })
    })

    it("pedido inválido é 400", async () => {
      for (const corpo of [{}, { aceitarSugestoes: false }, { aceitarSugestoes: "sim" }]) expect((await post(comoA, "/gosto/contas/decisao", corpo)).status, JSON.stringify(corpo)).toBe(400)
    })

    it("só mexe nas contas do próprio projeto", async () => {
      await importar(A)
      await importar(B)
      expect(await json(await post(comoB, "/gosto/contas/decisao", { aceitarSugestoes: true }))).toEqual({ alteradas: 1 })
      expect(await contaDe(B, "ana.amiga")).toMatchObject({ decisao: "relacao" })
      expect(await contaDe(A, "ana.amiga")).toMatchObject({ decisao: null })
    })
  })

  // ---- seguidores (Apify): estimativa e pedido -----------------------------------------------------------------------------------------

  describe("seguidores: GET /gosto/seguidores/estimativa e POST /gosto/seguidores", () => {
    const tarefasDeSeguidores = () => db.select().from(schema.tarefas).where(drizzle.eq(schema.tarefas.tipo, "gosto_ler_seguidores"))
    /** Cria `n` contas no projeto, cada uma com `interacoes` curtidas contadas. */
    const semear = async (projeto: string, n: number, interacoes: number, prefixo = "c") =>
      db.insert(schema.gostoContas).values(Array.from({ length: n }, (_, i) => ({ espacoId: projeto, usuario: `${prefixo}${String(i).padStart(3, "0")}`, contagens: { curtida: interacoes }, pontos: String(interacoes * 2) })))

    it("a estimativa no desenho do Funil: uma etapa, o total, o gasto de hoje, o limite, as chaves e a quantidade", async () => {
      await segredos.guardarSegredo("apify", "token-de-teste-123")
      await semear(A, 139, 2, "rec")
      await semear(A, 314, 1, "uni")
      const recorrentes = await json<Record<string, unknown>>(await comoA("/gosto/seguidores/estimativa?escopo=recorrentes"))
      expect(recorrentes).toEqual({
        etapas: [{ id: "seguidores", rotulo: "Leitura de seguidores (Apify)", usd: 0.3614, detalhe: "139 contas, em lotes de até 50. O Apify cobra por perfil lido." }],
        totalUsd: 0.3614,
        hojeUsd: 0,
        orcamentoUsdDia: 1000,
        chaves: { apify: true, jev: false },
        quantidade: 139,
      })
      const todas = await json<{ totalUsd: number; quantidade: number }>(await comoA("/gosto/seguidores/estimativa?escopo=todas"))
      expect(todas).toMatchObject({ totalUsd: 1.1778, quantidade: 453 })
      // sem dizer o escopo, vale recorrentes
      expect(await json(await comoA("/gosto/seguidores/estimativa"))).toMatchObject({ quantidade: 139 })
    })

    it("não conta conta já lida (nem a que não foi encontrada) e mostra o gasto de hoje", async () => {
      await semear(A, 5, 3)
      await db.update(schema.gostoContas).set({ seguidores: 100, seguidoresEm: new Date(), seguidoresStatus: "ok" }).where(drizzle.eq(schema.gostoContas.usuario, "c000"))
      await db.update(schema.gostoContas).set({ seguidoresEm: new Date(), seguidoresStatus: "nao_encontrada" }).where(drizzle.eq(schema.gostoContas.usuario, "c001"))
      await db.insert(schema.custos).values({ espacoId: B, provedor: "apify", operacao: "coletar:x", usd: "0.250000" })
      const e = await json<{ quantidade: number; hojeUsd: number }>(await comoA("/gosto/seguidores/estimativa?escopo=todas"))
      expect(e.quantidade).toBe(3)
      // o gasto do dia é do app inteiro (a carteira é uma só), de qualquer projeto
      expect(e.hojeUsd).toBeCloseTo(0.25, 6)
    })

    it("escopo inválido na estimativa e no pedido é 400", async () => {
      expect((await comoA("/gosto/seguidores/estimativa?escopo=algumas")).status).toBe(400)
      expect((await post(comoA, "/gosto/seguidores", { escopo: "algumas" })).status).toBe(400)
      expect((await post(comoA, "/gosto/seguidores", {})).status).toBe(400)
      expect(await tarefasDeSeguidores()).toHaveLength(0)
    })

    it("sem a chave do Apify é 409 e nada é enfileirado", async () => {
      await semear(A, 3, 2)
      const r = await post(comoA, "/gosto/seguidores", { escopo: "recorrentes" })
      expect(r.status).toBe(409)
      expect((await json<{ erro: string }>(r)).erro).toBe("Falta a chave do Apify, que lê os seguidores. Cole em Configurações.")
      expect(await tarefasDeSeguidores()).toHaveLength(0)
    })

    it("com o gasto acima do limite do dia é 409 com a conta à vista, e nada é enfileirado", async () => {
      await segredos.guardarSegredo("apify", "token-de-teste-123")
      await semear(A, 139, 2)
      await ajustes.definirOrcamentoUsdDia(1)
      await db.insert(schema.custos).values({ espacoId: A, provedor: "apify", operacao: "coletar:y", usd: "0.800000" })
      const r = await post(comoA, "/gosto/seguidores", { escopo: "recorrentes" })
      expect(r.status).toBe(409)
      expect((await json<{ erro: string }>(r)).erro).toBe("O limite de gasto do dia (US$ 1.00) não comporta este pedido: já foram US$ 0.80 hoje e ele custa cerca de US$ 0.36. Aumente o limite em Custos.")
      expect(await tarefasDeSeguidores()).toHaveLength(0)
    })

    it("enfileira lotes de até 50 contas, as mais pesadas primeiro, e responde 202 com quantas tarefas", async () => {
      await segredos.guardarSegredo("apify", "token-de-teste-123")
      await semear(A, 120, 2)
      await semear(A, 10, 1, "unica")
      const r = await post(comoA, "/gosto/seguidores", { escopo: "recorrentes" })
      expect(r.status).toBe(202)
      expect(await json(r)).toEqual({ tarefas: 3 })
      const tarefas = await tarefasDeSeguidores()
      expect(tarefas).toHaveLength(3)
      for (const t of tarefas) expect(t).toMatchObject({ espacoId: A, status: "pendente", maxTentativas: 5 })
      const tamanhos = tarefas.map((t) => (t.carga as { contaIds: string[] }).contaIds.length).sort((a, b) => b - a)
      expect(tamanhos).toEqual([50, 50, 20])
      // a conta de uma interação só ficou de fora do escopo `recorrentes`
      const naFila = new Set(tarefas.flatMap((t) => (t.carga as { contaIds: string[] }).contaIds))
      const unicas = await db.select({ id: schema.gostoContas.id }).from(schema.gostoContas).where(drizzle.like(schema.gostoContas.usuario, "unica%"))
      expect(unicas.some((u) => naFila.has(u.id))).toBe(false)
      expect(naFila.size).toBe(120)
    })

    it("o escopo `todas` leva também as contas de uma interação só", async () => {
      await segredos.guardarSegredo("apify", "token-de-teste-123")
      await semear(A, 60, 1)
      expect(await json(await post(comoA, "/gosto/seguidores", { escopo: "recorrentes" }))).toEqual({ tarefas: 0 })
      expect(await json(await post(comoA, "/gosto/seguidores", { escopo: "todas" }))).toEqual({ tarefas: 2 })
    })

    it("é idempotente: um segundo clique não enfileira conta que já está em lote ativo, e a estimativa também a desconta", async () => {
      await segredos.guardarSegredo("apify", "token-de-teste-123")
      await semear(A, 60, 2)
      expect(await json(await post(comoA, "/gosto/seguidores", { escopo: "recorrentes" }))).toEqual({ tarefas: 2 })
      expect(await json(await post(comoA, "/gosto/seguidores", { escopo: "recorrentes" }))).toEqual({ tarefas: 0 })
      expect(await tarefasDeSeguidores()).toHaveLength(2)
      expect(await json(await comoA("/gosto/seguidores/estimativa?escopo=recorrentes"))).toMatchObject({ quantidade: 0, totalUsd: 0 })
    })

    it("dois cliques ao mesmo tempo também enfileiram cada conta uma vez só", async () => {
      await segredos.guardarSegredo("apify", "token-de-teste-123")
      await semear(A, 60, 2)
      const respostas = await Promise.all([post(comoA, "/gosto/seguidores", { escopo: "recorrentes" }), post(comoA, "/gosto/seguidores", { escopo: "recorrentes" }), post(comoA, "/gosto/seguidores", { escopo: "recorrentes" })])
      const criadas = (await Promise.all(respostas.map((r) => json<{ tarefas: number }>(r)))).map((r) => r.tarefas)
      expect(criadas.reduce((a, b) => a + b, 0)).toBe(2)
      const ids = (await tarefasDeSeguidores()).flatMap((t) => (t.carga as { contaIds: string[] }).contaIds)
      expect(ids).toHaveLength(60)
      expect(new Set(ids).size).toBe(60)
    })

    it("uma tarefa que falhou ou terminou solta as contas: um novo pedido volta a enfileirá-las", async () => {
      await segredos.guardarSegredo("apify", "token-de-teste-123")
      await semear(A, 10, 2)
      await post(comoA, "/gosto/seguidores", { escopo: "recorrentes" })
      await db.update(schema.tarefas).set({ status: "falhou" }).where(drizzle.eq(schema.tarefas.tipo, "gosto_ler_seguidores"))
      expect(await json(await post(comoA, "/gosto/seguidores", { escopo: "recorrentes" }))).toEqual({ tarefas: 1 })
    })

    it("sem nada a ler, o pedido responde 202 com zero tarefas, mesmo sem a chave", async () => {
      const r = await post(comoA, "/gosto/seguidores", { escopo: "todas" })
      expect(r.status).toBe(202)
      expect(await json(r)).toEqual({ tarefas: 0 })
    })

    it("outro projeto: a estimativa e o pedido do B só alcançam as contas do B, e a tarefa nasce no B", async () => {
      await segredos.guardarSegredo("apify", "token-de-teste-123")
      await semear(A, 30, 2, "doa")
      await semear(B, 7, 2, "dob")
      expect(await json(await comoB("/gosto/seguidores/estimativa?escopo=todas"))).toMatchObject({ quantidade: 7 })
      expect(await json(await post(comoB, "/gosto/seguidores", { escopo: "todas" }))).toEqual({ tarefas: 1 })
      const [tarefa] = await tarefasDeSeguidores()
      expect(tarefa!.espacoId).toBe(B)
      const ids = (tarefa!.carga as { contaIds: string[] }).contaIds
      const donos = await db.select({ espacoId: schema.gostoContas.espacoId }).from(schema.gostoContas).where(drizzle.inArray(schema.gostoContas.id, ids))
      expect(donos.every((d) => d.espacoId === B)).toBe(true)
      // o lote do B não tira as contas do A do alcance do A
      expect(await json(await comoA("/gosto/seguidores/estimativa?escopo=todas"))).toMatchObject({ quantidade: 30 })
    })
  })

  // ---- classificação (Jev): estimativa e pedido ------------------------------------------------------------------------------------------

  describe("classificação: GET /gosto/classificacao/estimativa e POST /gosto/classificacao", () => {
    const tarefasDeClassificacao = () => db.select().from(schema.tarefas).where(drizzle.eq(schema.tarefas.tipo, "gosto_classificar_item"))
    const carimbados = async (projeto = A) => (await db.select().from(schema.gostoItens).where(drizzle.and(drizzle.eq(schema.gostoItens.espacoId, projeto), drizzle.isNotNull(schema.gostoItens.classificandoEm)))).length

    it("a estimativa conta os itens com legenda de 15 caracteres ou mais, sem classificação e fora da fila (US$ 0,00015 cada)", async () => {
      await segredos.guardarSegredo("jev", "chave-do-jev-123")
      await importar()
      const e = await json<Record<string, unknown>>(await comoA("/gosto/classificacao/estimativa"))
      expect(e).toEqual({
        etapas: [{ id: "classificacao", rotulo: "Classificação do conteúdo (Jev)", usd: 0.0015, detalhe: "10 legendas, uma consulta ao Jev por publicação. Só a legenda e o formato vão para o Jev." }],
        totalUsd: 0.0015,
        hojeUsd: 0,
        orcamentoUsdDia: 1000,
        chaves: { apify: false, jev: true },
        quantidade: 10,
      })
      await db.update(schema.gostoItens).set({ classificacao: { natureza: "ensina", labels: {}, modelo: "m" } }).where(drizzle.eq(schema.gostoItens.url, "https://www.instagram.com/reel/CCCC333/"))
      await db.update(schema.gostoItens).set({ classificandoEm: new Date() }).where(drizzle.eq(schema.gostoItens.url, "https://www.instagram.com/reel/CGGG666/"))
      expect(await json(await comoA("/gosto/classificacao/estimativa"))).toMatchObject({ quantidade: 8 })
    })

    it("sem a chave do Jev é 409 e nada é carimbado nem enfileirado", async () => {
      await importar()
      const r = await post(comoA, "/gosto/classificacao")
      expect(r.status).toBe(409)
      expect((await json<{ erro: string }>(r)).erro).toBe("Falta a chave do Jev, que classifica o conteúdo. Cole em Configurações.")
      expect(await tarefasDeClassificacao()).toHaveLength(0)
      expect(await carimbados()).toBe(0)
    })

    it("com o gasto acima do limite do dia é 409 e nada é carimbado", async () => {
      await segredos.guardarSegredo("jev", "chave-do-jev-123")
      await importar()
      await ajustes.definirOrcamentoUsdDia(0.5)
      await db.insert(schema.custos).values({ espacoId: A, provedor: "apify", operacao: "coletar:z", usd: "0.499000" })
      const r = await post(comoA, "/gosto/classificacao")
      expect(r.status).toBe(409)
      expect((await json<{ erro: string }>(r)).erro).toMatch(/O limite de gasto do dia \(US\$ 0\.50\) não comporta este pedido.*US\$ 0\.00/)
      expect(await tarefasDeClassificacao()).toHaveLength(0)
      expect(await carimbados()).toBe(0)
    })

    it("carimba os itens e enfileira uma tarefa por item, com 202", async () => {
      await segredos.guardarSegredo("jev", "chave-do-jev-123")
      await importar()
      const r = await post(comoA, "/gosto/classificacao")
      expect(r.status).toBe(202)
      expect(await json(r)).toEqual({ tarefas: 10 })
      const tarefas = await tarefasDeClassificacao()
      expect(tarefas).toHaveLength(10)
      for (const t of tarefas) expect(t).toMatchObject({ espacoId: A, status: "pendente" })
      const itensNaFila = new Set(tarefas.map((t) => (t.carga as { itemId: string }).itemId))
      expect(itensNaFila.size).toBe(10)
      expect(await carimbados()).toBe(10)
      // só entra item com legenda de 15 caracteres ou mais
      const quemEntrou = await db.select({ legenda: schema.gostoItens.legenda }).from(schema.gostoItens).where(drizzle.isNotNull(schema.gostoItens.classificandoEm))
      expect(quemEntrou.every((i) => i.legenda.length >= 15)).toBe(true)
    })

    it("é idempotente: um segundo clique não enfileira em dobro, e dois ao mesmo tempo também não", async () => {
      await segredos.guardarSegredo("jev", "chave-do-jev-123")
      await importar()
      const respostas = await Promise.all([post(comoA, "/gosto/classificacao"), post(comoA, "/gosto/classificacao")])
      const criadas = (await Promise.all(respostas.map((r) => json<{ tarefas: number }>(r)))).map((r) => r.tarefas)
      expect(criadas.reduce((a, b) => a + b, 0)).toBe(10)
      expect(await json(await post(comoA, "/gosto/classificacao"))).toEqual({ tarefas: 0 })
      expect(await tarefasDeClassificacao()).toHaveLength(10)
      expect(await json(await comoA("/gosto/classificacao/estimativa"))).toMatchObject({ quantidade: 0, totalUsd: 0 })
    })

    it("o carimbo vale 20 minutos, mas nunca enfileira em dobro um item cuja tarefa ainda está na fila: 10 tarefas para 10 itens, sempre", async () => {
      await segredos.guardarSegredo("jev", "chave-do-jev-123")
      await importar()
      expect(await json(await post(comoA, "/gosto/classificacao"))).toEqual({ tarefas: 10 })

      // o carimbo vence (21 minutos) com as 10 tarefas ainda na fila: um novo pedido não as duplica
      await db.update(schema.gostoItens).set({ classificandoEm: drizzle.sql`now() - interval '21 minutes'` }).where(drizzle.isNotNull(schema.gostoItens.classificandoEm))
      expect(await json(await comoA("/gosto/classificacao/estimativa"))).toMatchObject({ quantidade: 0, totalUsd: 0 })
      expect(await json(await post(comoA, "/gosto/classificacao"))).toEqual({ tarefas: 0 })
      expect(await tarefasDeClassificacao()).toHaveLength(10)

      // tarefa rodando também conta como viva
      await db.update(schema.tarefas).set({ status: "rodando" }).where(drizzle.eq(schema.tarefas.tipo, "gosto_classificar_item"))
      expect(await json(await post(comoA, "/gosto/classificacao"))).toEqual({ tarefas: 0 })
      expect(await tarefasDeClassificacao()).toHaveLength(10)
    })

    it("sem tarefa viva (as tarefas falharam), o carimbo manda: 19 minutos esperam, 21 liberam; e item já classificado nunca volta", async () => {
      await segredos.guardarSegredo("jev", "chave-do-jev-123")
      await importar()
      await post(comoA, "/gosto/classificacao")
      await db.update(schema.tarefas).set({ status: "falhou" }).where(drizzle.eq(schema.tarefas.tipo, "gosto_classificar_item"))

      await db.update(schema.gostoItens).set({ classificandoEm: drizzle.sql`now() - interval '19 minutes'` }).where(drizzle.isNotNull(schema.gostoItens.classificandoEm))
      expect(await json(await post(comoA, "/gosto/classificacao"))).toEqual({ tarefas: 0 })

      await db.update(schema.gostoItens).set({ classificandoEm: drizzle.sql`now() - interval '21 minutes'` }).where(drizzle.isNotNull(schema.gostoItens.classificandoEm))
      await db.update(schema.gostoItens).set({ classificacao: { natureza: "ensina", labels: {}, modelo: "m" }, classificadoEm: new Date() }).where(drizzle.eq(schema.gostoItens.url, "https://www.instagram.com/reel/CCCC333/"))
      expect(await json(await post(comoA, "/gosto/classificacao"))).toEqual({ tarefas: 9 })
      // 10 que falharam e 9 novas
      expect(await tarefasDeClassificacao()).toHaveLength(19)
    })

    it("sem item a classificar, o pedido responde 202 com zero tarefas, mesmo sem a chave", async () => {
      const r = await post(comoA, "/gosto/classificacao")
      expect(r.status).toBe(202)
      expect(await json(r)).toEqual({ tarefas: 0 })
    })

    it("outro projeto: a estimativa e o pedido do B só alcançam os itens do B, e o carimbo e a tarefa ficam no B", async () => {
      await segredos.guardarSegredo("jev", "chave-do-jev-123")
      await importar(A)
      expect(await json(await comoB("/gosto/classificacao/estimativa"))).toMatchObject({ quantidade: 0 })
      await importar(B, zipDaExportacao())
      await db.delete(schema.gostoItens).where(drizzle.and(drizzle.eq(schema.gostoItens.espacoId, B), drizzle.ne(schema.gostoItens.url, "https://www.instagram.com/reel/CCCC333/")))
      expect(await json(await post(comoB, "/gosto/classificacao"))).toEqual({ tarefas: 1 })
      const [tarefa] = await tarefasDeClassificacao()
      expect(tarefa!.espacoId).toBe(B)
      expect(await carimbados(B)).toBe(1)
      expect(await carimbados(A)).toBe(0)
      expect(await json(await comoA("/gosto/classificacao/estimativa"))).toMatchObject({ quantidade: 10 })
    })
  })

  // ---- GET /gosto/analise ----------------------------------------------------------------------------------------------------------

  describe("GET /gosto/analise", () => {
    it("traz o retrato de quem não é relação nem ignorado; sem decisão entra por padrão", async () => {
      await importar()
      const a = await json<Record<string, any>>(await comoA("/gosto/analise"))
      // ana.amiga (sugestão de relação) fica de fora: 21 interações menos as 7 dela
      expect(a.base).toEqual({ interacoes: 14, contas: 6, contasSemDecisao: 6, periodoInicio: "2026-08-20T12:00:00.000Z", periodoFim: "2026-10-02T09:00:00.000Z" })
      expect(a.porTipo).toEqual({ curtida: 4, salvo: 3, story_curtido: 1, visto: 2, post_visto: 1, video_assistido: 1, comentario: 2 })
      expect(a.porFormato).toEqual({ reel: 7, post: 6, story: 1, outro: 0 })
      expect(a.porMes).toEqual([
        { mes: "2026-08", curtidas: 0, salvos: 1 },
        { mes: "2026-09", curtidas: 5, salvos: 2 },
      ])
      expect(a.topContas.map((c: { usuario: string }) => c.usuario)).toEqual(["maria.exemplo", "joao.silva", "agencia.top", "criador.famoso", "loja.do.bairro", "bia.prima"])
      expect(a.topContas[0]).toEqual({ usuario: "maria.exemplo", nome: "Maria Exemplo | Marketing", seguidores: null, pontos: 9.5, contagens: { curtida: 2, salvo: 1, comentario: 1 } })
      expect(a.hashtags).toEqual([
        { tag: "empreendedorismo", n: 2 },
        { tag: "marketingdigital", n: 2 },
        { tag: "conteúdo", n: 1 },
        { tag: "conversão", n: 1 },
        { tag: "copy", n: 1 },
        { tag: "instagram", n: 1 },
        { tag: "landingpage", n: 1 },
        { tag: "promoção", n: 1 },
        { tag: "vendas", n: 1 },
      ])
      expect(a.natureza).toEqual([])
      expect(Object.keys(a.dimensoes)).toEqual(["tema", "abertura", "mecanismo", "estrutura", "evidencia", "emocao", "especificidade", "cta"])
      expect(a.classificados).toBe(0)
      expect(a.elegiveis).toBe(10)
      expect(a.aberturas[0]).toMatchObject({ tipo: "salvo" })
      expect(a.aberturas.length).toBeLessThanOrEqual(12)
    })

    it("sem as contas sem decisão, a base fica só com o que a pessoa (ou o app) pôs em interesse", async () => {
      await importar()
      const maria = await contaDe(A, "maria.exemplo")
      await patch(comoA, `/gosto/contas/${maria.id}`, { decisao: "interesse" })
      const a = await json<{ base: Record<string, unknown> }>(await comoA("/gosto/analise?incluirSemDecisao=false"))
      expect(a.base).toMatchObject({ contas: 1, contasSemDecisao: 0, interacoes: 4 })
      const com = await json<{ base: Record<string, unknown> }>(await comoA("/gosto/analise?incluirSemDecisao=true"))
      expect(com.base).toMatchObject({ contas: 6, contasSemDecisao: 5 })
    })

    it("a decisão da pessoa muda a base: relação sai, interesse entra, mesmo contra a sugestão", async () => {
      await importar()
      const ana = await contaDe(A, "ana.amiga")
      const maria = await contaDe(A, "maria.exemplo")
      await patch(comoA, `/gosto/contas/${ana.id}`, { decisao: "interesse" })
      await patch(comoA, `/gosto/contas/${maria.id}`, { decisao: "relacao" })
      const a = await json<{ base: Record<string, unknown> }>(await comoA("/gosto/analise"))
      // ana volta (decisão interesse vence a sugestão de relação) e maria sai
      expect(a.base).toMatchObject({ interacoes: 21 - 4, contas: 6 })
    })

    it("com itens classificados traz natureza e dimensões", async () => {
      await importar()
      await db.update(schema.gostoItens).set({ classificacao: { natureza: "ensina", labels: { tema: { valor: "dica_pratica", confianca: 0.9 }, abertura: { valor: "pergunta", confianca: 0.8 } }, modelo: "m" } }).where(drizzle.eq(schema.gostoItens.tipo, "salvo"))
      const a = await json<{ natureza: unknown; dimensoes: Record<string, unknown>; classificados: number }>(await comoA("/gosto/analise"))
      expect(a.natureza).toEqual([{ valor: "ensina", n: 3, salvos: 3 }])
      expect(a.dimensoes.tema).toEqual([{ valor: "dica_pratica", n: 3 }])
      expect(a.dimensoes.abertura).toEqual([{ valor: "pergunta", n: 3 }])
      expect(a.classificados).toBe(3)
    })

    it("sem nada importado, a análise é vazia", async () => {
      const a = await json<{ base: { interacoes: number }; porMes: unknown[]; aberturas: unknown[] }>(await comoA("/gosto/analise"))
      expect(a.base.interacoes).toBe(0)
      expect(a.porMes).toEqual([])
      expect(a.aberturas).toEqual([])
    })

    it("parâmetro inválido é 400", async () => {
      expect((await comoA("/gosto/analise?incluirSemDecisao=talvez")).status).toBe(400)
    })

    it("o projeto B não enxerga o retrato do A", async () => {
      await importar(A)
      const doB = await json<{ base: { interacoes: number; contas: number }; topContas: unknown[]; hashtags: unknown[] }>(await comoB("/gosto/analise"))
      expect(doB.base).toMatchObject({ interacoes: 0, contas: 0 })
      expect(doB.topContas).toEqual([])
      expect(doB.hashtags).toEqual([])
    })
  })

  // ---- DELETE /gosto ---------------------------------------------------------------------------------------------------------------

  describe("DELETE /gosto", () => {
    it("apaga arquivos, contas e itens do projeto, e responde ok", async () => {
      await importar()
      const r = await comoA("/gosto", { method: "DELETE" })
      expect(r.status).toBe(200)
      expect(await json(r)).toEqual({ ok: true })
      for (const tabela of ["gosto_itens", "gosto_contas", "gosto_arquivos"]) expect(await contagemDe(tabela, A), tabela).toBe(0)
      expect((await json<{ arquivo: unknown }>(await comoA("/gosto/estado"))).arquivo).toBeNull()
    })

    it("apagar sem nada importado também dá ok", async () => {
      const r = await comoA("/gosto", { method: "DELETE" })
      expect(r.status).toBe(200)
      expect(await json(r)).toEqual({ ok: true })
    })

    it("o B apagando os dados dele não toca nos do A", async () => {
      await importar(A)
      await importar(B)
      expect((await comoB("/gosto", { method: "DELETE" })).status).toBe(200)
      expect(await contagemDe("gosto_itens", B)).toBe(0)
      expect(await contagemDe("gosto_itens", A)).toBe(ESPERADO.total)
      expect(await contagemDe("gosto_contas", A)).toBe(ESPERADO.contas)
      expect(await contagemDe("gosto_arquivos", A)).toBe(1)
    })

    it("depois de apagar dá para importar de novo, e tudo volta como novo", async () => {
      await importar()
      await comoA("/gosto", { method: "DELETE" })
      const r = await importar()
      expect(r.itens).toEqual({ total: ESPERADO.total, novos: ESPERADO.total })
      expect(r.contas.novas).toBe(ESPERADO.contas)
    })
  })

  describe("corpo que não é JSON", () => {
    it("dá 400 em português nas rotas com corpo, mesmo com o tratador de erros do núcleo (que faz de todo erro um 500)", async () => {
      await importar()
      const maria = await contaDe(A, "maria.exemplo")
      const original = (app as unknown as { errorHandler: Parameters<typeof app.onError>[0] }).errorHandler
      // o mesmo tratador de apps/server/src/index.ts: o `iniciarApp` dos testes não o monta
      app.onError((_erro, c) => c.json({ erro: "erro interno do núcleo" }, 500))
      try {
        for (const [metodo, caminho] of [["PATCH", `/gosto/contas/${maria.id}`], ["POST", "/gosto/contas/decisao"], ["POST", "/gosto/contas/acompanhar"], ["POST", "/gosto/seguidores"]] as const) {
          const r = await comoA(caminho, { method: metodo, body: "{ isto não é json" })
          expect(r.status, `${metodo} ${caminho}`).toBe(400)
          expect(await json(r)).toEqual({ erro: "Pedido inválido. Confira os dados enviados." })
        }
        // um erro de verdade, que não é de corpo, continua indo para o núcleo (500)
        const { rotasGosto } = await import("./routes/gosto")
        rotasGosto.get("/gosto/falha-so-do-teste", () => {
          throw new Error("falha de verdade")
        })
        const mini = new Hono().route("/api", rotasGosto)
        mini.onError((_erro, c) => c.json({ erro: "erro interno do núcleo" }, 500))
        const falha = await mini.request("/api/gosto/falha-so-do-teste", { headers: { Host: "localhost" } })
        expect(falha.status).toBe(500)
        expect(await json(falha)).toEqual({ erro: "erro interno do núcleo" })
      } finally {
        app.onError(original)
      }
      expect((await contaDe(A, "maria.exemplo")).decisao).toBeNull()
    })
  })

  it("a rota de exemplo do esqueleto não existe mais", async () => {
    expect((await comoA("/gosto/ola")).status).toBe(404)
  })

  describe("GET /gosto/etiquetas/:id/itens (a página de uma pessoa ou negócio)", () => {
    const etiquetaDaConta = async (projeto: string, contaId: string) => {
      const r = await json<{ contas: { id: string; etiquetaId: string | null }[] }>(await como(projeto)("/gosto/contas"))
      return r.contas.find((c) => c.id === contaId)!.etiquetaId!
    }

    it("devolve o que a pessoa viu daquela pessoa, igual ao painel da conta, e some a conta que não está no arquivo", async () => {
      await importar(A)
      const conta = (await contas(A)).contas.find((c) => c.seguidores === null)!
      expect((await post(comoA, "/gosto/contas/acompanhar", { ids: [conta.id] })).status).toBe(200)
      const etiquetaId = await etiquetaDaConta(A, conta.id)

      const daEtiqueta = await comoA(`/gosto/etiquetas/${etiquetaId}/itens`)
      expect(daEtiqueta.status).toBe(200)
      const corpo = await json<{ conta: { id: string; usuario: string }; itens: unknown[]; total: number }>(daEtiqueta)
      const daConta = await json<typeof corpo>(await comoA(`/gosto/contas/${conta.id}/itens`))
      expect(corpo).toEqual(daConta)
      expect(corpo.conta.usuario).toBe(conta.usuario)
    })

    it("pessoa da Pesquisa que não está no arquivo do Meu gosto: 200 com corpo nulo", async () => {
      await importar(A)
      const [acomp] = (await db.execute(drizzle.sql`insert into acompanhados (espaco_id, nome) values (${A}, 'Quem Nao Esta') returning id`)) as unknown as { id: string }[]
      await db.execute(drizzle.sql`insert into perfis (espaco_id, acompanhado_id, plataforma, usuario, nome) values (${A}, ${acomp!.id}, 'instagram', 'quemnaoesta', 'Quem Nao Esta')`)
      const { sincronizarEtiquetas } = await import("../pesquisa/etiquetas")
      await noProjeto(() => sincronizarEtiquetas(), A)
      const [etiqueta] = await db.execute(drizzle.sql`select id from etiquetas where espaco_id = ${A} and nome = 'Quem Nao Esta'`) as unknown as { id: string }[]
      const r = await comoA(`/gosto/etiquetas/${etiqueta!.id}/itens`)
      expect(r.status).toBe(200)
      expect(await r.json()).toBeNull()
    })

    it("etiqueta de outro projeto ou inexistente é 404, e id que não é uuid é 400", async () => {
      await importar(A)
      const conta = (await contas(A)).contas[0]!
      await post(comoA, "/gosto/contas/acompanhar", { ids: [conta.id] })
      const etiquetaId = await etiquetaDaConta(A, conta.id)
      const deOutroProjeto = await comoB(`/gosto/etiquetas/${etiquetaId}/itens`)
      expect(deOutroProjeto.status).toBe(404)
      expect(JSON.stringify(await deOutroProjeto.json())).not.toContain(conta.usuario)
      expect((await comoA("/gosto/etiquetas/99999999-9999-4999-8999-999999999999/itens")).status).toBe(404)
      expect((await comoA("/gosto/etiquetas/nao-e-uuid/itens")).status).toBe(400)
    })
  })
})
