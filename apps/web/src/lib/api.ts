import { perfisDemo, resumoDe } from "@/data/demo"
import type {
  Anuncio,
  Clone,
  CriativoResumo,
  Ajustes,
  CustosResposta,
  EstimativaClone,
  EstimativaPedido,
  NovoPedido,
  PedidoDetalhe,
  PedidoResumo,
  TipoPedido,
  Formato,
  Marca,
  MarcaResumo,
  InfoGerador,
  Perfil,
  PerfilResumo,
  Provedor,
  Publicacao,
  StatusChave,
  TipoTrecho,
  TrechoAnatomia,
} from "./types"

/** Erro com mensagem pronta para mostrar à pessoa. */
export class ErroApi extends Error {
  readonly status: number
  constructor(mensagem: string, status: number) {
    super(mensagem)
    this.status = status
  }
}

/** O servidor não respondeu: provavelmente está desligado. */
export class ServidorFora extends Error {
  constructor() {
    super("Não consegui falar com o servidor. Ele está ligado?")
  }
}

async function servidor<T>(caminho: string, init?: RequestInit): Promise<T> {
  let r: Response
  try {
    // Envio de arquivo (FormData) define o próprio tipo de conteúdo.
    const cabecalhos = new Headers(init?.headers)
    if (!(init?.body instanceof FormData) && !cabecalhos.has("Content-Type"))
      cabecalhos.set("Content-Type", "application/json")
    r = await fetch(`/api${caminho}`, { ...init, headers: cabecalhos })
  } catch {
    throw new ServidorFora()
  }
  if (!r.ok) {
    let mensagem: string | null = null
    try {
      mensagem = ((await r.json()) as { erro?: string }).erro ?? null
    } catch {
      // resposta sem corpo
    }
    // Erro 5xx sem corpo vem do proxy da tela quando o servidor está desligado. Com mensagem, o servidor respondeu: mostra o motivo.
    if (!mensagem && r.status >= 502 && r.status <= 504)
      throw new ServidorFora()
    throw new ErroApi(mensagem ?? "Algo deu errado. Tente de novo.", r.status)
  }
  return (await r.json()) as T
}

// ---- Dados que vêm do servidor, no formato dele ----

interface PerfilLista {
  id: string
  usuario: string
  nome: string | null
  plataforma: "instagram" | "meta_ads"
  seguidores: number | null
  coletadoEm: string | null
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
const comoTipo = (t: string): TipoTrecho =>
  TIPOS.includes(t as TipoTrecho) ? (t as TipoTrecho) : "desenvolvimento"

const mmss = (s: number) =>
  `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`

function matizDe(id: string) {
  let h = 0
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return 205 + (h % 70)
}

function dePublicacao(p: PublicacaoServidor): Publicacao {
  const l = p.leitura
  const trechosJev = p.classificacao?.trechos?.filter((t) => t.papel)
  const anatomia: TrechoAnatomia[] = trechosJev?.length
    ? trechosJev.map((t) => ({
        t: mmss(t.inicio),
        tipo: comoTipo(t.papel!),
        texto: t.texto,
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
  perfis: PerfilResumo[]
  /** Mostrando perfis fictícios porque ainda não há perfil de verdade. */
  modoDemo: boolean
  servidorFora: boolean
}

export const api = {
  async listarPerfis(): Promise<ListaDePerfis> {
    try {
      const reais = (await servidor<PerfilLista[]>("/perfis")).map(
        resumoDoServidor
      )
      if (reais.length > 0)
        return { perfis: reais, modoDemo: false, servidorFora: false }
      return {
        perfis: perfisDemo.map(resumoDe),
        modoDemo: true,
        servidorFora: false,
      }
    } catch (e) {
      if (e instanceof ServidorFora)
        return {
          perfis: perfisDemo.map(resumoDe),
          modoDemo: true,
          servidorFora: true,
        }
      throw e
    }
  },

  async obterPerfil(id: string): Promise<Perfil> {
    if (id.startsWith("demo-")) {
      const perfil = perfisDemo.find((p) => p.id === id)
      if (!perfil) throw new ErroApi("Perfil não encontrado", 404)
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
      exemplo: false,
      publicacoes: p.publicacoes.map(dePublicacao),
      progresso: p.progresso,
    }
  },

  estimarAnalise: (limite: number) =>
    servidor<Estimativa>(`/analises/estimativa?limite=${limite}`),

  /** Pedir a análise é o que autoriza o gasto: a tela mostra a estimativa antes. */
  iniciarAnalise: (usuario: string, limite: number) =>
    servidor<{
      perfilId: string
      estimativa: { totalUsd: number }
      avisos: string[]
    }>("/analises", {
      method: "POST",
      body: JSON.stringify({ usuario, limite }),
    }),

  listarChaves: () => servidor<StatusChave[]>("/config"),

  /** O valor viaja só até o servidor, que o valida, cifra e guarda. Nunca volta. */
  salvarChave: (provedor: Provedor, valor: string) =>
    servidor<{ ok: true; classificacoesNaFila: number }>(
      `/config/${provedor}`,
      {
        method: "PUT",
        body: JSON.stringify({ valor }),
      }
    ),

  /** Saldo e limites da chave do izi. */
  saldoIzi: () =>
    servidor<{
      disponivel: number | null
      limiteDia: number | null
      limitePorExecucao: number | null
    }>("/config/izi/saldo"),

  removerChave: (provedor: Provedor) =>
    servidor<{ ok: true }>(`/config/${provedor}`, { method: "DELETE" }),

  // ---- Marcas ----
  listarMarcas: () => servidor<MarcaResumo[]>("/marcas"),
  obterMarca: (id: string) => servidor<Marca>(`/marcas/${id}`),
  criarMarca: (m: Omit<Marca, "id" | "materiais">) =>
    servidor<Marca>("/marcas", { method: "POST", body: JSON.stringify(m) }),
  atualizarMarca: (id: string, m: Omit<Marca, "id" | "materiais">) =>
    servidor<Marca>(`/marcas/${id}`, {
      method: "PUT",
      body: JSON.stringify(m),
    }),
  apagarMarca: (id: string) =>
    servidor<{ ok: true }>(`/marcas/${id}`, { method: "DELETE" }),
  enviarMaterial: (marcaId: string, arquivo: File, tipo: string) => {
    const f = new FormData()
    f.append("arquivo", arquivo)
    f.append("tipo", tipo)
    return servidor<{ id: string }>(`/marcas/${marcaId}/materiais`, {
      method: "POST",
      body: f,
    })
  },
  apagarMaterial: (id: string) =>
    servidor<{ ok: true }>(`/materiais/${id}`, { method: "DELETE" }),

  // ---- Clones ----
  geradores: () =>
    servidor<{ geradores: InfoGerador[]; proporcoes: string[] }>("/geradores"),
  clonesDaPublicacao: (publicacaoId: string) =>
    servidor<
      {
        id: string
        status: string
        qualidade: string
        criadoEm: string
        marca: string
      }[]
    >(`/clones?publicacaoId=${publicacaoId}`),
  criarClone: (publicacaoId: string, marcaId: string) =>
    servidor<Clone>("/clones", {
      method: "POST",
      body: JSON.stringify({ publicacaoId, marcaId }),
    }),
  obterClone: (id: string) => servidor<Clone>(`/clones/${id}`),
  editarClone: (
    id: string,
    dados: {
      plano?: { n: number; texto: string; incluir: boolean }[]
      gerador?: string
      qualidade?: string
      proporcao?: string
    }
  ) =>
    servidor<Clone>(`/clones/${id}`, {
      method: "PUT",
      body: JSON.stringify(dados),
    }),
  sugerirClone: (id: string) =>
    servidor<Clone>(`/clones/${id}/sugerir`, { method: "POST" }),
  estimativaClone: (id: string) =>
    servidor<EstimativaClone>(`/clones/${id}/estimativa`),
  /** Autorizar é o que gasta: o servidor confere se o valor mostrado ainda é o real. */
  gerarClone: (id: string, autorizoAte: number) =>
    servidor<{ ok: true }>(`/clones/${id}/gerar`, {
      method: "POST",
      body: JSON.stringify({ autorizoAte }),
    }),
  aprovarImagem: (id: string, lamina: number) =>
    servidor<{ aprovada: boolean }>(`/clones/${id}/imagens/${lamina}/aprovar`, {
      method: "POST",
    }),
  regerarImagem: (id: string, lamina: number) =>
    servidor<{ ok: true }>(`/clones/${id}/imagens/${lamina}/regerar`, {
      method: "POST",
    }),

  // ---- Criativos (todos os clones) e custos ----
  listarCriativos: () => servidor<CriativoResumo[]>("/clones"),
  /** Apaga o criativo e as imagens dele. O que já foi gasto continua em Custos. */
  apagarClone: (id: string) => servidor<{ ok: true }>(`/clones/${id}`, { method: "DELETE" }),
  custos: () => servidor<CustosResposta>("/custos"),
  ajustes: () => servidor<Ajustes>("/ajustes"),
  /** Muda o limite de gasto por dia. Vale na hora para tudo que o app faz. */
  salvarOrcamento: (orcamentoUsdDia: number) =>
    servidor<{ orcamentoUsdDia: number; origem: "app" }>("/ajustes", {
      method: "PUT",
      body: JSON.stringify({ orcamentoUsdDia }),
    }),

  // ---- Pedidos de anúncios e concorrentes ----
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
  listarPedidos: (tipo?: TipoPedido) =>
    servidor<PedidoResumo[]>(`/pedidos${tipo ? `?tipo=${tipo}` : ""}`),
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
}
