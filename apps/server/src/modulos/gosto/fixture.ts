import { crc32, deflateRawSync } from "node:zlib"

/**
 * Material dos testes do módulo: um construtor de .zip mínimo e uma exportação do Instagram INVENTADA (nenhum dado real), com a
 * acentuação quebrada de propósito, como o Instagram a entrega (UTF-8 lido como Latin-1). Nada aqui roda no app.
 */

export interface EntradaDeTeste {
  nome: string
  dados: Buffer | string
  /** `deflate` por padrão; `stored` grava sem comprimir. */
  metodo?: "stored" | "deflate"
}

/** Monta um .zip válido (sem ZIP64). Os testes que precisam de um zip torto montam este e mexem nos bytes. */
export function montarZipDeTeste(entradas: EntradaDeTeste[], opcoes: { comentario?: string } = {}): Buffer {
  const locais: Buffer[] = []
  const centrais: Buffer[] = []
  let deslocamento = 0
  for (const e of entradas) {
    const nome = Buffer.from(e.nome, "utf8")
    const dados = Buffer.isBuffer(e.dados) ? e.dados : Buffer.from(e.dados, "utf8")
    const comprimir = (e.metodo ?? "deflate") === "deflate"
    const corpo = comprimir ? deflateRawSync(dados) : dados
    const crc = crc32(dados) >>> 0

    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(20, 4)
    local.writeUInt16LE(0x0800, 6)
    local.writeUInt16LE(comprimir ? 8 : 0, 8)
    local.writeUInt32LE(crc, 14)
    local.writeUInt32LE(corpo.length, 18)
    local.writeUInt32LE(dados.length, 22)
    local.writeUInt16LE(nome.length, 26)
    locais.push(local, nome, corpo)

    const central = Buffer.alloc(46)
    central.writeUInt32LE(0x02014b50, 0)
    central.writeUInt16LE(20, 4)
    central.writeUInt16LE(20, 6)
    central.writeUInt16LE(0x0800, 8)
    central.writeUInt16LE(comprimir ? 8 : 0, 10)
    central.writeUInt32LE(crc, 16)
    central.writeUInt32LE(corpo.length, 20)
    central.writeUInt32LE(dados.length, 24)
    central.writeUInt16LE(nome.length, 28)
    central.writeUInt32LE(deslocamento, 42)
    centrais.push(central, nome)
    deslocamento += 30 + nome.length + corpo.length
  }
  const comentario = Buffer.from(opcoes.comentario ?? "", "utf8")
  const tamanhoCentral = centrais.reduce((soma, b) => soma + b.length, 0)
  const fim = Buffer.alloc(22)
  fim.writeUInt32LE(0x06054b50, 0)
  fim.writeUInt16LE(entradas.length, 8)
  fim.writeUInt16LE(entradas.length, 10)
  fim.writeUInt32LE(tamanhoCentral, 12)
  fim.writeUInt32LE(deslocamento, 16)
  fim.writeUInt16LE(comentario.length, 20)
  return Buffer.concat([...locais, ...centrais, fim, comentario])
}

/** Onde, dentro do zip, começa o registro do diretório central da entrada `indice` (para os testes que adulteram um campo). */
export function posicaoDoRegistroCentral(zip: Buffer, indice: number): number {
  const fim = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]))
  let posicao = zip.readUInt32LE(fim + 16)
  for (let i = 0; i < indice; i++) posicao += 46 + zip.readUInt16LE(posicao + 28) + zip.readUInt16LE(posicao + 30) + zip.readUInt16LE(posicao + 32)
  return posicao
}

// ---- a exportação inventada -----------------------------------------------------------------------------------------------------

/** Faz o que o Instagram faz: escreve em UTF-8 e deixa quem lê decodificar como Latin-1 ("Há" vira "HÃ¡"). */
export const quebrar = (texto: string): string => Buffer.from(texto, "utf8").toString("latin1")

/** Quebra todo texto de um objeto: valores, rótulos e títulos (a exportação quebra tudo, até os nomes dos campos). */
export function quebrarTudo<T>(valor: T): T {
  if (typeof valor === "string") return quebrar(valor) as T
  if (Array.isArray(valor)) return valor.map(quebrarTudo) as T
  if (valor !== null && typeof valor === "object") return Object.fromEntries(Object.entries(valor).map(([k, v]) => [quebrar(k), quebrarTudo(v)])) as T
  return valor
}

/** Segundos desde 1970 de uma data ISO. */
export const em = (iso: string): number => Math.floor(new Date(iso).getTime() / 1000)

const IG = "https://www.instagram.com"

interface DadosDoItem {
  quando: string
  url: string
  legenda?: string
  hashtags?: string[]
  dono?: { usuario: string; nome: string }
  /** Campos a mais, como os de posts_viewed.json e videos_watched.json. */
  extras?: boolean
}

/** Um item de curtida, salvo, story ou visto, no formato do arquivo (rótulos em português). */
export function itemDeAtividade(d: DadosDoItem) {
  const valores: unknown[] = [{ label: "URL", value: d.url, href: d.url }]
  if (d.legenda !== undefined) valores.push({ label: "Legenda", value: d.legenda }, { label: "Título", value: "" })
  valores.push({ title: "Hashtags", dict: (d.hashtags ?? []).map((h) => ({ dict: [{ label: "Nome", value: h }], title: "" })) })
  if (d.dono) {
    valores.push({
      title: "Dono",
      dict: [{ dict: [{ label: "URL", value: `${IG}/${d.dono.usuario}` }, { label: "Nome", value: d.dono.nome }, { label: "Nome de usuário", value: d.dono.usuario }], title: "" }],
    })
  }
  if (d.extras) valores.push({ label: "URL pública da Biblioteca de Anúncios", value: "https://www.facebook.com/ads/library/?id=1" }, { title: "Perfil do parceiro de marca", dict: [] })
  valores.push({ title: "Parceiro de marca", dict: [] })
  return { timestamp: em(d.quando), media: [], label_values: valores, fbid: "17900000000000000" }
}

/** Um comentário no formato dos três arquivos (`Comment`, `Media Owner`, `Time`). */
export const comentario = (quando: string, texto: string, dono: string | null, rotulos: { texto: string; dono: string; hora: string } = { texto: "Comment", dono: "Media Owner", hora: "Time" }) => ({
  media_list_data: [{ uri: "" }],
  string_map_data: {
    [rotulos.texto]: { value: texto },
    ...(dono === null ? {} : { [rotulos.dono]: { value: dono } }),
    [rotulos.hora]: { timestamp: em(quando) },
  },
})

const MARIA = { usuario: "maria.exemplo", nome: "Maria Exemplo | Marketing" }
const JOAO = { usuario: "joao.silva", nome: "João Silva" }
const AGENCIA = { usuario: "agencia.top", nome: "Agência Top" }
const ANA = { usuario: "ana.amiga", nome: "Ana Amiga" }
const CRIADOR = { usuario: "criador.famoso", nome: "Criador Famoso" }

/** Os arquivos JSON da exportação inventada, por caminho. Tudo com a acentuação quebrada. */
export function arquivosDaExportacao(): Record<string, unknown> {
  const curtidas = [
    itemDeAtividade({ quando: "2026-08-15T12:00:00Z", url: `${IG}/reel/CAAA111/`, legenda: "Como cobrar mais caro sem perder clientes\nUm passo a passo curto, sem enrolação", hashtags: ["MarketingDigital", "vendas"], dono: MARIA }),
    itemDeAtividade({ quando: "2026-09-03T12:00:00Z", url: `${IG}/p/CBBB222/`, legenda: "Há 14 anos eu comecei do zero 😀 e hoje ensino o que aprendi", hashtags: ["empreendedorismo", "conteúdo"], dono: JOAO }),
    itemDeAtividade({ quando: "2026-09-10T12:00:00Z", url: `${IG}/reel/CCCC333/`, legenda: "Mito: precisa de muito dinheiro para anunciar", hashtags: [], dono: MARIA }),
    // a mesma publicação curtida de novo, mais tarde: vira um item só, com a data mais recente
    itemDeAtividade({ quando: "2026-09-20T12:00:00Z", url: `${IG}/reel/CAAA111/`, legenda: "Como cobrar mais caro sem perder clientes\nUm passo a passo curto, sem enrolação", hashtags: ["MarketingDigital", "vendas"], dono: MARIA }),
    // sem dono e com link que não o entrega: ignorado
    itemDeAtividade({ quando: "2026-09-11T12:00:00Z", url: `${IG}/reel/CEEE000/`, legenda: "Sem dono nenhum", hashtags: [] }),
    // com parâmetro no link: a pesquisa do endereço não faz parte da publicação
    itemDeAtividade({ quando: "2026-09-12T12:00:00Z", url: `${IG}/p/CDDD444/?igsh=abc123`, legenda: "Promoção da semana: leve 2 e pague 1", hashtags: ["promoção"], dono: { usuario: "loja.do.bairro", nome: "Loja do Bairro" } }),
  ]
  const salvos = [
    itemDeAtividade({ quando: "2026-08-20T12:00:00Z", url: `${IG}/reel/CAAA111/`, legenda: "Como cobrar mais caro sem perder clientes\nUm passo a passo curto, sem enrolação", hashtags: ["MarketingDigital"], dono: MARIA }),
    itemDeAtividade({ quando: "2026-09-05T12:00:00Z", url: `${IG}/p/CFFF555/`, legenda: "Checklist de uma landing page que converte: promessa, prova, oferta e chamada", hashtags: ["landingpage", "conversão"], dono: AGENCIA }),
    itemDeAtividade({ quando: "2026-09-06T12:00:00Z", url: `${IG}/p/CBBB222/`, legenda: "Há 14 anos eu comecei do zero 😀 e hoje ensino o que aprendi", hashtags: ["empreendedorismo"], dono: JOAO }),
  ]
  const storiesCurtidos = [
    ...[1, 2, 3, 4, 5, 6].map((n) => itemDeAtividade({ quando: `2026-09-0${n}T20:00:00Z`, url: `${IG}/stories/ana.amiga/300000000000000000${n}`, hashtags: [], dono: ANA })),
    // sem Dono: o dono vem do link do story
    itemDeAtividade({ quando: "2026-09-07T20:00:00Z", url: `${IG}/stories/bia.prima/3000000000000000010`, hashtags: [] }),
    // story de destaque, sem Dono: o link não entrega o dono
    itemDeAtividade({ quando: "2026-09-08T20:00:00Z", url: `${IG}/stories/highlights/17900000000000001`, hashtags: [] }),
  ]
  const reelsVistos = [
    itemDeAtividade({ quando: "2026-09-28T09:00:00Z", url: `${IG}/reel/CGGG666/`, legenda: "Três erros que travam o seu Instagram", hashtags: ["instagram"], dono: CRIADOR }),
    itemDeAtividade({ quando: "2026-09-29T09:00:00Z", url: `${IG}/reel/CHHH777/`, legenda: "", hashtags: [], dono: CRIADOR }),
  ]
  const postsVistos = [itemDeAtividade({ quando: "2026-10-01T09:00:00Z", url: `${IG}/p/CIII888/`, legenda: "Dicas rápidas de copy para o seu anúncio", hashtags: ["copy"], dono: AGENCIA, extras: true })]
  const videosAssistidos = [itemDeAtividade({ quando: "2026-10-02T09:00:00Z", url: `${IG}/reel/CJJJ999/`, legenda: "Bastidores de uma gravação de vídeo", hashtags: [], dono: JOAO, extras: true })]

  const por = (pasta: string, nome: string) => `instagram-teste/your_instagram_activity/${pasta}/${nome}.json`
  return {
    [por("likes", "liked_posts")]: curtidas,
    [por("saved", "saved_posts")]: salvos,
    [por("story_interactions", "story_likes")]: storiesCurtidos,
    [por("story_interactions", "stories_viewed")]: reelsVistos,
    "instagram-teste/ads_information/ads_and_topics/posts_viewed.json": postsVistos,
    "instagram-teste/ads_information/ads_and_topics/videos_watched.json": videosAssistidos,
    // comentários: os três formatos, com rótulos em inglês e, num deles, em português
    [por("comments", "post_comments_1")]: [
      comentario("2026-09-15T14:00:00Z", "Adorei a dica, vou testar hoje! 🔥", MARIA.usuario),
      comentario("2026-09-16T14:00:00Z", "Comentário que ninguém sabe de quem é", null),
    ],
    [por("comments", "reels_comments")]: {
      comments_reels_comments: [comentario("2026-09-17T14:00:00Z", "Muito bom!", JOAO.usuario, { texto: "Comentário", dono: "Proprietário da mídia", hora: "Hora" })],
    },
    [por("comments", "hype")]: { comments_story_comments: [comentario("2026-09-18T14:00:00Z", "Que lindo", ANA.usuario)] },
    // o que o importador ignora (não pode nem ser lido: o conteúdo abaixo nem é JSON)
    [por("likes", "liked_comments")]: "isto nem é JSON",
    [por("saved", "saved_collections")]: { saved_saved_collections: [] },
  }
}

/** O zip da exportação inventada. `extras` entra por cima (caminho e conteúdo; texto vira o corpo sem converter). */
export function zipDaExportacao(extras: Record<string, unknown> = {}): Buffer {
  const todos = { ...arquivosDaExportacao(), ...extras }
  return montarZipDeTeste(Object.entries(todos).map(([nome, conteudo]) => ({ nome, dados: typeof conteudo === "string" ? conteudo : JSON.stringify(quebrarTudo(conteudo)) })))
}

/** Quantas interações únicas a exportação inventada tem, por tipo, e quantas contas. Conferido à mão contra `arquivosDaExportacao`. */
export const ESPERADO = {
  itens: { curtida: 4, salvo: 3, story_curtido: 7, visto: 2, post_visto: 1, video_assistido: 1, comentario: 3 },
  total: 21,
  /** maria.exemplo, joao.silva, loja.do.bairro, agencia.top, ana.amiga, bia.prima, criador.famoso. */
  contas: 7,
}

/**
 * Um zip com `quantos` curtidas inventadas, de contas diferentes, cada uma com uma legenda que dá para classificar. Com `invertido`,
 * os itens vêm na ordem contrária: os testes de concorrência importam o mesmo conteúdo em duas ordens para pegar travas em ordem trocada.
 */
export function zipGrande(quantos: number, opcoes: { invertido?: boolean; donos?: number } = {}): Buffer {
  const donos = opcoes.donos ?? 40
  const itens = Array.from({ length: quantos }, (_, i) =>
    itemDeAtividade({ quando: "2026-09-01T10:00:00Z", url: `${IG}/reel/G${String(i).padStart(5, "0")}/`, legenda: `Legenda inventada do item ${i} com texto para classificar`, hashtags: ["lote"], dono: { usuario: `conta.${i % donos}`, nome: `Conta ${i % donos}` } }),
  )
  if (opcoes.invertido) itens.reverse()
  return montarZipDeTeste([{ nome: "x/your_instagram_activity/likes/liked_posts.json", dados: JSON.stringify(quebrarTudo(itens)) }])
}
