import { DIMENSOES } from "../../providers/jev"
import { classeEfetiva } from "./sugestao"
import { PESOS } from "./pontos"
import type { AnaliseGosto, Classe, Classificacao, Contagens, Formato, Sugestao, TipoInteracao } from "./tipos"
import { FORMATOS, TIPOS_DE_INTERACAO } from "./tipos"

/**
 * O retrato do que a pessoa consome. Funções puras: recebem as contas e os itens já lidos do banco e agregam. A base são os itens das
 * contas cuja classe efetiva NÃO é `relacao` nem `ignorar` (quem a pessoa conhece ou descartou não diz o que a atrai).
 */

export const TOP_CONTAS = 10
export const TOP_HASHTAGS = 20
export const TOP_VALORES_POR_DIMENSAO = 6
export const TOTAL_DE_ABERTURAS = 12
export const ABERTURA_MAX_CARACTERES = 140
/** Legenda com menos que isto não dá o que classificar: um emoji ou "olha isso". */
export const LEGENDA_MINIMA_PARA_CLASSIFICAR = 15

export interface ContaParaAnalise {
  id: string
  usuario: string
  nome: string | null
  seguidores: number | null
  contagens: Contagens
  pontos: number
  decisao: Classe | null
  sugestao: Sugestao | null
}

export interface ItemParaAnalise {
  contaId: string
  tipo: TipoInteracao
  formato: Formato
  url: string
  interagiuEm: Date
  legenda: string
  hashtags: string[]
  classificacao: Classificacao | null
}

/** A legenda tem texto suficiente para o Jev classificar? É o critério de "elegível". Conta caracteres (um emoji é um), como o banco. */
export const temLegendaParaClassificar = (legenda: string): boolean => Array.from(legenda.trim()).length >= LEGENDA_MINIMA_PARA_CLASSIFICAR

const arredonda2 = (n: number) => Math.round(n * 100) / 100

/** A primeira linha não vazia da legenda, cortada em `ABERTURA_MAX_CARACTERES` (com reticências quando corta). Conta por caractere, não por byte. */
export function primeiraLinha(legenda: string): string {
  const linha = legenda.split(/\r?\n/).map((l) => l.trim()).find((l) => l !== "") ?? ""
  const caracteres = Array.from(linha)
  return caracteres.length <= ABERTURA_MAX_CARACTERES ? linha : `${caracteres.slice(0, ABERTURA_MAX_CARACTERES - 1).join("").trimEnd()}…`
}

/** "2026-09" no horário universal (UTC): uma interação perto da meia-noite do último dia do mês pode cair no mês seguinte, e isso é aceito. */
const mesDe = (d: Date): string => d.toISOString().slice(0, 7)

/** Todos os meses de `de` até `ate`, inclusive, no formato "2026-09". */
function mesesEntre(de: string, ate: string): string[] {
  const meses: string[] = []
  let [ano, mes] = de.split("-").map(Number) as [number, number]
  const [anoFim, mesFim] = ate.split("-").map(Number) as [number, number]
  while (ano < anoFim || (ano === anoFim && mes <= mesFim)) {
    meses.push(`${ano}-${String(mes).padStart(2, "0")}`)
    mes += 1
    if (mes > 12) {
      mes = 1
      ano += 1
    }
  }
  return meses
}

const ordenaPorContagem = <T extends { n: number }>(a: T, b: T, desempate: (x: T) => string) => b.n - a.n || desempate(a).localeCompare(desempate(b))

export function analisar(contas: ContaParaAnalise[], itens: ItemParaAnalise[], opcoes: { incluirSemDecisao: boolean }): AnaliseGosto {
  const contasDaBase = new Map<string, ContaParaAnalise>()
  let contasSemDecisao = 0
  for (const c of contas) {
    const classe = classeEfetiva(c.decisao, c.sugestao)
    if (classe === "relacao" || classe === "ignorar") continue
    if (classe === null && !opcoes.incluirSemDecisao) continue
    contasDaBase.set(c.id, c)
    if (classe === null) contasSemDecisao += 1
  }
  const base = itens.filter((i) => contasDaBase.has(i.contaId))

  const porTipo: Contagens = {}
  const porFormato: Record<Formato, number> = { reel: 0, post: 0, story: 0, outro: 0 }
  const meses = new Map<string, { curtidas: number; salvos: number }>()
  const hashtags = new Map<string, number>()
  const natureza = new Map<string, { n: number; salvos: number }>()
  const dimensoes: Record<string, Map<string, number>> = Object.fromEntries(DIMENSOES.map((d) => [d, new Map<string, number>()]))
  let classificados = 0
  let elegiveis = 0
  let inicio: Date | null = null
  let fim: Date | null = null

  for (const i of base) {
    porTipo[i.tipo] = (porTipo[i.tipo] ?? 0) + 1
    porFormato[i.formato] += 1
    if (inicio === null || i.interagiuEm < inicio) inicio = i.interagiuEm
    if (fim === null || i.interagiuEm > fim) fim = i.interagiuEm

    if (i.tipo === "curtida" || i.tipo === "story_curtido" || i.tipo === "salvo") {
      const mes = meses.get(mesDe(i.interagiuEm)) ?? { curtidas: 0, salvos: 0 }
      if (i.tipo === "salvo") mes.salvos += 1
      else mes.curtidas += 1
      meses.set(mesDe(i.interagiuEm), mes)
    }
    for (const tag of i.hashtags) hashtags.set(tag, (hashtags.get(tag) ?? 0) + 1)
    if (temLegendaParaClassificar(i.legenda)) elegiveis += 1

    if (i.classificacao) {
      classificados += 1
      if (i.classificacao.natureza !== "incerto") {
        const n = natureza.get(i.classificacao.natureza) ?? { n: 0, salvos: 0 }
        n.n += 1
        if (i.tipo === "salvo") n.salvos += 1
        natureza.set(i.classificacao.natureza, n)
      }
      for (const dim of DIMENSOES) {
        const valor = i.classificacao.labels[dim]?.valor
        if (valor && valor !== "incerto") dimensoes[dim]!.set(valor, (dimensoes[dim]!.get(valor) ?? 0) + 1)
      }
    }
  }

  // Um mês sem nada entra com zero: o gráfico de barras não pode pular de agosto para outubro.
  const porMes = meses.size === 0 ? [] : mesesEntre([...meses.keys()].sort()[0]!, [...meses.keys()].sort().at(-1)!).map((mes) => ({ mes, curtidas: meses.get(mes)?.curtidas ?? 0, salvos: meses.get(mes)?.salvos ?? 0 }))

  const topContas = [...contasDaBase.values()]
    .sort((a, b) => b.pontos - a.pontos || a.usuario.localeCompare(b.usuario))
    .slice(0, TOP_CONTAS)
    .map((c) => ({ usuario: c.usuario, nome: c.nome, seguidores: c.seguidores, pontos: arredonda2(c.pontos), contagens: c.contagens }))

  // As mais pesadas primeiro (salvo antes de curtida); empate pelo mais recente. Legenda repetida entra uma vez só.
  const usuarioDe = new Map(contas.map((c) => [c.id, c.usuario]))
  const vistas = new Set<string>()
  const aberturas: AnaliseGosto["aberturas"] = []
  const candidatas = base.filter((i) => i.legenda.trim() !== "").sort((a, b) => PESOS[b.tipo] - PESOS[a.tipo] || b.interagiuEm.getTime() - a.interagiuEm.getTime() || a.url.localeCompare(b.url))
  for (const i of candidatas) {
    if (aberturas.length >= TOTAL_DE_ABERTURAS) break
    const texto = primeiraLinha(i.legenda)
    if (texto === "" || vistas.has(texto)) continue
    vistas.add(texto)
    aberturas.push({ usuario: usuarioDe.get(i.contaId) ?? "", tipo: i.tipo, texto, url: i.url })
  }

  return {
    base: { interacoes: base.length, contas: contasDaBase.size, contasSemDecisao, periodoInicio: inicio?.toISOString() ?? null, periodoFim: fim?.toISOString() ?? null },
    porTipo: Object.fromEntries(TIPOS_DE_INTERACAO.filter((t) => porTipo[t]).map((t) => [t, porTipo[t]])) as Contagens,
    porFormato: Object.fromEntries(FORMATOS.map((f) => [f, porFormato[f]])) as Record<Formato, number>,
    porMes,
    topContas,
    hashtags: [...hashtags.entries()]
      .map(([tag, n]) => ({ tag, n }))
      .sort((a, b) => ordenaPorContagem(a, b, (x) => x.tag))
      .slice(0, TOP_HASHTAGS),
    natureza: [...natureza.entries()].map(([valor, v]) => ({ valor, n: v.n, salvos: v.salvos })).sort((a, b) => ordenaPorContagem(a, b, (x) => x.valor)),
    dimensoes: Object.fromEntries(
      DIMENSOES.map((dim) => [
        dim,
        [...dimensoes[dim]!.entries()]
          .map(([valor, n]) => ({ valor, n }))
          .sort((a, b) => ordenaPorContagem(a, b, (x) => x.valor))
          .slice(0, TOP_VALORES_POR_DIMENSAO),
      ]),
    ),
    classificados,
    elegiveis,
    aberturas,
  }
}
