import { and, gte, lte, sql } from "drizzle-orm"
import { db } from "../../db"
import { custos } from "../../db/schema"
import { t } from "../../i18n"
import { doProjeto } from "../../projeto-atual"
import { estimarPedidoUsd, USD_LEITURA_POR_VIDEO } from "../pesquisa/anuncios"
import { estimarBuscaGoogle, estimarLeituraDePaginas, estimarVarredura, RESULTADOS_MAX, USD } from "../pesquisa/google"
import { anunciosPorOferta } from "./estudo"
import { cruzaComGoogle, modoDoFunil, type EtapaDoFunil, type ModoDoFunil, type OpcoesDoFunil } from "./schema"
import { custoDaTransparencia } from "./transparencia"

/** Até este número de concorrentes, a busca pede 30 resultados (3 páginas de 10), o mesmo padrão da Pesquisa, e dá domínios de sobra. */
export const CONCORRENTES_COM_BUSCA_PADRAO = 8
export const RESULTADOS_DA_BUSCA_PADRAO = 30
export const CONCORRENTES_MIN = 1
export const CONCORRENTES_MAX = 20

/**
 * Quantos resultados a busca no Google pede para mapear até `concorrentes`: 30 até 8 concorrentes e 50 (o máximo da Pesquisa) acima disso.
 * A escolha é "até N": a busca traz vários resultados por negócio (e redes sociais, marketplaces e checkouts, que não entram), então
 * pode haver menos de N negócios distintos, e o funil segue com os que existirem.
 */
export const resultadosDaBusca = (concorrentes: number) => (concorrentes <= CONCORRENTES_COM_BUSCA_PADRAO ? RESULTADOS_DA_BUSCA_PADRAO : RESULTADOS_MAX)
export const CONCORRENTES_PADRAO = 5
export const ANUNCIOS_POR_CONCORRENTE_MIN = 5
export const ANUNCIOS_POR_CONCORRENTE_MAX = 30
/** Modo `anuncios`: quantos anúncios pedir à Meta pela palavra. A pessoa escolhe entre estes; cada um custa o preço publicado do Apify. */
export const ANUNCIOS_NA_BUSCA_OPCOES = [50, 100, 200] as const
export const ANUNCIOS_NA_BUSCA_PADRAO = 100
/** Modo `pessoa`: quantos anúncios puxar da página. A pessoa escolhe entre estes; cada um custa o mesmo preço publicado do Apify. */
export const ANUNCIOS_NA_PAGINA_OPCOES = [30, 50, 100] as const
export const ANUNCIOS_NA_PAGINA_PADRAO = 50
/** Dez anúncios por concorrente: com cinco concorrentes e tudo ligado o funil custa cerca de US$ 0,75, abaixo do limite diário padrão (US$ 1). */
export const ANUNCIOS_POR_CONCORRENTE_PADRAO = 10

/** O funil não começa um passo pago quando o gasto desde que ele começou já passou de tantas vezes a estimativa... */
export const TETO_DO_FUNIL = 1.5
/** ...ou da estimativa mais esta folga, o que for maior: um funil pequeno também precisa de margem (o Apify fecha a conta do navegador por execução, quase sem depender do número de páginas). */
export const FOLGA_DO_TETO_USD = 0.3

/** O gasto acima do qual o funil não começa um passo pago novo: o maior entre 1,5 vez a estimativa e a estimativa mais US$ 0,30. */
export const tetoDoFunil = (estimativaUsd: number) => Math.max(estimativaUsd * TETO_DO_FUNIL, estimativaUsd + FOLGA_DO_TETO_USD)

/**
 * Piso do custo do navegador do Apify numa varredura. A conta fecha por uso do navegador, não por página: 2 páginas custaram US$ 0,0133,
 * mas 5 páginas (uma pesada e uma que não abriu) custaram US$ 0,0485 e 12 páginas US$ 0,0400 (5 de outubro de 2026, docs/DECISOES.md).
 * US$ 0,008 por página subestimava a varredura pequena; com este piso, de 1 a 6 páginas a estimativa cobre o maior valor medido.
 */
export const PISO_DA_VARREDURA_USD = 0.05

const arredonda = (n: number) => Math.round(n * 10_000) / 10_000

// O que cada etapa custa. É a mesma conta que a Pesquisa faz nas rotas dela, com as quantidades do funil.

/**
 * A busca no Google, com os anúncios pagos que o Google mostra (a mesma busca da Pesquisa), mais a classificação do tipo de cada
 * resultado pelo Jev (30 resultados dão cerca de US$ 0,0045), que a rota da Pesquisa não soma mas o funil paga junto.
 */
export const custoDaBusca = (resultados: number = RESULTADOS_DA_BUSCA_PADRAO) => arredonda(estimarBuscaGoogle(resultados, true).totalUsd + resultados * USD.classificacaoDePagina)
/** Abrir as páginas só pelo Apify: texto, links e print. Nunca menos que o piso da execução. */
export const custoDaVarredura = (paginas: number) => Math.max(PISO_DA_VARREDURA_USD, estimarVarredura(paginas).totalUsd)
/** A leitura funda de páginas que a varredura já abriu: só o modelo, sem coleta e sem a síntese da Pesquisa. */
export const custoDaLeitura = (paginas: number) => estimarLeituraDePaginas(paginas, false, paginas).totalUsd
/** Um pedido de anúncios por site, sem a leitura por IA de cada anúncio. */
export const custoDosAnuncios = (concorrentes: number, anunciosPorConcorrente: number) =>
  arredonda(concorrentes * estimarPedidoUsd("site", anunciosPorConcorrente, true, true).totalUsd)
/** Modo `anuncios`, Fase 1: um pedido de anúncios da Meta por palavra (US$ 0,0058 por anúncio), sem a leitura por IA de cada anúncio. */
export const custoDosAnunciosPorPalavra = (anuncios: number) => arredonda(estimarPedidoUsd("palavra", anuncios, true, true).totalUsd)
/** Modo `pessoa`, Fase 1: todos os anúncios ativos da página (até `anuncios`), a US$ 0,0058 cada, sem a leitura de cada anúncio. */
export const custoDosAnunciosDaPagina = (anuncios: number) => arredonda(estimarPedidoUsd("pagina", anuncios, true, true).totalUsd)
/** A síntese do modo `pessoa` escreve também o resumo executivo: uma chamada um pouco maior que a da comparação. */
export const USD_DA_SINTESE_DA_PESSOA = 0.08

/** Acima de tantos concorrentes, a comparação lê mais texto e escreve um pouco mais: o custo cresce por concorrente a mais. */
export const CONCORRENTES_DA_SINTESE_COM_PRECO_FIXO = 8
export const USD_POR_CONCORRENTE_A_MAIS_NA_SINTESE = 0.003

/**
 * Uma chamada ao modelo forte. Até 8 concorrentes é o preço fixo da síntese e do Modelo de página da Pesquisa (US$ 0,06). Acima disso o
 * prompt cresce (cada funil é um resumo de 700 a 2.200 caracteres, compactado a partir de 9 funis: 20 funis ficam em cerca de
 * 26 mil caracteres, menos de 8 mil tokens) e a resposta também: cada concorrente a mais soma US$ 0,003, e 20 concorrentes ficam em US$ 0,096.
 */
export const custoDaSintese = (concorrentes = 0, modo?: ModoDoFunil) =>
  arredonda((modo === "pessoa" ? USD_DA_SINTESE_DA_PESSOA : USD.modelo) + Math.max(0, concorrentes - CONCORRENTES_DA_SINTESE_COM_PRECO_FIXO) * USD_POR_CONCORRENTE_A_MAIS_NA_SINTESE)

export interface EtapaEstimada {
  id: EtapaDoFunil
  rotulo: string
  usd: number
  detalhe: string
  /** Só no modo `anuncios`: 1 é o que se paga antes de a pessoa escolher quem entra (a busca de anúncios); 2, o resto. */
  fase?: 1 | 2
}

export interface EstimativaDoFunil {
  etapas: EtapaEstimada[]
  totalUsd: number
  /** Só no modo `anuncios`. Nulos no modo `google`. */
  fase1Usd: number | null
  fase2Usd: number | null
}

/** O custo de cada etapa e o total, com as opções escolhidas. Etapa desligada custa zero e diz que está desligada. */
export function estimarFunil(opcoes: OpcoesDoFunil): EstimativaDoFunil {
  const modo = modoDoFunil(opcoes)
  return modo === "pessoa" ? estimarFunilDaPessoa(opcoes) : modo === "anuncios" ? estimarFunilPorAnuncios(opcoes) : estimarFunilPeloGoogle(opcoes)
}

const somar = (etapas: EtapaEstimada[]) => arredonda(etapas.reduce((soma, e) => soma + e.usd, 0))

function estimarFunilPeloGoogle(opcoes: OpcoesDoFunil): EstimativaDoFunil {
  const n = opcoes.concorrentes
  const resultados = resultadosDaBusca(n)
  const desligada = t("funil.estimativa.desligada")
  const etapas: EtapaEstimada[] = [
    { id: "buscando", rotulo: t("funil.etapa.buscando"), usd: custoDaBusca(resultados), detalhe: t("funil.estimativa.buscando", { resultados, concorrentes: n }) },
    { id: "varrendo", rotulo: t("funil.etapa.varrendo"), usd: custoDaVarredura(n), detalhe: t("funil.estimativa.varrendo", { paginas: n }) },
    {
      id: "lendo",
      rotulo: t("funil.etapa.lendo"),
      usd: opcoes.lerPaginas ? custoDaLeitura(n) : 0,
      detalhe: opcoes.lerPaginas ? t("funil.estimativa.lendo", { paginas: n }) : desligada,
    },
    {
      id: "anuncios",
      rotulo: t("funil.etapa.anuncios"),
      usd: opcoes.anuncios ? custoDosAnuncios(n, opcoes.anunciosPorConcorrente) : 0,
      detalhe: opcoes.anuncios ? t("funil.estimativa.anuncios", { concorrentes: n, anuncios: opcoes.anunciosPorConcorrente }) : desligada,
    },
    {
      id: "sintetizando",
      rotulo: t("funil.etapa.sintetizando"),
      usd: opcoes.sintese ? custoDaSintese(n) : 0,
      detalhe: opcoes.sintese ? t("funil.estimativa.sintese", { concorrentes: n }) : desligada,
    },
  ]
  return { etapas, totalUsd: somar(etapas), fase1Usd: null, fase2Usd: null }
}

/**
 * O modo `anuncios`, em duas fases. A Fase 1 (a busca de anúncios pela palavra) é paga antes de a pessoa escolher quem entra; a Fase 2
 * (varrer e ler as páginas, cruzar com o Google, comparar) só depois de ela confirmar, e vale para os `concorrentes` que ela marcar.
 * A tela mostra os dois valores. A varredura e a leitura contam todos como página: quem entra por WhatsApp ou checkout não tem página e
 * custa menos, então a estimativa é o máximo.
 */
function estimarFunilPorAnuncios(opcoes: OpcoesDoFunil): EstimativaDoFunil {
  const n = opcoes.concorrentes
  const anuncios = opcoes.anunciosNaBusca ?? ANUNCIOS_NA_BUSCA_PADRAO
  const cruzar = cruzaComGoogle(opcoes)
  const desligada = t("funil.estimativa.desligada")
  const etapas: EtapaEstimada[] = [
    { id: "colhendo", rotulo: t("funil.etapa.colhendo"), usd: custoDosAnunciosPorPalavra(anuncios), detalhe: t("funil.estimativa.colhendo", { anuncios }), fase: 1 },
    { id: "varrendo", rotulo: t("funil.etapa.varrendo"), usd: custoDaVarredura(n), detalhe: t("funil.estimativa.varrendo", { paginas: n }), fase: 2 },
    {
      id: "lendo",
      rotulo: t("funil.etapa.lendo"),
      usd: opcoes.lerPaginas ? custoDaLeitura(n) : 0,
      detalhe: opcoes.lerPaginas ? t("funil.estimativa.lendo", { paginas: n }) : desligada,
      fase: 2,
    },
    {
      id: "cruzando",
      rotulo: t("funil.etapa.cruzando"),
      usd: cruzar ? custoDaBusca(RESULTADOS_DA_BUSCA_PADRAO) : 0,
      detalhe: cruzar ? t("funil.estimativa.cruzando", { resultados: RESULTADOS_DA_BUSCA_PADRAO }) : desligada,
      fase: 2,
    },
    {
      id: "sintetizando",
      rotulo: t("funil.etapa.sintetizando"),
      usd: opcoes.sintese ? custoDaSintese(n) : 0,
      detalhe: opcoes.sintese ? t("funil.estimativa.sintese", { concorrentes: n }) : desligada,
      fase: 2,
    },
  ]
  return { etapas, totalUsd: somar(etapas), fase1Usd: somar(etapas.filter((e) => e.fase === 1)), fase2Usd: somar(etapas.filter((e) => e.fase === 2)) }
}

/**
 * O modo `pessoa`, em duas fases como o `anuncios`, mas sem o cruzamento com o Google. A Fase 1 puxa os anúncios ativos da página
 * (`anunciosNaBusca`, padrão 50); a Fase 2, depois que a pessoa escolhe as ofertas, abre e lê as páginas e escreve o resumo. É teto, não
 * medição: conta todas as ofertas como página; a conta de verdade usa as que a pessoa marca.
 */
function estimarFunilDaPessoa(opcoes: OpcoesDoFunil): EstimativaDoFunil {
  const n = opcoes.concorrentes
  const anuncios = opcoes.anunciosNaBusca ?? ANUNCIOS_NA_PAGINA_PADRAO
  const desligada = t("funil.estimativa.desligada")
  // O estudo dos anúncios conta todos como vídeo (o mais caro de ler): é teto, e a leitura real custa menos.
  const estudo = opcoes.estudarAnuncios !== false
  const anunciosEstudados = n * anunciosPorOferta(opcoes)
  const estudoUsd = estudo ? arredonda(anunciosEstudados * USD_LEITURA_POR_VIDEO) : 0
  const etapas: EtapaEstimada[] = [
    { id: "colhendo", rotulo: t("funil.etapa.colhendoPagina"), usd: custoDosAnunciosDaPagina(anuncios), detalhe: t("funil.estimativa.colhendoPagina", { anuncios }), fase: 1 },
    { id: "varrendo", rotulo: t("funil.etapa.varrendo"), usd: custoDaVarredura(n), detalhe: t("funil.estimativa.varrendo", { paginas: n }), fase: 2 },
    {
      id: "lendo",
      rotulo: t("funil.etapa.lendo"),
      usd: (opcoes.lerPaginas ? custoDaLeitura(n) : 0) + estudoUsd,
      detalhe:
        opcoes.lerPaginas && estudo
          ? t("funil.estimativa.lendoEstudando", { paginas: n, anuncios: anunciosEstudados })
          : estudo
            ? t("funil.estimativa.estudando", { anuncios: anunciosEstudados })
            : opcoes.lerPaginas
              ? t("funil.estimativa.lendo", { paginas: n })
              : desligada,
      fase: 2,
    },
    {
      // É teto: conta todas as ofertas como domínio a consultar. Quem entra por WhatsApp, checkout ou plataforma compartilhada não tem.
      id: "cruzando",
      rotulo: t("funil.etapa.cruzandoPessoa"),
      usd: cruzaComGoogle(opcoes) ? custoDaTransparencia(n) : 0,
      detalhe: cruzaComGoogle(opcoes) ? t("funil.estimativa.transparencia", { dominios: n }) : desligada,
      fase: 2,
    },
    {
      id: "sintetizando",
      rotulo: t("funil.etapa.sintetizandoResumo"),
      usd: opcoes.sintese ? custoDaSintese(n, "pessoa") : 0,
      detalhe: opcoes.sintese ? t("funil.estimativa.sintesePessoa", { concorrentes: n }) : desligada,
      fase: 2,
    },
  ]
  return { etapas, totalUsd: somar(etapas), fase1Usd: somar(etapas.filter((e) => e.fase === 1)), fase2Usd: somar(etapas.filter((e) => e.fase === 2)) }
}

/**
 * Modos `anuncios` e `pessoa`: o que a Fase 2 custa para os concorrentes que a pessoa confirmou. `comPagina` são os que têm página para
 * abrir (quem entra por WhatsApp ou checkout não tem, e a varredura e a leitura ignoram): a conta é mais justa que o máximo da estimativa
 * do início, e é a que se confere contra o limite do dia na hora de confirmar.
 */
export function estimarFase2(opcoes: OpcoesDoFunil, concorrentes: number, comPagina: number): number {
  const modo = modoDoFunil(opcoes)
  const cruzar = cruzaComGoogle(opcoes)
  return arredonda(
    (comPagina > 0 ? custoDaVarredura(comPagina) : 0) +
      (opcoes.lerPaginas && comPagina > 0 ? custoDaLeitura(comPagina) : 0) +
      (modo === "pessoa" && opcoes.estudarAnuncios !== false ? arredonda(concorrentes * anunciosPorOferta(opcoes) * USD_LEITURA_POR_VIDEO) : 0) +
      (cruzar ? (modo === "pessoa" ? custoDaTransparencia(comPagina) : custoDaBusca(RESULTADOS_DA_BUSCA_PADRAO)) : 0) +
      (opcoes.sintese ? custoDaSintese(concorrentes, modo) : 0),
  )
}

/**
 * Quanto o projeto gastou entre `inicio` e `ate` (agora, por padrão). O livro de custos não sabe de funil: a conta inclui qualquer
 * outro gasto do projeto nesse período, e a tela avisa disso.
 */
export async function gastoDesde(inicio: Date, ate?: Date | null): Promise<number> {
  const [linha] = await db
    .select({ total: sql<string>`coalesce(sum(${custos.usd}), 0)` })
    .from(custos)
    .where(and(doProjeto(custos.espacoId), gte(custos.criadoEm, inicio), ate ? lte(custos.criadoEm, ate) : undefined))
  return Number(linha?.total ?? 0)
}

/**
 * O gasto do funil: o do projeto desde que ele começou até `ate` (agora, por padrão), menos o que o app gastou fora do funil enquanto
 * ele esteve parado (`gasto_fora_usd`, somado a cada "Continuar"). Serve ao teto e à tela.
 */
export async function gastoDoFunil(funil: { criadoEm: Date; gastoForaUsd: string }, ate?: Date | null): Promise<number> {
  return Math.max(0, (await gastoDesde(funil.criadoEm, ate)) - Number(funil.gastoForaUsd))
}
