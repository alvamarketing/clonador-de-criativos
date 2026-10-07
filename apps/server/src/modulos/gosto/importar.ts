import { ceder } from "./ceder"
import type { Formato, TipoInteracao } from "./tipos"

/**
 * Do conjunto de arquivos da exportação "Suas atividades" do Instagram para itens normalizados. Função pura: recebe o texto de cada
 * JSON e devolve o que importa (quem, o quê, quando), sem tocar em banco nem rede. O formato foi conferido em 6 de outubro de 2026
 * com uma exportação em português; os rótulos em inglês e em espanhol abaixo são os mais prováveis e NÃO foram conferidos ao vivo:
 * quando nenhum casa, o importador cai na forma da estrutura (veja `lerCamposDoItem`).
 */

// ---- quais arquivos importam ---------------------------------------------------------------------------------------------------

interface AtividadeConhecida {
  tipo: TipoInteracao
  /** O caminho dentro do zip termina assim (a pasta de cima do arquivo varia entre versões da exportação). */
  caminho: RegExp
  /** Num comentário, o formato vem do arquivo: a exportação não diz mais nada sobre a publicação comentada. */
  formato?: Formato
}

/** O sufixo, sem a extensão: o mesmo vale para o JSON e para o HTML (que serve só para dar o aviso certo). */
const ATIVIDADES: AtividadeConhecida[] = [
  { tipo: "curtida", caminho: /(^|\/)likes\/liked_posts/ },
  { tipo: "salvo", caminho: /(^|\/)saved\/saved_posts/ },
  { tipo: "story_curtido", caminho: /(^|\/)story_interactions\/story_likes/ },
  { tipo: "visto", caminho: /(^|\/)story_interactions\/stories_viewed/ },
  { tipo: "post_visto", caminho: /(^|\/)ads_and_topics\/posts_viewed/ },
  { tipo: "video_assistido", caminho: /(^|\/)ads_and_topics\/videos_watched/ },
  { tipo: "comentario", caminho: /(^|\/)comments\/post_comments(_\d+)?/, formato: "post" },
  { tipo: "comentario", caminho: /(^|\/)comments\/reels_comments/, formato: "reel" },
  { tipo: "comentario", caminho: /(^|\/)comments\/hype/, formato: "story" },
]

/** O arquivo de dentro do zip é uma das atividades que importam, em JSON? Devolve de qual. */
export function atividadeDoCaminho(caminho: string): { tipo: TipoInteracao; formato?: Formato } | null {
  for (const a of ATIVIDADES) if (a.caminho.test(caminho) && /\.json$/i.test(caminho)) return { tipo: a.tipo, formato: a.formato }
  return null
}

/** Os mesmos arquivos, mas em HTML: a pessoa exportou no formato errado. */
export const ehAtividadeEmHtml = (caminho: string): boolean => /\.html?$/i.test(caminho) && ATIVIDADES.some((a) => a.caminho.test(caminho))

/**
 * Os tetos de uma importação, contra um zip hostil (milhões de itens vazios param o servidor). Todos têm mensagem em português clara.
 * É um objeto para os testes poderem baixá-los. `chaves` é um teto barato, contado no texto ANTES de ler o JSON: cada item de verdade
 * traz algumas dezenas de `{`, então passar de `chaves` é item demais, e nem se gasta memória lendo.
 */
export const LIMITES_DA_IMPORTACAO = { itens: 100_000, contas: 20_000, chaves: 4_000_000 }

/** A importação passou de um dos tetos. */
export class ExcessoNaImportacao extends Error {
  constructor(readonly limite: "itens" | "contas") {
    super(limite)
  }
}

/** Uma legenda guardada passa de tantos caracteres? É cortada: a de um post passa pouco de 2.200. */
export const LEGENDA_MAX = 5000
export const HASHTAGS_MAX = 30

// ---- tipos ---------------------------------------------------------------------------------------------------------------------

export interface ItemImportado {
  tipo: TipoInteracao
  /** Dono da publicação: minúsculo, sem @. */
  usuario: string
  nome: string | null
  /** O link. Num comentário, `comentario:<timestamp>:<hash curto do texto>` (o texto nunca é guardado). */
  url: string
  formato: Formato
  interagiuEm: Date
  legenda: string
  hashtags: string[]
}

export type MotivoIgnorado = "item_ilegivel" | "formato_antigo" | "item_sem_dono" | "item_sem_data" | "comentario_sem_dono" | "repetidos" | "arquivo_ilegivel"

export interface Ignorado {
  motivo: MotivoIgnorado
  quantidade: number
  /** Só no `arquivo_ilegivel`: o nome do arquivo (sem a pasta). */
  arquivo?: string
}

export interface ArquivoDeAtividade {
  caminho: string
  texto: string
}

export interface ResultadoDaLeitura {
  itens: ItemImportado[]
  /** Uma entrada por conta, com o nome mais recente que a exportação trouxe. */
  contas: { usuario: string; nome: string | null }[]
  periodo: { inicio: Date | null; fim: Date | null }
  ignorados: Ignorado[]
}

// ---- texto ---------------------------------------------------------------------------------------------------------------------

/** UTF-8 lido como Latin-1 deixa uma assinatura: um byte de abertura (Ã, Â, â ou ð) seguido de um de continuação (U+0080 a U+00BF). */
const ASSINATURA_DE_UTF8_LIDO_COMO_LATIN1 = /[\xC3\xC2\xE2\xF0][\x80-\xBF]/
const DECODIFICADOR_ESTRITO = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true })

/**
 * O Instagram escreve UTF-8 mas o lê como Latin-1: "Há" vira "HÃ¡" e um emoji vira "ð" mais controles. Só desfaz isso quando o texto
 * tem a assinatura acima, só tem caracteres de Latin-1 e a decodificação UTF-8 estrita dá certo. Texto que já chega certo ("VOCÊ
 * SABIA?", "É hoje") não tem a assinatura e fica como está; texto quebrado e cortado no meio de um caractere não decodifica, então
 * também fica como veio (não piora). Só cobre os caracteres que o português, o inglês, o espanhol e os emojis usam.
 */
export function corrigirCodificacao(texto: string): string {
  if (!ASSINATURA_DE_UTF8_LIDO_COMO_LATIN1.test(texto)) return texto
  for (let i = 0; i < texto.length; i++) if (texto.charCodeAt(i) > 0xff) return texto
  try {
    return DECODIFICADOR_ESTRITO.decode(Buffer.from(texto, "latin1"))
  } catch {
    return texto
  }
}

/** Para comparar rótulos: o texto dos rótulos também vem com a codificação quebrada, então conserta, tira o acento e põe em minúsculo. */
const chave = (s: string): string => corrigirCodificacao(s).normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim()

const USUARIO_VALIDO = /^[a-z0-9._]{1,30}$/

function limparUsuario(bruto: string | null | undefined): string | null {
  const u = (bruto ?? "").trim().replace(/^@/, "").toLowerCase()
  return USUARIO_VALIDO.test(u) ? u : null
}

const ehUrl = (s: string): boolean => /^https?:\/\//i.test(s.trim())

/** Tira a pesquisa e o fragmento do link (os mesmos dois links com e sem `?igsh=` são a mesma publicação). */
function limparUrl(bruto: string): string | null {
  try {
    const u = new URL(bruto.trim())
    if (u.protocol !== "https:" && u.protocol !== "http:") return null
    u.search = ""
    u.hash = ""
    return u.toString()
  } catch {
    return null
  }
}

const partesDoCaminho = (url: string): string[] => new URL(url).pathname.split("/").filter(Boolean)

/** O formato pela forma do link: /reel/, /p/ e /stories/. Qualquer outro (IGTV, perfil) é `outro`. */
export function formatoDaUrl(url: string): Formato {
  const [primeira, segunda] = partesDoCaminho(url)
  // Com o dono no começo do caminho (/usuario/reel/codigo), a marca é a segunda parte.
  for (const marca of [primeira, segunda]) {
    if (marca === "stories") return "story"
    if (marca === "reel" || marca === "reels") return "reel"
    if (marca === "p") return "post"
  }
  return "outro"
}

/** O dono que o próprio link entrega: /stories/<usuario>/<id> e /<usuario>/reel|p/<codigo>. */
export function donoDaUrl(url: string): string | null {
  const [primeira, segunda] = partesDoCaminho(url)
  if (primeira === "stories") return segunda && segunda !== "highlights" ? limparUsuario(segunda) : null
  if (segunda === "reel" || segunda === "reels" || segunda === "p") return primeira ? limparUsuario(primeira) : null
  return null
}

const REGISTRO = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v)
const TEXTO = (v: unknown): string => (typeof v === "string" ? v : "")

/** Segundos desde 1970 (ou milissegundos, se o número for grande demais para segundos). */
function dataDoTimestamp(v: unknown): Date | null {
  const n = typeof v === "number" ? v : typeof v === "string" && /^\d+$/.test(v.trim()) ? Number(v) : NaN
  if (!Number.isFinite(n) || n <= 0) return null
  const d = new Date(n < 1e11 ? n * 1000 : n)
  return Number.isNaN(d.getTime()) ? null : d
}

// ---- itens com label_values (curtidas, salvos, stories, vistos) --------------------------------------------------------------

// Rótulos por idioma. pt: conferido. en e es: prováveis, NÃO conferidos (por isso a estrutura é o plano B).
const ROTULOS_DE_LEGENDA = new Set(["legenda", "caption", "descripcion", "pie de foto"])
const ROTULOS_DE_TITULO = new Set(["titulo", "title"])
const TITULOS_DE_DONO = new Set(["dono", "proprietario", "owner", "propietario", "dueno"])
const ROTULOS_DE_NOME = new Set(["nome", "name", "nombre"])
const ROTULOS_DE_USUARIO = new Set(["nome de usuario", "username", "nombre de usuario"])

interface Par {
  rotulo: string
  valor: string
}

/** Os pares rótulo e valor de um bloco `{ title, dict: [ { dict: [ {label, value} ] } ] }`: um grupo de pares para cada item de dentro. */
function gruposDoBloco(bloco: Record<string, unknown>): Par[][] {
  const grupos: Par[][] = []
  for (const interno of Array.isArray(bloco.dict) ? bloco.dict : []) {
    if (!REGISTRO(interno)) continue
    const pares: Par[] = []
    for (const p of Array.isArray(interno.dict) ? interno.dict : []) if (REGISTRO(p) && typeof p.value === "string") pares.push({ rotulo: chave(TEXTO(p.label)), valor: p.value })
    grupos.push(pares)
  }
  return grupos
}

interface CamposDoItem {
  url: string | null
  legenda: string
  hashtags: string[]
  usuario: string | null
  nome: string | null
}

/** O dono: pelos rótulos; sem eles, pelo link do dono e pela forma dos valores (o último valor sem espaço que parece @). */
function lerDono(pares: Par[]): { usuario: string | null; nome: string | null } {
  const doRotulo = (conjunto: Set<string>) => pares.find((p) => conjunto.has(p.rotulo))?.valor
  let usuario = limparUsuario(doRotulo(ROTULOS_DE_USUARIO))
  let nome = doRotulo(ROTULOS_DE_NOME)?.trim() || null
  if (usuario === null) {
    const link = pares.find((p) => p.rotulo === "url" && ehUrl(p.valor))
    const dele = link ? limparUrl(link.valor) : null
    const doLink = dele && /(^|\.)instagram\.com$/i.test(new URL(dele).hostname) ? limparUsuario(partesDoCaminho(dele)[0]) : null
    usuario = doLink
  }
  if (usuario === null) {
    const candidatos = pares.filter((p) => !ehUrl(p.valor) && p.rotulo !== "url" && p.valor.trim() !== "")
    const parecidos = candidatos.filter((p) => limparUsuario(p.valor) !== null && !/\s/.test(p.valor.trim()))
    const escolhido = parecidos[parecidos.length - 1]
    if (escolhido) {
      usuario = limparUsuario(escolhido.valor)
      if (nome === null) nome = candidatos.find((p) => p !== escolhido)?.valor.trim() || null
    }
  }
  return { usuario, nome }
}

function lerCamposDoItem(item: Record<string, unknown>): CamposDoItem {
  const planos: Par[] = []
  const blocos: { titulo: string; grupos: Par[][] }[] = []
  for (const entrada of Array.isArray(item.label_values) ? item.label_values : []) {
    if (!REGISTRO(entrada)) continue
    if (Array.isArray(entrada.dict)) blocos.push({ titulo: chave(TEXTO(entrada.title)), grupos: gruposDoBloco(entrada) })
    else if (typeof entrada.value === "string") planos.push({ rotulo: chave(TEXTO(entrada.label)), valor: entrada.value })
  }

  const doLink = planos.find((p) => p.rotulo === "url" && ehUrl(p.valor)) ?? planos.find((p) => ehUrl(p.valor) && /instagram\.com/i.test(p.valor))
  let legenda = planos.find((p) => ROTULOS_DE_LEGENDA.has(p.rotulo))?.valor
  if (legenda === undefined) {
    // Plano B: o texto mais longo que não é link nem título.
    const textos = planos.filter((p) => !ehUrl(p.valor) && p.rotulo !== "url" && !ROTULOS_DE_TITULO.has(p.rotulo)).map((p) => p.valor)
    legenda = textos.sort((a, b) => b.length - a.length)[0] ?? ""
  }

  const hashtags: string[] = []
  for (const bloco of blocos.filter((b) => b.titulo === "hashtags")) {
    for (const grupo of bloco.grupos) {
      const par = grupo.find((p) => ROTULOS_DE_NOME.has(p.rotulo)) ?? grupo.find((p) => p.valor.trim() !== "")
      if (par) hashtags.push(par.valor)
    }
  }

  // O dono: o bloco com título de dono; sem ele, o único bloco (fora o das hashtags) com três ou mais valores, como URL, nome e usuário.
  const candidatos = blocos.filter((b) => b.titulo !== "hashtags")
  const comTitulo = candidatos.find((b) => TITULOS_DE_DONO.has(b.titulo))
  const pelaForma = candidatos.filter((b) => (b.grupos[0]?.length ?? 0) >= 3)
  const blocoDoDono = comTitulo ?? (pelaForma.length === 1 ? pelaForma[0] : undefined)
  const dono = blocoDoDono?.grupos[0] ? lerDono(blocoDoDono.grupos[0]) : { usuario: null, nome: null }

  return { url: doLink?.valor ?? null, legenda, hashtags, usuario: dono.usuario, nome: dono.nome }
}

// ---- comentários ---------------------------------------------------------------------------------------------------------------

const CHAVES_DE_COMENTARIO = new Set(["comment", "comentario"])
const CHAVES_DE_DONO_DO_COMENTARIO = new Set(["media owner", "dono da midia", "proprietario da midia", "propietario del contenido", "propietario de los medios"])

/** Lê o mapa `string_map_data` de um comentário. Rótulos pt, en e es são prováveis (só os em inglês vieram no desenho); o plano B é a forma. */
function lerComentario(item: Record<string, unknown>): { usuario: string | null; quando: Date | null } {
  const mapa = REGISTRO(item.string_map_data) ? item.string_map_data : {}
  const entradas = Object.entries(mapa).map(([rotulo, v]) => ({
    rotulo: chave(rotulo),
    valor: REGISTRO(v) ? TEXTO(v.value) : "",
    quando: REGISTRO(v) ? dataDoTimestamp(v.timestamp) : null,
  }))
  const quando = entradas.find((e) => e.quando !== null)?.quando ?? null
  const textuais = entradas.filter((e) => e.quando === null && e.valor.trim() !== "")
  const donoRotulado = entradas.find((e) => CHAVES_DE_DONO_DO_COMENTARIO.has(e.rotulo))
  const comentario = entradas.find((e) => CHAVES_DE_COMENTARIO.has(e.rotulo)) ?? textuais.filter((e) => e !== donoRotulado).sort((a, b) => b.valor.length - a.valor.length)[0]
  let dono = donoRotulado?.valor
  if (dono === undefined) {
    const parecidos = textuais.filter((e) => e !== comentario && limparUsuario(e.valor) !== null)
    dono = parecidos[parecidos.length - 1]?.valor
  }
  // O texto do comentário é lido só para saber qual dos valores NÃO é o dono. Nada dele sai daqui.
  return { usuario: limparUsuario(dono), quando }
}

// ---- o conjunto -----------------------------------------------------------------------------------------------------------------

/** A lista de itens de um JSON: o próprio array, ou o primeiro array dentro de um objeto (`{ comments_reels_comments: [...] }`). */
function listaDeItens(json: unknown): unknown[] {
  if (Array.isArray(json)) return json
  if (REGISTRO(json)) for (const v of Object.values(json)) if (Array.isArray(v)) return v
  return []
}

const nomeDoArquivo = (caminho: string): string => caminho.split("/").pop() ?? caminho

/** Conta as `{` do texto, parando assim que passa de `maximo` (um zip hostil de milhões de itens vazios para aqui, rápido). */
function contarChaves(texto: string, maximo: number): number {
  let n = 0
  for (let i = texto.indexOf("{"); i !== -1; i = texto.indexOf("{", i + 1)) if (++n > maximo) return n
  return n
}

/** De quantos em quantos itens a leitura devolve o controle ao servidor. */
const ITENS_POR_BLOCO = 2000

/**
 * Lê os arquivos de atividade e devolve os itens, sem repetição: a mesma publicação com a mesma interação (por exemplo vista duas
 * vezes) vira um item só, com a data mais recente. O que não deu para ler vai para `ignorados`, contado. Lança
 * `ExcessoNaImportacao` quando o arquivo passa dos tetos de `LIMITES_DA_IMPORTACAO`. É assíncrona só para ceder o servidor entre
 * os arquivos e entre os blocos de itens; os arquivos são lidos em ordem de caminho, para o resultado não depender da ordem do zip.
 */
export async function lerAtividade(arquivos: ArquivoDeAtividade[]): Promise<ResultadoDaLeitura> {
  const unicos = new Map<string, ItemImportado>()
  const contagemDeIgnorados = new Map<string, Ignorado>()
  const ignorar = (motivo: MotivoIgnorado, arquivo?: string) => {
    const k = `${motivo}|${arquivo ?? ""}`
    const atual = contagemDeIgnorados.get(k)
    if (atual) atual.quantidade += 1
    else contagemDeIgnorados.set(k, { motivo, quantidade: 1, ...(arquivo ? { arquivo } : {}) })
  }
  const nomesPorConta = new Map<string, { nome: string; em: number }>()
  const contasVistas = new Set<string>()
  /** Quantos comentários do mesmo dono, no mesmo segundo, já passaram: é o `k` da chave (nada vem do texto do comentário). */
  const comentariosNoMesmoSegundo = new Map<string, number>()
  let chaves = 0
  let brutos = 0

  for (const arquivo of [...arquivos].sort((a, b) => a.caminho.localeCompare(b.caminho))) {
    const atividade = atividadeDoCaminho(arquivo.caminho)
    if (!atividade) continue
    await ceder()
    const texto = arquivo.texto.charCodeAt(0) === 0xfeff ? arquivo.texto.slice(1) : arquivo.texto
    chaves += contarChaves(texto, LIMITES_DA_IMPORTACAO.chaves - chaves)
    if (chaves > LIMITES_DA_IMPORTACAO.chaves) throw new ExcessoNaImportacao("itens")
    let json: unknown
    try {
      json = JSON.parse(texto)
    } catch {
      ignorar("arquivo_ilegivel", nomeDoArquivo(arquivo.caminho))
      continue
    }

    const lista = listaDeItens(json)
    brutos += lista.length
    if (brutos > LIMITES_DA_IMPORTACAO.itens) throw new ExcessoNaImportacao("itens")

    for (const [posicao, bruto] of lista.entries()) {
      if (posicao % ITENS_POR_BLOCO === ITENS_POR_BLOCO - 1) await ceder()
      if (!REGISTRO(bruto)) {
        ignorar("item_ilegivel")
        continue
      }
      let item: ItemImportado
      if (atividade.tipo === "comentario") {
        const c = lerComentario(bruto)
        if (c.usuario === null) {
          ignorar("comentario_sem_dono")
          continue
        }
        if (c.quando === null) {
          ignorar("item_sem_data")
          continue
        }
        const segundo = Math.floor(c.quando.getTime() / 1000)
        const momento = `${segundo}:${c.usuario}`
        const k = comentariosNoMesmoSegundo.get(momento) ?? 0
        comentariosNoMesmoSegundo.set(momento, k + 1)
        item = {
          tipo: "comentario",
          usuario: c.usuario,
          nome: null,
          url: `comentario:${segundo}:${c.usuario}:${k}`,
          formato: atividade.formato ?? "outro",
          interagiuEm: c.quando,
          legenda: "",
          hashtags: [],
        }
      } else {
        if (!Array.isArray(bruto.label_values)) {
          // O formato de antes de 2025 (`string_list_data`) não é lido: a pessoa precisa de uma exportação nova.
          ignorar(Array.isArray(bruto.string_list_data) ? "formato_antigo" : "item_ilegivel")
          continue
        }
        const campos = lerCamposDoItem(bruto)
        const url = campos.url ? limparUrl(campos.url) : null
        if (url === null) {
          ignorar("item_ilegivel")
          continue
        }
        const quando = dataDoTimestamp(bruto.timestamp)
        if (quando === null) {
          ignorar("item_sem_data")
          continue
        }
        const usuario = campos.usuario ?? donoDaUrl(url)
        if (usuario === null) {
          ignorar("item_sem_dono")
          continue
        }
        item = {
          tipo: atividade.tipo,
          usuario,
          nome: campos.nome ? corrigirCodificacao(campos.nome) : null,
          url,
          formato: formatoDaUrl(url),
          interagiuEm: quando,
          legenda: corrigirCodificacao(campos.legenda).trim().slice(0, LEGENDA_MAX),
          hashtags: [...new Set(campos.hashtags.map((h) => corrigirCodificacao(h).trim().replace(/^#/, "").toLowerCase()).filter(Boolean))].slice(0, HASHTAGS_MAX),
        }
      }

      contasVistas.add(item.usuario)
      if (contasVistas.size > LIMITES_DA_IMPORTACAO.contas) throw new ExcessoNaImportacao("contas")
      const k = `${item.tipo}|${item.url}`
      const antes = unicos.get(k)
      if (antes) {
        ignorar("repetidos")
        if (item.interagiuEm > antes.interagiuEm) unicos.set(k, { ...item, legenda: item.legenda || antes.legenda, hashtags: item.hashtags.length ? item.hashtags : antes.hashtags })
        continue
      }
      unicos.set(k, item)
    }
  }

  const itens = [...unicos.values()]
  let inicio: Date | null = null
  let fim: Date | null = null
  for (const i of itens) {
    if (inicio === null || i.interagiuEm < inicio) inicio = i.interagiuEm
    if (fim === null || i.interagiuEm > fim) fim = i.interagiuEm
    if (i.nome) {
      const atual = nomesPorConta.get(i.usuario)
      if (!atual || i.interagiuEm.getTime() > atual.em) nomesPorConta.set(i.usuario, { nome: i.nome, em: i.interagiuEm.getTime() })
    }
  }
  const usuarios = [...new Set(itens.map((i) => i.usuario))].sort()
  return {
    itens,
    contas: usuarios.map((usuario) => ({ usuario, nome: nomesPorConta.get(usuario)?.nome ?? null })),
    periodo: { inicio, fim },
    ignorados: [...contagemDeIgnorados.values()],
  }
}
