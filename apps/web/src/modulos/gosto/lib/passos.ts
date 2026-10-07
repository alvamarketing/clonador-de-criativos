import type { EscopoSeguidores, EstadoGosto } from "./types"

/**
 * O caminho do arquivo importado: primeiro ler os seguidores, depois classificar o conteúdo. Os dois gastam, os dois só rodam no clique,
 * e a faixa do topo mostra o próximo passo (ou o andamento do que está rodando).
 */

export type Trabalho = "seguidores" | "classificacao"
const ORDEM_DOS_PASSOS: readonly Trabalho[] = ["seguidores", "classificacao"]

/** Quanto tempo a tela espera entre uma olhada e outra enquanto algo roda. */
export const INTERVALO_DO_ANDAMENTO_MS = 4000

/** O que está rodando agora, na ordem natural. */
export const trabalhosEmAndamento = (
  e: Pick<EstadoGosto, "trabalhando">
): Trabalho[] => ORDEM_DOS_PASSOS.filter((p) => e.trabalhando[p])

export const algoRodando = (e: Pick<EstadoGosto, "trabalhando">): boolean =>
  e.trabalhando.seguidores || e.trabalhando.classificacao

/** Itens com legenda que ainda não foram classificados. */
export const faltaClassificar = (
  e: Pick<EstadoGosto, "classificacao">
): number => Math.max(0, e.classificacao.elegiveis - e.classificacao.feitos)

/** O que ainda falta fazer, na ordem natural. Fica vazio quando tudo está em dia. */
export function passosPendentes(
  e: Pick<EstadoGosto, "resumo" | "classificacao">
): Trabalho[] {
  const saida: Trabalho[] = []
  if (e.resumo.semSeguidoresLidos > 0) saida.push("seguidores")
  if (faltaClassificar(e) > 0) saida.push("classificacao")
  return saida
}

/**
 * O passo que ganha o botão de destaque: o primeiro pendente, e só quando nada está rodando. Ler as contas que aparecem uma vez só
 * não é o passo principal (custa pouco e pesa pouco): sobrando só elas, o destaque vai para a classificação, ou para ninguém.
 */
export function passoPrincipal(
  e: Pick<EstadoGosto, "resumo" | "classificacao" | "trabalhando">
): Trabalho | null {
  if (algoRodando(e)) return null
  return (
    passosPendentes(e).find(
      (p) => p !== "seguidores" || e.resumo.recorrentesSemSeguidores > 0
    ) ?? null
  )
}

/** Quais escopos de leitura de seguidores fazem sentido: as contas recorrentes, todas as sem leitura, ou as duas quando são diferentes. */
export function escoposDeSeguidores(
  r: Pick<
    EstadoGosto["resumo"],
    "semSeguidoresLidos" | "recorrentesSemSeguidores"
  >
): EscopoSeguidores[] {
  if (r.semSeguidoresLidos <= 0) return []
  if (r.recorrentesSemSeguidores <= 0) return ["todas"]
  return r.semSeguidoresLidos > r.recorrentesSemSeguidores
    ? ["recorrentes", "todas"]
    : ["todas"]
}

/** O escopo que já vem escolhido: as recorrentes, que custam menos e são as que mais pesam. */
export const escopoInicial = (
  r: Pick<
    EstadoGosto["resumo"],
    "semSeguidoresLidos" | "recorrentesSemSeguidores"
  >
): EscopoSeguidores => escoposDeSeguidores(r)[0] ?? "todas"

/** O lote de leitura que esta tela pediu: quantas contas o servidor enfileirou e quantas ainda não tinham leitura antes. */
export interface LoteDeSeguidores {
  total: number
  semAntes: number
}

export interface Progresso {
  feitos: number
  total: number
}

/**
 * Quantas contas do lote já foram lidas: as que ainda não tinham leitura antes menos as que ainda não têm agora.
 * Sem o lote (a página abriu com a leitura já rodando), não há contagem verdadeira e a tela diz só que está lendo.
 */
export function progressoDeSeguidores(
  lote: LoteDeSeguidores | null,
  semSeguidoresLidos: number
): Progresso | null {
  if (!lote || lote.total <= 0) return null
  return {
    feitos: Math.min(
      lote.total,
      Math.max(0, lote.semAntes - semSeguidoresLidos)
    ),
    total: lote.total,
  }
}

export const progressoDaClassificacao = (
  c: EstadoGosto["classificacao"]
): Progresso => ({
  feitos: Math.min(c.feitos, c.elegiveis),
  total: c.elegiveis,
})

/** O progresso em porcentagem inteira, de 0 a 100. */
export const porcentagemDoProgresso = (p: Progresso): number =>
  p.total > 0 ? Math.min(100, Math.round((p.feitos / p.total) * 100)) : 0

/**
 * O lote que um pedido de leitura abre. O total é a quantidade de contas da estimativa que a pessoa viu, e não o `tarefas` da resposta
 * (que conta lotes de até 50 contas, e não contas). `tarefas` zero quer dizer que nada foi enfileirado (as contas já estavam num lote ativo):
 * não há lote novo, e o andamento vem do que já roda.
 */
export function loteDoPedido(
  pedido: { quantidade: number; semAntes: number },
  resposta: { tarefas: number }
): LoteDeSeguidores | null {
  if (resposta.tarefas <= 0 || pedido.quantidade <= 0) return null
  return { total: pedido.quantidade, semAntes: pedido.semAntes }
}

/**
 * O que acontece com o lote guardado quando o estado muda de "rodando": ao parar, o lote some (um lote velho nunca serve de base para uma
 * leitura que outra aba começou). Ao começar, ou sem mudança, continua o mesmo.
 */
export function proximoLote(
  lote: LoteDeSeguidores | null,
  mudanca: { rodandoAntes: boolean; rodando: boolean }
): LoteDeSeguidores | null {
  return mudanca.rodandoAntes && !mudanca.rodando ? null : lote
}

/** Onde o lote fica guardado (sessionStorage, uma entrada por projeto): sobrevive a recarregar a página enquanto a leitura roda. */
export const chaveDoLoteGuardado = (projetoId: string | null): string =>
  `gosto:lote:${projetoId ?? "sem-projeto"}`

export const textoDoLoteGuardado = (lote: LoteDeSeguidores): string =>
  JSON.stringify(lote)

/** Lê o que foi guardado. Texto estragado, de outra versão ou com números sem sentido não vira lote. */
export function lerLoteGuardado(bruto: string | null): LoteDeSeguidores | null {
  if (!bruto) return null
  try {
    const v = JSON.parse(bruto) as Partial<LoteDeSeguidores> | null
    if (!v || typeof v.total !== "number" || typeof v.semAntes !== "number")
      return null
    if (
      !Number.isFinite(v.total) ||
      !Number.isFinite(v.semAntes) ||
      v.total <= 0 ||
      v.semAntes < 0
    )
      return null
    return { total: v.total, semAntes: v.semAntes }
  } catch {
    return null
  }
}

/**
 * O que o convite da aba Meu gosto diz quando a base do retrato não tem conteúdo classificado. Decide pelo que a base tem
 * (`elegiveis` e `classificados` da análise), e não pelo projeto inteiro: a base é só uma parte dele.
 * - `sem_legenda`: nenhum item da base tem legenda, então não há o que classificar.
 * - `rodando`: a classificação está andando.
 * - `classificar`: falta classificar, e o botão está na faixa do topo.
 * - `sem_botao`: falta classificar, mas não há classificação a pedir agora (o botão não existe), então a tela não aponta para ele.
 */
export type SituacaoDoConvite =
  "sem_legenda" | "rodando" | "classificar" | "sem_botao"

export function situacaoDoConvite(base: {
  elegiveis: number
  rodando: boolean
  botaoNaFaixa: boolean
}): SituacaoDoConvite {
  if (base.elegiveis <= 0) return "sem_legenda"
  if (base.rodando) return "rodando"
  return base.botaoNaFaixa ? "classificar" : "sem_botao"
}
