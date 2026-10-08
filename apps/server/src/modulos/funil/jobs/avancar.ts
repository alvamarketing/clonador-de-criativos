import { randomUUID } from "node:crypto"
import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm"
import { config } from "../../../config"
import { db } from "../../../db"
import { tarefas } from "../../../db/schema"
import { t } from "../../../i18n"
import { doProjeto } from "../../../projeto-atual"
import { gerarSintese } from "../../../providers/openrouter"
import { ErroTemporario, type Tarefa } from "../../../queue"
import { chavesConfiguradas, enfileirarEm, type FalhaDeAcao } from "../../pesquisa/acoes-comum"
import { iniciarLeituraDeAnuncios } from "../../pesquisa/acoes-anuncios"
import { criarBuscaGoogle, iniciarLeitura, iniciarVarredura } from "../../pesquisa/acoes-google"
import { estimarLeituraDeAnuncios } from "../../pesquisa/anuncios"
import { PAGINAS_POR_LEITURA_MAX } from "../../pesquisa/google"
import { criarPedidoDeAnuncios } from "../../pesquisa/acoes-pedidos"
import { conferirOrcamento, registrarCusto } from "../../pesquisa/jobs/google-comum"
import { buscasGoogle, paginasGoogle, pedidos, publicacoes } from "../../pesquisa/schema"
import { pareceCheckoutOuEncurtado, temMarcaPropria } from "../destino"
import { dominioDoPedidoDeAnuncios, escolherConcorrentes } from "../escolha"
import { anunciosParaEstudar } from "../estudo"
import { motivoDaTarefaParada, tarefasDoTipo, temTarefaViva } from "../fila"
import {
  ANUNCIOS_NA_BUSCA_PADRAO,
  ANUNCIOS_NA_PAGINA_PADRAO,
  custoDaBusca,
  custoDaLeitura,
  custoDaSintese,
  custoDaVarredura,
  custoDosAnuncios,
  custoDosAnunciosDaPagina,
  custoDosAnunciosPorPalavra,
  gastoDoFunil,
  RESULTADOS_DA_BUSCA_PADRAO,
  resultadosDaBusca,
  tetoDoFunil,
} from "../estimativa"
import { carregarAnunciosDoPedido, carregarDadosDoFunil } from "../mapa"
import { interpretarSinteseDoFunil, montarPromptDoFunil, CONCORRENTES_MINIMOS_DA_SINTESE, temDadosParaComparar } from "../modelo-funil"
import { anunciosQueContam, rankearAnunciantes } from "../ranking"
import { termoSeguro } from "../termo"
import { alvosSemResposta, custoDaTransparencia, tetoDaTransparencia } from "../transparencia"
import { EM_ANDAMENTO, ETAPAS_DO_MODO, etapaDoEstado, etapasLigadas, funilCandidatos, funilConcorrentes, funis, modoDoFunil, partePorAnuncios, type EstadoDoFunil, type OpcoesDoFunil } from "../schema"
import { falhaPorFaltaDeAnuncios, mensagemSemAnuncios, mensagemSemCandidatos } from "../sem-anuncios"

/**
 * `funil_avancar`: a máquina de estados do funil. Uma tarefa por funil, e IDEMPOTENTE: cada chamada olha o estado real no banco (nunca
 * confia em memória), faz no máximo o próximo passo pago e, se precisa esperar o que a Pesquisa está fazendo, volta pela fila sem
 * gastar tentativa. Por isso uma queda do servidor no meio, duas tarefas ao mesmo tempo ou um "Continuar" nunca pagam duas vezes a
 * mesma busca, varredura, leitura, pedido de anúncios ou síntese: cada passo pago é reivindicado por um UPDATE com condição, na mesma
 * transação que enfileira o trabalho, e só quem ganha o UPDATE paga.
 *
 * O funil nunca compra, nunca preenche formulário, nunca abre página de checkout e nunca segue link de página para página: ele só
 * pede à Pesquisa o que ela já faz (buscar, varrer, ler, coletar anúncios) e compara o resultado.
 */

/** Espera entre uma olhada e outra enquanto a Pesquisa trabalha. Não gasta tentativa da tarefa. */
const ESPERA_MIN_SEG = 15
const ESPERA_MAX_SEG = 20
/** As esperas não contam tentativa, mas uma tarefa recuperada depois de várias quedas conta; o teto é folgado para uma espera nunca esgotá-la. */
export const MAX_TENTATIVAS_DA_TAREFA = 20
/** Sem tarefa de classificação por tanto tempo depois de a busca terminar, o funil segue sem os tipos das páginas (a Pesquisa faz igual). */
const CLASSIFICACAO_ESPERA_MAX_MIN = 10
/** A síntese `gerando` há mais que isto, sem ninguém trabalhando nela, foi interrompida (uma queda). A fila devolve tarefa travada após 15 minutos. */
const SINTESE_TRAVADA_APOS_MIN = 15
/** Cada tentativa da síntese é paga: no máximo 2, e só se repete quando a resposta veio sem JSON ou sem a forma esperada. */
const TENTATIVAS_DA_SINTESE = 2
/** Quantas mudanças de estado sem custo uma chamada encadeia antes de parar (o funil tem 5 etapas, então nunca chega perto). */
const VOLTAS_MAX = 10

/** A etapa não pode seguir: o funil vira `falhou` com este motivo. */
class FalhaDoFunil extends Error {}

/** Uma ação da Pesquisa recusou o pedido dentro de uma transação do funil: desfaz a reserva e leva a recusa a quem chamou. */
class RecusaDaAcao extends Error {
  constructor(readonly recusa: FalhaDeAcao) {
    super(recusa.erro)
  }
}

type Resultado = { tipo: "esperar"; motivo: string } | { tipo: "continuar" } | { tipo: "fim" }
const esperar = (motivo: string): Resultado => ({ tipo: "esperar", motivo })
const CONTINUAR: Resultado = { tipo: "continuar" }
const FIM: Resultado = { tipo: "fim" }

type Funil = typeof funis.$inferSelect

const funilDoProjeto = (id: string) => and(eq(funis.id, id), doProjeto(funis.espacoId))

/** A próxima etapa ligada do modo do funil depois de `de`, ou `pronto`. Etapa que a pessoa desligou é pulada. */
export function proximaEtapa(de: EstadoDoFunil, opcoes: OpcoesDoFunil): EstadoDoFunil {
  const modo = modoDoFunil(opcoes)
  const etapas = ETAPAS_DO_MODO[modo]
  const ligada = etapasLigadas(modo, opcoes)
  const atual = etapaDoEstado(modo, de)
  for (const etapa of etapas.slice(atual === null ? 0 : etapas.indexOf(atual) + 1)) {
    if (ligada[etapa] ?? true) return etapa
  }
  return "pronto"
}

/** Marca o funil como falhado, no estado em que ele estava: é para lá que o "Continuar" volta. Só vale para funil em andamento (o cancelado e o pronto ficam como estão). */
export async function falhar(funilId: string, motivo: string) {
  await db
    .update(funis)
    .set({ estado: "falhou", etapa: sql`${funis.estado}`, erro: motivo.slice(0, 1000), concluidoEm: new Date(), atualizadoEm: new Date() })
    .where(and(funilDoProjeto(funilId), inArray(funis.estado, [...EM_ANDAMENTO])))
}

/** Segundos até a próxima olhada. */
const esperaSeg = () => ESPERA_MIN_SEG + Math.floor(Math.random() * (ESPERA_MAX_SEG - ESPERA_MIN_SEG + 1))

/** Roda um passo do funil. Quem chama a fila vê: espera (volta sem gastar tentativa), fim (a tarefa termina) ou falha do funil (marcada, e a tarefa termina). */
export async function funilAvancar(tarefa: Tarefa) {
  const { funilId } = tarefa.carga as { funilId?: string }
  if (!funilId) throw new Error(t("funil.semFunilId"))
  let resultado: Resultado
  try {
    resultado = await avancar(funilId)
  } catch (e) {
    // Espera por limite do dia: a fila devolve a tarefa daqui a 1 hora, sem gastar tentativa.
    if (e instanceof ErroTemporario) throw e
    // Falha da etapa (ou erro que não se previu): o funil mostra o motivo e a pessoa decide entre Continuar e Cancelar. A tarefa termina.
    await falhar(funilId, e instanceof Error ? e.message : t("funil.falhouSemMotivo"))
    return
  }
  if (resultado.tipo === "esperar") throw new ErroTemporario(resultado.motivo, esperaSeg(), false)
}

async function avancar(funilId: string): Promise<Resultado> {
  for (let volta = 0; volta < VOLTAS_MAX; volta++) {
    const [funil] = await db.select().from(funis).where(funilDoProjeto(funilId))
    // Funil apagado, pronto, falhado ou cancelado: não há mais nada a fazer, e nenhuma tarefa que já estava na fila faz passo novo.
    if (!funil || !EM_ANDAMENTO.includes(funil.estado)) return FIM
    const resultado = await passo(funil)
    if (resultado.tipo !== "continuar") return resultado
  }
  return esperar(t("funil.aguardando.andamento"))
}

/**
 * O teto: o gasto do funil (desde que ele começou, sem o que o app gastou fora dele enquanto estava parado) não pode ter passado do
 * maior entre 1,5 vez a estimativa e a estimativa mais US$ 0,30. É conferido ANTES DE UM PASSO PAGO (busca, varredura, leitura, pedido
 * de anúncios, síntese) e em nenhum outro lugar: numa volta de espera, ou na passagem de graça para `pronto`, o trabalho já foi pago e
 * entregue, e um funil assim nunca falha por teto.
 */
async function conferirTeto(funil: Funil) {
  if (funil.estimativaUsd === null) return
  const teto = tetoDoFunil(Number(funil.estimativaUsd))
  const gasto = await gastoDoFunil(funil)
  if (gasto > teto) throw new FalhaDoFunil(t("funil.tetoEstourado", { gasto: gasto.toFixed(3), teto: teto.toFixed(3) }))
}

function passo(funil: Funil): Promise<Resultado> {
  switch (funil.estado) {
    case "criado":
      return partePorAnuncios(modoDoFunil(funil.opcoes)) ? iniciarColheita(funil) : iniciarBusca(funil)
    case "colhendo":
      return passoColhendo(funil)
    case "escolhendo":
      return passoEscolhendo(funil)
    // A pausa: o funil espera a pessoa escolher quem entra (`POST /funis/:id/confirmar`). A tarefa termina, sem esperar em loop.
    case "aguardando":
      return Promise.resolve(FIM)
    case "buscando":
      return passoBuscando(funil)
    case "varrendo":
      return passoVarrendo(funil)
    case "lendo":
      return passoLendo(funil)
    case "anuncios":
      return passoAnuncios(funil)
    case "cruzando":
      return passoCruzando(funil)
    default:
      return passoSintese(funil)
  }
}

/** A Pesquisa recusou um passo: limite do dia espera uma hora (sem gastar tentativa); o resto para o funil, com a mensagem dela. */
function recusar(r: FalhaDeAcao): never {
  if (r.codigo === "limite_do_dia") throw new ErroTemporario(r.erro, 3600, false)
  throw new FalhaDoFunil(r.erro)
}

/** Passa o funil de `de` para a próxima etapa ligada (ou para `pronto`). O UPDATE só vale se o funil ainda está em `de`. */
async function avancarPara(funil: Funil, de: EstadoDoFunil): Promise<Resultado> {
  const proximo = proximaEtapa(de, funil.opcoes)
  await db
    .update(funis)
    .set(proximo === "pronto" ? { estado: "pronto", concluidoEm: new Date(), erro: null, atualizadoEm: new Date() } : { estado: proximo, etapa: proximo, atualizadoEm: new Date() })
    .where(and(funilDoProjeto(funil.id), eq(funis.estado, de)))
  return CONTINUAR
}

// ---- 1. a busca no Google ---------------------------------------------------------------------------------------------------

/**
 * Reserva o id da busca no funil e cria a busca, tudo numa transação: ou o funil aponta para uma busca que existe e tem a coleta na
 * fila, ou nada aconteceu. O UPDATE com `busca_id is null` é a reivindicação: só uma chamada a ganha, e quem perde não cria busca.
 */
async function iniciarBusca(funil: Funil): Promise<Resultado> {
  await conferirTeto(funil)
  const resultados = resultadosDaBusca(funil.opcoes.concorrentes)
  await conferirOrcamento(custoDaBusca(resultados))
  const buscaId = randomUUID()
  try {
    const ganhou = await db.transaction(async (tx) => {
      const reservado = await tx
        .update(funis)
        .set({ estado: "buscando", etapa: "buscando", buscaId, atualizadoEm: new Date() })
        .where(and(funilDoProjeto(funil.id), isNull(funis.buscaId), inArray(funis.estado, ["criado", "buscando"])))
        .returning({ id: funis.id })
      if (reservado.length === 0) return false
      // Sem leitura nem síntese, o funil não usa o OpenRouter: a busca não o exige.
      const r = await criarBuscaGoogle(
        { id: buscaId, termo: funil.termo, pais: funil.pais, resultados, comAnuncios: true },
        { tx, exigirOpenrouter: funil.opcoes.lerPaginas || funil.opcoes.sintese },
      )
      if (!r.ok) throw new RecusaDaAcao(r)
      return true
    })
    return ganhou ? esperar(t("funil.aguardando.busca")) : CONTINUAR
  } catch (e) {
    if (e instanceof RecusaDaAcao) recusar(e.recusa)
    throw e
  }
}

async function passoBuscando(funil: Funil): Promise<Resultado> {
  // Um "Continuar" depois de a busca falhar (ou ser apagada) zera o id: a próxima busca nasce como a primeira.
  if (!funil.buscaId) return iniciarBusca(funil)
  const [busca] = await db.select().from(buscasGoogle).where(and(eq(buscasGoogle.id, funil.buscaId), doProjeto(buscasGoogle.espacoId)))
  if (!busca) throw new FalhaDoFunil(t("funil.buscaApagada"))
  if (busca.status === "falhou") throw new FalhaDoFunil(busca.erro ?? t("pesquisa.google.buscaFalhou"))
  if (busca.status === "buscando") {
    const parou = await motivoDaTarefaParada("buscar_google", "buscaId", [busca.id])
    if (parou !== null) throw new FalhaDoFunil(t("funil.tarefaParou", { etapa: t("funil.etapa.buscando"), motivo: parou || t("funil.semMotivo") }))
    return esperar(t("funil.aguardando.busca"))
  }

  if (!(await classificacaoTerminou(busca.id, busca.atualizadoEm))) return esperar(t("funil.aguardando.classificacao"))
  return escolherConcorrentesDaBusca(funil, busca.id)
}

/**
 * A busca terminou, mas o tipo de cada página (venda, captura, blog...) vem de outra tarefa da Pesquisa. A escolha dos concorrentes
 * depende dele, então espera por ela. A tarefa entra na fila logo depois de a busca terminar: sem nenhuma ainda, espera um pouco; se
 * ela nunca vier (uma queda nesse instante), segue sem os tipos depois de 10 minutos, como a Pesquisa.
 */
async function classificacaoTerminou(buscaId: string, buscaAtualizadaEm: Date): Promise<boolean> {
  const linhas = await db
    .select({ status: tarefas.status })
    .from(tarefas)
    .where(and(eq(tarefas.tipo, "classificar_resultados_google"), doProjeto(tarefas.espacoId), sql`${tarefas.carga}->>'buscaId' = ${buscaId}`))
  if (linhas.some((l) => l.status === "pendente" || l.status === "rodando")) return false
  if (linhas.length > 0) return true
  return Date.now() - buscaAtualizadaEm.getTime() > CLASSIFICACAO_ESPERA_MAX_MIN * 60_000
}

/** Escolhe os concorrentes por código, grava a lista e marca as páginas como escolhidas, tudo junto com a passagem para `varrendo`. */
async function escolherConcorrentesDaBusca(funil: Funil, buscaId: string): Promise<Resultado> {
  const paginas = await db.select({ id: paginasGoogle.id, posicao: paginasGoogle.posicao, dominio: paginasGoogle.dominio, url: paginasGoogle.url, tipo: paginasGoogle.tipo }).from(paginasGoogle).where(eq(paginasGoogle.buscaId, buscaId))
  const escolhidos = escolherConcorrentes(paginas, funil.opcoes.concorrentes)
  if (escolhidos.length === 0) throw new FalhaDoFunil(t("funil.semConcorrentes"))

  await db.transaction(async (tx) => {
    const passou = await tx
      .update(funis)
      .set({ estado: "varrendo", etapa: "varrendo", atualizadoEm: new Date() })
      .where(and(funilDoProjeto(funil.id), eq(funis.estado, "buscando")))
      .returning({ id: funis.id })
    if (passou.length === 0) return
    await tx
      .insert(funilConcorrentes)
      .values(escolhidos.map((c, ordem) => ({ funilId: funil.id, dominio: c.dominio, posicao: c.posicao, paginaId: c.paginaId, ordem })))
      .onConflictDoNothing()
    // Só as páginas dos concorrentes ficam marcadas: a marca que a classificação pôs nas outras não vale para o funil.
    await tx.update(paginasGoogle).set({ escolhida: false }).where(and(eq(paginasGoogle.buscaId, buscaId), eq(paginasGoogle.statusLeitura, "nao_lida")))
    await tx.update(paginasGoogle).set({ escolhida: true }).where(and(eq(paginasGoogle.buscaId, buscaId), inArray(paginasGoogle.id, escolhidos.map((c) => c.paginaId))))
  })
  return CONTINUAR
}

// ---- 2 e 3. varrer e ler as páginas ---------------------------------------------------------------------------------------

/**
 * As páginas dos concorrentes, com o que importa para saber em que ponto a varredura e a leitura estão. Nos modos `anuncios` e `pessoa`,
 * quem entra por WhatsApp ou checkout não tem página: a varredura e a leitura o ignoram, e sem nenhuma página (a busca de páginas nem existe) elas
 * não têm nada a fazer.
 */
async function paginasDosConcorrentes(funil: Funil) {
  const porAnuncios = partePorAnuncios(modoDoFunil(funil.opcoes))
  const concorrentes = await db.select({ paginaId: funilConcorrentes.paginaId }).from(funilConcorrentes).where(eq(funilConcorrentes.funilId, funil.id))
  const ids = concorrentes.flatMap((c) => (c.paginaId ? [c.paginaId] : []))
  if (porAnuncios && ids.length === 0) return { buscaId: funil.buscaId, paginas: [] }
  if (!funil.buscaId) throw new FalhaDoFunil(t("funil.buscaApagada"))
  if (ids.length === 0) throw new FalhaDoFunil(t("funil.semConcorrentes"))
  const paginas = await db
    .select({ id: paginasGoogle.id, url: paginasGoogle.url, status: paginasGoogle.statusLeitura, temTexto: sql<boolean>`(${paginasGoogle.texto} is not null)` })
    .from(paginasGoogle)
    .where(and(inArray(paginasGoogle.id, ids), eq(paginasGoogle.buscaId, funil.buscaId)))
    .orderBy(paginasGoogle.posicao)
  return { buscaId: funil.buscaId, paginas }
}

async function passoVarrendo(funil: Funil): Promise<Resultado> {
  const { buscaId, paginas } = await paginasDosConcorrentes(funil)
  // Nenhum concorrente tem página (todos entram por WhatsApp ou checkout): não há o que abrir.
  if (buscaId === null || paginas.length === 0) return avancarPara(funil, "varrendo")
  // Só se varre página ainda fechada. A que falhou fica como está: repetir uma falha é do "Continuar", que a reabre a pedido da pessoa.
  const fechadas = paginas.filter((p) => p.status === "nao_lida" && !p.temTexto)
  // Trava extra, independente da escolha dos concorrentes (e a mesma lista dela): o Apify nunca recebe o endereço do que parece uma página
  // de pagamento (plataforma conhecida, `pay.`, `checkout.`, caminho `/checkout`, `pref_id`) nem um link encurtado (o funil nunca segue
  // redirecionamento). A página fica `falhou`, com o motivo, e não é paga.
  const travadas = fechadas.flatMap((p) => {
    const classe = pareceCheckoutOuEncurtado(p.url)
    return classe ? [{ id: p.id, classe }] : []
  })
  for (const classe of ["checkout", "encurtador"] as const) {
    const ids = travadas.filter((p) => p.classe === classe).map((p) => p.id)
    if (ids.length === 0) continue
    await db
      .update(paginasGoogle)
      .set({ statusLeitura: "falhou", erro: t(classe === "checkout" ? "funil.paginaDeCheckout" : "funil.paginaEncurtada") })
      .where(and(inArray(paginasGoogle.id, ids), eq(paginasGoogle.statusLeitura, "nao_lida")))
  }
  const aVarrer = fechadas.filter((p) => !travadas.some((t) => t.id === p.id)).map((p) => p.id)
  if (aVarrer.length > 0) {
    await conferirTeto(funil)
    await conferirOrcamento(custoDaVarredura(aVarrer.length))
    const r = await iniciarVarredura(buscaId, aVarrer)
    // "Nada para varrer" aqui é só outra chamada que reivindicou as páginas primeiro.
    if (!r.ok && r.codigo !== "nada_para_varrer") recusar(r)
    return esperar(t("funil.aguardando.varredura"))
  }
  if (paginas.some((p) => p.status === "varrendo")) {
    const parou = await motivoDaTarefaParada("varrer_paginas_google", "buscaId", [buscaId])
    if (parou !== null) throw new FalhaDoFunil(t("funil.tarefaParou", { etapa: t("funil.etapa.varrendo"), motivo: parou || t("funil.semMotivo") }))
    return esperar(t("funil.aguardando.varredura"))
  }
  if (!paginas.some((p) => p.temTexto)) throw new FalhaDoFunil(t("funil.nenhumaPaginaAbriu"))
  return avancarPara(funil, "varrendo")
}

/** Divide a lista em lotes de no máximo `tamanho`, mantendo a ordem. */
export function emLotes<T>(lista: T[], tamanho: number): T[][] {
  const lotes: T[][] = []
  for (let i = 0; i < lista.length; i += tamanho) lotes.push(lista.slice(i, i + tamanho))
  return lotes
}

async function passoLendo(funil: Funil): Promise<Resultado> {
  const { buscaId, paginas } = await paginasDosConcorrentes(funil)
  if (buscaId === null || paginas.length === 0) return fimDaLeitura(funil)
  // Só se lê página que a varredura abriu: o texto já está guardado, então a leitura não paga a coleta de novo.
  // Só lê as páginas se a pessoa deixou ligado (no modo `pessoa` a etapa também existe para estudar os anúncios).
  const aLer = funil.opcoes.lerPaginas ? paginas.filter((p) => p.status === "varrida").map((p) => p.id) : []
  if (aLer.length > 0) {
    await conferirTeto(funil)
    await conferirOrcamento(custoDaLeitura(aLer.length))
    // A Pesquisa lê no máximo 15 páginas por chamada: com mais concorrentes, a leitura vai em lotes (15 e depois o resto), todos na MESMA
    // etapa. Cada lote é reivindicado no próprio UPDATE das páginas dele, então nenhuma página é lida duas vezes, mesmo que duas
    // tarefas calculem os lotes ao mesmo tempo ou que uma queda interrompa entre um lote e outro (o que sobrou volta na próxima olhada).
    // Sem a síntese da busca: o funil faz a própria, e a estimativa dele não mostrou a da Pesquisa.
    for (const lote of emLotes(aLer, PAGINAS_POR_LEITURA_MAX)) {
      const r = await iniciarLeitura(buscaId, lote, { semSintese: true })
      if (!r.ok && r.codigo !== "nenhuma_escolhida") recusar(r)
    }
    return esperar(t("funil.aguardando.leitura"))
  }
  const naFila = paginas.filter((p) => p.status === "na_fila")
  const lendo = paginas.filter((p) => p.status === "lendo")
  if (naFila.length > 0 || lendo.length > 0) {
    // As na fila esperam a tarefa que abre a leitura; as que já estão lendo esperam a tarefa que descreve cada uma.
    const parou =
      (naFila.length > 0 ? await motivoDaTarefaParada("ler_paginas_google", "buscaId", [buscaId]) : null) ??
      (lendo.length > 0 ? await motivoDaTarefaParada("descrever_pagina_google", "paginaId", lendo.map((p) => p.id)) : null)
    if (parou !== null) throw new FalhaDoFunil(t("funil.tarefaParou", { etapa: t("funil.etapa.lendo"), motivo: parou || t("funil.semMotivo") }))
    return esperar(t("funil.aguardando.leitura"))
  }
  return fimDaLeitura(funil)
}

/**
 * O fim da etapa de leitura. No modo `pessoa`, antes de seguir, estuda os anúncios das ofertas com a MESMA análise da página Anúncios:
 * baixar a mídia, ler a imagem ou o vídeo por IA e classificar (as tarefas da Pesquisa). Cada anúncio é reivindicado de `sem_leitor` para
 * `pendente` dentro da ação da Pesquisa, então nenhum é lido duas vezes. O que não der para estudar (mídia que não baixou) fica como
 * `falhou` e não para o funil.
 */
async function fimDaLeitura(funil: Funil): Promise<Resultado> {
  if (modoDoFunil(funil.opcoes) !== "pessoa" || funil.opcoes.estudarAnuncios === false || !funil.pedidoId) return avancarPara(funil, "lendo")
  const alvo = await anunciosParaEstudar(funil)
  const novos = alvo.filter((a) => a.status === "sem_leitor")
  if (novos.length > 0) {
    await conferirTeto(funil)
    await conferirOrcamento(estimarLeituraDeAnuncios(novos.map((a) => a.formato)))
    const r = await iniciarLeituraDeAnuncios(funil.pedidoId, novos.map((a) => a.id))
    if (!r.ok) recusar(r)
    return esperar(t("funil.aguardando.estudo"))
  }
  const andando = alvo.filter((a) => a.status === "pendente" || a.status === "lendo").map((a) => a.id)
  if (andando.length > 0) {
    const vivas = await Promise.all((["baixar_midia", "ler_publicacao", "classificar_publicacao"] as const).map((tipo) => temTarefaViva(tipo, "publicacaoId", andando)))
    if (vivas.some(Boolean)) return esperar(t("funil.aguardando.estudo"))
    // Nenhuma tarefa anda e o anúncio não foi lido: a mídia não baixou ou a leitura esgotou as tentativas. Não vale parar o funil por isso.
    await db.update(publicacoes).set({ statusLeitura: "falhou" }).where(and(inArray(publicacoes.id, andando), inArray(publicacoes.statusLeitura, ["pendente", "lendo"])))
  }
  return avancarPara(funil, "lendo")
}

// ---- 4. os anúncios de cada concorrente -------------------------------------------------------------------------------------

async function passoAnuncios(funil: Funil): Promise<Resultado> {
  const concorrentes = await db.select().from(funilConcorrentes).where(eq(funilConcorrentes.funilId, funil.id)).orderBy(funilConcorrentes.ordem)
  const semPedido = concorrentes.filter((c) => !c.pedidoId)
  if (semPedido.length > 0) {
    await conferirTeto(funil)
    await conferirOrcamento(custoDosAnuncios(semPedido.length, funil.opcoes.anunciosPorConcorrente))
    for (const c of semPedido) {
      // O pedido de cada concorrente é reivindicado no próprio UPDATE de `pedido_id is null`, na mesma transação que cria o pedido.
      const pedidoId = randomUUID()
      try {
        await db.transaction(async (tx) => {
          const reservado = await tx.update(funilConcorrentes).set({ pedidoId }).where(and(eq(funilConcorrentes.id, c.id), isNull(funilConcorrentes.pedidoId))).returning({ id: funilConcorrentes.id })
          if (reservado.length === 0) return
          const r = await criarPedidoDeAnuncios(
            { id: pedidoId, tipo: "site", termo: dominioDoPedidoDeAnuncios(c.dominio), limite: funil.opcoes.anunciosPorConcorrente, incluirVideos: true, apenasAtivos: true, pais: funil.pais, semLeitura: true },
            { tx },
          )
          if (!r.ok) throw new RecusaDaAcao(r)
        })
      } catch (e) {
        if (e instanceof RecusaDaAcao) recusar(e.recusa)
        throw e
      }
    }
    return esperar(t("funil.aguardando.anuncios"))
  }
  const ids = concorrentes.flatMap((c) => (c.pedidoId ? [c.pedidoId] : []))
  const linhas = ids.length > 0 ? await db.select({ id: pedidos.id, status: pedidos.status }).from(pedidos).where(and(inArray(pedidos.id, ids), doProjeto(pedidos.espacoId))) : []
  const coletando = linhas.filter((l) => l.status === "coletando").map((l) => l.id)
  if (coletando.length > 0) {
    const parou = await motivoDaTarefaParada("coletar_anuncios", "pedidoId", coletando)
    if (parou !== null) throw new FalhaDoFunil(t("funil.tarefaParou", { etapa: t("funil.etapa.anuncios"), motivo: parou || t("funil.semMotivo") }))
    return esperar(t("funil.aguardando.anuncios"))
  }
  // Pedido que falhou (a Meta não mostrou anúncio levando ao site, por exemplo) não para o funil: aparece no mapa daquele concorrente.
  return avancarPara(funil, "anuncios")
}

// ---- modos anuncios e pessoa: o funil parte dos anúncios da Meta ---------------------------------------------------------------

/**
 * Fase 1, paga: reserva o id do pedido no funil e cria o pedido de anúncios (só ativos, com vídeos, sem a leitura por IA de cada
 * anúncio), tudo numa transação. No modo `anuncios` o pedido é por palavra; no modo `pessoa`, é por página (o número dela, sem
 * filtrar por domínio). O UPDATE com `pedido_id is null` é a reivindicação: só uma chamada a ganha.
 */
async function iniciarColheita(funil: Funil): Promise<Resultado> {
  const pessoa = modoDoFunil(funil.opcoes) === "pessoa"
  const anunciante = funil.opcoes.anunciante
  if (pessoa && !anunciante) throw new FalhaDoFunil(t("funil.corpoInvalido"))
  const anuncios = funil.opcoes.anunciosNaBusca ?? (pessoa ? ANUNCIOS_NA_PAGINA_PADRAO : ANUNCIOS_NA_BUSCA_PADRAO)
  await conferirTeto(funil)
  await conferirOrcamento(pessoa ? custoDosAnunciosDaPagina(anuncios) : custoDosAnunciosPorPalavra(anuncios))
  const pedidoId = randomUUID()
  try {
    const ganhou = await db.transaction(async (tx) => {
      const reservado = await tx
        .update(funis)
        .set({ estado: "colhendo", etapa: "colhendo", pedidoId, atualizadoEm: new Date() })
        .where(and(funilDoProjeto(funil.id), isNull(funis.pedidoId), inArray(funis.estado, ["criado", "colhendo"])))
        .returning({ id: funis.id })
      if (reservado.length === 0) return false
      const r = await criarPedidoDeAnuncios(
        { id: pedidoId, tipo: pessoa ? "pagina" : "palavra", termo: pessoa ? anunciante!.id : funil.termo, limite: anuncios, incluirVideos: true, apenasAtivos: true, pais: funil.pais, semLeitura: true },
        { tx },
      )
      if (!r.ok) throw new RecusaDaAcao(r)
      return true
    })
    return ganhou ? esperar(t("funil.aguardando.colheita")) : CONTINUAR
  } catch (e) {
    if (e instanceof RecusaDaAcao) recusar(e.recusa)
    throw e
  }
}

async function passoColhendo(funil: Funil): Promise<Resultado> {
  // Um "Continuar" depois de o pedido falhar (por um erro, não por falta de anúncios) zera o id: o próximo pedido nasce como o primeiro.
  if (!funil.pedidoId) return iniciarColheita(funil)
  const [pedido] = await db.select().from(pedidos).where(and(eq(pedidos.id, funil.pedidoId), doProjeto(pedidos.espacoId)))
  if (!pedido) throw new FalhaDoFunil(t("funil.pedidoApagado"))
  if (pedido.status === "falhou") throw new FalhaDoFunil(falhaPorFaltaDeAnuncios(pedido.erro) ? mensagemSemAnuncios(modoDoFunil(funil.opcoes)) : (pedido.erro ?? t("pesquisa.pedidos.buscaFalhou")))
  if (pedido.status === "coletando") {
    const parou = await motivoDaTarefaParada("coletar_anuncios", "pedidoId", [pedido.id])
    if (parou !== null) throw new FalhaDoFunil(t("funil.tarefaParou", { etapa: t("funil.etapa.colhendo"), motivo: parou || t("funil.semMotivo") }))
    return esperar(t("funil.aguardando.colheita"))
  }
  await db.update(funis).set({ estado: "escolhendo", etapa: "escolhendo", atualizadoEm: new Date() }).where(and(funilDoProjeto(funil.id), eq(funis.estado, "colhendo")))
  return CONTINUAR
}

/**
 * Sem custo, só código: agrupa os anúncios por anunciante (modo `anuncios`) ou pelo destino deles (modo `pessoa`: cada destino é uma
 * oferta), calcula o criativo-dias, escolhe a entrada de cada um e grava o ranking. Os N primeiros (N = `concorrentes`) vêm marcados.
 * Depois disso o funil para em `aguardando`, à espera da pessoa.
 */
async function passoEscolhendo(funil: Funil): Promise<Resultado> {
  if (!funil.pedidoId) throw new FalhaDoFunil(t("funil.pedidoApagado"))
  const modo = modoDoFunil(funil.opcoes)
  const anuncios = await carregarAnunciosDoPedido(funil.pedidoId)
  const { candidatos } = rankearAnunciantes(anuncios, new Date(), modo === "pessoa" ? "destino" : "anunciante")
  if (candidatos.length === 0) throw new FalhaDoFunil(anunciosQueContam(anuncios) === 0 ? mensagemSemAnuncios(modo) : mensagemSemCandidatos(modo))

  await db.transaction(async (tx) => {
    const passou = await tx
      .update(funis)
      .set({ estado: "aguardando", etapa: "aguardando", atualizadoEm: new Date() })
      .where(and(funilDoProjeto(funil.id), eq(funis.estado, "escolhendo")))
      .returning({ id: funis.id })
    if (passou.length === 0) return
    await tx
      .insert(funilCandidatos)
      .values(
        candidatos.map((c) => ({
          funilId: funil.id,
          posicao: c.posicao,
          anuncianteId: c.anuncianteId,
          nome: c.nome,
          pageUrl: c.pageUrl,
          escolhido: c.posicao <= funil.opcoes.concorrentes,
          metricas: c.metricas,
          entrada: c.entrada,
          outrosAnunciantes: c.outrosAnunciantes,
        })),
      )
      .onConflictDoNothing()
  })
  return CONTINUAR
}

/** Reserva a busca do cruzamento no funil e a cria, tudo numa transação (como `iniciarBusca`). A busca é da primeira palavra-chave, cortada para a Pesquisa nunca a recusar. */
async function iniciarCruzamento(funil: Funil): Promise<Resultado> {
  await conferirTeto(funil)
  await conferirOrcamento(custoDaBusca(RESULTADOS_DA_BUSCA_PADRAO))
  const buscaId = randomUUID()
  try {
    const ganhou = await db.transaction(async (tx) => {
      const reservado = await tx
        .update(funis)
        .set({ buscaCruzamentoId: buscaId, atualizadoEm: new Date() })
        .where(and(funilDoProjeto(funil.id), isNull(funis.buscaCruzamentoId), eq(funis.estado, "cruzando")))
        .returning({ id: funis.id })
      if (reservado.length === 0) return false
      // O cruzamento só marca: não lê página nenhuma, então nem exige a chave do OpenRouter.
      const r = await criarBuscaGoogle({ id: buscaId, termo: termoSeguro(funil.termo), pais: funil.pais, resultados: RESULTADOS_DA_BUSCA_PADRAO, comAnuncios: true }, { tx, exigirOpenrouter: false })
      if (!r.ok) throw new RecusaDaAcao(r)
      return true
    })
    return ganhou ? esperar(t("funil.aguardando.cruzamento")) : CONTINUAR
  } catch (e) {
    if (e instanceof RecusaDaAcao) recusar(e.recusa)
    throw e
  }
}

/** O mesmo negócio? Vale o domínio registrável (`lp.loja.com.br` e `loja.com.br` são o mesmo). */
const mesmoNegocio = (a: string, b: string) => dominioDoPedidoDeAnuncios(a) === dominioDoPedidoDeAnuncios(b)

/**
 * Só marca, por código: em cada concorrente, se o domínio da entrada aparece nos anúncios pagos que o Google mostrou para a palavra e em
 * que posição aparece entre os resultados. Nunca escolhe nem remove ninguém. Quem entra por WhatsApp ou checkout não tem domínio para
 * procurar: fica marcado como "não aparece".
 */
async function passoCruzando(funil: Funil): Promise<Resultado> {
  if (modoDoFunil(funil.opcoes) === "pessoa") return passoCruzandoPessoa(funil)
  if (!funil.buscaCruzamentoId) return iniciarCruzamento(funil)
  const [busca] = await db.select().from(buscasGoogle).where(and(eq(buscasGoogle.id, funil.buscaCruzamentoId), doProjeto(buscasGoogle.espacoId)))
  if (!busca) throw new FalhaDoFunil(t("funil.buscaApagada"))
  // O cruzamento só marca concorrentes, e a Fase 2 já foi paga quando ele começa: se a busca falhou (o Apify falhou, ou o Google não mostrou
  // nada), o funil segue para a próxima etapa sem os selos do Google, e a síntese avisa. Quem decide repetir é o Continuar da tarefa parada.
  if (busca.status === "falhou") return avancarPara(funil, "cruzando")
  if (busca.status === "buscando") {
    const parou = await motivoDaTarefaParada("buscar_google", "buscaId", [busca.id])
    if (parou !== null) throw new FalhaDoFunil(t("funil.tarefaParou", { etapa: t("funil.etapa.cruzando"), motivo: parou || t("funil.semMotivo") }))
    return esperar(t("funil.aguardando.cruzamento"))
  }

  const resultados = await db.select({ dominio: paginasGoogle.dominio, posicao: paginasGoogle.posicao }).from(paginasGoogle).where(eq(paginasGoogle.buscaId, busca.id))
  const concorrentes = await db.select({ id: funilConcorrentes.id, candidatoId: funilConcorrentes.candidatoId }).from(funilConcorrentes).where(eq(funilConcorrentes.funilId, funil.id))
  const candidatos = await db.select({ id: funilCandidatos.id, entrada: funilCandidatos.entrada }).from(funilCandidatos).where(eq(funilCandidatos.funilId, funil.id))
  const entradaDe = new Map(candidatos.map((c) => [c.id, c.entrada]))
  for (const c of concorrentes) {
    const entrada = c.candidatoId ? entradaDe.get(c.candidatoId) : undefined
    // Só uma página de marca própria tem domínio para procurar no Google: o host de um formulário ou de um marketplace é de todo mundo.
    const dominio = entrada?.tipo === "pagina" && temMarcaPropria(entrada.dominio) ? entrada.dominio : null
    const posicoes = dominio ? resultados.filter((r) => mesmoNegocio(r.dominio, dominio)).map((r) => r.posicao) : []
    const google = { anunciosPagos: dominio ? busca.anunciosPagos.some((a) => mesmoNegocio(a.dominio, dominio)) : false, posicao: posicoes.length > 0 ? Math.min(...posicoes) : null }
    await db.update(funilConcorrentes).set({ google }).where(eq(funilConcorrentes.id, c.id))
  }
  return avancarPara(funil, "cruzando")
}

/**
 * Modo `pessoa`: consulta o Transparency Center do Google pelo domínio de cada oferta com página de marca própria. A consulta é UMA tarefa
 * (`consultar_transparencia`), reivindicada gravando o id dela em `busca_cruzamento_id` (neste modo a coluna não guarda uma busca do Google:
 * é só a marca de que a consulta já foi pedida). O UPDATE com `busca_cruzamento_id is null` e a tarefa na fila nascem na mesma transação,
 * então só quem ganha o UPDATE paga. A consulta é feita quando TODAS as ofertas já têm resposta (ou nenhuma tem domínio para consultar).
 * Falha de resposta do Google nunca derruba o funil: o domínio fica "não consultado" e a síntese avisa.
 */
async function passoCruzandoPessoa(funil: Funil): Promise<Resultado> {
  const concorrentes = await db.select({ id: funilConcorrentes.id, candidatoId: funilConcorrentes.candidatoId, google: funilConcorrentes.google }).from(funilConcorrentes).where(eq(funilConcorrentes.funilId, funil.id)).orderBy(asc(funilConcorrentes.ordem))
  const candidatos = await db.select({ id: funilCandidatos.id, entrada: funilCandidatos.entrada }).from(funilCandidatos).where(eq(funilCandidatos.funilId, funil.id))
  const entradaDe = new Map(candidatos.map((c) => [c.id, c.entrada]))
  // Só entra na consulta o domínio que ainda não tem resposta: reabrir o Google de um funil pronto não paga de novo o que já veio.
  const pendentes = alvosSemResposta(concorrentes.map((c) => ({ id: c.id, entrada: c.candidatoId ? (entradaDe.get(c.candidatoId) ?? null) : null, google: c.google })), false)
  if (pendentes.length === 0) return avancarPara(funil, "cruzando")

  if (funil.buscaCruzamentoId) {
    const doFunil = await tarefasDoTipo("consultar_transparencia", "cruzamentoId", [funil.buscaCruzamentoId])
    if (doFunil.some((x) => x.viva)) return esperar(t("funil.aguardando.transparencia"))
    // A consulta parou de vez (esgotou as tentativas, ou sumiu da fila): quem decide repetir é o Continuar, que retoma a mesma execução do Apify quando ela existe.
    const motivo = await motivoDaTarefaParada("consultar_transparencia", "cruzamentoId", [funil.buscaCruzamentoId])
    throw new FalhaDoFunil(t("funil.tarefaParou", { etapa: t("funil.etapa.cruzandoPessoa"), motivo: motivo === null ? t("funil.transparencia.sumiu") : motivo || t("funil.semMotivo") }))
  }

  await conferirTeto(funil)
  await conferirOrcamento(custoDaTransparencia(pendentes.length))
  const cruzamentoId = randomUUID()
  await db.transaction(async (tx) => {
    const reservado = await tx
      .update(funis)
      .set({ buscaCruzamentoId: cruzamentoId, atualizadoEm: new Date() })
      .where(and(funilDoProjeto(funil.id), isNull(funis.buscaCruzamentoId), eq(funis.estado, "cruzando")))
      .returning({ id: funis.id })
    if (reservado.length === 0) return
    await enfileirarEm(tx, "consultar_transparencia", { funilId: funil.id, cruzamentoId, alvos: pendentes, tetoUsd: tetoDaTransparencia(pendentes.length) })
  })
  return esperar(t("funil.aguardando.transparencia"))
}

// ---- 5. a síntese -----------------------------------------------------------------------------------------------------------

async function passoSintese(funil: Funil): Promise<Resultado> {
  if (funil.sinteseStatus === "pronta" || funil.sinteseStatus === "pulada") return avancarPara(funil, "sintetizando")
  if (funil.sinteseStatus === "falhou") throw new FalhaDoFunil(funil.erro ?? t("funil.sinteseFalhou"))
  if (funil.sinteseStatus === "gerando") {
    // Outra chamada está gerando. Se ela parou há muito tempo sem terminar, foi uma queda: não se paga de novo sozinho.
    if (Date.now() - funil.atualizadoEm.getTime() <= SINTESE_TRAVADA_APOS_MIN * 60_000) return esperar(t("funil.aguardando.sintese"))
    await db.update(funis).set({ sinteseStatus: "falhou", atualizadoEm: new Date() }).where(and(funilDoProjeto(funil.id), eq(funis.sinteseStatus, "gerando")))
    throw new FalhaDoFunil(t("funil.sinteseInterrompida"))
  }

  const modo = modoDoFunil(funil.opcoes)
  const dados = await carregarDadosDoFunil(funil)
  const comDados = dados.concorrentes.filter(temDadosParaComparar)
  if (comDados.length < CONCORRENTES_MINIMOS_DA_SINTESE) {
    // Um funil só não tem com o que ser comparado: a etapa é pulada, sem gastar.
    await db.update(funis).set({ sinteseStatus: "pulada", atualizadoEm: new Date() }).where(and(funilDoProjeto(funil.id), eq(funis.estado, "sintetizando"), eq(funis.sinteseStatus, "nenhuma")))
    return avancarPara(funil, "sintetizando")
  }
  if (!(await chavesConfiguradas()).openrouter) throw new FalhaDoFunil(t("pesquisa.google.faltaOpenrouter"))
  await conferirTeto(funil)
  await conferirOrcamento(custoDaSintese(comDados.length, modo))

  // A reivindicação: só quem muda `nenhuma` para `gerando` paga a chamada. Duas tarefas ao mesmo tempo, ou uma repetição, param aqui.
  const reivindicada = await db
    .update(funis)
    .set({ sinteseStatus: "gerando", atualizadoEm: new Date() })
    .where(and(funilDoProjeto(funil.id), eq(funis.estado, "sintetizando"), eq(funis.sinteseStatus, "nenhuma")))
    .returning({ id: funis.id })
  if (reivindicada.length === 0) return esperar(t("funil.aguardando.sintese"))

  const prompt = montarPromptDoFunil({ termo: funil.termo, pais: funil.pais, concorrentes: comDados, modo, anunciante: funil.opcoes.anunciante?.nome })
  const quem = comDados.map((c) => ({ indice: c.indice, dominio: c.dominio, ...(c.anunciante ? { nome: c.anunciante.nome } : {}) }))
  let motivo = t("funil.sinteseFalhou")
  for (let tentativa = 1; tentativa <= TENTATIVAS_DA_SINTESE; tentativa++) {
    try {
      await conferirOrcamento(custoDaSintese(comDados.length, modo))
      const r = await gerarSintese(prompt)
      // O custo já foi gasto, então entra a cada tentativa paga, mesmo quando a resposta vem torta.
      await registrarCusto({ provedor: "openrouter", modelo: r.modelo, operacao: "sintese_funil", usd: r.usd, tokensEntrada: r.tokensEntrada, tokensSaida: r.tokensSaida })
      const interpretada = interpretarSinteseDoFunil(r.texto, { concorrentes: quem, modelo: r.modelo || config.openrouter.modeloSintese }, modo)
      if (interpretada.ok) {
        // A busca do cruzamento falhou e o funil seguiu sem os selos: a síntese diz isso, para ninguém achar que nenhum concorrente aparece no Google.
        if (dados.cruzamento?.status === "falhou") interpretada.sintese.ressalvas = [t("funil.ressalvaCruzamento"), ...interpretada.sintese.ressalvas].slice(0, 8)
        // Se a pessoa cancelou enquanto o modelo escrevia, o `where` não casa e a síntese é descartada (o custo já foi registrado).
        await db
          .update(funis)
          .set({ sintese: interpretada.sintese, sinteseStatus: "pronta", estado: "pronto", erro: null, concluidoEm: new Date(), atualizadoEm: new Date() })
          .where(and(funilDoProjeto(funil.id), eq(funis.estado, "sintetizando")))
        return FIM
      }
      motivo = interpretada.erro
    } catch (e) {
      motivo = e instanceof Error ? e.message : motivo
    }
  }
  await db.update(funis).set({ sinteseStatus: "falhou", atualizadoEm: new Date() }).where(and(funilDoProjeto(funil.id), eq(funis.sinteseStatus, "gerando")))
  throw new FalhaDoFunil(motivo)
}
