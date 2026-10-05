import { and, asc, eq, inArray, sql } from "drizzle-orm"
import { db } from "../../db"
import { t } from "../../i18n"
import { doProjeto } from "../../projeto-atual"
import { diasNoAr } from "../pesquisa/anuncios"
import { agruparPorDestino, type AnuncioParaAnalise } from "../pesquisa/anuncios-analise"
import type { LinksDaPagina, PrecoDaPagina, StatusLeituraPagina, TipoDePagina } from "../pesquisa/google-tipos"
import { buscasGoogle, paginasGoogle, pedidoAnuncios, pedidos, publicacoes, type StatusPedido } from "../pesquisa/schema"
import { ETAPAS_DO_FUNIL, funilConcorrentes, type EstadoDoFunil, type EtapaDoFunil, type OpcoesDoFunil, type StatusSinteseDoFunil } from "./schema"

/**
 * Os degraus do caminho do cliente, na ordem em que o mapa os mostra. Um degrau só entra no caminho de um concorrente quando há
 * prova dele (o anúncio existe, a página abriu, o link ou o formulário foi visto): tudo por código, sem IA.
 */
export const DEGRAUS = ["anuncio", "pagina", "checkout", "whatsapp", "formulario", "redes"] as const
export type Degrau = (typeof DEGRAUS)[number]

/** Páginas cujo texto já foi aberto (pela varredura ou pela leitura). */
const ABERTAS: readonly StatusLeituraPagina[] = ["varrida", "na_fila", "lendo", "lida"]

export interface DestinosDoConcorrente {
  checkout: { plataforma: string; url: string }[]
  whatsapp: string[]
  redes: { rede: string; url: string }[]
}

export interface PaginaDoMapa {
  id: string
  url: string
  titulo: string
  tipo: TipoDePagina | null
  statusLeitura: StatusLeituraPagina
  erro: string | null
  /** O texto da página foi aberto: sem isso, o mapa não sabe nada sobre ela. */
  aberta: boolean
  /** A leitura funda, resumida. Nulo antes de a página ser lida. */
  leitura: {
    promessa: string
    oferta: string
    preco: string
    secoes: { funcao: string; titulo: string }[]
    chamadas: { texto: string; destino: string }[]
  } | null
  precos: PrecoDaPagina[]
  sinalDeCompra: boolean
  temCaptura: boolean
  /** O print vai pela rota de arquivo da Pesquisa; o caminho do arquivo nunca sai. Nulo sem print. */
  capturaUrl: string | null
  /** O que a página diz quando o Jev a classificou: a chamada principal (`formulario` é um degrau do caminho). */
  chamadaPrincipal: string | null
}

export interface AnunciosDoConcorrente {
  pedidoId: string
  status: StatusPedido
  erro: string | null
  total: number
  ativos: number
  diasDoMaisAntigo: number | null
  formatos: { video: number; imagem: number; carrossel: number }
  /** O destino (domínio e caminho) para onde mais anúncios levam. */
  destinoMaisComum: string | null
}

export interface ConcorrenteDoMapa {
  id: string
  /** O número do concorrente (de 1 em diante): é o que a síntese cita. */
  indice: number
  dominio: string
  posicao: number
  pagina: PaginaDoMapa | null
  destinos: DestinosDoConcorrente
  anuncios: AnunciosDoConcorrente | null
  caminho: Degrau[]
}

const SEM_DESTINOS: DestinosDoConcorrente = { checkout: [], whatsapp: [], redes: [] }

/** Os destinos que a página mostra: o que a varredura leu do texto dela. Nunca se abre nenhum desses endereços. */
export function destinosDaPagina(links: LinksDaPagina | null | undefined): DestinosDoConcorrente {
  return { checkout: links?.checkout ?? [], whatsapp: links?.whatsapp ?? [], redes: links?.redes ?? [] }
}

/**
 * A ordem dos degraus do concorrente, por código:
 * `anuncio` (há anúncio da Meta levando ao site), `pagina` (a página abriu), `checkout` e `whatsapp` (a página mostra o endereço),
 * `formulario` (a página é de captura, ou a chamada principal dela é um formulário) e `redes` (a página mostra perfis).
 */
export function caminhoDoConcorrente(c: { pagina: Pick<PaginaDoMapa, "aberta" | "tipo" | "leitura" | "chamadaPrincipal"> | null; destinos: DestinosDoConcorrente; anuncios: Pick<AnunciosDoConcorrente, "total"> | null }): Degrau[] {
  const pagina = c.pagina?.aberta ? c.pagina : null
  const temFormulario = Boolean(pagina && (pagina.tipo === "captura" || pagina.chamadaPrincipal === "formulario" || pagina.leitura?.chamadas.some((x) => x.destino === "formulario")))
  const tem: Record<Degrau, boolean> = {
    anuncio: (c.anuncios?.total ?? 0) > 0,
    pagina: pagina !== null,
    checkout: c.destinos.checkout.length > 0,
    whatsapp: c.destinos.whatsapp.length > 0,
    formulario: temFormulario,
    redes: c.destinos.redes.length > 0,
  }
  return DEGRAUS.filter((d) => tem[d])
}

export type EstadoDaEtapa = "pendente" | "andando" | "pronta" | "pulada" | "falhou"

/**
 * O andamento de cada etapa, pelo estado do funil. Etapa que a pessoa desligou é `pulada`. No funil que falhou, a etapa onde ele parou
 * é `falhou`; no cancelado, ela fica `pendente` (nada mais corre nela).
 */
export function estadoDasEtapas(funil: { estado: EstadoDoFunil; etapa: EstadoDoFunil | null; sinteseStatus: StatusSinteseDoFunil }, opcoes: OpcoesDoFunil): Record<EtapaDoFunil, EstadoDaEtapa> {
  const ligada: Record<EtapaDoFunil, boolean> = { buscando: true, varrendo: true, lendo: opcoes.lerPaginas, anuncios: opcoes.anuncios, sintetizando: opcoes.sintese }
  const posicao = (e: EstadoDoFunil | null) => ETAPAS_DO_FUNIL.indexOf(e as EtapaDoFunil)
  const saida = {} as Record<EtapaDoFunil, EstadoDaEtapa>
  for (const etapa of ETAPAS_DO_FUNIL) {
    if (!ligada[etapa]) {
      saida[etapa] = "pulada"
      continue
    }
    const i = posicao(etapa)
    if (funil.estado === "pronto") saida[etapa] = etapa === "sintetizando" && funil.sinteseStatus === "pulada" ? "pulada" : "pronta"
    else if (funil.estado === "criado") saida[etapa] = "pendente"
    else if (funil.estado === "falhou" || funil.estado === "cancelado") {
      const parou = posicao(funil.etapa)
      saida[etapa] = parou < 0 ? "pendente" : i < parou ? "pronta" : i === parou ? (funil.estado === "falhou" ? "falhou" : "pendente") : "pendente"
    } else {
      const agora = posicao(funil.estado)
      saida[etapa] = i < agora ? "pronta" : i === agora ? "andando" : "pendente"
    }
  }
  return saida
}

export interface EtapaDoAndamento {
  id: EtapaDoFunil
  rotulo: string
  estado: EstadoDaEtapa
  detalhe: string
}

/** Tudo o que o mapa e o andamento leem do banco, num lugar só. */
export interface DadosDoFunil {
  busca: { status: string; erro: string | null; resultados: number } | null
  concorrentes: ConcorrenteDoMapa[]
}

interface FunilParaMapa {
  id: string
  buscaId: string | null
  estado: EstadoDoFunil
  etapa: EstadoDoFunil | null
  sinteseStatus: StatusSinteseDoFunil
  opcoes: OpcoesDoFunil
}

/** O que cada etapa já fez, em uma frase (vazia quando ainda não há o que dizer). */
function detalheDasEtapas(dados: DadosDoFunil, funil: FunilParaMapa): Record<EtapaDoFunil, string> {
  const cs = dados.concorrentes
  const comPagina = cs.filter((c) => c.pagina)
  const abertas = comPagina.filter((c) => c.pagina!.aberta).length
  const falhasDeAbertura = comPagina.filter((c) => c.pagina!.statusLeitura === "falhou" && !c.pagina!.aberta).length
  const lidas = comPagina.filter((c) => c.pagina!.statusLeitura === "lida").length
  const lendo = comPagina.filter((c) => c.pagina!.statusLeitura === "na_fila" || c.pagina!.statusLeitura === "lendo").length
  const pedidosDe = cs.flatMap((c) => (c.anuncios ? [c.anuncios] : []))
  const comAnuncios = pedidosDe.filter((a) => a.status === "coletado" && a.total > 0).length

  let buscando = ""
  if (dados.busca?.status === "falhou") buscando = dados.busca.erro ?? ""
  else if (cs.length > 0) buscando = t("funil.detalhe.concorrentesEscolhidos", { n: cs.length, max: funil.opcoes.concorrentes })
  else if (dados.busca?.status === "buscado") buscando = t("funil.detalhe.classificando")
  else if (dados.busca) buscando = t("funil.detalhe.buscando")

  return {
    buscando,
    varrendo: cs.length === 0 ? "" : t("funil.detalhe.abertas", { abertas, total: cs.length }) + (falhasDeAbertura > 0 ? ` ${t("funil.detalhe.falharam", { n: falhasDeAbertura })}` : ""),
    lendo: cs.length === 0 ? "" : lendo > 0 || lidas > 0 ? t("funil.detalhe.lidas", { lidas, total: abertas }) : "",
    anuncios: pedidosDe.length === 0 ? "" : t("funil.detalhe.comAnuncios", { n: comAnuncios, total: cs.length }),
    sintetizando: funil.sinteseStatus === "pulada" ? t("funil.detalhe.sinteseSemConcorrentes") : "",
  }
}

export function montarEtapas(dados: DadosDoFunil, funil: FunilParaMapa): EtapaDoAndamento[] {
  const estados = estadoDasEtapas(funil, funil.opcoes)
  const detalhes = detalheDasEtapas(dados, funil)
  return ETAPAS_DO_FUNIL.map((id) => ({ id, rotulo: t(`funil.etapa.${id}`), estado: estados[id], detalhe: detalhes[id] }))
}

/** O mapa de cada concorrente do funil, montado na leitura: nada é copiado para o funil, então a Pesquisa continua sendo a fonte. */
export async function carregarDadosDoFunil(funil: { id: string; buscaId: string | null }): Promise<DadosDoFunil> {
  const [busca] = funil.buscaId
    ? await db.select({ status: buscasGoogle.status, erro: buscasGoogle.erro, resultados: buscasGoogle.resultados }).from(buscasGoogle).where(and(eq(buscasGoogle.id, funil.buscaId), doProjeto(buscasGoogle.espacoId)))
    : []
  const linhas = await db.select().from(funilConcorrentes).where(eq(funilConcorrentes.funilId, funil.id)).orderBy(asc(funilConcorrentes.ordem))
  const paginaIds = linhas.flatMap((l) => (l.paginaId ? [l.paginaId] : []))
  const pedidoIds = linhas.flatMap((l) => (l.pedidoId ? [l.pedidoId] : []))

  // O texto da página (até 60 KB) e o caminho do print nunca saem: só os indicadores.
  const paginas =
    paginaIds.length > 0 && funil.buscaId
      ? await db
          .select({
            id: paginasGoogle.id,
            url: paginasGoogle.url,
            titulo: paginasGoogle.titulo,
            tipo: paginasGoogle.tipo,
            statusLeitura: paginasGoogle.statusLeitura,
            erro: paginasGoogle.erro,
            links: paginasGoogle.links,
            precos: paginasGoogle.precos,
            sinalDeCompra: paginasGoogle.sinalDeCompra,
            leitura: paginasGoogle.leitura,
            classificacao: paginasGoogle.classificacao,
            temTexto: sql<boolean>`(${paginasGoogle.texto} is not null)`,
            temCaptura: sql<boolean>`(${paginasGoogle.capturaCaminho} is not null)`,
          })
          .from(paginasGoogle)
          .where(and(inArray(paginasGoogle.id, paginaIds), eq(paginasGoogle.buscaId, funil.buscaId)))
      : []
  const paginaPorId = new Map(paginas.map((p) => [p.id, p]))

  const pedidosLinhas =
    pedidoIds.length > 0 ? await db.select({ id: pedidos.id, status: pedidos.status, erro: pedidos.erro }).from(pedidos).where(and(inArray(pedidos.id, pedidoIds), doProjeto(pedidos.espacoId))) : []
  const pedidoPorId = new Map(pedidosLinhas.map((p) => [p.id, p]))
  const anunciosLinhas =
    pedidoIds.length > 0
      ? await db
          .select({ pedidoId: pedidoAnuncios.pedidoId, id: publicacoes.id, formato: publicacoes.formato, anuncio: publicacoes.anuncio })
          .from(pedidoAnuncios)
          .innerJoin(publicacoes, eq(publicacoes.id, pedidoAnuncios.publicacaoId))
          .where(and(inArray(pedidoAnuncios.pedidoId, pedidoIds), doProjeto(publicacoes.espacoId)))
      : []

  const agora = new Date()
  const concorrentes = linhas.map((l): ConcorrenteDoMapa => {
    const p = l.paginaId ? paginaPorId.get(l.paginaId) : undefined
    const leitura = p?.leitura ?? null
    const classificacao = p?.classificacao as { labels?: Record<string, { valor: string; confianca: number }> } | null | undefined
    const chamada = classificacao?.labels?.chamada
    const pagina: PaginaDoMapa | null = p
      ? {
          id: p.id,
          url: p.url,
          titulo: p.titulo,
          tipo: p.tipo,
          statusLeitura: p.statusLeitura,
          erro: p.erro,
          aberta: p.temTexto || ABERTAS.includes(p.statusLeitura),
          leitura: leitura
            ? {
                promessa: leitura.promessaPrincipal ?? "",
                oferta: leitura.oferta?.descricao ?? "",
                preco: leitura.oferta?.preco ?? "",
                secoes: (leitura.secoes ?? []).map((s) => ({ funcao: s.funcao, titulo: s.titulo })),
                chamadas: leitura.chamadas ?? [],
              }
            : null,
          precos: p.precos,
          sinalDeCompra: p.sinalDeCompra,
          temCaptura: p.temCaptura,
          capturaUrl: p.temCaptura && funil.buscaId ? `/api/buscas-google/${funil.buscaId}/paginas/${p.id}/captura` : null,
          chamadaPrincipal: chamada && chamada.confianca >= 0.6 ? chamada.valor : null,
        }
      : null

    const pedido = l.pedidoId ? pedidoPorId.get(l.pedidoId) : undefined
    let anuncios: AnunciosDoConcorrente | null = null
    if (pedido) {
      const itens = anunciosLinhas.filter((a) => a.pedidoId === pedido.id && a.anuncio)
      const paraAnalise: AnuncioParaAnalise[] = itens.map((a) => ({ id: a.id, formato: a.formato, dados: a.anuncio!, confiancas: [] }))
      const dias = paraAnalise.map((a) => diasNoAr(a.dados, agora)).filter((d): d is number => d !== null)
      anuncios = {
        pedidoId: pedido.id,
        status: pedido.status,
        erro: pedido.status === "falhou" ? pedido.erro : null,
        total: itens.length,
        ativos: paraAnalise.filter((a) => a.dados.ativo).length,
        diasDoMaisAntigo: dias.length > 0 ? Math.max(...dias) : null,
        formatos: {
          video: paraAnalise.filter((a) => a.formato === "video").length,
          imagem: paraAnalise.filter((a) => a.formato === "imagem").length,
          carrossel: paraAnalise.filter((a) => a.formato === "carrossel").length,
        },
        destinoMaisComum: agruparPorDestino(paraAnalise, agora)[0]?.chave ?? null,
      }
    }

    const destinos = p ? destinosDaPagina(p.links) : SEM_DESTINOS
    return {
      id: l.id,
      indice: l.ordem + 1,
      dominio: l.dominio,
      posicao: l.posicao,
      pagina,
      destinos,
      anuncios,
      caminho: caminhoDoConcorrente({ pagina, destinos, anuncios }),
    }
  })

  return { busca: busca ?? null, concorrentes }
}
