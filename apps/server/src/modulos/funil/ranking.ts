import { marcaDoDominio } from "../pesquisa/etiquetas-chaves"
import { destinoLimpo, diasNoAr, dominioDe, limparDominio, urlDaBibliotecaDaPagina } from "../pesquisa/anuncios"
import { chaveDaUrl, ehHostDeCheckout, ehRedeSocial, plataformaDoHostDeCheckout, urlSemRastreio } from "../pesquisa/google"
import type { DadosAnuncio, Formato } from "../pesquisa/schema"
import { dominioRegistravel, pareceCheckoutOuEncurtado, temMarcaPropria } from "./destino"
import type { AnuncioDaAmostra, EntradaDoFunil, MetricasDoAnunciante } from "./schema"

/**
 * O ranking dos modos `anuncios` e `pessoa`: dos anúncios que a Biblioteca de Anúncios devolveu, quem (ou qual oferta) sustenta mais
 * criativos por mais tempo. Funções puras, sem banco e sem custo. O desenho está em docs/superpowers/specs/2026-10-06-funil-pelos-anuncios-design.md
 * (anunciantes de uma palavra) e docs/superpowers/specs/2026-10-07-funil-por-pessoa-design.md (as ofertas de uma página).
 *
 * O ranking é INDÍCIO: ninguém vê quanto o anunciante gasta nem quanto ele vende. Muitos criativos há muito tempo no ar é o melhor
 * sinal público de que o anunciante volta dinheiro, e só isso.
 */

/** O que o ranking precisa saber de cada anúncio do pedido. */
export interface AnuncioParaRanking {
  formato: Formato
  externoId: string
  dados: DadosAnuncio
}

export interface CandidatoRankeado {
  /** 1 é o primeiro do ranking. */
  posicao: number
  /** O `pageId` do anunciante (quando vários foram juntados, o de maior número de criativos). */
  anuncianteId: string
  nome: string
  pageUrl: string | null
  metricas: MetricasDoAnunciante
  entrada: EntradaDoFunil
  /** Os `pageId` juntados a este por levarem ao mesmo domínio. */
  outrosAnunciantes: string[]
}

/** Como o ranking junta os anúncios: por quem anuncia (o modo `anuncios`) ou pelo destino para onde eles levam (o modo `pessoa`). */
export type AgrupamentoDoRanking = "anunciante" | "destino"

/** Quantos anúncios, no máximo, a amostra de uma oferta mostra, e o corte do título e do texto de cada um. */
export const ANUNCIOS_NA_AMOSTRA = 10
export const TITULO_DA_AMOSTRA_MAX = 160
export const TEXTO_DA_AMOSTRA_MAX = 400

/** Um criativo com mais que isto de idade não conta mais que isto no criativo-dias: um anúncio esquecido no ar não domina a conta. */
export const TETO_DE_DIAS_DO_CRIATIVO = 365
/** Um criativo com tantos dias ou mais é "sustentado". */
export const DIAS_DE_UM_CRIATIVO_SUSTENTADO = 90

/** Destinos que não são página de nenhum negócio: loja de aplicativo e mensageiros que não são o WhatsApp. */
const NAO_E_PAGINA = ["play.google.com", "apps.apple.com", "itunes.apple.com", "m.me", "fb.me", "fb.com", "messenger.com", "t.me", "telegram.me"]

const ehHostDe = (host: string, lista: readonly string[]) => lista.some((d) => host === d || host.endsWith(`.${d}`))
const ehWhatsapp = (host: string) => host === "wa.me" || host === "whatsapp.com" || host.endsWith(".whatsapp.com")

/** Um destino já classificado: o que ele é (a entrada), como comparar dois destinos iguais (`chave`) e com quem ele se junta (`juncao`). */
interface Destino {
  entrada: EntradaDoFunil
  /** Dois criativos com a mesma chave levam à mesma página. */
  chave: string
  /**
   * Dois criativos com a mesma oferta levam ao mesmo destino sem rastreio: host sem "www", caminho sem barra no fim, sem parâmetros e sem
   * #. É a chave do modo `pessoa` (a `chave` do modo `anuncios` guarda os parâmetros que não são de rastreio).
   */
  oferta: string
  /**
   * Dois anunciantes com a mesma junção são o mesmo negócio. Só uma página com MARCA PRÓPRIA tem junção: WhatsApp, checkout e páginas de
   * plataformas que muita gente usa (formulário, marketplace) não dizem quem é o negócio, e juntá-los somaria anunciantes sem relação.
   */
  juncao: string | null
}

/**
 * O endereço sem protocolo, sem "www", sem barra no fim e sem parâmetros, em minúsculas (`wa.me/5511999998888`). Só o telefone de um
 * link do WhatsApp (`api.whatsapp.com/send?phone=...`) fica, porque é ele que diz de quem é o link.
 */
function enderecoCurto(url: string, host: string): string {
  const u = new URL(url)
  const telefone = u.searchParams.get("phone")
  return `${host}${u.pathname.replace(/\/+$/, "").toLowerCase()}${telefone ? `?phone=${telefone}` : ""}`
}

/**
 * Como o funil chama o concorrente na lista, antes de desfazer repetições (veja `dominiosDosConcorrentes`): o domínio da página, quando é
 * de um negócio com marca própria; senão o endereço curto, que diz de quem é (`form.typeform.com/to/aaa`, `wa.me/5511999998888`,
 * `pay.hotmart.com/abc123`). Nunca o host puro de uma plataforma que muita gente usa.
 */
export function dominioDaEntrada(entrada: EntradaDoFunil): string {
  if (entrada.tipo === "pagina" && temMarcaPropria(entrada.dominio)) return entrada.dominio
  return enderecoCurto(entrada.url, dominioDe(entrada.url) ?? "").slice(0, 120)
}

/**
 * Como o funil chama cada concorrente confirmado. O domínio é único por funil, e dois anunciantes podem levar ao mesmo endereço (o mesmo
 * número de WhatsApp, a mesma oferta): nesse caso ninguém fica com o identificador puro, e cada um ganha o próprio `#pageId` no fim,
 * o que é estável (não depende da ordem) e legível.
 */
export function dominiosDosConcorrentes(itens: { anuncianteId: string; entrada: EntradaDoFunil }[]): string[] {
  const base = itens.map((i) => dominioDaEntrada(i.entrada))
  const vezes = new Map<string, number>()
  for (const d of base) vezes.set(d, (vezes.get(d) ?? 0) + 1)
  return base.map((d, i) => ((vezes.get(d) ?? 0) > 1 ? `${d}#${itens[i]!.anuncianteId}` : d))
}

/**
 * Para onde o anúncio leva, sem os parâmetros de rastreio:
 * - `pagina`: o site de um negócio. A junção é o domínio registrável (`lp.loja.com.br` e `loja.com.br` são o mesmo negócio), mas só
 *   quando o domínio é de uma marca própria;
 * - `whatsapp`: `wa.me`, `api.whatsapp.com` e afins (sem página para ler);
 * - `checkout`: o que parece uma página de pagamento (veja `pareceCheckoutOuEncurtado`: plataforma conhecida, subdomínio `pay.` ou
 *   `checkout.`, caminho `/checkout`, parâmetro `pref_id`), que o funil só registra e nunca abre;
 * - nulo (descartado): sem destino, link encurtado ou na bio (não se sabe para onde leva), rede social, loja de aplicativo, domínio que
 *   não é de um negócio (plataforma, governo, nome curto demais, endereço de IP). Ficar com ele juntaria todo mundo que usa a mesma
 *   plataforma num anunciante só.
 */
export function classificarDestino(bruto: string | null): Destino | null {
  const limpo = destinoLimpo(bruto)
  const url = limpo ? urlSemRastreio(limpo) : null
  const host = dominioDe(url)
  if (!url || !host) return null
  const classe = pareceCheckoutOuEncurtado(url)
  if (classe === "encurtador") return null

  if (ehWhatsapp(host)) {
    const chave = `whatsapp:${enderecoCurto(url, host)}`
    return { entrada: { tipo: "whatsapp", url }, chave, oferta: chave, juncao: null }
  }
  if (classe === "checkout") {
    const chave = `checkout:${enderecoCurto(url, host)}`
    return { entrada: { tipo: "checkout", url, plataforma: plataformaDoHostDeCheckout(host) }, chave, oferta: chave, juncao: null }
  }
  if (ehRedeSocial(host) || ehHostDe(host, NAO_E_PAGINA) || !limparDominio(host) || !marcaDoDominio(host)) return null
  return {
    entrada: { tipo: "pagina", url, dominio: host },
    chave: `pagina:${chaveDaUrl(url)}`,
    oferta: `pagina:${enderecoCurto(url, host)}`,
    juncao: temMarcaPropria(host) ? `pagina:${dominioRegistravel(host)}` : null,
  }
}

/**
 * Como a oferta se chama na lista (modo `pessoa`): o destino sem rastreio em linguagem simples, `host/caminho` (`go.x.com/lives`,
 * `wa.me/5511999998888`, `pay.hotmart.com/abc123`). É único por oferta, e é o `dominio` do concorrente no funil.
 */
export const nomeDaOferta = (entrada: EntradaDoFunil): string => enderecoCurto(entrada.url, dominioDe(entrada.url) ?? "").slice(0, 120)

/**
 * Como o funil chama cada oferta confirmada (modo `pessoa`). O nome já é único por oferta; se algum dia dois chegassem iguais, cada um
 * ganha o próprio `#posição`, o que é estável e legível.
 */
export function dominiosDasOfertas(itens: { nome: string; posicao: number }[]): string[] {
  const vezes = new Map<string, number>()
  for (const i of itens) vezes.set(i.nome, (vezes.get(i.nome) ?? 0) + 1)
  return itens.map((i) => ((vezes.get(i.nome) ?? 0) > 1 ? `${i.nome}#${i.posicao}` : i.nome))
}

/** Um criativo distinto do anunciante: as cópias dele para outros públicos contam uma vez. */
interface Criativo {
  /** Dias no ar, sem teto. */
  dias: number
  formato: Formato
  copias: number
  destino: Destino | null
  /** A página que anuncia (o `pageId`). */
  pageId: string
  /** O anúncio que representa o criativo (a cópia mais antiga): é dele que sai a amostra de uma oferta. */
  anuncio: { externoId: string; titulo: string; texto: string; cta: string }
}

interface Anunciante {
  id: string
  nome: string
  pageUrl: string | null
  criativos: Criativo[]
}

/** Só vale anúncio no ar e com data de início: sem ela não há como dizer há quanto tempo ele roda. */
function diasDoAnuncio(a: AnuncioParaRanking, agora: Date): number | null {
  if (!a.dados.ativo || !a.dados.inicio) return null
  const dias = diasNoAr(a.dados, agora)
  return dias !== null && Number.isFinite(dias) ? dias : null
}

/** Agrupa os anúncios válidos por anunciante e, dentro dele, por criativo (`grupoId`, ou o `externoId` quando não há). */
function anunciantesDosAnuncios(anuncios: AnuncioParaRanking[], agora: Date): Anunciante[] {
  // Em ordem de `externoId`: o resultado não depende da ordem em que o banco devolveu os anúncios.
  const validos = anuncios
    .flatMap((a) => {
      const dias = diasDoAnuncio(a, agora)
      return dias === null ? [] : [{ anuncio: a, dias }]
    })
    .sort((x, y) => x.anuncio.externoId.localeCompare(y.anuncio.externoId))

  const porAnunciante = new Map<string, { nome: string | null; pageUrl: string | null; criativos: Map<string, typeof validos> }>()
  for (const v of validos) {
    const d = v.anuncio.dados
    const a = porAnunciante.get(d.pageId) ?? { nome: null, pageUrl: null, criativos: new Map() }
    a.nome ??= d.pageName?.trim() || null
    a.pageUrl ??= d.pageUrl
    const chave = d.grupoId ?? v.anuncio.externoId
    a.criativos.set(chave, [...(a.criativos.get(chave) ?? []), v])
    porAnunciante.set(d.pageId, a)
  }

  return [...porAnunciante.entries()].map(([id, a]) => ({
    id,
    nome: a.nome ?? id,
    pageUrl: a.pageUrl,
    criativos: [...a.criativos.values()].map((linhas): Criativo => {
      // O criativo vale pelo mais antigo das cópias dele. O destino é o da cópia mais antiga que tem um destino que presta.
      const maisAntigaPrimeiro = [...linhas].sort((x, y) => y.dias - x.dias || x.anuncio.externoId.localeCompare(y.anuncio.externoId))
      const base = maisAntigaPrimeiro[0]!
      const destino = maisAntigaPrimeiro.map((l) => classificarDestino(l.anuncio.dados.destino)).find((d) => d !== null) ?? null
      // Só as cópias EXTRAS para outros públicos: o criativo não é cópia de si mesmo (um criativo sem cópia tem `duplicados` 1).
      const copias = Math.max(0, Math.max(linhas.length, ...linhas.map((l) => l.anuncio.dados.duplicados)) - 1)
      const dados = base.anuncio.dados
      return { dias: base.dias, formato: base.anuncio.formato, copias, destino, pageId: id, anuncio: { externoId: base.anuncio.externoId, titulo: dados.titulo ?? "", texto: dados.texto ?? "", cta: dados.cta ?? "" } }
    }),
  }))
}

/** O destino que mais criativos usam (desempate: mais criativo-dias, depois a chave, para o resultado ser estável). */
function escolherEntrada(criativos: Criativo[], juncao?: string): Destino | null {
  const grupos = new Map<string, { destino: Destino; criativos: number; dias: number; maisAntigo: number }>()
  for (const c of criativos) {
    if (!c.destino || (juncao !== undefined && c.destino.juncao !== juncao)) continue
    const g = grupos.get(c.destino.chave) ?? { destino: c.destino, criativos: 0, dias: 0, maisAntigo: -1 }
    g.criativos += 1
    g.dias += Math.min(c.dias, TETO_DE_DIAS_DO_CRIATIVO)
    // O endereço mostrado é o do criativo mais antigo do grupo.
    if (c.dias > g.maisAntigo) {
      g.maisAntigo = c.dias
      g.destino = c.destino
    }
    grupos.set(c.destino.chave, g)
  }
  const melhor = [...grupos.entries()].sort(([ka, a], [kb, b]) => b.criativos - a.criativos || b.dias - a.dias || ka.localeCompare(kb))[0]
  return melhor ? melhor[1].destino : null
}

/** As métricas de um anunciante, a partir dos criativos ativos dele. */
export function metricasDosCriativos(criativos: Pick<Criativo, "dias" | "formato" | "copias">[]): MetricasDoAnunciante {
  const distribuicao = { ate30: 0, de31a90: 0, de91a180: 0, de181a365: 0, acima365: 0 }
  const formatos = { video: 0, imagem: 0, carrossel: 0 }
  let criativoDias = 0
  let sustentados90 = 0
  let copias = 0
  let maisAntigoDias: number | null = null
  for (const c of criativos) {
    if (c.dias <= 30) distribuicao.ate30 += 1
    else if (c.dias <= 90) distribuicao.de31a90 += 1
    else if (c.dias <= 180) distribuicao.de91a180 += 1
    else if (c.dias <= 365) distribuicao.de181a365 += 1
    else distribuicao.acima365 += 1
    formatos[c.formato] += 1
    criativoDias += Math.min(c.dias, TETO_DE_DIAS_DO_CRIATIVO)
    if (c.dias >= DIAS_DE_UM_CRIATIVO_SUSTENTADO) sustentados90 += 1
    copias += c.copias
    if (maisAntigoDias === null || c.dias > maisAntigoDias) maisAntigoDias = c.dias
  }
  return { criativosAtivos: criativos.length, criativoDias, sustentados90, maisAntigoDias, copias, distribuicao, formatos }
}

/** A amostra de uma oferta: até 10 anúncios (um por criativo, o mais antigo das cópias), os mais antigos primeiro, com título e texto cortados. */
export function amostraDosCriativos(criativos: Pick<Criativo, "dias" | "formato" | "anuncio">[]): AnuncioDaAmostra[] {
  return [...criativos]
    .sort((a, b) => b.dias - a.dias || a.anuncio.externoId.localeCompare(b.anuncio.externoId))
    .slice(0, ANUNCIOS_NA_AMOSTRA)
    .map((c) => ({
      id: c.anuncio.externoId,
      url: `https://www.facebook.com/ads/library/?id=${c.anuncio.externoId}`,
      formato: c.formato,
      diasNoAr: c.dias,
      titulo: c.anuncio.titulo.trim().slice(0, TITULO_DA_AMOSTRA_MAX),
      texto: c.anuncio.texto.trim().slice(0, TEXTO_DA_AMOSTRA_MAX),
      cta: c.anuncio.cta.trim(),
    }))
}

/**
 * A ordem do ranking, igual nos dois modos: mais criativo-dias, depois mais criativos sustentados, depois mais criativos ativos, depois
 * o MAIS ANTIGO (quem tem o criativo mais velho no ar vem antes; sem dado, por último) e só então o nome (e o id, para ser estável).
 */
function compararCandidatos(a: { nome: string; anuncianteId: string; metricas: MetricasDoAnunciante }, b: typeof a): number {
  return (
    b.metricas.criativoDias - a.metricas.criativoDias ||
    b.metricas.sustentados90 - a.metricas.sustentados90 ||
    b.metricas.criativosAtivos - a.metricas.criativosAtivos ||
    (b.metricas.maisAntigoDias ?? -1) - (a.metricas.maisAntigoDias ?? -1) ||
    a.nome.localeCompare(b.nome, "pt") ||
    a.anuncianteId.localeCompare(b.anuncianteId)
  )
}

/**
 * Ranqueia os anúncios de um pedido por criativo-dias: a soma, sobre os criativos distintos ativos, dos dias que cada um está no ar
 * (teto de 365 por criativo). Desempate: mais criativos sustentados (90 dias ou mais), depois mais criativos ativos, depois o criativo
 * mais antigo, depois o nome. Só conta anúncio ativo e com data de início.
 *
 * `agruparPor: "anunciante"` (o padrão, o modo `anuncios`): cada candidato é um anunciante. Anunciantes cuja entrada leva ao mesmo
 * domínio registrável são o mesmo negócio e viram um candidato só (o de mais criativos dá o nome; os outros `pageId` ficam em
 * `outrosAnunciantes`). A entrada é o destino que mais criativos ativos usam. Anunciante que só leva a rede social, loja de aplicativo ou
 * nada que seja página, WhatsApp ou checkout é descartado, e `descartados` diz quantos foram.
 *
 * `agruparPor: "destino"` (o modo `pessoa`): os anúncios são de uma página só, e cada destino único sem rastreio é um candidato, uma
 * oferta (a mesma página de venda com `utm` diferentes é uma só). O `nome` é o destino (`host/caminho`), o `anuncianteId` é o número da
 * página (o mesmo em todos), e cada candidato leva a amostra dos anúncios dele. Criativo que só leva a rede social, loja de aplicativo ou
 * link encurtado é descartado, e `descartados` conta os criativos.
 */
export function rankearAnunciantes(anuncios: AnuncioParaRanking[], agora: Date = new Date(), agruparPor: AgrupamentoDoRanking = "anunciante"): { candidatos: CandidatoRankeado[]; descartados: number } {
  const anunciantes = anunciantesDosAnuncios(anuncios, agora)
  return agruparPor === "destino" ? rankearOfertas(anunciantes) : rankearPorAnunciante(anunciantes)
}

function rankearPorAnunciante(anunciantes: Anunciante[]): { candidatos: CandidatoRankeado[]; descartados: number } {
  let descartados = 0
  const comEntrada: { anunciante: Anunciante; destino: Destino }[] = []
  for (const a of anunciantes) {
    const destino = escolherEntrada(a.criativos)
    if (destino) comEntrada.push({ anunciante: a, destino })
    else descartados += 1
  }

  // Sem junção (WhatsApp, checkout, plataforma compartilhada), cada anunciante é um grupo de um só.
  const porJuncao = new Map<string, typeof comEntrada>()
  for (const c of comEntrada) {
    const chave = c.destino.juncao ?? `sozinho:${c.anunciante.id}`
    porJuncao.set(chave, [...(porJuncao.get(chave) ?? []), c])
  }

  const candidatos = [...porJuncao.entries()].map(([juncao, membros]) => {
    const metricasDe = (m: (typeof comEntrada)[number]) => metricasDosCriativos(m.anunciante.criativos)
    const ordenados = [...membros].sort((x, y) => {
      const mx = metricasDe(x)
      const my = metricasDe(y)
      return my.criativosAtivos - mx.criativosAtivos || my.criativoDias - mx.criativoDias || x.anunciante.id.localeCompare(y.anunciante.id)
    })
    const principal = ordenados[0]!.anunciante
    const criativos = ordenados.flatMap((m) => m.anunciante.criativos)
    // Com vários anunciantes juntos, a entrada é o destino mais usado entre todos eles que ainda é do mesmo negócio.
    const entrada = (ordenados.length > 1 ? escolherEntrada(criativos, juncao) : ordenados[0]!.destino)!.entrada
    return {
      anuncianteId: principal.id,
      nome: principal.nome,
      pageUrl: principal.pageUrl,
      metricas: metricasDosCriativos(criativos),
      entrada,
      outrosAnunciantes: ordenados.slice(1).map((m) => m.anunciante.id).sort(),
    }
  })

  candidatos.sort(compararCandidatos)
  return { candidatos: candidatos.map((c, i) => ({ posicao: i + 1, ...c })), descartados }
}

/** O número da página que mais criativos tem entre todos (empate: o menor): o `anuncianteId` de todas as ofertas. */
function paginaPrincipal(criativos: Criativo[]): string {
  const vezes = new Map<string, number>()
  for (const c of criativos) vezes.set(c.pageId, (vezes.get(c.pageId) ?? 0) + 1)
  return [...vezes.entries()].sort(([ia, a], [ib, b]) => b - a || ia.localeCompare(ib))[0]?.[0] ?? ""
}

function rankearOfertas(anunciantes: Anunciante[]): { candidatos: CandidatoRankeado[]; descartados: number } {
  const criativos = anunciantes.flatMap((a) => a.criativos)
  const pagina = paginaPrincipal(criativos)
  const pageUrl = pagina ? urlDaBibliotecaDaPagina(pagina) : null
  let descartados = 0
  const porOferta = new Map<string, { destino: Destino; dias: number; criativos: Criativo[] }>()
  for (const c of criativos) {
    if (!c.destino) {
      descartados += 1
      continue
    }
    const g = porOferta.get(c.destino.oferta) ?? { destino: c.destino, dias: -1, criativos: [] }
    g.criativos.push(c)
    // O endereço mostrado é o do criativo mais antigo da oferta.
    if (c.dias > g.dias) {
      g.dias = c.dias
      g.destino = c.destino
    }
    porOferta.set(c.destino.oferta, g)
  }

  const candidatos = [...porOferta.values()].map((g) => ({
    anuncianteId: pagina,
    nome: nomeDaOferta(g.destino.entrada),
    pageUrl,
    metricas: { ...metricasDosCriativos(g.criativos), amostra: amostraDosCriativos(g.criativos) },
    entrada: g.destino.entrada,
    outrosAnunciantes: [] as string[],
  }))
  candidatos.sort(compararCandidatos)
  return { candidatos: candidatos.map((c, i) => ({ posicao: i + 1, ...c })), descartados }
}

/**
 * Quantos anúncios do pedido o ranking leva em conta (ativos, com data de início). Zero quer dizer que a Meta não devolveu anúncio
 * ativo que sirva, o que é diferente de ter anúncios cujo destino não presta.
 */
export function anunciosQueContam(anuncios: AnuncioParaRanking[], agora: Date = new Date()): number {
  return anuncios.filter((a) => diasDoAnuncio(a, agora) !== null).length
}
