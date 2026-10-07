/**
 * TESTE CANÁRIO DE ISOLAMENTO ENTRE PROJETOS.
 *
 * Semeia dados no projeto A e, vestindo o projeto B, percorre TODAS as rotas que a API registrou (descobertas pelo próprio Hono,
 * então rota nova, de módulo novo, entra sozinha):
 *   - nenhuma listagem do B mostra nada do A;
 *   - toda rota com :id, chamada com um id do A, responde 404 (leitura) ou nunca 2xx (escrita), e o A continua intacto;
 *   - uma referência de um projeto a algo do outro (marca, publicação) é recusada.
 *
 * Exceções declaradas (rotas de arquivo, que o navegador pede por <img> sem cabeçalho e que buscam só pelo id uuid): ARQUIVOS.
 * Quem criar uma rota por id que devolve arquivo acrescenta o padrão dela ali; qualquer outra rota nova precisa filtrar por projeto.
 *
 * Este arquivo mora no núcleo e por isso NÃO importa código de módulo: a semente usa SQL puro, e as partes da Criação e do Funil só
 * rodam se o módulo estiver instalado (o pacote base vem só com a Pesquisa).
 *
 * Como rodar: veja testes/ajuda-integracao.ts.
 */
import { mkdir, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { bancoLigado, exigirBancoDeTeste, iniciarApp, limparTabelas } from "./testes/ajuda-integracao"

exigirBancoDeTeste()

const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"
const id = (n: number) => `a0000000-0000-4000-8000-${String(n).padStart(12, "0")}`
/** Ids do projeto A, um por entidade. */
const DO_A = {
  perfil: id(1),
  publicacao: id(2),
  acompanhado: id(3),
  pedido: id(4),
  busca: id(5),
  pagina: id(6),
  marca: id(7),
  material: id(8),
  clone: id(9),
  imagem: id(10),
  tarefa: id(11),
  custo: id(12),
  etiqueta: id(13),
  /** O funil que falhou (o "Continuar" dele funcionaria, se fosse do projeto certo). */
  funil: id(14),
  concorrente: id(15),
  /** O funil em andamento (o "Cancelar" dele funcionaria). */
  funilEmAndamento: id(16),
  /** A conta (e o item dela) do Meu gosto. */
  contaGosto: id(17),
  itemGosto: id(18),
}
const TODOS_OS_IDS_DO_A = Object.values(DO_A)

/** Rotas de arquivo: não filtram por projeto de propósito (o <img> não manda cabeçalho; o id é um uuid e o servidor só atende 127.0.0.1). */
const ARQUIVOS = [/\/foto$/, /\/capa$/, /\/lamina\/:n$/, /\/arquivo$/, /\/imagens\/:lamina$/, /\/baixar$/, /\/captura$/]
/** Rotas que valem para o app inteiro, ou que não leem dado de projeto. */
const GLOBAIS = [/^\/(config|ajustes|aparencia|modulos|saude|projetos)(\/|$)/, /estimativa/, /^\/geradores$/]

const ENTIDADE_DA_ROTA: Record<string, keyof typeof DO_A> = {
  gosto: "contaGosto",
  pedidos: "pedido",
  perfis: "perfil",
  publicacoes: "publicacao",
  acompanhados: "acompanhado",
  "buscas-google": "busca",
  etiquetas: "etiqueta",
  marcas: "marca",
  materiais: "material",
  clones: "clone",
  funis: "funil",
}

describe.skipIf(!bancoLigado)("Isolamento entre projetos (teste canário)", () => {
  let api: typeof import("./routes/api").api
  let db: Awaited<ReturnType<typeof iniciarApp>>["db"]
  let sql: typeof import("drizzle-orm").sql
  let temCriacao = false
  let temFunil = false
  let temGosto = false
  let comoB: (caminho: string, init?: RequestInit) => Promise<Response>
  let comoA: (caminho: string, init?: RequestInit) => Promise<Response>

  const json = async <T = unknown>(r: Response) => (await r.json()) as T

  /** Quantas linhas o projeto A tem em cada tabela de dados (as filhas sem espaco_id contam todas, só o A tem). */
  const contagens = async () => {
    const criacao = temCriacao
      ? sql`
      union all select 'marcas', count(*)::int from marcas where espaco_id = ${A}
      union all select 'materiais', count(*)::int from materiais where espaco_id = ${A}
      union all select 'clones', count(*)::int from clones where espaco_id = ${A}
      union all select 'clone_imagens', count(*)::int from clone_imagens where espaco_id = ${A}`
      : sql``
    const funil = temFunil
      ? sql`
      union all select 'funis', count(*)::int from funis where espaco_id = ${A}
      union all select 'funil_concorrentes', count(*)::int from funil_concorrentes`
      : sql``
    const gosto = temGosto
      ? sql`
      union all select 'gosto_arquivos', count(*)::int from gosto_arquivos where espaco_id = ${A}
      union all select 'gosto_contas', count(*)::int from gosto_contas where espaco_id = ${A}
      union all select 'gosto_itens', count(*)::int from gosto_itens where espaco_id = ${A}`
      : sql``
    const linhas = await db.execute(sql`
      select 'perfis' t, count(*)::int n from perfis where espaco_id = ${A}
      union all select 'publicacoes', count(*)::int from publicacoes where espaco_id = ${A}
      union all select 'acompanhados', count(*)::int from acompanhados where espaco_id = ${A}
      union all select 'pedidos', count(*)::int from pedidos where espaco_id = ${A}
      union all select 'pedido_anuncios', count(*)::int from pedido_anuncios
      union all select 'buscas_google', count(*)::int from buscas_google where espaco_id = ${A}
      union all select 'paginas_google', count(*)::int from paginas_google
      union all select 'agendas', count(*)::int from agendas
      union all select 'tarefas', count(*)::int from tarefas where espaco_id = ${A}
      union all select 'custos', count(*)::int from custos where espaco_id = ${A}
      union all select 'etiquetas', count(*)::int from etiquetas where espaco_id = ${A}
      union all select 'etiqueta_chaves', count(*)::int from etiqueta_chaves where espaco_id = ${A}
      union all select 'vinculos_de_etiqueta', (
        (select count(*) from acompanhados where etiqueta_id is not null) + (select count(*) from perfis where etiqueta_id is not null)
        + (select count(*) from paginas_google where etiqueta_id is not null) + (select count(*) from pedidos where etiqueta_id is not null))::int
      ${criacao}
      ${funil}
      ${gosto}
      order by 1`)
    return Object.fromEntries((linhas as unknown as { t: string; n: number }[]).map((l) => [l.t, l.n]))
  }

  const limpar = async () => {
    await limparTabelas(["etiquetas", ...(temCriacao ? ["clone_imagens", "clones", "materiais", "marcas"] : []), ...(temFunil ? ["funis"] : []), ...(temGosto ? ["gosto_itens", "gosto_contas", "gosto_arquivos"] : []), "paginas_google", "buscas_google", "pedido_anuncios", "pedidos", "agendas", "publicacoes", "perfis", "acompanhados", "tarefas", "custos"])
    await db.execute(sql`delete from espacos where id in (${A}, ${B})`)
  }

  beforeAll(async () => {
    const app = await iniciarApp(["pesquisa", "criacao", "funil", "gosto"])
    db = app.db
    temCriacao = app.modulos.some((m) => m.id === "criacao")
    temFunil = app.modulos.some((m) => m.id === "funil")
    temGosto = app.modulos.some((m) => m.id === "gosto")
    ;({ sql } = await import("drizzle-orm"))
    ;({ api } = await import("./routes/api"))
    const segredos = await import("./segredos")
    // O limite diário é do app inteiro e soma os dois projetos: com o gasto semeado no A, o padrão (US$ 1) barraria os pedidos do B.
    const { definirOrcamentoUsdDia } = await import("./ajustes")
    await definirOrcamentoUsdDia(1000)
    await segredos.guardarSegredo("apify", "token-de-teste-123")
    await segredos.guardarSegredo("openrouter", "chave-de-teste-123")
    const como = (projeto: string) => async (caminho: string, init: RequestInit = {}) =>
      app.app.request(`/api${caminho}`, {
        ...init,
        headers: { Host: "localhost", "Content-Type": "application/json", "X-Projeto": projeto, ...init.headers },
      })
    comoA = como(A)
    comoB = como(B)

    await limpar()
    await db.execute(sql`insert into espacos (id, nome) values (${A}, 'Projeto A'), (${B}, 'Projeto B')`)
    // Dados do projeto A, em todas as tabelas de dados (SQL puro: o núcleo não importa código de módulo).
    await db.execute(sql`insert into acompanhados (id, espaco_id, nome) values (${DO_A.acompanhado}, ${A}, 'Conta Secreta do A')`)
    await db.execute(sql`insert into perfis (id, espaco_id, acompanhado_id, plataforma, usuario, nome) values (${DO_A.perfil}, ${A}, ${DO_A.acompanhado}, 'instagram', 'conta_a', 'Conta Secreta do A')`)
    await db.execute(sql`insert into publicacoes (id, espaco_id, perfil_id, externo_id, formato, legenda) values (${DO_A.publicacao}, ${A}, ${DO_A.perfil}, 'post_a', 'imagem', 'legenda secreta do A')`)
    await db.execute(sql`insert into agendas (acompanhado_id, intervalo_dias, proxima_em) values (${DO_A.acompanhado}, 7, '2030-01-01')`)
    await db.execute(sql`insert into pedidos (id, espaco_id, tipo, termo, limite) values (${DO_A.pedido}, ${A}, 'palavra', 'termo secreto do A', 10)`)
    await db.execute(sql`insert into pedido_anuncios (pedido_id, publicacao_id) values (${DO_A.pedido}, ${DO_A.publicacao})`)
    await db.execute(sql`insert into buscas_google (id, espaco_id, termo, pais, idioma, resultados, status) values (${DO_A.busca}, ${A}, 'busca secreta do A', 'br', 'pt', 10, 'buscado')`)
    await db.execute(sql`insert into paginas_google (id, busca_id, posicao, url, dominio) values (${DO_A.pagina}, ${DO_A.busca}, 1, 'https://secreto-do-a.com/', 'secreto-do-a.com')`)
    await db.execute(sql`insert into tarefas (id, espaco_id, tipo, carga, status, erro) values (${DO_A.tarefa}, ${A}, 'tarefa_do_a', '{}'::jsonb, 'falhou', 'erro secreto do A')`)
    await db.execute(sql`insert into custos (id, espaco_id, provedor, operacao, usd) values (${DO_A.custo}, ${A}, 'apify', 'operacao_secreta_do_a', 7.77)`)
    // A etiqueta do A, ligada a um item de cada tabela que tem a coluna etiqueta_id.
    await db.execute(sql`insert into etiquetas (id, espaco_id, nome) values (${DO_A.etiqueta}, ${A}, 'etiqueta secreta do A')`)
    await db.execute(sql`insert into etiqueta_chaves (espaco_id, chave, etiqueta_id) values (${A}, 'chavesecretadoa', ${DO_A.etiqueta})`)
    await db.execute(sql`update acompanhados set etiqueta_id = ${DO_A.etiqueta} where id = ${DO_A.acompanhado}`)
    await db.execute(sql`update perfis set etiqueta_id = ${DO_A.etiqueta} where id = ${DO_A.perfil}`)
    await db.execute(sql`update pedidos set etiqueta_id = ${DO_A.etiqueta} where id = ${DO_A.pedido}`)
    await db.execute(sql`update paginas_google set etiqueta_id = ${DO_A.etiqueta} where id = ${DO_A.pagina}`)
    if (temFunil) {
      // O funil do A mora na busca do A, com um concorrente que aponta para a página do A, e nada é guardado em tabela do núcleo além da fila.
      const opcoes = '{"concorrentes":3,"anuncios":true,"anunciosPorConcorrente":15,"lerPaginas":true,"sintese":true}'
      await db.execute(sql`insert into funis (id, espaco_id, termo, pais, opcoes, estado, etapa, erro, busca_id, estimativa_usd) values (${DO_A.funil}, ${A}, 'funil secreto do A', 'br', ${opcoes}::jsonb, 'falhou', 'criado', 'erro de funil secreto do A', ${DO_A.busca}, 0.5)`)
      await db.execute(sql`insert into funis (id, espaco_id, termo, pais, opcoes, estado, etapa, busca_id, estimativa_usd) values (${DO_A.funilEmAndamento}, ${A}, 'funil em andamento secreto do A', 'br', ${opcoes}::jsonb, 'buscando', 'buscando', ${DO_A.busca}, 0.5)`)
      await db.execute(sql`insert into funil_concorrentes (id, funil_id, dominio, posicao, pagina_id, ordem) values (${DO_A.concorrente}, ${DO_A.funil}, 'concorrente-secreto-do-a.com', 1, ${DO_A.pagina}, 0)`)
    }
    if (temGosto) {
      // O Meu gosto do A: um arquivo importado, uma conta e um item dela.
      await db.execute(sql`insert into gosto_arquivos (espaco_id, nome, tamanho_bytes, itens_total, itens_novos) values (${A}, 'arquivo secreto do A.zip', 10, 1, 1)`)
      await db.execute(sql`insert into gosto_contas (id, espaco_id, usuario, nome, contagens, pontos) values (${DO_A.contaGosto}, ${A}, 'conta_a', 'Conta Secreta do A', '{"curtida":1}'::jsonb, 2)`)
      await db.execute(sql`insert into gosto_itens (id, espaco_id, conta_id, tipo, formato, url, interagiu_em, legenda) values (${DO_A.itemGosto}, ${A}, ${DO_A.contaGosto}, 'curtida', 'reel', 'https://www.instagram.com/reel/segredo-do-a/', now(), 'legenda secreta do A')`)
    }
    if (temCriacao) {
      await db.execute(sql`insert into marcas (id, espaco_id, nome) values (${DO_A.marca}, ${A}, 'Marca Secreta do A')`)
      await db.execute(sql`insert into materiais (id, espaco_id, marca_id, nome, caminho, mime, bytes) values (${DO_A.material}, ${A}, ${DO_A.marca}, 'material do A', 'marcas/x/y.png', 'image/png', 10)`)
      await db.execute(sql`insert into clones (id, espaco_id, publicacao_id, marca_id) values (${DO_A.clone}, ${A}, ${DO_A.publicacao}, ${DO_A.marca})`)
      await db.execute(sql`insert into clone_imagens (id, espaco_id, clone_id, lamina) values (${DO_A.imagem}, ${A}, ${DO_A.clone}, 1)`)
    }
  })

  afterAll(limpar)

  const rotas = () => api.routes.filter((r) => r.method !== "ALL" && r.path !== "*")

  it("a semente do projeto A existe, e o A enxerga o que é dele", async () => {
    expect(await contagens()).toMatchObject({ perfis: 1, pedidos: 1, buscas_google: 1, custos: 1, tarefas: 1, etiquetas: 1, etiqueta_chaves: 1, vinculos_de_etiqueta: 4, ...(temCriacao ? { marcas: 1, clones: 1 } : {}) })
    const pedidos = await json<{ id: string; etiquetas: { id: string }[] }[]>(await comoA("/pedidos"))
    expect(pedidos.map((p) => p.id)).toContain(DO_A.pedido)
    // o A enxerga a etiqueta dele, no pedido (como selo) e na lista de etiquetas
    expect(pedidos.find((p) => p.id === DO_A.pedido)!.etiquetas.map((e) => e.id)).toEqual([DO_A.etiqueta])
    expect((await json<{ id: string }[]>(await comoA("/etiquetas"))).map((e) => e.id)).toContain(DO_A.etiqueta)
    if (temCriacao) {
      const marcas = await json<{ id: string }[]>(await comoA("/marcas"))
      expect(marcas.map((m) => m.id)).toContain(DO_A.marca)
    }
  })

  describe("núcleo", () => {
    it("/fila e /custos do projeto B não trazem nada do A (o gasto de hoje e o limite são do app inteiro, de propósito)", async () => {
      const fila = JSON.stringify(await json(await comoB("/fila")))
      expect(fila).not.toContain("erro secreto do A")
      const custos = await json<{ hojeUsd: number; hojeDoProjetoUsd: number; porProvedor: unknown[]; porOperacao: unknown[]; porDia: unknown[]; recentes: unknown[]; mesUsd: number }>(await comoB("/custos"))
      expect(JSON.stringify([custos.porProvedor, custos.porOperacao, custos.porDia, custos.recentes])).not.toContain("operacao_secreta_do_a")
      expect(custos.porProvedor).toHaveLength(0)
      expect(custos.mesUsd).toBe(0)
      expect(custos.hojeDoProjetoUsd).toBe(0)
      // o limite diário soma todos os projetos: o gasto do A conta no dia do B
      expect(custos.hojeUsd).toBeCloseTo(7.77, 6)
    })

    it("/custos aceita ?escopo=todos: aí o B vê o gasto do A (o limite diário e a visão geral somam tudo)", async () => {
      const todos = await json<{ porProvedor: { usd: number }[]; recentes: { operacao: string }[] }>(await comoB("/custos?escopo=todos"))
      expect(todos.recentes.map((r) => r.operacao)).toContain("operacao_secreta_do_a")
      const doProjeto = await json<{ recentes: unknown[] }>(await comoB("/custos"))
      expect(doProjeto.recentes).toHaveLength(0)
    })
  })

  describe.each([
    { area: "Pesquisa", prefixos: ["/pedidos", "/perfis", "/publicacoes", "/acompanhados", "/buscas-google", "/analises", "/etiquetas"] },
    { area: "Criação", prefixos: ["/marcas", "/materiais", "/clones"] },
    { area: "Funil", prefixos: ["/funis"] },
    { area: "Meu gosto", prefixos: ["/gosto"] },
  ])("$area", ({ area, prefixos }) => {
    const dela = (caminho: string) => prefixos.some((p) => caminho === p || caminho.startsWith(`${p}/`))
    /** Área de módulo que não está instalado (o pacote base vem só com a Pesquisa): não há o que provar. */
    const ausente = () => (area === "Criação" && !temCriacao) || (area === "Funil" && !temFunil) || (area === "Meu gosto" && !temGosto)

    it("nenhuma listagem do projeto B mostra algo do projeto A", async (ctx) => {
      const listagens = rotas().filter((r) => r.method === "GET" && !r.path.includes(":") && dela(r.path) && !GLOBAIS.some((g) => g.test(r.path)))
      if (listagens.length === 0 && ausente()) return ctx.skip()
      expect(listagens.length).toBeGreaterThan(0)
      for (const r of listagens) {
        const resposta = await comoB(r.path)
        expect(resposta.status, `GET ${r.path}`).toBe(200)
        const texto = JSON.stringify(await json(resposta))
        for (const dado of [...TODOS_OS_IDS_DO_A, "secreto do A", "secreta do A", "conta_a"]) {
          expect(texto, `GET ${r.path} vazou "${dado}"`).not.toContain(dado)
        }
      }
    })

    it("toda rota com :id, chamada no B com um id do A, é recusada e o A continua intacto", async (ctx) => {
      const antes = await contagens()
      const porId = rotas().filter((r) => r.path.includes(":id") && dela(r.path) && !ARQUIVOS.some((a) => a.test(r.path)) && !GLOBAIS.some((g) => g.test(r.path)))
      if (porId.length === 0 && ausente()) return ctx.skip()
      expect(porId.length).toBeGreaterThan(0)
      for (const r of porId) {
        const entidade = ENTIDADE_DA_ROTA[r.path.split("/")[1] ?? ""]
        expect(entidade, `a rota ${r.path} precisa estar em ENTIDADE_DA_ROTA`).toBeDefined()
        const caminho = r.path.replace(":id", DO_A[entidade!]).replace(":lamina", "1").replace(":n", "1")
        const corpo = r.method === "GET" || r.method === "DELETE" ? undefined : JSON.stringify({})
        const resposta = await comoB(caminho, { method: r.method, body: corpo })
        if (r.method === "GET") expect(resposta.status, `GET ${r.path}`).toBe(404)
        else expect(resposta.status, `${r.method} ${r.path}`).toBeGreaterThanOrEqual(400)
        expect(resposta.status, `${r.method} ${r.path}`).toBeLessThan(500)
      }
      expect(await contagens()).toEqual(antes)
    })
  })

  describe("etiquetas", () => {
    const etiquetaDoA = async () => (await db.execute(sql`select nome, tipo, oculta, nome_manual, tipo_manual, favorita, favorita_manual from etiquetas where id = ${DO_A.etiqueta}`)) as unknown as Record<string, unknown>[]

    it("a etiqueta do A é inexistente para o B: ler, editar, ocultar e juntar respondem 404 e nada muda", async () => {
      const antes = JSON.stringify(await etiquetaDoA())
      const vinculosAntes = (await contagens()).vinculos_de_etiqueta
      expect((await comoB(`/etiquetas/${DO_A.etiqueta}`)).status).toBe(404)
      expect((await comoB(`/etiquetas/${DO_A.etiqueta}`, { method: "PATCH", body: JSON.stringify({ nome: "Invadida", tipo: "pessoa", oculta: true, favorita: true }) })).status).toBe(404)

      // uma etiqueta do B para juntar, nos dois sentidos
      const minha = await json<{ id: string }[]>(await comoB("/etiquetas?ocultas=1"))
      expect(minha).toEqual([])
      const [doB] = (await db.execute(sql`insert into etiquetas (espaco_id, nome) values (${B}, 'etiqueta do B') returning id`)) as unknown as { id: string }[]
      for (const [de, com] of [[DO_A.etiqueta, doB!.id], [doB!.id, DO_A.etiqueta], [DO_A.etiqueta, DO_A.etiqueta]] as const) {
        const r = await comoB(`/etiquetas/${de}/juntar`, { method: "POST", body: JSON.stringify({ comId: com }) })
        expect(r.status, `juntar ${de} com ${com}`).toBe(404)
      }
      expect(JSON.stringify(await etiquetaDoA())).toBe(antes)
      expect((await contagens()).vinculos_de_etiqueta).toBe(vinculosAntes)
      expect((await db.execute(sql`select count(*)::int as n from etiquetas where id = ${doB!.id}`) as unknown as { n: number }[])[0]!.n).toBe(1)
      await db.execute(sql`delete from etiquetas where id = ${doB!.id}`)
    })

    it("o B filtrando pelo id da etiqueta do A recebe listas vazias (e nenhum selo do A)", async () => {
      for (const caminho of ["/pedidos", "/buscas-google", "/acompanhados", ...(temCriacao ? ["/clones"] : [])]) {
        const r = await comoB(`${caminho}?etiqueta=${DO_A.etiqueta}`)
        expect(r.status, caminho).toBe(200)
        expect(await json(r), caminho).toEqual([])
      }
    })

    it("a sincronização do B não toca em nada do A", async () => {
      const antes = await contagens()
      expect((await comoB("/etiquetas")).status).toBe(200)
      expect(await contagens()).toEqual(antes)
    })
  })

  describe("meu gosto", () => {
    it("o B não vê, não decide, não aceita sugestão, não pede nada e não apaga o que é do A (404 ou vazio, e nada muda)", async (ctx) => {
      if (!temGosto) return ctx.skip()
      const antes = await contagens()
      const estado = await json<{ arquivo: unknown; resumo: { contas: number } }>(await comoB("/gosto/estado"))
      expect(estado.arquivo).toBeNull()
      expect(estado.resumo.contas).toBe(0)
      expect(await json(await comoB("/gosto/contas"))).toEqual({ contas: [], total: 0 })
      expect((await comoB(`/gosto/contas/${DO_A.contaGosto}`, { method: "PATCH", body: JSON.stringify({ decisao: "ignorar" }) })).status).toBe(404)
      expect(await json(await comoB("/gosto/contas/decisao", { method: "POST", body: JSON.stringify({ aceitarSugestoes: true }) }))).toEqual({ alteradas: 0 })
      expect(await json(await comoB("/gosto/seguidores/estimativa?escopo=todas"))).toMatchObject({ quantidade: 0 })
      expect(await json(await comoB("/gosto/classificacao/estimativa"))).toMatchObject({ quantidade: 0 })
      expect((await comoB("/gosto", { method: "DELETE" })).status).toBe(200)
      expect(await contagens()).toEqual(antes)
      // o A, sim, enxerga a conta dele e decide sobre ela
      const doA = await json<{ contas: { id: string }[] }>(await comoA("/gosto/contas"))
      expect(doA.contas.map((c) => c.id)).toEqual([DO_A.contaGosto])
      try {
        expect((await comoA(`/gosto/contas/${DO_A.contaGosto}`, { method: "PATCH", body: JSON.stringify({ decisao: "interesse" }) })).status).toBe(200)
      } finally {
        await db.execute(sql`update gosto_contas set decisao = null, decidida_em = null where id = ${DO_A.contaGosto}`)
      }
    })
  })

  describe("funil", () => {
    const estadoDosFunisDoA = async () =>
      (await db.execute(sql`select id, estado, etapa, erro, busca_id, concluido_em from funis where espaco_id = ${A} order by id`)) as unknown as Record<string, unknown>[]
    const tarefasDeFunil = async () => (await db.execute(sql`select espaco_id, carga from tarefas where tipo = 'funil_avancar'`)) as unknown as { espaco_id: string; carga: { funilId: string } }[]

    it("o B não vê, não continua, não cancela e não apaga os funis do A (404, e nada muda nem é enfileirado)", async (ctx) => {
      if (!temFunil) return ctx.skip()
      const antes = JSON.stringify(await estadoDosFunisDoA())
      const contagensAntes = await contagens()
      for (const funil of [DO_A.funil, DO_A.funilEmAndamento]) {
        expect((await comoB(`/funis/${funil}`)).status, `GET ${funil}`).toBe(404)
        expect((await comoB(`/funis/${funil}/continuar`, { method: "POST" })).status, `continuar ${funil}`).toBe(404)
        expect((await comoB(`/funis/${funil}/cancelar`, { method: "POST" })).status, `cancelar ${funil}`).toBe(404)
        expect((await comoB(`/funis/${funil}`, { method: "DELETE" })).status, `DELETE ${funil}`).toBe(404)
      }
      expect(await tarefasDeFunil()).toEqual([])
      expect(JSON.stringify(await estadoDosFunisDoA())).toBe(antes)
      expect(await contagens()).toEqual(contagensAntes)
    })

    it("o B enxerga só os próprios funis: a lista dele não traz os do A, e a estimativa não depende de projeto", async (ctx) => {
      if (!temFunil) return ctx.skip()
      expect(await json(await comoB("/funis"))).toEqual([])
      const criado = await comoB("/funis", { method: "POST", body: JSON.stringify({ termo: "funil do B", pais: "br" }) })
      expect(criado.status).toBe(202)
      const { id: idDoB } = await json<{ id: string }>(criado)
      try {
        const doB = await json<{ id: string }[]>(await comoB("/funis"))
        expect(doB.map((f) => f.id)).toEqual([idDoB])
        expect((await json<{ id: string }[]>(await comoA("/funis"))).map((f) => f.id).sort()).toEqual([DO_A.funil, DO_A.funilEmAndamento].sort())
        // a tarefa do funil do B nasce no projeto B, com o id do B
        expect(await tarefasDeFunil()).toEqual([{ espaco_id: B, carga: { funilId: idDoB } }])
        expect((await comoA(`/funis/${idDoB}`)).status).toBe(404)
        expect((await comoB("/funis/estimativa")).status).toBe(200)
      } finally {
        await db.execute(sql`delete from tarefas where tipo = 'funil_avancar'`)
        await db.execute(sql`delete from funis where espaco_id = ${B}`)
      }
    })

    it("o dono, sim, cancela o que anda e continua o que falhou (as mesmas chamadas que o B levou 404); com outro funil em andamento, o Continuar é 409", async (ctx) => {
      if (!temFunil) return ctx.skip()
      try {
        // só um funil anda por projeto: com o outro em andamento, o do A que falhou não volta
        const preso = await comoA(`/funis/${DO_A.funil}/continuar`, { method: "POST" })
        expect(preso.status).toBe(409)
        expect(await tarefasDeFunil()).toEqual([])
        const cancelado = await comoA(`/funis/${DO_A.funilEmAndamento}/cancelar`, { method: "POST" })
        expect(cancelado.status).toBe(200)
        const continuado = await comoA(`/funis/${DO_A.funil}/continuar`, { method: "POST" })
        expect(continuado.status).toBe(202)
        expect(await tarefasDeFunil()).toEqual([{ espaco_id: A, carga: { funilId: DO_A.funil } }])
        const estados = (await estadoDosFunisDoA()).map((f) => [f.id, f.estado])
        expect(estados).toEqual([[DO_A.funil, "criado"], [DO_A.funilEmAndamento, "cancelado"]])
      } finally {
        await db.execute(sql`delete from tarefas where tipo = 'funil_avancar'`)
        await db.execute(sql`update funis set estado = 'falhou', etapa = 'criado', erro = 'erro de funil secreto do A', concluido_em = null, gasto_fora_usd = 0 where id = ${DO_A.funil}`)
        await db.execute(sql`update funis set estado = 'buscando', etapa = 'buscando', concluido_em = null where id = ${DO_A.funilEmAndamento}`)
      }
    })
  })

  describe("varredura das páginas do Google", () => {
    const BUSCA_DO_B = "bbbbbbbb-0000-4000-8000-0000000000b1"
    const PAGINA_DO_B = "bbbbbbbb-0000-4000-8000-0000000000b2"
    const paginaDoA = async () => (await db.execute(sql`select status_leitura, escolhida, varrida_em, texto, precos, sinal_de_compra from paginas_google where id = ${DO_A.pagina}`)) as unknown as Record<string, unknown>[]
    const buscaDoA = async () => (await db.execute(sql`select status, tira_ruido, termo from buscas_google where id = ${DO_A.busca}`)) as unknown as Record<string, unknown>[]
    const tarefasDeVarredura = async () => (await db.execute(sql`select espaco_id, carga from tarefas where tipo = 'varrer_paginas_google'`)) as unknown as { espaco_id: string; carga: { paginaIds: string[] } }[]

    it("a estimativa da varredura, a varredura e a repetição de uma busca do A, vistas do B, respondem 404; nada é enfileirado e o A não muda", async () => {
      const antes = JSON.stringify([await paginaDoA(), await buscaDoA()])
      const contagensAntes = await contagens()
      const chamadas: [string, string, unknown?][] = [
        ["GET", "estimativa-varredura"],
        ["POST", "varrer", {}],
        ["POST", "varrer", { paginaIds: [DO_A.pagina] }],
        ["POST", "repetir"],
      ]
      for (const [metodo, final, corpo] of chamadas) {
        const r = await comoB(`/buscas-google/${DO_A.busca}/${final}`, { method: metodo, body: corpo === undefined ? undefined : JSON.stringify(corpo) })
        expect(r.status, `${metodo} ${final}`).toBe(404)
      }
      expect(await tarefasDeVarredura()).toEqual([])
      expect(JSON.stringify([await paginaDoA(), await buscaDoA()])).toBe(antes)
      expect(await contagens()).toEqual(contagensAntes)
    })

    it("o B não varre página do A: o id do A num pedido sobre uma busca do B é ignorado, e cada projeto estima só as próprias páginas", async () => {
      await db.execute(sql`insert into buscas_google (id, espaco_id, termo, pais, idioma, resultados, status) values (${BUSCA_DO_B}, ${B}, 'busca do B', 'br', 'pt', 10, 'buscado')`)
      await db.execute(sql`insert into paginas_google (id, busca_id, posicao, url, dominio) values (${PAGINA_DO_B}, ${BUSCA_DO_B}, 1, 'https://pagina-do-b.com/', 'pagina-do-b.com')`)
      try {
        const antes = JSON.stringify(await paginaDoA())
        // a página do A não pertence à busca do B: não há nada a varrer
        const ignorado = await comoB(`/buscas-google/${BUSCA_DO_B}/varrer`, { method: "POST", body: JSON.stringify({ paginaIds: [DO_A.pagina] }) })
        expect(ignorado.status).toBe(400)
        expect(JSON.stringify(await paginaDoA())).toBe(antes)

        // cada um estima só as páginas das próprias buscas
        expect(await json(await comoB(`/buscas-google/${BUSCA_DO_B}/estimativa-varredura`))).toMatchObject({ paginas: 1 })
        expect(await json(await comoA(`/buscas-google/${DO_A.busca}/estimativa-varredura`))).toMatchObject({ paginas: 1 })

        // a varredura do B pega a página do B, e só ela, numa tarefa do projeto B
        const varrida = await comoB(`/buscas-google/${BUSCA_DO_B}/varrer`, { method: "POST", body: JSON.stringify({}) })
        expect(varrida.status).toBe(202)
        expect(await json(varrida)).toMatchObject({ paginas: 1 })
        expect(await tarefasDeVarredura()).toEqual([{ espaco_id: B, carga: expect.objectContaining({ paginaIds: [PAGINA_DO_B] }) }])
        expect(JSON.stringify(await paginaDoA())).toBe(antes)
      } finally {
        await db.execute(sql`delete from tarefas where tipo = 'varrer_paginas_google'`)
        await db.execute(sql`delete from buscas_google where id = ${BUSCA_DO_B}`)
      }
    })

    it("a busca do B criada com a mesma palavra do A tem o próprio tira_ruido, e a do A não muda", async () => {
      const criada = await comoB("/buscas-google", { method: "POST", body: JSON.stringify({ termo: "busca secreta do A", pais: "br", resultados: 10, tiraRuido: false }) })
      expect(criada.status).toBe(202)
      const { id: idDoB } = await json<{ id: string }>(criada)
      try {
        const lista = await json<{ id: string; tiraRuido: boolean }[]>(await comoB("/buscas-google"))
        expect(lista.find((b) => b.id === idDoB)).toMatchObject({ tiraRuido: false })
        expect(lista.map((b) => b.id)).not.toContain(DO_A.busca)
        expect(await buscaDoA()).toEqual([{ status: "buscado", tira_ruido: false, termo: "busca secreta do A" }])
      } finally {
        await db.execute(sql`delete from tarefas where espaco_id = ${B}`)
        await db.execute(sql`delete from buscas_google where id = ${idDoB}`)
      }
    })
  })

  describe("releitura e Modelo de página", () => {
    const OUTRA_PAGINA_DO_A = "a0000000-0000-4000-8000-0000000000c1"
    const BUSCA_DO_B = "bbbbbbbb-0000-4000-8000-0000000000c1"
    const PAGINAS_DO_B = ["bbbbbbbb-0000-4000-8000-0000000000c2", "bbbbbbbb-0000-4000-8000-0000000000c3", "bbbbbbbb-0000-4000-8000-0000000000c4"]
    const LEITURA_DO_A = JSON.stringify({ idioma: "pt", resumo: "leitura secreta do A", estrutura: ["promessa"] })
    const TEXTO_DO_A = `texto secreto do A ${"x".repeat(250)}`
    const ROTAS_DE_ESCRITA: [string, string, unknown][] = [
      ["POST", "reler", {}],
      ["POST", "reler", { paginaIds: [DO_A.pagina, OUTRA_PAGINA_DO_A] }],
      ["POST", "modelo", undefined],
    ]
    /** Tudo o que as rotas novas poderiam mudar numa busca e nas páginas dela. */
    const estadoDoA = async () =>
      (await db.execute(sql`
        select b.modelo_status, b.modelo, b.modelo_erro, p.id, p.status_leitura, p.leitura, p.texto, p.erro
        from buscas_google b join paginas_google p on p.busca_id = b.id where b.id = ${DO_A.busca} order by p.id`)) as unknown as Record<string, unknown>[]
    const tarefasDaLeituraFunda = async () =>
      (await db.execute(sql`select tipo, espaco_id, carga from tarefas where tipo in ('descrever_pagina_google', 'gerar_modelo_google') order by criado_em`)) as unknown as { tipo: string; espaco_id: string; carga: { paginaId?: string; buscaId?: string } }[]

    /** O A com duas páginas lidas (texto e leitura guardados): se uma rota vazasse, haveria o que reler e o que gerar. */
    beforeAll(async () => {
      await db.execute(sql`update paginas_google set status_leitura = 'lida', texto = ${TEXTO_DO_A}, leitura = ${LEITURA_DO_A}::jsonb where id = ${DO_A.pagina}`)
      await db.execute(sql`insert into paginas_google (id, busca_id, posicao, url, dominio, status_leitura, texto, leitura) values (${OUTRA_PAGINA_DO_A}, ${DO_A.busca}, 2, 'https://secreto-do-a-2.com/', 'secreto-do-a-2.com', 'lida', ${TEXTO_DO_A}, ${LEITURA_DO_A}::jsonb)`)
    })
    afterAll(async () => {
      await db.execute(sql`delete from tarefas where tipo in ('descrever_pagina_google', 'gerar_modelo_google')`)
      await db.execute(sql`delete from paginas_google where id = ${OUTRA_PAGINA_DO_A}`)
      await db.execute(sql`update paginas_google set status_leitura = 'nao_lida', texto = null, leitura = null where id = ${DO_A.pagina}`)
      await db.execute(sql`update buscas_google set modelo_status = 'nenhum', modelo = null, modelo_erro = null where id = ${DO_A.busca}`)
    })

    it("as estimativas, a releitura e o Modelo de uma busca do A, vistos do B, respondem 404; nada é enfileirado e o A não muda", async () => {
      const antes = JSON.stringify(await estadoDoA())
      const contagensAntes = await contagens()
      for (const final of ["estimativa-releitura", "estimativa-modelo"]) {
        expect((await comoB(`/buscas-google/${DO_A.busca}/${final}`)).status, `GET ${final}`).toBe(404)
      }
      for (const [metodo, final, corpo] of ROTAS_DE_ESCRITA) {
        const r = await comoB(`/buscas-google/${DO_A.busca}/${final}`, { method: metodo, body: corpo === undefined ? undefined : JSON.stringify(corpo) })
        expect(r.status, `${metodo} ${final}`).toBe(404)
      }
      expect(await tarefasDaLeituraFunda()).toEqual([])
      expect(JSON.stringify(await estadoDoA())).toBe(antes)
      expect(await contagens()).toEqual(contagensAntes)
      // e o dono enxerga o que é dele: as duas páginas lidas
      expect(await json(await comoA(`/buscas-google/${DO_A.busca}/estimativa-releitura`))).toMatchObject({ paginas: 2 })
      expect(await json(await comoA(`/buscas-google/${DO_A.busca}/estimativa-modelo`))).toMatchObject({ paginas: 2, modeloUsd: 0.06 })
    })

    it("o B não relê página do A pelo id, e cada projeto conta, relê e gera só com as páginas da própria busca", async () => {
      await db.execute(sql`insert into buscas_google (id, espaco_id, termo, pais, idioma, resultados, status) values (${BUSCA_DO_B}, ${B}, 'busca do B', 'br', 'pt', 10, 'buscado')`)
      for (const [i, pagina] of PAGINAS_DO_B.entries()) {
        await db.execute(sql`insert into paginas_google (id, busca_id, posicao, url, dominio, status_leitura, texto, leitura) values (${pagina}, ${BUSCA_DO_B}, ${i + 1}, ${`https://pagina-${i}-do-b.com/`}, ${`pagina-${i}-do-b.com`}, 'lida', ${"texto do B ".repeat(30)}, ${JSON.stringify({ idioma: "pt", resumo: "leitura do B", estrutura: [] })}::jsonb)`)
      }
      try {
        const antes = JSON.stringify(await estadoDoA())
        // o id da página do A, numa busca do B, não vale nada: nenhuma página do B é pedida, então não há o que reler
        const intruso = await comoB(`/buscas-google/${BUSCA_DO_B}/reler`, { method: "POST", body: JSON.stringify({ paginaIds: [DO_A.pagina, OUTRA_PAGINA_DO_A] }) })
        expect(intruso.status).toBe(400)
        expect(JSON.stringify(await estadoDoA())).toBe(antes)
        expect(await tarefasDaLeituraFunda()).toEqual([])

        // cada um conta só as próprias páginas (o A tem 2, o B tem 3)
        expect(await json(await comoB(`/buscas-google/${BUSCA_DO_B}/estimativa-releitura`))).toMatchObject({ paginas: 3 })
        expect(await json(await comoB(`/buscas-google/${BUSCA_DO_B}/estimativa-modelo`))).toMatchObject({ paginas: 3 })
        expect(await json(await comoA(`/buscas-google/${DO_A.busca}/estimativa-releitura`))).toMatchObject({ paginas: 2 })

        // a releitura e o Modelo do B enfileiram tarefas do projeto B, só com ids do B
        // (o Modelo primeiro: ao reler, as páginas deixam de estar lidas até a releitura terminar)
        const modelo = await comoB(`/buscas-google/${BUSCA_DO_B}/modelo`, { method: "POST" })
        expect(modelo.status).toBe(202)
        const releitura = await comoB(`/buscas-google/${BUSCA_DO_B}/reler`, { method: "POST", body: JSON.stringify({}) })
        expect(releitura.status).toBe(202)
        expect(await json(releitura)).toMatchObject({ paginas: 3 })
        const tarefas = await tarefasDaLeituraFunda()
        expect(tarefas.every((t) => t.espaco_id === B)).toBe(true)
        expect(tarefas.filter((t) => t.tipo === "descrever_pagina_google").map((t) => t.carga.paginaId).sort()).toEqual([...PAGINAS_DO_B].sort())
        expect(tarefas.filter((t) => t.tipo === "gerar_modelo_google").map((t) => t.carga.buscaId)).toEqual([BUSCA_DO_B])

        // o A segue exatamente como estava, e o estado do Modelo aparece só na lista de cada dono
        expect(JSON.stringify(await estadoDoA())).toBe(antes)
        const listaB = await json<{ id: string; modeloStatus: string }[]>(await comoB("/buscas-google"))
        expect(listaB.map((b) => [b.id, b.modeloStatus])).toEqual([[BUSCA_DO_B, "gerando"]])
        const listaA = await json<{ id: string; modeloStatus: string }[]>(await comoA("/buscas-google"))
        expect(listaA.find((b) => b.id === DO_A.busca)).toMatchObject({ modeloStatus: "nenhum" })
        // e o detalhe do B traz o estado do Modelo dele, que o A nunca vê
        expect((await json<{ busca: { modeloStatus: string }; modelo: unknown }>(await comoB(`/buscas-google/${BUSCA_DO_B}`)))).toMatchObject({ busca: { modeloStatus: "gerando" }, modelo: null })
        expect((await comoA(`/buscas-google/${BUSCA_DO_B}`)).status).toBe(404)
      } finally {
        await db.execute(sql`delete from tarefas where tipo in ('descrever_pagina_google', 'gerar_modelo_google')`)
        await db.execute(sql`delete from buscas_google where id = ${BUSCA_DO_B}`)
      }
    })
  })

  describe("print da página", () => {
    const BUSCA_DO_B = "bbbbbbbb-0000-4000-8000-0000000000d1"
    const PAGINA_DO_B = "bbbbbbbb-0000-4000-8000-0000000000d2"
    const JPEG_DO_A = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from("print secreto do A")])
    const CAMINHO_DO_A = "paginas/canario-do-a.jpg"
    const capturaDoA = (busca: string) => `/buscas-google/${busca}/paginas/${DO_A.pagina}/captura`

    beforeAll(async () => {
      await mkdir(join(process.env.STORAGE_DIR!, "paginas"), { recursive: true })
      await writeFile(join(process.env.STORAGE_DIR!, CAMINHO_DO_A), JPEG_DO_A)
      await db.execute(sql`update paginas_google set captura_caminho = ${CAMINHO_DO_A} where id = ${DO_A.pagina}`)
      await db.execute(sql`insert into buscas_google (id, espaco_id, termo, pais, idioma, resultados, status) values (${BUSCA_DO_B}, ${B}, 'busca do B', 'br', 'pt', 10, 'buscado')`)
      await db.execute(sql`insert into paginas_google (id, busca_id, posicao, url, dominio) values (${PAGINA_DO_B}, ${BUSCA_DO_B}, 1, 'https://pagina-do-b.com/', 'pagina-do-b.com')`)
    })
    afterAll(async () => {
      await db.execute(sql`update paginas_google set captura_caminho = null where id = ${DO_A.pagina}`)
      await db.execute(sql`delete from buscas_google where id = ${BUSCA_DO_B}`)
    })

    it("o detalhe da busca do A diz `temCaptura` (nunca o caminho) só para o A; o B não enxerga a busca nem o indicador", async () => {
      const detalheDoA = await json<{ paginas: { id: string; temCaptura: boolean }[] }>(await comoA(`/buscas-google/${DO_A.busca}`))
      expect(detalheDoA.paginas.find((p) => p.id === DO_A.pagina)).toMatchObject({ temCaptura: true })
      expect(JSON.stringify(detalheDoA)).not.toContain(CAMINHO_DO_A)
      expect((await comoB(`/buscas-google/${DO_A.busca}`)).status).toBe(404)
      // a página do B não tem print
      const detalheDoB = await json<{ paginas: { temCaptura: boolean }[] }>(await comoB(`/buscas-google/${BUSCA_DO_B}`))
      expect(detalheDoB.paginas.map((p) => p.temCaptura)).toEqual([false])
    })

    it("a rota do print é de arquivo (o <img> não manda o projeto), mas só entrega a página que pertence à busca do endereço: o B não chega ao print do A por uma busca sua", async () => {
      const antes = await contagens()
      // o dono recebe a imagem
      const doA = await comoA(capturaDoA(DO_A.busca))
      expect(doA.status).toBe(200)
      expect(doA.headers.get("content-type")).toBe("image/jpeg")
      expect(Buffer.from(await doA.arrayBuffer()).equals(JPEG_DO_A)).toBe(true)
      // a página do A, dita numa busca do B (ou numa busca que não existe): 404
      expect((await comoB(capturaDoA(BUSCA_DO_B))).status).toBe(404)
      expect((await comoB(capturaDoA("bbbbbbbb-0000-4000-8000-0000000000ff"))).status).toBe(404)
      // a página do B não tem print
      expect((await comoB(`/buscas-google/${BUSCA_DO_B}/paginas/${PAGINA_DO_B}/captura`)).status).toBe(404)
      // e nada foi criado nem apagado por causa disso
      expect(await contagens()).toEqual(antes)
    })
  })

  describe("referências entre projetos", () => {
    it("um pedido ou uma busca do B não aceita marca do A", async (ctx) => {
      if (!temCriacao) return ctx.skip()
      const pedido = await comoB("/pedidos", { method: "POST", body: JSON.stringify({ tipo: "palavra", termo: "botox", limite: 10, marcaId: DO_A.marca }) })
      expect(pedido.status).toBe(404)
      const busca = await comoB("/buscas-google", { method: "POST", body: JSON.stringify({ termo: "botox", pais: "br", resultados: 10, marcaId: DO_A.marca }) })
      expect(busca.status).toBe(404)
    })

    it("um clone do B não junta a publicação do A com uma marca do B (nem o contrário)", async (ctx) => {
      if (!temCriacao) return ctx.skip()
      const marcaB = await json<{ id: string }>(await comoB("/marcas", { method: "POST", body: JSON.stringify({ nome: "Marca do B" }) }))
      expect(marcaB.id).toBeTruthy()
      const publicacaoDoA = await comoB("/clones", { method: "POST", body: JSON.stringify({ publicacaoId: DO_A.publicacao, marcaId: marcaB.id }) })
      expect(publicacaoDoA.status).toBe(404)
      const marcaDoA = await comoB("/clones", { method: "POST", body: JSON.stringify({ publicacaoId: DO_A.publicacao, marcaId: DO_A.marca }) })
      expect(marcaDoA.status).toBe(404)
    })

    it("a mesma conta acompanhada no B é uma linha nova: o perfil do A não é movido nem reaproveitado", async () => {
      const resposta = await comoB("/analises", { method: "POST", body: JSON.stringify({ usuario: "conta_a", limite: 5, plataforma: "instagram" }) })
      expect(resposta.status).toBe(202)
      const linhas = (await db.execute(sql`select espaco_id, acompanhado_id from perfis where usuario = 'conta_a'`)) as unknown as { espaco_id: string; acompanhado_id: string | null }[]
      expect(linhas.map((l) => l.espaco_id).sort()).toEqual([A, B].sort())
      expect(linhas.find((l) => l.espaco_id === A)!.acompanhado_id).toBe(DO_A.acompanhado)
      expect(linhas.find((l) => l.espaco_id === B)!.acompanhado_id).not.toBe(DO_A.acompanhado)
    })

    it("a mesma marca pode existir nos dois projetos (o nome é único só dentro do projeto)", async (ctx) => {
      if (!temCriacao) return ctx.skip()
      const criada = await comoB("/marcas", { method: "POST", body: JSON.stringify({ nome: "Marca Secreta do A" }) })
      expect(criada.status).toBeLessThan(300)
      const marcasDoB = await json<{ nome: string }[]>(await comoB("/marcas"))
      expect(marcasDoB.map((m) => m.nome)).toContain("Marca Secreta do A")
      const marcasDoA = await json<{ id: string }[]>(await comoA("/marcas"))
      expect(marcasDoA.map((m) => m.id)).toEqual([DO_A.marca])
    })
  })
})
