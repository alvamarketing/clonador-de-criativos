import { and, asc, eq, inArray, sql } from "drizzle-orm"
import { db } from "../../db"
import { t } from "../../i18n"
import { doProjeto } from "../../projeto-atual"
import { diasNoAr } from "../pesquisa/anuncios"
import { agruparPorDestino, type AnuncioParaAnalise } from "../pesquisa/anuncios-analise"
import type { LinksDaPagina, PrecoDaPagina, StatusLeituraPagina, TipoDePagina } from "../pesquisa/google-tipos"
import { buscasGoogle, paginasGoogle, pedidoAnuncios, pedidos, publicacoes, type DadosAnuncio, type Formato, type StatusPedido } from "../pesquisa/schema"
import {
  ETAPAS_DO_MODO,
  etapaDoEstado,
  etapasLigadas,
  funilCandidatos,
  funilConcorrentes,
  modoDoFunil,
  partePorAnuncios,
  type EntradaDoFunil,
  type EstadoDoFunil,
  type EtapaDoFunil,
  type GoogleDoConcorrente,
  type MetricasDoAnunciante,
  type ModoDoFunil,
  type OpcoesDoFunil,
  type StatusSinteseDoFunil,
} from "./schema"
import { anexarEstudos } from "./estudo"
import { classificarDestino, type AnuncioParaRanking } from "./ranking"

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
    /** Só no modo `pessoa` (o resumo executivo precisa deles; os outros modos não os mandam). */
    publico?: string
    objecoes?: { objecao: string; como: string }[]
    provas?: { tipo: string; texto: string }[]
    /** Só no modo `pessoa`, e só quando a página mostra um formulário: os campos e o botão, como a leitura os viu. O app nunca o preenche. */
    formulario?: { campos: string[]; botao: string }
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

/** Modo `anuncios`: o anunciante por trás do concorrente, como o ranking o viu. */
export interface AnuncianteDoConcorrente {
  /** O identificador da página na Meta: com ele a tela abre os anúncios dele na Biblioteca de Anúncios. */
  anuncianteId: string
  nome: string
  pageUrl: string | null
  metricas: MetricasDoAnunciante
  entrada: EntradaDoFunil
}

/** Um anunciante do ranking, como a pessoa o vê na pausa e depois nos concorrentes escolhidos. */
export interface CandidatoDoFunil {
  id: string
  posicao: number
  anuncianteId: string
  nome: string
  pageUrl: string | null
  escolhido: boolean
  metricas: MetricasDoAnunciante
  entrada: EntradaDoFunil
}

export interface ConcorrenteDoMapa {
  id: string
  /** O número do concorrente (de 1 em diante): é o que a síntese cita. */
  indice: number
  dominio: string
  /** No modo `google`, a posição da página no Google; no modo `anuncios`, a do anunciante no ranking. */
  posicao: number
  pagina: PaginaDoMapa | null
  destinos: DestinosDoConcorrente
  anuncios: AnunciosDoConcorrente | null
  caminho: Degrau[]
  /** Só nos modos `anuncios` e `pessoa` (nulo no `google`). No modo `pessoa` é a oferta: `nome` é o destino, e as métricas levam a amostra de anúncios. */
  anunciante?: AnuncianteDoConcorrente | null
  /** Só no modo `anuncios`, depois do cruzamento com o Google. */
  google?: GoogleDoConcorrente | null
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
  const temFormulario = Boolean(pagina && (pagina.tipo === "captura" || pagina.chamadaPrincipal === "formulario" || pagina.leitura?.chamadas.some((x) => x.destino === "formulario") || pagina.leitura?.formulario))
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
 * O andamento de cada etapa do modo do funil, pelo estado dele. Etapa que a pessoa desligou é `pulada`. No funil que falhou, a etapa
 * onde ele parou é `falhou`; no cancelado, ela fica `pendente` (nada mais corre nela).
 */
export function estadoDasEtapas(funil: { estado: EstadoDoFunil; etapa: EstadoDoFunil | null; sinteseStatus: StatusSinteseDoFunil }, opcoes: OpcoesDoFunil): Partial<Record<EtapaDoFunil, EstadoDaEtapa>> {
  const modo = modoDoFunil(opcoes)
  const etapas = ETAPAS_DO_MODO[modo]
  const ligada = etapasLigadas(modo, opcoes)
  const posicao = (e: EstadoDoFunil | null) => {
    const etapa = etapaDoEstado(modo, e)
    return etapa === null ? -1 : etapas.indexOf(etapa)
  }
  const saida: Partial<Record<EtapaDoFunil, EstadoDaEtapa>> = {}
  for (const etapa of etapas) {
    if (!ligada[etapa]) {
      saida[etapa] = "pulada"
      continue
    }
    const i = etapas.indexOf(etapa)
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
  /** Modos `anuncios` e `pessoa`: o pedido de anúncios (pela palavra, ou pela página). */
  colheita?: { pedidoId: string; status: StatusPedido; erro: string | null; anuncios: number; anunciantes: number } | null
  /** Modos `anuncios` e `pessoa`: o ranking, gravado quando o funil para em `aguardando`. Vazio antes disso e no modo `google`. */
  candidatos?: CandidatoDoFunil[]
  /** Modo `anuncios`: a busca no Google do cruzamento. */
  cruzamento?: { status: string; erro: string | null } | null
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
function detalheDasEtapas(dados: DadosDoFunil, funil: FunilParaMapa): Partial<Record<EtapaDoFunil, string>> {
  const cs = dados.concorrentes
  const comPagina = cs.filter((c) => c.pagina)
  const abertas = comPagina.filter((c) => c.pagina!.aberta).length
  const falhasDeAbertura = comPagina.filter((c) => c.pagina!.statusLeitura === "falhou" && !c.pagina!.aberta).length
  const lidas = comPagina.filter((c) => c.pagina!.statusLeitura === "lida").length
  const lendo = comPagina.filter((c) => c.pagina!.statusLeitura === "na_fila" || c.pagina!.statusLeitura === "lendo").length
  const pedidosDe = cs.flatMap((c) => (c.anuncios ? [c.anuncios] : []))
  const comAnuncios = pedidosDe.filter((a) => a.status === "coletado" && a.total > 0).length
  const sinteseSemConcorrentes = funil.sinteseStatus === "pulada" ? t("funil.detalhe.sinteseSemConcorrentes") : ""

  const modo = modoDoFunil(funil.opcoes)
  if (partePorAnuncios(modo)) {
    const pessoa = modo === "pessoa"
    const candidatos = dados.candidatos ?? []
    // Só os concorrentes com página entram na abertura e na leitura: quem entra por WhatsApp ou checkout não tem página.
    const semPagina = cs.length - comPagina.length
    let colhendo = ""
    if (dados.colheita?.status === "falhou") colhendo = dados.colheita.erro ?? ""
    else if (dados.colheita?.status === "coletado") colhendo = pessoa ? t("funil.detalhe.anunciosDaPagina", { anuncios: dados.colheita.anuncios }) : t("funil.detalhe.anunciantes", { anuncios: dados.colheita.anuncios, anunciantes: dados.colheita.anunciantes })
    else if (dados.colheita) colhendo = pessoa ? t("funil.detalhe.colhendoPagina") : t("funil.detalhe.colhendo")
    const cruzados = cs.filter((c) => c.google && (c.google.anunciosPagos || c.google.posicao !== null)).length
    // Modo `pessoa`: a consulta ao Transparency Center. `falhou` quer dizer que o Google não respondeu para o domínio.
    const consultadas = cs.filter((c) => c.google?.transparencia)
    const comGoogle = consultadas.filter((c) => c.google?.transparencia?.status === "ok").length
    const googleSemResposta = consultadas.length > 0 && consultadas.every((c) => c.google?.transparencia?.status === "falhou")
    return {
      colhendo,
      aguardando: funil.estado === "aguardando" ? (pessoa ? t("funil.detalhe.aguardandoOfertas") : t("funil.detalhe.aguardando")) : cs.length > 0 ? t(pessoa ? "funil.detalhe.ofertasEscolhidas" : "funil.detalhe.escolhidos", { n: cs.length, total: candidatos.length }) : "",
      varrendo: comPagina.length === 0 ? "" : t("funil.detalhe.abertas", { abertas, total: comPagina.length }) + (falhasDeAbertura > 0 ? ` ${t("funil.detalhe.falharam", { n: falhasDeAbertura })}` : "") + (semPagina > 0 ? ` ${t("funil.detalhe.semPagina", { n: semPagina })}` : ""),
      lendo: comPagina.length === 0 ? "" : lendo > 0 || lidas > 0 ? t("funil.detalhe.lidas", { lidas, total: abertas }) : "",
      cruzando: pessoa
        ? googleSemResposta
          ? t("funil.detalhe.transparenciaPulada")
          : consultadas.length > 0
            ? t("funil.detalhe.transparencia", { n: comGoogle, total: consultadas.length })
            : funil.estado === "cruzando" && funil.opcoes.cruzarComGoogle === true
              ? t("funil.detalhe.transparenciaBuscando")
              : ""
        : dados.cruzamento?.status === "falhou" ? t("funil.detalhe.cruzamentoPulado") : cs.some((c) => c.google) ? t("funil.detalhe.cruzando", { n: cruzados, total: cs.length }) : dados.cruzamento ? t("funil.detalhe.cruzandoBuscando") : "",
      sintetizando: sinteseSemConcorrentes,
    }
  }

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
    sintetizando: sinteseSemConcorrentes,
  }
}

/** As etapas do modo do funil, na ordem dele, cada uma com o rótulo e o detalhe já traduzidos. */
export function montarEtapas(dados: DadosDoFunil, funil: FunilParaMapa): EtapaDoAndamento[] {
  const modo = modoDoFunil(funil.opcoes)
  const estados = estadoDasEtapas(funil, funil.opcoes)
  const detalhes = detalheDasEtapas(dados, funil)
  return ETAPAS_DO_MODO[modo].map((id) => {
    const estado = estados[id] ?? "pendente"
    // O cruzamento que falhou não derruba o funil: ele segue, e a etapa conta como pulada.
    const googleSemResposta = modo === "pessoa" && dados.concorrentes.some((c) => c.google?.transparencia) && dados.concorrentes.every((c) => !c.google?.transparencia || c.google.transparencia.status === "falhou")
    return { id, rotulo: rotuloDaEtapa(modo, id), estado: id === "cruzando" && (dados.cruzamento?.status === "falhou" || googleSemResposta) && estado === "pronta" ? "pulada" : estado, detalhe: detalhes[id] ?? "" }
  })
}

/** O nome da etapa na tela. No modo `pessoa` três delas mudam de nome: a colheita é da página, a escolha é de ofertas e a comparação escreve o resumo. */
function rotuloDaEtapa(modo: ModoDoFunil, id: EtapaDoFunil): string {
  if (modo === "pessoa" && id === "colhendo") return t("funil.etapa.colhendoPagina")
  if (modo === "pessoa" && id === "aguardando") return t("funil.etapa.aguardandoOfertas")
  if (modo === "pessoa" && id === "cruzando") return t("funil.etapa.cruzandoPessoa")
  if (modo === "pessoa" && id === "sintetizando") return t("funil.etapa.sintetizandoResumo")
  return t(`funil.etapa.${id}`)
}

type AnuncioDoPedido = { pedidoId: string; id: string; formato: Formato; anuncio: DadosAnuncio | null }

/** O resumo dos anúncios de um concorrente, a partir dos anúncios dele no pedido. */
function resumirAnunciosDoConcorrente(pedido: { id: string; status: StatusPedido; erro: string | null }, itens: AnuncioDoPedido[], agora: Date): AnunciosDoConcorrente {
  const paraAnalise: AnuncioParaAnalise[] = itens.filter((a) => a.anuncio).map((a) => ({ id: a.id, formato: a.formato, dados: a.anuncio!, confiancas: [] }))
  const dias = paraAnalise.map((a) => diasNoAr(a.dados, agora)).filter((d): d is number => d !== null)
  return {
    pedidoId: pedido.id,
    status: pedido.status,
    erro: pedido.status === "falhou" ? pedido.erro : null,
    total: paraAnalise.length,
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

/** Os destinos de um concorrente que entra por WhatsApp ou checkout: o que o anúncio mostra, só o endereço, nunca aberto. */
function destinosDaEntrada(entrada: EntradaDoFunil): DestinosDoConcorrente {
  if (entrada.tipo === "whatsapp") return { checkout: [], whatsapp: [entrada.url], redes: [] }
  if (entrada.tipo === "checkout") return { checkout: [{ plataforma: entrada.plataforma ?? "", url: entrada.url }], whatsapp: [], redes: [] }
  return SEM_DESTINOS
}

/** Os anúncios de um pedido, no formato que o ranking lê. Anúncio sem os dados do anúncio (publicação orgânica) não entra. */
export async function carregarAnunciosDoPedido(pedidoId: string): Promise<AnuncioParaRanking[]> {
  const linhas = await db
    .select({ formato: publicacoes.formato, externoId: publicacoes.externoId, anuncio: publicacoes.anuncio })
    .from(pedidoAnuncios)
    .innerJoin(publicacoes, eq(publicacoes.id, pedidoAnuncios.publicacaoId))
    .where(and(eq(pedidoAnuncios.pedidoId, pedidoId), doProjeto(publicacoes.espacoId)))
  return linhas.flatMap((l) => (l.anuncio ? [{ formato: l.formato, externoId: l.externoId, dados: l.anuncio }] : []))
}

/** O ranking do funil, na ordem, com os `pageId` juntados a cada candidato (que a tela não precisa ver). */
async function lerCandidatos(funilId: string): Promise<(CandidatoDoFunil & { outrosAnunciantes: string[] })[]> {
  const linhas = await db.select().from(funilCandidatos).where(eq(funilCandidatos.funilId, funilId)).orderBy(asc(funilCandidatos.posicao))
  return linhas.map((l) => ({ id: l.id, posicao: l.posicao, anuncianteId: l.anuncianteId, nome: l.nome, pageUrl: l.pageUrl, escolhido: l.escolhido, metricas: l.metricas, entrada: l.entrada, outrosAnunciantes: l.outrosAnunciantes }))
}

/** O ranking que a pessoa vê na pausa, na ordem. */
export async function carregarCandidatos(funilId: string): Promise<CandidatoDoFunil[]> {
  return (await lerCandidatos(funilId)).map(({ outrosAnunciantes: _, ...candidato }) => candidato)
}

/** O mapa de cada concorrente do funil, montado na leitura: nada é copiado para o funil, então a Pesquisa continua sendo a fonte. */
export async function carregarDadosDoFunil(funil: { id: string; buscaId: string | null; pedidoId?: string | null; buscaCruzamentoId?: string | null; opcoes?: OpcoesDoFunil }): Promise<DadosDoFunil> {
  const modo = funil.opcoes !== undefined ? modoDoFunil(funil.opcoes) : "google"
  const porAnuncios = partePorAnuncios(modo)
  const porPessoa = modo === "pessoa"
  const [busca] = funil.buscaId
    ? await db.select({ status: buscasGoogle.status, erro: buscasGoogle.erro, resultados: buscasGoogle.resultados }).from(buscasGoogle).where(and(eq(buscasGoogle.id, funil.buscaId), doProjeto(buscasGoogle.espacoId)))
    : []
  const linhas = await db.select().from(funilConcorrentes).where(eq(funilConcorrentes.funilId, funil.id)).orderBy(asc(funilConcorrentes.ordem))
  const paginaIds = linhas.flatMap((l) => (l.paginaId ? [l.paginaId] : []))
  // No modo `anuncios` o pedido é um só, do funil; no `google` há um por concorrente.
  const pedidoIds = porAnuncios ? (funil.pedidoId ? [funil.pedidoId] : []) : linhas.flatMap((l) => (l.pedidoId ? [l.pedidoId] : []))
  const candidatosCompletos = porAnuncios ? await lerCandidatos(funil.id) : []
  const candidatoPorId = new Map(candidatosCompletos.map((c) => [c.id, c]))
  const [cruzamento] =
    modo === "anuncios" && funil.buscaCruzamentoId
      ? await db.select({ status: buscasGoogle.status, erro: buscasGoogle.erro }).from(buscasGoogle).where(and(eq(buscasGoogle.id, funil.buscaCruzamentoId), doProjeto(buscasGoogle.espacoId)))
      : []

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
  const anunciosLinhas: AnuncioDoPedido[] =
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
                ...(porPessoa
                  ? {
                      publico: leitura.publico ?? "",
                      objecoes: (leitura.objecoesTratadas ?? []).slice(0, 6),
                      provas: (leitura.provasSociais ?? []).slice(0, 8),
                      ...(leitura.formulario ? { formulario: leitura.formulario } : {}),
                    }
                  : {}),
              }
            : null,
          precos: p.precos,
          sinalDeCompra: p.sinalDeCompra,
          temCaptura: p.temCaptura,
          capturaUrl: p.temCaptura && funil.buscaId ? `/api/buscas-google/${funil.buscaId}/paginas/${p.id}/captura` : null,
          chamadaPrincipal: chamada && chamada.confianca >= 0.6 ? chamada.valor : null,
        }
      : null

    const candidato = l.candidatoId ? candidatoPorId.get(l.candidatoId) : undefined
    // No modo `anuncios` os anúncios do concorrente saem do pedido do funil, pelos anunciantes dele (o do ranking e os juntados a ele).
    const pedido = porAnuncios ? (funil.pedidoId ? pedidoPorId.get(funil.pedidoId) : undefined) : l.pedidoId ? pedidoPorId.get(l.pedidoId) : undefined
    let anuncios: AnunciosDoConcorrente | null = null
    if (pedido) {
      // Modo `anuncios`: os anúncios do concorrente são os dos anunciantes dele (o do ranking e os juntados a ele). Modo `pessoa`: a página
      // é uma só, e a oferta são os anúncios que levam ao mesmo destino sem rastreio que ela.
      const doConcorrente = porAnuncios && !porPessoa ? new Set(candidato ? [candidato.anuncianteId, ...candidato.outrosAnunciantes] : []) : null
      const ofertaDoConcorrente = porPessoa ? (candidato ? (classificarDestino(candidato.entrada.url)?.oferta ?? null) : null) : undefined
      const itens = anunciosLinhas.filter(
        (a) =>
          a.pedidoId === pedido.id &&
          a.anuncio &&
          (doConcorrente === null || doConcorrente.has(a.anuncio.pageId)) &&
          (ofertaDoConcorrente === undefined || (ofertaDoConcorrente !== null && classificarDestino(a.anuncio.destino)?.oferta === ofertaDoConcorrente)),
      )
      anuncios = resumirAnunciosDoConcorrente(pedido, itens, agora)
    }

    const destinos = p ? destinosDaPagina(p.links) : candidato && candidato.entrada.tipo !== "pagina" ? destinosDaEntrada(candidato.entrada) : SEM_DESTINOS
    return {
      id: l.id,
      indice: l.ordem + 1,
      dominio: l.dominio,
      posicao: l.posicao,
      pagina,
      destinos,
      anuncios,
      caminho: caminhoDoConcorrente({ pagina, destinos, anuncios }),
      ...(porAnuncios ? { anunciante: candidato ? { anuncianteId: candidato.anuncianteId, nome: candidato.nome, pageUrl: candidato.pageUrl, metricas: candidato.metricas, entrada: candidato.entrada } : null, google: l.google ?? null } : {}),
    }
  })

  // No modo `pessoa`, cada anúncio da amostra leva o estudo dele (a leitura por IA da página Anúncios), quando já foi feito.
  if (porPessoa && funil.pedidoId) await anexarEstudos(funil.pedidoId, candidatosCompletos.flatMap((c) => c.metricas.amostra ?? []))

  const colheitaPedido = porAnuncios && funil.pedidoId ? pedidoPorId.get(funil.pedidoId) : undefined
  const colheitaAnuncios = anunciosLinhas.filter((a) => a.anuncio)
  return {
    busca: busca ?? null,
    concorrentes,
    ...(porAnuncios
      ? {
          colheita: colheitaPedido ? { pedidoId: colheitaPedido.id, status: colheitaPedido.status, erro: colheitaPedido.status === "falhou" ? colheitaPedido.erro : null, anuncios: colheitaAnuncios.length, anunciantes: new Set(colheitaAnuncios.map((a) => a.anuncio!.pageId)).size } : null,
          candidatos: candidatosCompletos.map(({ outrosAnunciantes: _, ...candidato }) => candidato),
          cruzamento: cruzamento ?? null,
        }
      : {}),
  }
}
