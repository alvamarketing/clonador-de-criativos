import { idiomaAtual, t, temChave } from "@/lib/i18n"
import { legivel, urlSegura } from "@/modulos/pesquisa/lib/google"
import { menorPreco } from "@/modulos/pesquisa/lib/google-varredura"
import { ehRede, redeDe } from "@/modulos/pesquisa/lib/redes"
import { entradaSemPagina } from "./anunciante"
import { passosDoCaminho } from "./caminho"
import type {
  ConcorrenteDoFunil,
  EstadoDoFunil,
  FormularioDaPagina,
  LeituraDaPaginaDoFunil,
  MetricasDoAnunciante,
  OpcoesDoFunil,
  PaginaDoConcorrente,
} from "./types"

/**
 * O que cada degrau (Anúncios, Página, Chamada, Redes) de um concorrente mostra. A tela e o texto copiado leem daqui, então os dois
 * dizem sempre a mesma coisa. Degrau sem dado nunca some: volta com o motivo, e a tela escreve "não encontrado" ou o que aconteceu.
 */

export type MotivoDaFalta =
  /** O funil terminou e a página (ou o pedido) não trouxe nada deste degrau. */
  | "nao_encontrado"
  /** A pessoa desligou esta etapa ao pedir o funil. */
  | "nao_pedido"
  /** O funil ainda não chegou aqui. */
  | "andando"
  /** O funil falhou ou foi cancelado antes desta etapa. */
  | "interrompido"
  /** A etapa tentou e falhou. */
  | "falhou"
  /** Modo Anúncios: a entrada do anunciante é WhatsApp ou checkout, e o funil não abre nenhum dos dois. */
  | "sem_pagina"

export type Degrau<D> =
  { achado: true; dados: D } | { achado: false; motivo: MotivoDaFalta }

/** Um endereço de terceiros pronto para mostrar: `url` só existe quando é http ou https, e só então vira link. */
export interface Endereco {
  texto: string
  url: string | null
}

export interface DadosDeAnuncios {
  /** O pedido de anúncios na Pesquisa. Nulo no modo Anúncios: os anúncios são do pedido do funil, não de um pedido por concorrente. */
  pedidoId: string | null
  total: number
  ativos: number
  diasDoMaisAntigo: number | null
  formatos: { video: number; imagem: number; carrossel: number }
  destino: Endereco | null
  /** Modo Anúncios: o que se sabe do anunciante (criativos distintos, criativo-dias, idade). Nulo no modo Google. */
  metricas: MetricasDoAnunciante | null
}

/** Os formatos de anúncio que o funil conta. */
export type FormatoDeAnuncio = keyof DadosDeAnuncios["formatos"]

/** Os formatos que aparecem nos anúncios do concorrente, na ordem vídeo, imagem e carrossel. Formato com zero não entra. */
export function formatosPresentes(
  formatos: DadosDeAnuncios["formatos"]
): { formato: FormatoDeAnuncio; n: number }[] {
  const todos: FormatoDeAnuncio[] = ["video", "imagem", "carrossel"]
  return todos.flatMap((formato) =>
    formatos[formato] > 0 ? [{ formato, n: formatos[formato] }] : []
  )
}

export interface DadosDaPagina {
  titulo: string
  endereco: Endereco
  /** O tipo que o app deu à página ("venda_direta"), ou nulo quando ainda não foi classificada. */
  tipo: string | null
  promessa: string | null
  oferta: string | null
  preco: string | null
  /** O print da página, ou nulo. Só caminho do próprio servidor vira imagem. */
  capturaUrl: string | null
  /** O formulário que a página mostra (campos e botão, só texto), ou nulo quando a leitura não viu nenhum. */
  formulario: FormularioDaPagina | null
}

export interface DadosDaChamada {
  checkout: (Endereco & { plataforma: string })[]
  whatsapp: Endereco[]
  formulario: boolean
  /**
   * Os endereços são só registro: a entrada do anunciante é WhatsApp ou checkout direto (ou não há página), e o funil nunca abre nenhum
   * dos dois. A tela os mostra como texto para copiar, sem link. Os endereços lidos de uma página continuam sendo link.
   */
  soRegistrado: boolean
}

export interface DadosDeRedes {
  redes: (Endereco & { rede: string })[]
}

export interface DegrausDoConcorrente {
  anuncios: Degrau<DadosDeAnuncios>
  pagina: Degrau<DadosDaPagina>
  chamada: Degrau<DadosDaChamada>
  redes: Degrau<DadosDeRedes>
}

/** O que os degraus precisam saber do funil: o que a pessoa pediu e em que pé ele está. */
export interface ContextoDosDegraus {
  opcoes: Partial<OpcoesDoFunil>
  estado: EstadoDoFunil
}

/** O que a coluna escreve no degrau sem dado: "Não encontrado", "Não pedido neste funil" e as outras razões. */
export const textoDaFalta = (motivo: MotivoDaFalta): string =>
  t(`funil.falta.${motivo}`)

/** O tipo que o app deu à página, no idioma da tela. Sem tipo, "tipo incerto"; tipo que a tela não conhece aparece como o servidor o escreveu. */
export function rotuloDoTipo(tipo: string | null): string {
  if (tipo === null) return t("pesquisa.google.tipo.incerto")
  const chave = `pesquisa.google.tipo.${tipo}`
  return temChave(idiomaAtual(), chave) ? t(chave) : legivel(tipo)
}

/** O nome da rede. As que o app acompanha têm o nome da marca; outra aparece com a primeira letra maiúscula. */
export const nomeDaRede = (rede: string): string =>
  ehRede(rede)
    ? redeDe(rede).nome
    : rede.charAt(0).toUpperCase() + rede.slice(1)

const falta = (
  motivo: MotivoDaFalta
): { achado: false; motivo: MotivoDaFalta } => ({ achado: false, motivo })

/** Por que o dado ainda não está aqui: o funil anda, parou antes, ou terminou sem achar. */
function motivoDeNaoTerChegado(estado: EstadoDoFunil): MotivoDaFalta {
  if (estado === "falhou" || estado === "cancelado") return "interrompido"
  return estado === "pronto" ? "nao_encontrado" : "andando"
}

/** "pay.hotmart.com/abc" em vez de "https://pay.hotmart.com/abc?utm=1": curto para caber na coluna, sem perder o domínio. */
export function enderecoCurto(endereco: string): string {
  const limpo = endereco.trim()
  try {
    const u = new URL(limpo)
    if (u.protocol !== "http:" && u.protocol !== "https:") return limpo
    const caminho = u.pathname === "/" ? "" : u.pathname.replace(/\/+$/, "")
    return `${u.host.replace(/^www\./, "")}${caminho}`
  } catch {
    return limpo
  }
}

/** O endereço só como texto, inteiro (para a pessoa selecionar e copiar), nunca como link. Vazio não é endereço. */
export function enderecoSoTexto(
  bruto: string | null | undefined
): Endereco | null {
  const texto = (bruto ?? "").trim()
  return texto ? { texto, url: null } : null
}

/** O endereço como a pessoa lê, com o link só se for seguro. Vazio não é endereço. */
export function enderecoDe(bruto: string | null | undefined): Endereco | null {
  const texto = (bruto ?? "").trim()
  if (!texto) return null
  const url = urlSegura(texto)
  return { texto: url ? enderecoCurto(url) : texto, url }
}

/** Só caminho do próprio servidor vira imagem do print: o endereço vem de fora e nunca pode apontar para outro lugar. */
export function enderecoDoPrint(
  capturaUrl: string | null | undefined
): string | null {
  if (
    !capturaUrl ||
    !capturaUrl.startsWith("/api/") ||
    capturaUrl.startsWith("//")
  )
    return null
  return capturaUrl
}

/** Modo Anúncios: o degrau vem das métricas do anunciante, que o ranking já calculou. Sem anúncio ativo, não há o que mostrar. */
function degrauDoAnunciante(m: MetricasDoAnunciante): Degrau<DadosDeAnuncios> {
  if (m.criativosAtivos === 0) return falta("nao_encontrado")
  return {
    achado: true,
    dados: {
      pedidoId: null,
      total: m.criativosAtivos,
      ativos: m.criativosAtivos,
      diasDoMaisAntigo: m.maisAntigoDias,
      formatos: m.formatos,
      // A entrada do anunciante aparece à parte, na coluna: aqui não se repete.
      destino: null,
      metricas: m,
    },
  }
}

function degrauDeAnuncios(
  c: ConcorrenteDoFunil,
  ctx: ContextoDosDegraus
): Degrau<DadosDeAnuncios> {
  const a = c.anuncios
  if (a === null) {
    if (c.anunciante) return degrauDoAnunciante(c.anunciante.metricas)
    return falta(
      ctx.opcoes.anuncios === false
        ? "nao_pedido"
        : motivoDeNaoTerChegado(ctx.estado)
    )
  }
  if (a.status === "coletando") return falta("andando")
  if (a.status === "falhou") return falta("falhou")
  if (a.total === 0) return falta("nao_encontrado")
  return {
    achado: true,
    dados: {
      pedidoId: a.pedidoId,
      total: a.total,
      ativos: a.ativos,
      diasDoMaisAntigo: a.diasDoMaisAntigo,
      formatos: a.formatos,
      destino: enderecoDe(a.destinoMaisComum),
      metricas: c.anunciante?.metricas ?? null,
    },
  }
}

/** O anunciante entra no funil por WhatsApp ou checkout: não há página para abrir nem ler. */
const entradaDireta = (c: ConcorrenteDoFunil): boolean =>
  c.pagina === null && !!c.anunciante && entradaSemPagina(c.anunciante.entrada)

/** Por que o dado não veio da página, quando ela nem existe: o funil ainda não chegou, parou antes, ou a entrada é direta. */
const motivoSemPagina = (
  c: ConcorrenteDoFunil,
  ctx: ContextoDosDegraus
): MotivoDaFalta =>
  entradaDireta(c) ? "sem_pagina" : motivoDeNaoTerChegado(ctx.estado)

/** O formatador de reais usa espaço duro ("R$ 497"): vira espaço comum, para o texto copiado não levar um caractere invisível. */
const semEspacoDuro = (texto: string | null | undefined): string | null =>
  texto?.replaceAll("\u00a0", " ").trim() || null

/** A promessa, a oferta e o preço que a leitura resumiu. Aceita a forma do servidor (texto solto) e a da Pesquisa (oferta com descrição e preço). */
export function resumoDaLeitura(
  leitura: LeituraDaPaginaDoFunil | null | undefined
): { promessa: string | null; oferta: string | null; preco: string | null } {
  const oferta = leitura?.oferta
  const dentroDaOferta =
    typeof oferta === "object" && oferta !== null ? oferta : null
  return {
    promessa:
      semEspacoDuro(leitura?.promessa) ??
      semEspacoDuro(leitura?.promessaPrincipal),
    oferta: semEspacoDuro(
      typeof oferta === "string" ? oferta : dentroDaOferta?.descricao
    ),
    preco:
      semEspacoDuro(leitura?.preco) ?? semEspacoDuro(dentroDaOferta?.preco),
  }
}

/** No máximo tantos campos de formulário por página: o suficiente para dizer o que ela pede, sem despejar uma lista sem fim. */
export const MAX_CAMPOS_DO_FORMULARIO = 20

const textoLimpo = (v: unknown): string =>
  typeof v === "string" ? v.replace(/\s+/g, " ").trim() : ""

/**
 * O formulário que a leitura da página viu: os rótulos dos campos e o texto do botão, só texto (o app nunca preenche nada). Leitura sem
 * formulário, ou com um formulário vazio, não tem nada a mostrar: nulo. Dado torto (campo que não é texto, lista que não é lista) é
 * ignorado em vez de quebrar a coluna.
 */
export function formularioDaLeitura(
  leitura: LeituraDaPaginaDoFunil | null | undefined
): FormularioDaPagina | null {
  const f = leitura?.formulario
  if (!f || typeof f !== "object") return null
  const campos = (Array.isArray(f.campos) ? f.campos : [])
    .map(textoLimpo)
    .filter((x) => x !== "")
    .slice(0, MAX_CAMPOS_DO_FORMULARIO)
  const botao = textoLimpo(f.botao)
  return campos.length === 0 && botao === "" ? null : { campos, botao }
}

function degrauDaPagina(
  c: ConcorrenteDoFunil,
  ctx: ContextoDosDegraus
): Degrau<DadosDaPagina> {
  const p = c.pagina
  if (p === null) return falta(motivoSemPagina(c, ctx))
  const leitura = resumoDaLeitura(p.leitura)
  const endereco = enderecoDe(p.url)
  return {
    achado: true,
    dados: {
      titulo: p.titulo.trim() || c.dominio,
      // Endereço que não é http nem https não aparece nem como texto: a página se identifica pelo domínio.
      endereco: endereco?.url ? endereco : { texto: c.dominio, url: null },
      tipo: p.tipo,
      promessa: leitura.promessa,
      oferta: leitura.oferta,
      // O preço que a leitura entendeu vale mais; sem leitura, o menor preço que a varredura achou no texto.
      preco: leitura.preco ?? semEspacoDuro(menorPreco(p.precos)),
      capturaUrl: p.temCaptura ? enderecoDoPrint(p.capturaUrl) : null,
      formulario: formularioDaLeitura(p.leitura),
    },
  }
}

/** O texto da página foi aberto? O servidor diz; sem a informação, deduz pelo estado da leitura (ainda não varrida, varrendo ou que falhou: não). */
const abriu = (p: PaginaDoConcorrente): boolean =>
  p.aberta ??
  !(
    p.statusLeitura === "nao_lida" ||
    p.statusLeitura === "varrendo" ||
    p.statusLeitura === "falhou"
  )

/** Quando a página não trouxe nada: ela ainda nem foi aberta, não abriu, ou abriu e não tem mesmo. */
function motivoDeNadaNaPagina(
  c: ConcorrenteDoFunil,
  ctx: ContextoDosDegraus
): MotivoDaFalta {
  const p = c.pagina
  if (p === null) return motivoSemPagina(c, ctx)
  if (abriu(p)) return "nao_encontrado"
  return p.statusLeitura === "falhou"
    ? "falhou"
    : motivoDeNaoTerChegado(ctx.estado)
}

/**
 * A chamada só é registro quando o funil não leu página nenhuma: a entrada do anunciante é WhatsApp ou checkout direto, ou ele não tem
 * página. Aí nenhum endereço da coluna vira link: o app nunca abre WhatsApp nem checkout, e a tela não os oferece como se pudesse.
 */
const chamadaSoRegistrada = (c: ConcorrenteDoFunil): boolean =>
  c.pagina === null ||
  (!!c.anunciante && entradaSemPagina(c.anunciante.entrada))

function degrauDaChamada(
  c: ConcorrenteDoFunil,
  ctx: ContextoDosDegraus
): Degrau<DadosDaChamada> {
  const soRegistrado = chamadaSoRegistrada(c)
  const endereco = soRegistrado ? enderecoSoTexto : enderecoDe
  const checkout = (c.destinos?.checkout ?? []).flatMap((x) => {
    const e = endereco(x.url)
    return e ? [{ ...e, plataforma: x.plataforma.trim() }] : []
  })
  const whatsapp = (c.destinos?.whatsapp ?? []).flatMap((x) => {
    const e = endereco(x)
    return e ? [e] : []
  })
  // A entrada direta do anunciante também é a chamada dele: entra como texto, sem repetir o que os destinos já trouxeram.
  const entrada = c.anunciante?.entrada
  if (soRegistrado && entrada?.tipo === "whatsapp") {
    const e = enderecoSoTexto(entrada.url)
    if (e && !whatsapp.some((w) => w.texto === e.texto)) whatsapp.push(e)
  }
  if (soRegistrado && entrada?.tipo === "checkout") {
    const e = enderecoSoTexto(entrada.url)
    if (e && !checkout.some((x) => x.texto === e.texto))
      checkout.push({ ...e, plataforma: entrada.plataforma?.trim() ?? "" })
  }
  // A página que mostra um formulário também leva a ele, mesmo quando o caminho não o marcou.
  const formulario =
    passosDoCaminho(c.caminho).includes("formulario") ||
    formularioDaLeitura(c.pagina?.leitura) !== null
  if (checkout.length === 0 && whatsapp.length === 0 && !formulario)
    return falta(motivoDeNadaNaPagina(c, ctx))
  return {
    achado: true,
    dados: { checkout, whatsapp, formulario, soRegistrado },
  }
}

function degrauDeRedes(
  c: ConcorrenteDoFunil,
  ctx: ContextoDosDegraus
): Degrau<DadosDeRedes> {
  const redes = (c.destinos?.redes ?? []).flatMap((x) => {
    const e = enderecoDe(x.url)
    return e ? [{ ...e, rede: x.rede }] : []
  })
  return redes.length === 0
    ? falta(motivoDeNadaNaPagina(c, ctx))
    : { achado: true, dados: { redes } }
}

export function degrausDoConcorrente(
  c: ConcorrenteDoFunil,
  ctx: ContextoDosDegraus
): DegrausDoConcorrente {
  return {
    anuncios: degrauDeAnuncios(c, ctx),
    pagina: degrauDaPagina(c, ctx),
    chamada: degrauDaChamada(c, ctx),
    redes: degrauDeRedes(c, ctx),
  }
}
