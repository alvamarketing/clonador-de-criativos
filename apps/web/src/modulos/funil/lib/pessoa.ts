import { t } from "@/lib/i18n"
import { entradaParaMostrar } from "./anunciante"
import type {
  AnuncianteEscolhido,
  CandidatoDoFunil,
  MetricasDoAnunciante,
  PaginaConhecida,
} from "./types"

/**
 * O funil por pessoa ou empresa: como a pessoa diz quem (um favorito, ou o link ou o número da página) e o micro-desenho de para
 * onde os anúncios dela levam. Lógica pura, sem React.
 */

/** O número da página na Meta: só dígitos, de 5 a 25. */
const NUMERO_DA_PAGINA = /^\d{5,25}$/

export const ehNumeroDePagina = (texto: string): boolean =>
  NUMERO_DA_PAGINA.test(texto)

/** O nome mostrado cabe no `termo` do funil, que aceita até 200 letras. */
export const MAX_NOME_DA_PAGINA = 200
const MIN_NOME_DA_PAGINA = 2

/** Por que o texto colado não vale: em branco, número de tamanho errado, ou qualquer outra coisa (link de outro lugar, um nome). */
export type MotivoDaPagina = "vazio" | "numero" | "outro"

export type PaginaInterpretada =
  { ok: true; id: string } | { ok: false; motivo: MotivoDaPagina }

const ehHostDoFacebook = (host: string): boolean =>
  host === "facebook.com" || host.endsWith(".facebook.com")

/**
 * O que a pessoa colou no campo "link ou número": o número da página (5 a 25 dígitos) ou o link da Biblioteca de Anúncios da Meta, que
 * traz `view_all_page_id=<número>`. Qualquer outro texto (um link de outro lugar, um link da Biblioteca sem a página, um nome) não vale, e
 * a tela mostra a orientação.
 */
export function interpretarPagina(bruto: string): PaginaInterpretada {
  const texto = bruto.trim()
  if (texto === "") return { ok: false, motivo: "vazio" }
  if (/^\d+$/.test(texto))
    return ehNumeroDePagina(texto)
      ? { ok: true, id: texto }
      : { ok: false, motivo: "numero" }
  if (/\s/.test(texto)) return { ok: false, motivo: "outro" }
  let url: URL
  try {
    url = new URL(
      /^[a-z][a-z0-9+.-]*:\/\//i.test(texto) ? texto : `https://${texto}`
    )
  } catch {
    return { ok: false, motivo: "outro" }
  }
  if (
    (url.protocol !== "https:" && url.protocol !== "http:") ||
    !ehHostDoFacebook(url.hostname.toLowerCase())
  )
    return { ok: false, motivo: "outro" }
  const id = url.searchParams.get("view_all_page_id")?.trim() ?? ""
  if (ehNumeroDePagina(id)) return { ok: true, id }
  return { ok: false, motivo: /^\d+$/.test(id) ? "numero" : "outro" }
}

const limpar = (texto: string): string => texto.replace(/\s+/g, " ").trim()

/** O nome que vale quando só se sabe o número da página (colado sem nome): "Página 738424242687707". */
const nomeDaPaginaPeloNumero = (id: string): string =>
  t("funil.novo.pessoa.nomePeloNumero", { id })

/**
 * A página escolhida pronta para ir ao servidor: número válido e nome arrumado (espaços, no máximo 200 letras). Sem nome que valha, vale
 * "Página <número>". Nulo quando não há página, ou o número não vale.
 */
export function anuncianteLimpo(
  a: AnuncianteEscolhido | null | undefined
): AnuncianteEscolhido | null {
  if (!a) return null
  const id = a.id.trim()
  if (!ehNumeroDePagina(id)) return null
  const nome = limpar(a.nome).slice(0, MAX_NOME_DA_PAGINA).trim()
  return {
    id,
    nome: nome.length >= MIN_NOME_DA_PAGINA ? nome : nomeDaPaginaPeloNumero(id),
  }
}

/** A página que um favorito traz, ou nula quando o número dela não vale. */
export const anuncianteDoFavorito = (
  p: Pick<PaginaConhecida, "anuncianteId" | "nome">
): AnuncianteEscolhido | null =>
  anuncianteLimpo({ id: p.anuncianteId, nome: p.nome })

/** Dois favoritos são a mesma escolha quando têm o mesmo número de página (a etiqueta pode repetir a página). */
export const mesmaPagina = (
  a: AnuncianteEscolhido | null,
  b: AnuncianteEscolhido | null
): boolean => a !== null && b !== null && a.id === b.id

/**
 * Os favoritos para a lista: os que têm número de página válido, os favoritos primeiro e, dentro de cada grupo, os que têm mais anúncios
 * já vistos. A ordem do servidor vale em empate. Duas etiquetas que levam à mesma página aparecem uma vez só (a primeira da ordem), para
 * a página nunca ser duas escolhas.
 */
export function favoritosParaEscolher(
  lista: readonly PaginaConhecida[]
): PaginaConhecida[] {
  const vistas = new Set<string>()
  return lista
    .map((p, i) => ({ p, i }))
    .filter(({ p }) => ehNumeroDePagina(p.anuncianteId.trim()))
    .sort(
      (a, b) =>
        Number(b.p.favorita) - Number(a.p.favorita) ||
        b.p.anunciosVistos - a.p.anunciosVistos ||
        a.i - b.i
    )
    .map(({ p }) => p)
    .filter((p) => {
      const id = p.anuncianteId.trim()
      if (vistas.has(id)) return false
      vistas.add(id)
      return true
    })
}

/**
 * O micro-desenho do funil: para onde os anúncios da página levam. Cada destino (uma página de venda, o WhatsApp direto, o checkout
 * direto) é uma linha com quantos anúncios levam até lá e uma barra do tamanho da parte dele no total.
 */

/** Os anúncios de um candidato, as cópias do mesmo criativo incluídas: o que a página de fato rodou, e não só os criativos distintos. */
export const anunciosDoCandidato = (
  m: Pick<MetricasDoAnunciante, "criativosAtivos" | "copias">
): number => Math.max(0, m.criativosAtivos + m.copias)

export interface LinhaDoDesenho {
  chave: string
  tipo: CandidatoDoFunil["entrada"]["tipo"]
  /** O destino em palavras: `host/caminho` da página, "WhatsApp direto" ou "Checkout direto (Hotmart)". */
  rotulo: string
  anuncios: number
  /** A parte do total, de 0 a 100. */
  pct: number
}

export interface DesenhoDoFunil {
  /** Todos os anúncios que levam a algum destino da lista. */
  total: number
  linhas: LinhaDoDesenho[]
  /** Os destinos que não couberam nas linhas, somados. Nulo quando coube tudo. */
  outros: { destinos: number; anuncios: number; pct: number } | null
}

/** Quantos destinos o desenho mostra antes de juntar o resto em "outros". */
export const LINHAS_DO_DESENHO = 8

const parte = (n: number, total: number): number =>
  total <= 0 ? 0 : (n / total) * 100

/** A chave que junta candidatos num mesmo destino: o WhatsApp vira um só, o checkout um por plataforma, a página é ela mesma. */
function destinoDoCandidato(c: Pick<CandidatoDoFunil, "nome" | "entrada">): {
  chave: string
  rotulo: string
} {
  const e = c.entrada
  if (e.tipo === "whatsapp")
    return { chave: "whatsapp", rotulo: entradaParaMostrar(e).rotulo }
  if (e.tipo === "checkout")
    return {
      chave: `checkout:${e.plataforma?.trim().toLowerCase() ?? ""}`,
      rotulo: entradaParaMostrar(e).rotulo,
    }
  const rotulo = c.nome.trim() || e.dominio
  return { chave: `pagina:${rotulo.toLowerCase()}`, rotulo }
}

/**
 * Monta o desenho a partir dos candidatos do ranking. Os destinos saem do maior para o menor número de anúncios (em empate, vale a ordem
 * do ranking). WhatsApp e checkout direto são destinos como os outros, e o WhatsApp de vários números junta numa linha só. Sem anúncio
 * nenhum, o total é zero e não há linha.
 */
export function desenhoDoFunil(
  candidatos: readonly Pick<
    CandidatoDoFunil,
    "nome" | "entrada" | "metricas" | "posicao"
  >[],
  maximo = LINHAS_DO_DESENHO
): DesenhoDoFunil {
  const grupos = new Map<
    string,
    {
      rotulo: string
      tipo: LinhaDoDesenho["tipo"]
      anuncios: number
      ordem: number
    }
  >()
  for (const c of [...candidatos].sort((a, b) => a.posicao - b.posicao)) {
    const n = anunciosDoCandidato(c.metricas)
    if (n <= 0) continue
    const { chave, rotulo } = destinoDoCandidato(c)
    const atual = grupos.get(chave)
    if (atual) atual.anuncios += n
    else
      grupos.set(chave, {
        rotulo,
        tipo: c.entrada.tipo,
        anuncios: n,
        ordem: grupos.size,
      })
  }
  const todos = [...grupos.entries()]
    .map(([chave, g]) => ({ chave, ...g }))
    .sort((a, b) => b.anuncios - a.anuncios || a.ordem - b.ordem)
  const total = todos.reduce((soma, g) => soma + g.anuncios, 0)
  const limite = Math.max(1, Math.floor(maximo))
  // Sobrando só um destino além do limite, ele mesmo aparece: "1 outro destino" não diz nada a mais.
  const cabe = todos.length <= limite + 1 ? todos.length : limite
  const linhas = todos.slice(0, cabe).map((g) => ({
    chave: g.chave,
    tipo: g.tipo,
    rotulo: g.rotulo,
    anuncios: g.anuncios,
    pct: parte(g.anuncios, total),
  }))
  const resto = todos.slice(cabe)
  const anunciosDoResto = resto.reduce((soma, g) => soma + g.anuncios, 0)
  return {
    total,
    linhas,
    outros:
      resto.length === 0
        ? null
        : {
            destinos: resto.length,
            anuncios: anunciosDoResto,
            pct: parte(anunciosDoResto, total),
          },
  }
}
