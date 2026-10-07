import type {
  Acompanhado,
  AgendaDoAcompanhado,
  Anuncio,
  AnunciosDaEtiqueta,
  EstimativaPedido,
  Formato,
  NovoPedido,
  PedidoDetalhe,
  PedidoResumo,
  Perfil,
  PerfilResumo,
  Publicacao,
  TipoPedido,
  TipoTrecho,
  TrechoAnatomia,
} from "./types"
import type { Provedor } from "@/lib/types"
import type { Rede } from "./redes"
import { servidor, ErroApi, ServidorFora } from "@/lib/api"
import type { PaginaDaBusca } from "./google"
import { quantosProjetos } from "@/lib/projeto"
import { etiquetaParaServidor, textoDeConsulta } from "./etiquetas"
import { t } from "@/lib/i18n"
import { perfisDemo, resumoDe } from "@/modulos/pesquisa/data/demo"

interface PerfilLista {
  id: string
  usuario: string
  nome: string | null
  plataforma: Rede | "meta_ads"
  seguidores: number | null
  coletadoEm: string | null
  acompanhadoId: string | null
  fotoUrl: string | null
  totalPublicacoes: number
  lidas: number
  videos: number
  imagens: number
  carrosseis: number
  notaMedia: number | null
}

interface PublicacaoServidor {
  id: string
  formato: Formato
  publicadoEm: string | null
  legenda: string | null
  curtidas: number | null
  comentarios: number | null
  alcance: number | null
  duracaoSeg: number | null
  slides: number | null
  statusLeitura: "pendente" | "lendo" | "lida" | "falhou" | "sem_leitor"
  capaCaminho: string | null
  laminasCaminhos: string[]
  nota: number | null
  taxaEngajamento?: number | null
  rotulos: string[]
  leitura: {
    resumo?: string
    gancho?: string
    descricaoVisual?: string
    fala?: { t: string; texto: string }[]
    textoNaTela?: { t: string; texto: string }[]
    anatomia?: { t: string; tipo: string; texto: string }[]
  } | null
  classificacao: {
    trechos?: { inicio: number; texto: string; papel?: string }[]
  } | null
}

/** Anúncio como o servidor devolve: a publicação com os dados de anúncio. */
interface AnuncioServidor extends PublicacaoServidor {
  url: string | null
  perfilId: string
  anunciante: string | null
  anuncio: Anuncio["anuncio"] | null
  diasNoAr: number | null
  notaAnuncio: number | null
}

interface PedidoDetalheServidor extends Omit<PedidoDetalhe, "anuncios"> {
  anuncios: AnuncioServidor[]
}

interface PerfilServidor extends Omit<
  PerfilLista,
  | "totalPublicacoes"
  | "lidas"
  | "videos"
  | "imagens"
  | "carrosseis"
  | "notaMedia"
> {
  publicacoes: PublicacaoServidor[]
  progresso: { emAndamento: number; erroColeta: string | null; falhas: number }
}

const TIPOS: TipoTrecho[] = [
  "gancho",
  "desenvolvimento",
  "prova",
  "cta",
  "contexto",
  "problema",
  "conselho",
  "desfecho",
  "oferta",
  "chamada",
  "outro",
]
const comoTipo = (tipo: string): TipoTrecho =>
  TIPOS.includes(tipo as TipoTrecho) ? (tipo as TipoTrecho) : "desenvolvimento"

const mmss = (s: number) =>
  `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`

function matizDe(id: string) {
  let h = 0
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return 205 + (h % 70)
}

function dePublicacao(p: PublicacaoServidor): Publicacao {
  const l = p.leitura
  const trechosJev = p.classificacao?.trechos?.filter((tr) => tr.papel)
  const anatomia: TrechoAnatomia[] = trechosJev?.length
    ? trechosJev.map((tr) => ({
        t: mmss(tr.inicio),
        tipo: comoTipo(tr.papel!),
        texto: tr.texto,
      }))
    : (l?.anatomia ?? []).map((a) => ({
        t: a.t,
        tipo: comoTipo(a.tipo),
        texto: a.texto,
      }))
  const naTela = [
    ...new Set(
      (l?.textoNaTela ?? []).map((x) => x.texto.trim()).filter(Boolean)
    ),
  ].join(" | ")
  return {
    id: p.id,
    formato: p.formato,
    publicadoEm: p.publicadoEm,
    legenda: p.legenda ?? "",
    resumo: l?.resumo ?? "",
    gancho: l?.gancho ?? "",
    rotulos: p.rotulos,
    nota: p.nota,
    taxaEngajamento: p.taxaEngajamento ?? null,
    curtidas: p.curtidas,
    comentarios: p.comentarios,
    alcance: p.alcance,
    duracaoSeg: p.duracaoSeg,
    slides: p.slides,
    matiz: matizDe(p.id),
    anatomia,
    pendente: p.statusLeitura === "pendente" || p.statusLeitura === "lendo",
    semLeitor: p.statusLeitura === "sem_leitor",
    capa: p.capaCaminho ? `/api/publicacoes/${p.id}/capa` : undefined,
    laminas: p.laminasCaminhos?.length ?? 0,
    fala: l?.fala?.map((f) => f.texto).join(" ") || undefined,
    textoNaTela: naTela || undefined,
    descricaoVisual: l?.descricaoVisual || undefined,
  }
}

/** Anúncio sem dados de anúncio (não deveria acontecer) é descartado. A nota da tela é a do anúncio, não a de métricas. */
function deAnuncio(a: AnuncioServidor): Anuncio | null {
  if (!a.anuncio) return null
  return {
    ...dePublicacao(a),
    nota: a.notaAnuncio,
    perfilId: a.perfilId,
    bibliotecaUrl: a.url,
    anunciante: a.anunciante ?? a.anuncio.pageName ?? a.anuncio.pageId,
    anuncio: a.anuncio,
    diasNoAr: a.diasNoAr,
    notaAnuncio: a.notaAnuncio,
    falhou: a.statusLeitura === "falhou",
  }
}

function resumoDoServidor(p: PerfilLista): PerfilResumo {
  const total = p.videos + p.imagens + p.carrosseis
  const parte = (formato: Formato, n: number) => ({
    formato,
    pct: total ? (n / total) * 100 : 0,
  })
  return {
    id: p.id,
    usuario: p.usuario,
    nome: p.nome ?? p.usuario,
    plataforma: p.plataforma,
    seguidores: p.seguidores,
    coletadoEm: p.coletadoEm,
    custoUsd: null,
    fotoUrl: p.fotoUrl,
    acompanhadoId: p.acompanhadoId,
    exemplo: false,
    totalPublicacoes: p.totalPublicacoes,
    lidas: p.lidas,
    notaMedia: p.notaMedia,
    mix: [
      parte("video", p.videos),
      parte("imagem", p.imagens),
      parte("carrossel", p.carrosseis),
    ].filter((m) => m.pct > 0),
  }
}

export interface Estimativa {
  coletaUsd: number
  leituraUsd: number
  totalUsd: number
  hojeUsd: number
  orcamentoUsdDia: number
  chaves: Record<Provedor, boolean>
}

export interface ListaDePerfis {
  /** Uma entrada por conta (de qualquer rede). A Criação usa esta lista para escolher o que clonar. */
  perfis: PerfilResumo[]
  /** As marcas e criadores acompanhados, cada um com as suas contas. A página Redes sociais usa esta. */
  acompanhados: Acompanhado[]
  /** Mostrando perfis fictícios porque ainda não há perfil de verdade. */
  modoDemo: boolean
  servidorFora: boolean
}

export const apiPesquisa = {
  /** Com `etiqueta`, os acompanhados são só os dessa pessoa ou negócio. As contas (perfis) vêm todas. */
  async listarPerfis(etiqueta?: string): Promise<ListaDePerfis> {
    try {
      const [contas, acompanhados] = await Promise.all([
        servidor<PerfilLista[]>("/perfis"),
        servidor<Acompanhado[]>(
          `/acompanhados${textoDeConsulta({ etiqueta: etiquetaParaServidor(etiqueta) })}`
        ),
      ])
      const reais = contas.map(resumoDoServidor)
      // Com mais de um projeto, quem usa já é usuário de verdade: projeto novo mostra estados vazios, não perfis fictícios.
      if (reais.length > 0 || quantosProjetos() > 1)
        return {
          perfis: reais,
          acompanhados,
          modoDemo: false,
          servidorFora: false,
        }
      return {
        perfis: perfisDemo().map(resumoDe),
        acompanhados: [],
        modoDemo: true,
        servidorFora: false,
      }
    } catch (e) {
      if (e instanceof ServidorFora)
        return {
          perfis: perfisDemo().map(resumoDe),
          acompanhados: [],
          modoDemo: true,
          servidorFora: true,
        }
      throw e
    }
  },

  async obterPerfil(id: string): Promise<Perfil> {
    if (id.startsWith("demo-")) {
      const perfil = perfisDemo().find((p) => p.id === id)
      if (!perfil) throw new ErroApi(t("pesquisa.perfil.naoEncontrado"), 404)
      return perfil
    }
    const p = await servidor<PerfilServidor>(`/perfis/${id}`)
    return {
      id: p.id,
      usuario: p.usuario,
      nome: p.nome ?? p.usuario,
      plataforma: p.plataforma,
      seguidores: p.seguidores,
      coletadoEm: p.coletadoEm,
      custoUsd: null,
      fotoUrl: p.fotoUrl,
      acompanhadoId: p.acompanhadoId,
      exemplo: false,
      publicacoes: p.publicacoes.map(dePublicacao),
      progresso: p.progresso,
    }
  },

  estimarAnalise: (limite: number, plataforma: Rede = "instagram") =>
    servidor<Estimativa>(
      `/analises/estimativa?limite=${limite}&plataforma=${plataforma}`
    ),

  /** Pedir a análise é o que autoriza o gasto: a tela mostra a estimativa antes. */
  iniciarAnalise: (usuario: string, limite: number, plataforma: Rede = "instagram") =>
    servidor<{
      perfilId: string
      acompanhadoId: string | null
      estimativa: { totalUsd: number }
      avisos: string[]
    }>("/analises", {
      method: "POST",
      body: JSON.stringify({ usuario, limite, plataforma }),
    }),

  obterAcompanhado: (id: string) =>
    servidor<Acompanhado>(`/acompanhados/${id}`),

  /** Estimativa de adicionar uma rede nova, de atualizar uma conta ou de atualizar todas as de um acompanhado. */
  estimarAtualizacao: (
    alvo: { plataforma: Rede } | { acompanhadoId: string } | { contaId: string },
    limite: number
  ) => {
    const q = new URLSearchParams({ limite: String(limite) })
    for (const [k, v] of Object.entries(alvo)) q.set(k, v)
    return servidor<Estimativa & { contas: number }>(
      `/atualizacoes/estimativa?${q}`
    )
  },

  /** Busca só o que é novo. `iniciadas` conta as coletas postas na fila; as que já estavam andando não se repetem. */
  atualizarAcompanhado: (id: string, limite: number) =>
    servidor<{ iniciadas: number; jaAndando: number }>(
      `/acompanhados/${id}/atualizar`,
      { method: "POST", body: JSON.stringify({ limite }) }
    ),

  atualizarConta: (id: string, limite: number) =>
    servidor<{ iniciadas: number; jaAndando: number }>(
      `/perfis/${id}/atualizar`,
      { method: "POST", body: JSON.stringify({ limite }) }
    ),

  adicionarConta: (
    acompanhadoId: string,
    conta: { plataforma: Rede; usuario: string; limite: number }
  ) =>
    servidor<{ perfilId: string; tarefaId: string }>(
      `/acompanhados/${acompanhadoId}/contas`,
      { method: "POST", body: JSON.stringify(conta) }
    ),

  salvarAgenda: (
    id: string,
    agenda: { intervaloDias: number; limitePorConta: number; ativa: boolean }
  ) =>
    servidor<AgendaDoAcompanhado>(`/acompanhados/${id}/agenda`, {
      method: "PUT",
      body: JSON.stringify(agenda),
    }),

  removerAgenda: (id: string) =>
    servidor<{ ok: true }>(`/acompanhados/${id}/agenda`, { method: "DELETE" }),

  apagarAcompanhado: (id: string) =>
    servidor<{ ok: true }>(`/acompanhados/${id}`, { method: "DELETE" }),

  estimarPedido: (tipo: TipoPedido, limite: number, incluirVideos: boolean) =>
    servidor<EstimativaPedido>(
      `/pedidos/estimativa?tipo=${tipo}&limite=${limite}&incluirVideos=${incluirVideos}`
    ),

  /** Pedir é o que autoriza o gasto de coleta e leitura: a tela mostra a estimativa antes. */
  criarPedido: (p: NovoPedido) =>
    servidor<{ id: string }>("/pedidos", {
      method: "POST",
      body: JSON.stringify(p),
    }),

  listarPedidos: (tipo?: TipoPedido, etiqueta?: string) =>
    servidor<PedidoResumo[]>(
      `/pedidos${textoDeConsulta({ tipo, etiqueta: etiquetaParaServidor(etiqueta) })}`
    ),

  async obterPedido(id: string): Promise<PedidoDetalhe> {
    const p = await servidor<PedidoDetalheServidor>(`/pedidos/${id}`)
    return {
      ...p,
      anuncios: p.anuncios
        .map(deAnuncio)
        .filter((a): a is Anuncio => a !== null),
    }
  },

  apagarPedido: (id: string) =>
    servidor<{ ok: true }>(`/pedidos/${id}`, { method: "DELETE" }),

  /** Os anúncios de uma pessoa ou negócio, no mesmo formato do pedido de anúncios. */
  async anunciosDaEtiqueta(id: string): Promise<AnunciosDaEtiqueta> {
    const r = await servidor<Omit<AnunciosDaEtiqueta, "anuncios"> & { anuncios: AnuncioServidor[] }>(
      `/etiquetas/${encodeURIComponent(id)}/anuncios`
    )
    return { ...r, anuncios: r.anuncios.map(deAnuncio).filter((a): a is Anuncio => a !== null) }
  },

  /** As páginas e sites de uma pessoa ou negócio, com a busca onde cada uma apareceu. */
  paginasDaEtiqueta: (id: string) =>
    servidor<{ total: number; paginas: PaginaDeEtiqueta[] }>(`/etiquetas/${encodeURIComponent(id)}/paginas`),
}

/** Uma página do Google na página de uma pessoa ou negócio: o que a busca guarda, mais de qual busca ela veio. */
export type PaginaDeEtiqueta = PaginaDaBusca & { buscaId: string; buscaTermo: string }
