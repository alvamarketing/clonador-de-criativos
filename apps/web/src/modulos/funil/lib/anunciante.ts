import { localeAtual, t } from "@/lib/i18n"
import { urlSegura } from "@/modulos/pesquisa/lib/google"
import type {
  DistribuicaoDeIdade,
  EntradaDoFunil,
  MetricasDoAnunciante,
} from "./types"

/**
 * O que a tela diz de um anunciante do modo Anúncios: a barra de idade dos criativos, a entrada do funil e o resumo das métricas.
 * Lógica pura, sem React. O servidor calcula as métricas; aqui só se mostram.
 */

/** Um criativo ativo há tantos dias ou mais conta como "sustentado". A mesma regra do servidor. */
export const DIAS_DO_SUSTENTADO = 90

export type FaixaDeIdade = keyof DistribuicaoDeIdade

/**
 * As cinco faixas, da mais nova à mais velha. `intensidade` é quanto da cor de destaque a fatia leva (de 0 a 100): a escala vai do tom
 * claro ao cheio, então criativo mais velho pesa mais no olho. A cor nunca é a única pista: cada faixa tem nome e número escritos.
 */
export const FAIXAS_DE_IDADE: readonly {
  id: FaixaDeIdade
  intensidade: number
}[] = [
  { id: "ate30", intensidade: 28 },
  { id: "de31a90", intensidade: 46 },
  { id: "de91a180", intensidade: 64 },
  { id: "de181a365", intensidade: 82 },
  { id: "acima365", intensidade: 100 },
]

/** O nome da faixa no idioma da tela: "Até 30 dias", "31 a 90 dias", "91 a 180 dias", "181 a 365 dias", "Mais de 1 ano". */
export const rotuloDaFaixa = (id: FaixaDeIdade): string =>
  t(`funil.idade.${id}`)

export interface FatiaDaBarra {
  id: FaixaDeIdade
  /** Quantos criativos caem na faixa. */
  n: number
  /** Quanto da barra a faixa ocupa, de 0 a 100. Faixa sem criativo ocupa zero. */
  pct: number
  intensidade: number
}

export interface BarraDeIdade {
  /** Todos os criativos ativos contados nas cinco faixas. */
  total: number
  /** Nenhum criativo para distribuir: a tela mostra a trilha vazia, sem fatia. */
  vazia: boolean
  /** Sempre as cinco faixas, na ordem da mais nova à mais velha. */
  fatias: FatiaDaBarra[]
}

const contagem = (n: number): number =>
  Number.isFinite(n) && n > 0 ? Math.floor(n) : 0

/** A distribuição de idade em proporções da barra. As cinco fatias somam 100, ou zero quando não há criativo. */
export function barraDeIdade(distribuicao: DistribuicaoDeIdade): BarraDeIdade {
  const ns = FAIXAS_DE_IDADE.map((f) => contagem(distribuicao[f.id]))
  const total = ns.reduce((soma, n) => soma + n, 0)
  return {
    total,
    vazia: total === 0,
    fatias: FAIXAS_DE_IDADE.map((f, i) => ({
      id: f.id,
      n: ns[i]!,
      pct: total === 0 ? 0 : (ns[i]! / total) * 100,
      intensidade: f.intensidade,
    })),
  }
}

/** A cor de uma fatia: a de destaque do app, misturada ao fundo do cartão. Segue o tema claro e o escuro, e a cor que a pessoa escolheu. */
export const corDaFatia = (intensidade: number): string =>
  `color-mix(in oklab, var(--brand) ${intensidade}%, var(--card))`

/** A barra lida em voz alta: "Idade dos criativos: Até 30 dias: 2, 31 a 90 dias: 3". Faixa vazia não entra. */
export function descricaoDaBarra(b: BarraDeIdade): string {
  if (b.vazia) return t("funil.idade.semCriativos")
  const partes = b.fatias
    .filter((f) => f.n > 0)
    .map((f) => `${rotuloDaFaixa(f.id)}: ${f.n}`)
  return `${t("funil.idade.titulo")}. ${partes.join(", ")}`
}

/** Número inteiro com o separador do idioma: 2.160 em português, 2,160 em inglês. */
export const fmtInteiro = (n: number): string =>
  new Intl.NumberFormat(localeAtual(), { maximumFractionDigits: 0 }).format(n)

/** "210 dias" ou "1 dia". Sem data, o traço de "não sei". */
export const diasEscritos = (dias: number | null): string =>
  dias === null ? "-" : t("funil.metricas.dias", { count: dias })

export interface EntradaParaMostrar {
  tipo: EntradaDoFunil["tipo"]
  /** O que a pessoa lê: o domínio da página, "WhatsApp direto" ou "Checkout direto (Hotmart)". */
  rotulo: string
  /** Só a página tem endereço para abrir, e só se for http ou https. WhatsApp e checkout nunca viram link. */
  url: string | null
  /** Entrada sem página: o funil não a abre, só a registra. */
  semPagina: boolean
  /** A nota que acompanha a entrada, ou nulo. */
  nota: string | null
}

/** A entrada do funil do anunciante, pronta para escrever. Checkout só é registrado: nunca vira link nem é aberto. */
export function entradaParaMostrar(e: EntradaDoFunil): EntradaParaMostrar {
  if (e.tipo === "pagina")
    return {
      tipo: e.tipo,
      rotulo: e.dominio,
      url: urlSegura(e.url),
      semPagina: false,
      nota: null,
    }
  if (e.tipo === "whatsapp")
    return {
      tipo: e.tipo,
      rotulo: t("funil.entrada.whatsapp"),
      url: null,
      semPagina: true,
      nota: t("funil.entrada.semPagina"),
    }
  const plataforma = e.plataforma?.trim()
  return {
    tipo: e.tipo,
    rotulo: plataforma
      ? t("funil.entrada.checkoutDe", { plataforma })
      : t("funil.entrada.checkout"),
    url: null,
    semPagina: true,
    nota: t("funil.entrada.checkoutNota"),
  }
}

/** Entrada que não é página: não há o que abrir nem ler. */
export const entradaSemPagina = (e: EntradaDoFunil): boolean =>
  e.tipo !== "pagina"

/** Os formatos que o anunciante usa, na ordem vídeo, imagem e carrossel, sem os que têm zero. */
export function formatosDoAnunciante(
  f: MetricasDoAnunciante["formatos"]
): { formato: "video" | "imagem" | "carrossel"; n: number }[] {
  const todos = ["video", "imagem", "carrossel"] as const
  return todos.flatMap((formato) =>
    f[formato] > 0 ? [{ formato, n: f[formato] }] : []
  )
}

/** A distribuição de idade escrita: "Até 30 dias: 2, 31 a 90 dias: 3, ...". As cinco faixas, na ordem. */
export const textoDaDistribuicao = (d: DistribuicaoDeIdade): string =>
  barraDeIdade(d)
    .fatias.map((f) => `${rotuloDaFaixa(f.id)}: ${f.n}`)
    .join(", ")

/**
 * O resumo das métricas em frases curtas, na ordem em que o texto copiado as escreve. "Mais antigo" só entra quando se sabe a data:
 * sem ela não há o que dizer.
 */
export function resumoDasMetricas(m: MetricasDoAnunciante): string[] {
  return [
    t("funil.metricas.criativosAtivos", { count: m.criativosAtivos }),
    t("funil.metricas.criativoDias", { dias: fmtInteiro(m.criativoDias) }),
    ...(m.maisAntigoDias === null
      ? []
      : [
          t("funil.metricas.maisAntigo", {
            dias: diasEscritos(m.maisAntigoDias),
          }),
        ]),
    t("funil.metricas.sustentados", {
      count: m.sustentados90,
      dias: DIAS_DO_SUSTENTADO,
    }),
    t("funil.metricas.copias", { count: m.copias }),
  ]
}

/**
 * Os anúncios de um anunciante na Biblioteca de Anúncios da Meta (todos os países, só os ativos). Só aceita o identificador numérico da
 * página; qualquer outra coisa dá nulo, e a tela cai no endereço da página do Facebook.
 */
export function urlDaBibliotecaDoAnunciante(anuncianteId: string): string | null {
  if (!/^\d{5,25}$/.test(anuncianteId)) return null
  return `https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=ALL&view_all_page_id=${anuncianteId}&search_type=page&media_type=all`
}
