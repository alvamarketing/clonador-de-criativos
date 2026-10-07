import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"
import { arquivosDaExportacao, comentario, em, ESPERADO, itemDeAtividade, quebrar, quebrarTudo } from "./fixture"
import { atividadeDoCaminho, corrigirCodificacao, donoDaUrl, ehAtividadeEmHtml, ExcessoNaImportacao, formatoDaUrl, lerAtividade, LIMITES_DA_IMPORTACAO, type ArquivoDeAtividade } from "./importar"

const IG = "https://www.instagram.com"

/** Os arquivos da exportação inventada como o importador os recebe: texto de JSON com a acentuação quebrada. */
function arquivosDeTexto(extras: Record<string, unknown> = {}): ArquivoDeAtividade[] {
  return Object.entries({ ...arquivosDaExportacao(), ...extras }).map(([caminho, conteudo]) => ({ caminho, texto: typeof conteudo === "string" ? conteudo : JSON.stringify(quebrarTudo(conteudo)) }))
}

const umArquivo = (nome: string, conteudo: unknown): ArquivoDeAtividade[] => [{ caminho: `x/your_instagram_activity/${nome}.json`, texto: JSON.stringify(quebrarTudo(conteudo)) }]

/** O espaço que não quebra linha (U+00A0): o Instagram o usa entre palavras, e em Latin-1 ele é um byte de continuação de UTF-8. */
const NBSP = String.fromCharCode(0xa0)

describe("corrigirCodificacao", () => {
  it("desfaz o UTF-8 lido como Latin-1: acentos, símbolos e emojis", () => {
    expect(corrigirCodificacao(quebrar("Há 14 anos"))).toBe("Há 14 anos")
    expect(quebrar("Há 14 anos")).toBe("HÃ¡ 14 anos")
    expect(corrigirCodificacao(quebrar("coração, ação e não 😀🔥"))).toBe("coração, ação e não 😀🔥")
    expect(corrigirCodificacao(quebrar("Nome de usuário"))).toBe("Nome de usuário")
    expect(corrigirCodificacao(quebrar("Ê, ÁÉÍÓÚ e “aspas” e reticências…"))).toBe("Ê, ÁÉÍÓÚ e “aspas” e reticências…")
    expect(corrigirCodificacao(quebrar("¡Hola! ¿Qué tal? ñ"))).toBe("¡Hola! ¿Qué tal? ñ")
    expect(corrigirCodificacao(quebrar("VOCÊ SABIA?"))).toBe("VOCÊ SABIA?")
    // "à" quebrado é Ã mais o espaço que não quebra linha (byte 0xA0)
    expect(corrigirCodificacao(quebrar("Fui à feira"))).toBe("Fui à feira")
    expect(corrigirCodificacao(quebrar(`Nem ${NBSP}${NBSP}sempre é fácil`))).toBe(`Nem ${NBSP}${NBSP}sempre é fácil`)
  })

  it("o caso literal: Ã seguido de © é o é quebrado de verdade, e vira é", () => {
    expect(corrigirCodificacao("Ã©")).toBe("é")
    expect(corrigirCodificacao("caf" + "Ã©")).toBe("café")
  })

  it("texto que já chega certo não é tocado, mesmo em maiúsculas e com Ê, É, Ç e Ã soltos", () => {
    // Ê e É seguidos do espaço que não quebra linha (U+00A0) pareceriam o começo de uma sequência UTF-8 de dois bytes ("VOCʠSABIA?")
    for (const texto of [`VOCÊ${NBSP}SABIA?`, `É${NBSP}hoje`, `ÉPOCA${NBSP}DE${NBSP}PROMOÇÃO`, `OLÁ${NBSP}${NBSP}TUDO${NBSP}BEM?`, "VOCÊ SABIA?", "É hoje", "ÉPOCA DE PROMOÇÃO", "AÇÃO", "SÃO PAULO", "ÂNGELA", "Ãs vezes", "", "sem acento nenhum", "Há 14 anos", "café", "ñandú", "NÃO PERCA", "AÇÕES DE MARKETING"]) {
      expect(corrigirCodificacao(texto), texto).toBe(texto)
    }
  })

  it("texto com emoji de verdade, pares substitutos e caracteres fora de Latin-1 fica como está", () => {
    for (const texto of ["coração 😀", "😀😀😀", "aspas “curvas” e R$ 10", "日本語", "Há 😀 Ã©"]) expect(corrigirCodificacao(texto), texto).toBe(texto)
  })

  it("texto quebrado e cortado no meio de um caractere fica como veio (não piora)", () => {
    const quebrado = quebrar("Há 😀")
    // tira o último byte do emoji: o UTF-8 fica incompleto e não decodifica
    const cortado = quebrado.slice(0, -1)
    expect(corrigirCodificacao(cortado)).toBe(cortado)
    // o texto inteiro, sim, é consertado
    expect(corrigirCodificacao(quebrado)).toBe("Há 😀")
    expect(corrigirCodificacao("OlÃ mundo")).toBe("OlÃ mundo")
  })

  it("misturado com um caractere certo que não é UTF-8 válido, não mexe em nada", () => {
    expect(corrigirCodificacao("VOCÊ Ã©")).toBe("VOCÊ Ã©")
  })
})

describe("formato e dono pelo link", () => {
  it("o formato vem da forma do link, com ou sem o dono no começo do caminho", async () => {
    expect(formatoDaUrl(`${IG}/reel/AbC123/`)).toBe("reel")
    expect(formatoDaUrl(`${IG}/reels/AbC123/`)).toBe("reel")
    expect(formatoDaUrl(`${IG}/p/AbC123/`)).toBe("post")
    expect(formatoDaUrl(`${IG}/stories/maria.exemplo/3000`)).toBe("story")
    expect(formatoDaUrl(`${IG}/maria.exemplo/reel/AbC123/`)).toBe("reel")
    expect(formatoDaUrl(`${IG}/maria.exemplo/p/AbC123/`)).toBe("post")
    expect(formatoDaUrl(`${IG}/tv/AbC123/`)).toBe("outro")
    expect(formatoDaUrl(`${IG}/maria.exemplo/`)).toBe("outro")
  })

  it("o dono vem do link só quando ele o entrega", async () => {
    expect(donoDaUrl(`${IG}/stories/Maria.Exemplo/3000`)).toBe("maria.exemplo")
    expect(donoDaUrl(`${IG}/stories/highlights/3000`)).toBeNull()
    expect(donoDaUrl(`${IG}/maria.exemplo/reel/AbC123/`)).toBe("maria.exemplo")
    expect(donoDaUrl(`${IG}/reel/AbC123/`)).toBeNull()
    expect(donoDaUrl(`${IG}/p/AbC123/`)).toBeNull()
  })
})

describe("quais arquivos importam", () => {
  it("reconhece só os JSON de atividade que o desenho lista, em qualquer pasta de cima", async () => {
    expect(atividadeDoCaminho("a/your_instagram_activity/likes/liked_posts.json")).toEqual({ tipo: "curtida", formato: undefined })
    expect(atividadeDoCaminho("likes/liked_posts.json")?.tipo).toBe("curtida")
    expect(atividadeDoCaminho("saved/saved_posts.json")?.tipo).toBe("salvo")
    expect(atividadeDoCaminho("x/story_interactions/story_likes.json")?.tipo).toBe("story_curtido")
    expect(atividadeDoCaminho("x/story_interactions/stories_viewed.json")?.tipo).toBe("visto")
    expect(atividadeDoCaminho("x/ads_and_topics/posts_viewed.json")?.tipo).toBe("post_visto")
    expect(atividadeDoCaminho("x/ads_and_topics/videos_watched.json")?.tipo).toBe("video_assistido")
    expect(atividadeDoCaminho("x/comments/post_comments_3.json")).toEqual({ tipo: "comentario", formato: "post" })
    expect(atividadeDoCaminho("x/comments/post_comments.json")?.formato).toBe("post")
    expect(atividadeDoCaminho("x/comments/reels_comments.json")).toEqual({ tipo: "comentario", formato: "reel" })
    expect(atividadeDoCaminho("x/comments/hype.json")).toEqual({ tipo: "comentario", formato: "story" })
  })

  it("ignora o resto: coleções, curtidas em comentários, anúncios, enquetes e o mesmo arquivo em HTML", async () => {
    for (const caminho of ["x/saved/saved_collections.json", "x/likes/liked_comments.json", "x/ads_information/ads_and_topics/ads_viewed.json", "x/story_interactions/polls.json", "x/likes/liked_posts.html", "x/personal_information/profile.json"]) {
      expect(atividadeDoCaminho(caminho), caminho).toBeNull()
    }
  })

  it("reconhece a exportação em HTML pelos mesmos nomes", async () => {
    expect(ehAtividadeEmHtml("x/your_instagram_activity/likes/liked_posts.html")).toBe(true)
    expect(ehAtividadeEmHtml("x/your_instagram_activity/comments/reels_comments.html")).toBe(true)
    expect(ehAtividadeEmHtml("x/start_here.html")).toBe(false)
    expect(ehAtividadeEmHtml("x/likes/liked_posts.json")).toBe(false)
  })
})

describe("lerAtividade: a exportação inventada", () => {
  let r: Awaited<ReturnType<typeof lerAtividade>>
  beforeAll(async () => {
    r = await lerAtividade(arquivosDeTexto())
  })

  it("traz os sete tipos, sem repetição, e as contas dos itens", async () => {
    const porTipo: Record<string, number> = {}
    for (const i of r.itens) porTipo[i.tipo] = (porTipo[i.tipo] ?? 0) + 1
    expect(porTipo).toEqual(ESPERADO.itens)
    expect(r.itens).toHaveLength(ESPERADO.total)
    expect(r.contas.map((c) => c.usuario)).toEqual(["agencia.top", "ana.amiga", "bia.prima", "criador.famoso", "joao.silva", "loja.do.bairro", "maria.exemplo"])
    expect(r.contas).toHaveLength(ESPERADO.contas)
  })

  it("conserta a acentuação de legenda, nome e hashtags, e guarda as hashtags em minúsculo, sem #", async () => {
    const post = r.itens.find((i) => i.url === `${IG}/p/CBBB222/` && i.tipo === "curtida")!
    expect(post).toMatchObject({ usuario: "joao.silva", nome: "João Silva", formato: "post", legenda: "Há 14 anos eu comecei do zero 😀 e hoje ensino o que aprendi", hashtags: ["empreendedorismo", "conteúdo"] })
    const maria = r.itens.find((i) => i.url === `${IG}/reel/CAAA111/` && i.tipo === "curtida")!
    expect(maria.hashtags).toEqual(["marketingdigital", "vendas"])
    expect(maria.legenda).toBe("Como cobrar mais caro sem perder clientes\nUm passo a passo curto, sem enrolação")
    expect(r.contas.find((c) => c.usuario === "agencia.top")?.nome).toBe("Agência Top")
    for (const i of r.itens) expect(i.legenda + i.nome + i.hashtags.join(), i.url).not.toMatch(/[ÃðÂ]/)
  })

  it("o formato vem do link, e a pesquisa do endereço (?igsh=) não faz parte da publicação", async () => {
    expect(r.itens.find((i) => i.usuario === "loja.do.bairro")).toMatchObject({ url: `${IG}/p/CDDD444/`, formato: "post" })
    expect(r.itens.filter((i) => i.tipo === "story_curtido").every((i) => i.formato === "story")).toBe(true)
    expect(r.itens.filter((i) => i.tipo === "visto").every((i) => i.formato === "reel")).toBe(true)
  })

  it("a mesma interação repetida vira um item só, com a data mais recente; o mesmo link em outro tipo é outro item", async () => {
    const curtidas = r.itens.filter((i) => i.url === `${IG}/reel/CAAA111/`)
    expect(curtidas.map((i) => i.tipo).sort()).toEqual(["curtida", "salvo"])
    expect(curtidas.find((i) => i.tipo === "curtida")!.interagiuEm).toEqual(new Date("2026-09-20T12:00:00Z"))
    expect(r.ignorados).toContainEqual({ motivo: "repetidos", quantidade: 1 })
  })

  it("o dono de um story vem do Dono ou, sem ele, do link /stories/<usuario>/<id>", async () => {
    expect(r.itens.filter((i) => i.usuario === "ana.amiga" && i.tipo === "story_curtido")).toHaveLength(6)
    expect(r.itens.find((i) => i.usuario === "bia.prima")).toMatchObject({ tipo: "story_curtido", url: `${IG}/stories/bia.prima/3000000000000000010`, nome: null })
  })

  it("comentário: três formatos, rótulos em inglês e em português, chave comentario:<timestamp>:<dono>:<k> e o texto nunca é guardado", async () => {
    const comentarios = r.itens.filter((i) => i.tipo === "comentario")
    expect(comentarios.map((c) => c.usuario).sort()).toEqual(["ana.amiga", "joao.silva", "maria.exemplo"])
    expect(comentarios.map((c) => c.formato).sort()).toEqual(["post", "reel", "story"])
    for (const c of comentarios) {
      expect(c.url).toMatch(/^comentario:\d{10}:[a-z0-9._]+:0$/)
      expect(c.legenda).toBe("")
      expect(c.hashtags).toEqual([])
    }
    const doPost = comentarios.find((c) => c.usuario === "maria.exemplo")!
    expect(doPost.url.split(":")[1]).toBe(String(em("2026-09-15T14:00:00Z")))
    expect(doPost.interagiuEm).toEqual(new Date("2026-09-15T14:00:00Z"))
    // nem o texto, nem pedaço dele, aparece no resultado
    const tudo = JSON.stringify(r)
    for (const pedaco of ["Adorei a dica", "Muito bom", "Que lindo", "vou testar"]) expect(tudo).not.toContain(pedaco)
  })

  it("a chave do comentário não deriva do texto: o mesmo comentário dá a mesma chave, e outro texto no mesmo instante também", async () => {
    const com = async (texto: string) => (await lerAtividade(umArquivo("comments/hype", { comments_story_comments: [comentario("2026-09-18T14:00:00Z", texto, "ana.amiga")] }))).itens[0]!
    const um = await com("Que lindo")
    expect(um.url).toBe(`comentario:${em("2026-09-18T14:00:00Z")}:ana.amiga:0`)
    expect((await com("Que lindo")).url).toBe(um.url)
    // nada do texto entra na chave: recuperar um comentário curto por dicionário não é possível
    expect((await com("Que feio")).url).toBe(um.url)
    expect((await com("Que lindo")).url).not.toContain("lindo")
  })

  it("comentários do mesmo dono no mesmo segundo ganham k = 0, 1, 2 na ordem do arquivo; donos ou segundos diferentes recomeçam em 0", async () => {
    const r = await lerAtividade(
      umArquivo("comments/post_comments_1", [
        comentario("2026-09-18T14:00:00Z", "primeiro", "ana.amiga"),
        comentario("2026-09-18T14:00:00Z", "segundo", "ana.amiga"),
        comentario("2026-09-18T14:00:00Z", "terceiro", "joao.silva"),
        comentario("2026-09-18T14:00:01Z", "quarto", "ana.amiga"),
        comentario("2026-09-18T14:00:00Z", "quinto", "ana.amiga"),
      ]),
    )
    const t = em("2026-09-18T14:00:00Z")
    expect(r.itens.map((i) => i.url)).toEqual([`comentario:${t}:ana.amiga:0`, `comentario:${t}:ana.amiga:1`, `comentario:${t}:joao.silva:0`, `comentario:${t + 1}:ana.amiga:0`, `comentario:${t}:ana.amiga:2`])
    expect(r.ignorados).toEqual([])
  })

  it("o resultado não depende da ordem em que os arquivos chegam do zip", async () => {
    const arquivos = arquivosDeTexto()
    const a = await lerAtividade(arquivos)
    const b = await lerAtividade([...arquivos].reverse())
    const chaves = (x: typeof a) => x.itens.map((i) => `${i.tipo}|${i.url}|${i.usuario}`).sort()
    expect(chaves(b)).toEqual(chaves(a))
  })

  it("o que não dá para aproveitar vai para ignorados, contado: itens sem dono e comentário sem dono", async () => {
    expect(r.ignorados).toContainEqual({ motivo: "item_sem_dono", quantidade: 2 })
    expect(r.ignorados).toContainEqual({ motivo: "comentario_sem_dono", quantidade: 1 })
    expect(r.ignorados.map((i) => i.motivo).sort()).toEqual(["comentario_sem_dono", "item_sem_dono", "repetidos"])
  })

  it("o período é do item mais antigo ao mais novo, e os arquivos que não importam nem são abertos", async () => {
    expect(r.periodo).toEqual({ inicio: new Date("2026-08-20T12:00:00Z"), fim: new Date("2026-10-02T09:00:00Z") })
    // liked_comments.json tem um conteúdo que nem é JSON: se tivesse sido lido, apareceria um arquivo ilegível
    expect(r.ignorados.some((i) => i.motivo === "arquivo_ilegivel")).toBe(false)
  })
})

describe("lerAtividade: o que muda de uma exportação para outra", () => {
  it("rótulos em inglês (prováveis, não conferidos ao vivo) funcionam", async () => {
    const item = {
      timestamp: em("2026-09-01T10:00:00Z"),
      label_values: [
        { label: "URL", value: `${IG}/reel/EN1/` },
        { label: "Caption", value: "A caption in English" },
        { label: "Title", value: "" },
        { title: "Hashtags", dict: [{ dict: [{ label: "Name", value: "Growth" }], title: "" }] },
        { title: "Owner", dict: [{ dict: [{ label: "URL", value: `${IG}/jane.doe` }, { label: "Name", value: "Jane Doe" }, { label: "Username", value: "jane.doe" }], title: "" }] },
      ],
    }
    expect((await lerAtividade(umArquivo("likes/liked_posts", [item]))).itens).toEqual([
      expect.objectContaining({ usuario: "jane.doe", nome: "Jane Doe", legenda: "A caption in English", hashtags: ["growth"], formato: "reel", tipo: "curtida" }),
    ])
  })

  it("rótulos em espanhol (prováveis, não conferidos ao vivo) funcionam", async () => {
    const item = {
      timestamp: em("2026-09-01T10:00:00Z"),
      label_values: [
        { label: "URL", value: `${IG}/p/ES1/` },
        { label: "Descripción", value: "Una descripción en español" },
        { title: "Hashtags", dict: [{ dict: [{ label: "Nombre", value: "Marketing" }], title: "" }] },
        { title: "Propietario", dict: [{ dict: [{ label: "URL", value: `${IG}/juan.perez` }, { label: "Nombre", value: "Juan Pérez" }, { label: "Nombre de usuario", value: "juan.perez" }], title: "" }] },
      ],
    }
    expect((await lerAtividade(umArquivo("saved/saved_posts", [item]))).itens).toEqual([
      expect.objectContaining({ usuario: "juan.perez", nome: "Juan Pérez", legenda: "Una descripción en español", hashtags: ["marketing"], formato: "post", tipo: "salvo" }),
    ])
  })

  it("com rótulos que ninguém conhece, cai na forma: legenda é o texto mais longo que não é link, dono é o bloco com URL, nome e usuário", async () => {
    const item = {
      timestamp: em("2026-09-01T10:00:00Z"),
      label_values: [
        { label: "URL", value: `${IG}/reel/FR1/` },
        { label: "Texte", value: "Une légende un peu plus longue que le titre" },
        { label: "Intitulé", value: "court" },
        { title: "Hashtags", dict: [{ dict: [{ label: "Nom", value: "marque" }], title: "" }] },
        { title: "Compte", dict: [{ dict: [{ label: "Adresse", value: "https://exemple.fr" }, { label: "Prénom", value: "Marie Dupont" }, { label: "Identifiant", value: "marie.dupont" }], title: "" }] },
        { title: "Partenaire", dict: [] },
      ],
    }
    expect((await lerAtividade(umArquivo("likes/liked_posts", [item]))).itens).toEqual([
      expect.objectContaining({ usuario: "marie.dupont", nome: "Marie Dupont", legenda: "Une légende un peu plus longue que le titre", hashtags: ["marque"] }),
    ])
  })

  it("comentários em rótulos desconhecidos também caem na forma (hora com timestamp, dono que parece @)", async () => {
    const item = {
      string_map_data: { Texte: { value: "Un commentaire assez long pour ser o texto" }, Compte: { value: "marie.dupont" }, Quand: { timestamp: em("2026-09-02T10:00:00Z") } },
    }
    const [c] = (await lerAtividade(umArquivo("comments/reels_comments", { comments_reels_comments: [item] }))).itens
    expect(c).toMatchObject({ tipo: "comentario", usuario: "marie.dupont", formato: "reel" })
  })

  it("aceita o array dentro de um objeto, e o BOM no começo do arquivo", async () => {
    const item = itemDeAtividade({ quando: "2026-09-01T10:00:00Z", url: `${IG}/reel/AAA/`, legenda: "texto", dono: { usuario: "x.y", nome: "X Y" } })
    const comObjeto = (await lerAtividade(umArquivo("likes/liked_posts", { likes_media_likes: [item] })))
    expect(comObjeto.itens).toHaveLength(1)
    const comBom: ArquivoDeAtividade[] = [{ caminho: "likes/liked_posts.json", texto: String.fromCharCode(0xfeff) + JSON.stringify([item]) }]
    expect((await lerAtividade(comBom)).itens).toHaveLength(1)
  })

  it("um arquivo que não é JSON vira ignorado com o nome dele, e não derruba os outros", async () => {
    const r = (await lerAtividade([
      { caminho: "x/likes/liked_posts.json", texto: "{ isto não é json" },
      ...umArquivo("saved/saved_posts", [itemDeAtividade({ quando: "2026-09-01T10:00:00Z", url: `${IG}/reel/AAA/`, legenda: "ok", dono: { usuario: "x.y", nome: "X Y" } })]),
    ]))
    expect(r.itens).toHaveLength(1)
    expect(r.ignorados).toEqual([{ motivo: "arquivo_ilegivel", quantidade: 1, arquivo: "liked_posts.json" }])
  })

  it("item sem data, sem link e em formato desconhecido é ignorado e contado", async () => {
    const bom = itemDeAtividade({ quando: "2026-09-01T10:00:00Z", url: `${IG}/reel/AAA/`, legenda: "ok", dono: { usuario: "x.y", nome: "X Y" } })
    const semData = { ...bom, timestamp: undefined }
    const semLink = { ...bom, label_values: bom.label_values.filter((v) => (v as { label?: string }).label !== "URL") }
    const velho = { title: "x.y", string_list_data: [{ href: `${IG}/p/OLD/`, timestamp: 1 }] }
    const r = (await lerAtividade(umArquivo("likes/liked_posts", [bom, semData, semLink, velho, "texto solto", null])))
    expect(r.itens).toHaveLength(1)
    expect(r.ignorados).toContainEqual({ motivo: "item_sem_data", quantidade: 1 })
    expect(r.ignorados).toContainEqual({ motivo: "item_ilegivel", quantidade: 3 })
    // o formato antigo (string_list_data) é contado à parte: a mensagem pede uma exportação nova
    expect(r.ignorados).toContainEqual({ motivo: "formato_antigo", quantidade: 1 })
  })

  it("aceita o timestamp em milissegundos, e usuário com @ e maiúsculas vira minúsculo sem @", async () => {
    const item = itemDeAtividade({ quando: "2026-09-01T10:00:00Z", url: `${IG}/reel/AAA/`, legenda: "ok", dono: { usuario: "@Maria.Exemplo", nome: "Maria" } })
    const emMs = { ...item, timestamp: item.timestamp * 1000 }
    const [i] = (await lerAtividade(umArquivo("likes/liked_posts", [emMs]))).itens
    expect(i).toMatchObject({ usuario: "maria.exemplo", interagiuEm: new Date("2026-09-01T10:00:00Z") })
  })

  it("uma conta sem nenhum item nunca aparece, e o nome mais recente vale", async () => {
    const r = (await lerAtividade(
      umArquivo("likes/liked_posts", [
        itemDeAtividade({ quando: "2026-09-01T10:00:00Z", url: `${IG}/reel/A/`, legenda: "a", dono: { usuario: "x.y", nome: "Nome Velho" } }),
        itemDeAtividade({ quando: "2026-09-05T10:00:00Z", url: `${IG}/reel/B/`, legenda: "b", dono: { usuario: "x.y", nome: "Nome Novo" } }),
      ]),
    ))
    expect(r.contas).toEqual([{ usuario: "x.y", nome: "Nome Novo" }])
  })

  it("sem arquivos de atividade, não há nada: itens vazios e período nulo", async () => {
    expect((await lerAtividade([{ caminho: "x/saved/saved_collections.json", texto: "{}" }]))).toEqual({ itens: [], contas: [], periodo: { inicio: null, fim: null }, ignorados: [] })
  })
})

describe("lerAtividade: tetos contra o zip hostil", () => {
  const ORIGINAIS = { ...LIMITES_DA_IMPORTACAO }
  afterEach(() => {
    Object.assign(LIMITES_DA_IMPORTACAO, ORIGINAIS)
    vi.restoreAllMocks()
  })
  const brutos = (n: number, item = "{}"): ArquivoDeAtividade[] => [{ caminho: "x/likes/liked_posts.json", texto: `[${Array.from({ length: n }, () => item).join(",")}]` }]

  it("os tetos do desenho: 100 mil itens e 20 mil contas por importação", () => {
    expect(ORIGINAIS.itens).toBe(100_000)
    expect(ORIGINAIS.contas).toBe(20_000)
  })

  it("itens demais: recusa, mesmo vazios (o teto vale para o que o arquivo traz, não para o que foi aproveitado)", async () => {
    Object.assign(LIMITES_DA_IMPORTACAO, { itens: 5 })
    await expect(lerAtividade(brutos(6))).rejects.toBeInstanceOf(ExcessoNaImportacao)
    await expect(lerAtividade(brutos(6))).rejects.toMatchObject({ limite: "itens" })
    // no teto, passa; o total soma os arquivos
    await expect(lerAtividade(brutos(5))).resolves.toMatchObject({ itens: [] })
    const doisArquivos = [...brutos(3), { caminho: "x/saved/saved_posts.json", texto: brutos(3)[0]!.texto }]
    await expect(lerAtividade(doisArquivos)).rejects.toMatchObject({ limite: "itens" })
  })

  it("contas demais: recusa assim que passa do teto", async () => {
    Object.assign(LIMITES_DA_IMPORTACAO, { contas: 2 })
    const dono = (u: string, n: number) => itemDeAtividade({ quando: "2026-09-01T10:00:00Z", url: `${IG}/reel/C${n}/`, legenda: "x", dono: { usuario: u, nome: u } })
    const texto = (donos: string[]) => JSON.stringify(quebrarTudo(donos.map((u, n) => dono(u, n))))
    await expect(lerAtividade([{ caminho: "x/likes/liked_posts.json", texto: texto(["a.a", "b.b", "c.c"]) }])).rejects.toMatchObject({ limite: "contas" })
    await expect(lerAtividade([{ caminho: "x/likes/liked_posts.json", texto: texto(["a.a", "b.b", "a.a"]) }])).resolves.toMatchObject({ contas: [{ usuario: "a.a" }, { usuario: "b.b" }] })
  })

  it("chaves demais no texto: recusa ANTES de ler o JSON (o JSON.parse nem roda)", async () => {
    Object.assign(LIMITES_DA_IMPORTACAO, { chaves: 100 })
    const parse = vi.spyOn(JSON, "parse")
    await expect(lerAtividade(brutos(101))).rejects.toMatchObject({ limite: "itens" })
    expect(parse).not.toHaveBeenCalled()
    await expect(lerAtividade(brutos(100))).resolves.toBeDefined()
  })

  it("um zip hostil pequeno (150 mil itens vazios, uns 450 KB) é recusado rápido", async () => {
    const inicio = Date.now()
    await expect(lerAtividade(brutos(150_000))).rejects.toMatchObject({ limite: "itens" })
    expect(Date.now() - inicio).toBeLessThan(2000)
  })

  it("cede o servidor entre os blocos: outras tarefas rodam enquanto um arquivo grande é lido", async () => {
    let ticks = 0
    let parar = false
    const contador = (async () => {
      while (!parar) {
        await new Promise((r) => setImmediate(r))
        ticks += 1
      }
    })()
    await lerAtividade(brutos(60_000))
    parar = true
    await contador
    // 60 mil itens em blocos de 2 mil: ao menos 30 devolveram o controle
    expect(ticks).toBeGreaterThanOrEqual(30)
  })
})
