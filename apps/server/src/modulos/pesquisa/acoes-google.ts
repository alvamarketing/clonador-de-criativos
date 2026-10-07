import { and, eq, inArray, isNull } from "drizzle-orm"
import { db } from "../../db"
import { t } from "../../i18n"
import { projetoAtual } from "../../projeto-atual"
import { servico } from "../../servicos"
import {
  buscaDoProjeto,
  chavesConfiguradas,
  conferirLimite,
  emTransacao,
  enfileirarEm,
  falha,
  jaAberta,
  STATUS_QUE_SE_LEEM,
  tetoDaBusca,
  temTexto,
  type Contexto,
  type ResultadoDeAcao,
} from "./acoes-comum"
import {
  aplicaTiraRuido,
  dominioDe,
  ehPaisBusca,
  estimarBuscaGoogle,
  estimarLeituraDePaginas,
  estimarVarredura,
  idiomaDoPais,
  limparTermo,
  paginasAVarrer,
  PAGINAS_POR_LEITURA_MAX,
  STATUS_QUE_SE_VARREM,
} from "./google"
import { buscasGoogle, paginasGoogle } from "./schema"

/**
 * As ações do Google que gastam dinheiro: criar a busca, varrer e ler as páginas. A rota de cada uma chama a função daqui, e o módulo
 * Funil também. Cada função confere o que a rota sempre conferiu (busca do projeto, chaves, limite do dia) e devolve um resultado
 * tipado: sucesso, ou a recusa com o status HTTP, a mensagem e o código. A reserva e a tarefa na fila nascem na mesma transação.
 */

export interface DadosDaBusca {
  /**
   * Sem id, a busca nasce com um novo. Quem precisa retomar sem pagar de novo (o Funil) manda o id que reservou: com o mesmo id, uma
   * segunda chamada não cria outra busca nem enfileira outra tarefa.
   */
  id?: string
  termo: string
  pais: string
  resultados: number
  comAnuncios: boolean
  /** Padrão: ligado. Só vale de fato onde a consulta ganha os `-site:` (no Brasil, com poucas palavras). */
  tiraRuido?: boolean
  marcaId?: string
}

/** Cria a busca no Google e enfileira a coleta. A busca nasce em "buscando"; quem a termina é a tarefa `buscar_google`. */
export async function criarBuscaGoogle(
  dados: DadosDaBusca,
  contexto: Contexto & {
    /** A rota exige a chave do OpenRouter (a leitura das páginas vem depois). Quem só busca e classifica pode dispensar. */
    exigirOpenrouter?: boolean
  } = {},
): Promise<ResultadoDeAcao<{ id: string }>> {
  const termo = limparTermo(dados.termo)
  if (!termo) return falha(400, "termo_invalido", t("pesquisa.google.termoInvalido"))
  const pais = dados.pais
  if (!ehPaisBusca(pais)) return falha(400, "pais_invalido", t("pesquisa.google.paisInvalido"))

  const chaves = await chavesConfiguradas()
  if (!chaves.apify) return falha(409, "falta_apify", t("pesquisa.chaves.faltaApify"))
  if ((contexto.exigirOpenrouter ?? true) && !chaves.openrouter) return falha(409, "falta_openrouter", t("pesquisa.google.faltaOpenrouter"))
  if (dados.marcaId) {
    // A marca é do módulo Criação. Sem ele instalado, a busca não guarda marca.
    const existe = servico("marcas.existe")
    if (!existe) return falha(409, "marca_precisa_criacao", t("pesquisa.pedidos.marcaPrecisaCriacao"))
    if (!(await existe(dados.marcaId))) return falha(404, "marca_nao_encontrada", t("pesquisa.pedidos.marcaNaoEncontrada"))
  }

  const estimativa = estimarBuscaGoogle(dados.resultados, dados.comAnuncios)
  const passou = await conferirLimite(estimativa.totalUsd)
  if (passou) {
    return falha(409, "limite_do_dia", t("pesquisa.google.limiteDoDia", { limite: passou.limite.toFixed(2), hoje: passou.hoje.toFixed(2), custo: estimativa.totalUsd.toFixed(2) }))
  }

  const id = await emTransacao(contexto, async (ex) => {
    const [busca] = await ex
      .insert(buscasGoogle)
      .values({
        id: dados.id,
        espacoId: projetoAtual(),
        termo,
        pais,
        idioma: idiomaDoPais(pais),
        resultados: dados.resultados,
        comAnuncios: dados.comAnuncios,
        // O valor efetivo: só é verdadeiro se a consulta de fato ganha os `-site:` (país, opção e limite de palavras).
        tiraRuido: aplicaTiraRuido(termo, pais, dados.tiraRuido ?? true),
        marcaId: dados.marcaId ?? null,
        estimativaUsd: estimativa.totalUsd.toFixed(4),
      })
      .onConflictDoNothing()
      .returning({ id: buscasGoogle.id })
    // Com id reservado, a busca pode já existir (uma retomada): então a coleta já está na fila ou já rodou, e não se enfileira outra.
    if (!busca) return dados.id!
    // O Apify para sozinho neste valor, mesmo que a busca tente gastar mais.
    await enfileirarEm(ex, "buscar_google", { buscaId: busca.id, tetoUsd: tetoDaBusca(estimativa.totalUsd) })
    return busca.id
  })
  return { ok: true, id }
}

export interface DadosDaBuscaDePaginas {
  /** Como em `DadosDaBusca`: com o id reservado, uma segunda chamada não cria outra busca nem outras páginas. */
  id?: string
  termo: string
  pais: string
  /** As páginas, na ordem: a posição de cada uma é o lugar dela na lista. Endereço repetido conta uma vez. */
  paginas: { url: string; titulo?: string }[]
}

/**
 * Cria uma busca que já nasce pronta, sem consultar o Google e sem custo, com as páginas que quem chama já tem (por exemplo, o link de
 * destino dos anúncios de um concorrente). A varredura e a leitura funcionam sobre ela como sobre uma busca do Google: elas só pedem
 * que a busca esteja `buscado` e tenha páginas. O tipo de cada página fica em branco (ninguém a classificou).
 */
export async function criarBuscaDePaginas(dados: DadosDaBuscaDePaginas, contexto: Contexto = {}): Promise<ResultadoDeAcao<{ id: string }>> {
  const termo = limparTermo(dados.termo)
  if (!termo) return falha(400, "termo_invalido", t("pesquisa.google.termoInvalido"))
  const pais = dados.pais
  if (!ehPaisBusca(pais)) return falha(400, "pais_invalido", t("pesquisa.google.paisInvalido"))

  // Só http e https, e cada endereço uma vez: a Pesquisa guarda uma página por endereço em cada busca.
  const vistas = new Set<string>()
  const paginas: { url: string; dominio: string; titulo: string }[] = []
  for (const p of dados.paginas) {
    const url = p.url.trim()
    const dominio = dominioDe(url)
    if (!dominio || vistas.has(url)) continue
    vistas.add(url)
    paginas.push({ url, dominio, titulo: (p.titulo ?? "").trim().slice(0, 300) })
  }
  if (paginas.length === 0) return falha(400, "sem_paginas", t("pesquisa.google.semPaginas"))

  const id = await emTransacao(contexto, async (ex) => {
    const [busca] = await ex
      .insert(buscasGoogle)
      .values({
        id: dados.id,
        espacoId: projetoAtual(),
        termo,
        pais,
        idioma: idiomaDoPais(pais),
        resultados: paginas.length,
        comAnuncios: false,
        tiraRuido: false,
        status: "buscado",
        estimativaUsd: "0",
      })
      .onConflictDoNothing()
      .returning({ id: buscasGoogle.id })
    // Com id reservado, a busca pode já existir (uma retomada): as páginas dela já foram criadas, e não se criam de novo.
    if (!busca) return dados.id!
    await ex.insert(paginasGoogle).values(paginas.map((p, i) => ({ buscaId: busca.id, posicao: i + 1, url: p.url, dominio: p.dominio, titulo: p.titulo })))
    return busca.id
  })
  return { ok: true, id }
}

/** A busca existe, é do projeto e já terminou? É o que a varredura e a leitura pedem antes de qualquer outra conferência. */
export async function conferirBuscaPronta(buscaId: string): Promise<ResultadoDeAcao<{ status: string }>> {
  const [busca] = await db.select({ status: buscasGoogle.status }).from(buscasGoogle).where(buscaDoProjeto(buscaId))
  if (!busca) return falha(404, "nao_encontrada", t("pesquisa.google.naoEncontrada"))
  if (busca.status !== "buscado") return falha(409, "busca_nao_pronta", t("pesquisa.google.buscaNaoPronta"))
  return { ok: true, status: busca.status }
}

/**
 * Abre as páginas relevantes só pelo Apify (sem modelo, sem Jev, sem síntese) para achar checkout, WhatsApp e preço antes da leitura
 * funda. Sem `paginaIds`, varre todas as que valem. As páginas são reivindicadas no próprio UPDATE: duas chamadas seguidas (ou ao
 * mesmo tempo) não varrem, nem cobram, a mesma página duas vezes, e página que já tem texto guardado nunca é aberta de novo.
 */
export async function iniciarVarredura(buscaId: string, paginaIds?: string[], contexto: Contexto = {}): Promise<ResultadoDeAcao<{ paginas: number; tetoUsd: number }>> {
  const pronta = await conferirBuscaPronta(buscaId)
  if (!pronta.ok) return pronta
  if (!(await chavesConfiguradas()).apify) return falha(409, "falta_apify", t("pesquisa.chaves.faltaApify"))

  const todas = await db.select({ id: paginasGoogle.id, tipo: paginasGoogle.tipo, statusLeitura: paginasGoogle.statusLeitura, temTexto }).from(paginasGoogle).where(eq(paginasGoogle.buscaId, buscaId)).orderBy(paginasGoogle.posicao)
  const candidatas = paginasAVarrer(todas, paginaIds)
  if (candidatas.length === 0) return falha(400, "nada_para_varrer", t("pesquisa.google.nadaParaVarrer"))

  const custo = estimarVarredura(candidatas.length)
  const passou = await conferirLimite(custo.totalUsd)
  if (passou) {
    return falha(409, "limite_do_dia", t("pesquisa.google.limiteDoDiaVarredura", { limite: passou.limite.toFixed(2), hoje: passou.hoje.toFixed(2), custo: custo.totalUsd.toFixed(2) }))
  }

  const resultado = await emTransacao(contexto, async (ex) => {
    const reivindicadas = await ex
      .update(paginasGoogle)
      .set({ statusLeitura: "varrendo", erro: null })
      .where(and(inArray(paginasGoogle.id, candidatas), inArray(paginasGoogle.statusLeitura, [...STATUS_QUE_SE_VARREM]), isNull(paginasGoogle.texto)))
      .returning({ id: paginasGoogle.id })
    if (reivindicadas.length === 0) return null
    // O Apify para sozinho neste valor, mesmo que a coleta tente gastar mais.
    const tetoUsd = Math.max(0.1, Math.round(estimarVarredura(reivindicadas.length).coletaUsd * 2 * 1000) / 1000)
    await enfileirarEm(ex, "varrer_paginas_google", { buscaId, paginaIds: reivindicadas.map((p) => p.id), tetoUsd })
    return { paginas: reivindicadas.length, tetoUsd }
  })
  if (!resultado) return falha(400, "nada_para_varrer", t("pesquisa.google.nadaParaVarrer"))
  return { ok: true, ...resultado }
}

/**
 * Manda ler as páginas. Sem `paginaIds`, lê as marcadas como escolhidas (é o que a rota faz). É aqui que o gasto maior acontece, por
 * isso a rota mostra a estimativa antes. As páginas são reservadas no próprio UPDATE: dois cliques seguidos não enfileiram nem cobram
 * a mesma página duas vezes.
 *
 * `semSintese`: o fim da leitura não dispara a síntese da busca (a conclusão que a Pesquisa faz sozinha, de US$ 0,045). O Funil
 * pede assim porque faz a própria síntese, sobre os funis, e não quer um gasto que a estimativa dele não mostrou.
 */
export async function iniciarLeitura(buscaId: string, paginaIds?: string[], opcoes: Contexto & { semSintese?: boolean } = {}): Promise<ResultadoDeAcao<{ paginas: number }>> {
  const [busca] = await db.select().from(buscasGoogle).where(buscaDoProjeto(buscaId))
  if (!busca) return falha(404, "nao_encontrada", t("pesquisa.google.naoEncontrada"))
  if (busca.status !== "buscado") return falha(409, "busca_nao_pronta", t("pesquisa.google.buscaNaoPronta"))

  const chaves = await chavesConfiguradas()
  if (!chaves.apify) return falha(409, "falta_apify", t("pesquisa.chaves.faltaApify"))
  if (!chaves.openrouter) return falha(409, "falta_openrouter", t("pesquisa.google.faltaOpenrouter"))

  const todas = await db
    .select({ id: paginasGoogle.id, escolhida: paginasGoogle.escolhida, statusLeitura: paginasGoogle.statusLeitura, aberta: jaAberta })
    .from(paginasGoogle)
    .where(eq(paginasGoogle.buscaId, buscaId))
    .orderBy(paginasGoogle.posicao)
  const pedidas = paginaIds ? new Set(paginaIds) : null
  const aLer = todas.filter((p) => (pedidas ? pedidas.has(p.id) : p.escolhida) && (STATUS_QUE_SE_LEEM as readonly string[]).includes(p.statusLeitura))
  if (aLer.length === 0) return falha(400, "nenhuma_escolhida", t("pesquisa.google.nenhumaEscolhida"))
  if (aLer.length > PAGINAS_POR_LEITURA_MAX) return falha(400, "muitas_paginas", t("pesquisa.google.muitasPaginas", { max: PAGINAS_POR_LEITURA_MAX }))

  const lidasAntes = todas.filter((p) => p.statusLeitura === "lida").length
  const comSintese = !opcoes.semSintese && (busca.sinteseStatus === "nenhuma" || busca.sinteseStatus === "falhou") && lidasAntes + aLer.length >= 2
  const estimativa = estimarLeituraDePaginas(aLer.length, comSintese, aLer.filter((p) => p.aberta).length)
  const passou = await conferirLimite(estimativa.totalUsd)
  if (passou) {
    return falha(409, "limite_do_dia", t("pesquisa.google.limiteDoDiaLeitura", { limite: passou.limite.toFixed(2), hoje: passou.hoje.toFixed(2), custo: estimativa.totalUsd.toFixed(2) }))
  }

  const reservadas = await emTransacao(opcoes, async (ex) => {
    const reservadas = new Set(
      (
        await ex
          .update(paginasGoogle)
          .set({ statusLeitura: "na_fila", erro: null })
          .where(and(inArray(paginasGoogle.id, aLer.map((p) => p.id)), inArray(paginasGoogle.statusLeitura, [...STATUS_QUE_SE_LEEM])))
          .returning({ id: paginasGoogle.id })
      ).map((p) => p.id),
    )
    if (reservadas.size === 0) return 0
    const doLote = aLer.filter((p) => reservadas.has(p.id))
    // O Apify para sozinho neste valor, mesmo que a leitura tente gastar mais. Só as páginas ainda fechadas entram na conta da coleta.
    const coletaUsd = estimarLeituraDePaginas(doLote.length, false, doLote.filter((p) => p.aberta).length).coletaUsd
    await enfileirarEm(ex, "ler_paginas_google", {
      buscaId,
      paginaIds: doLote.map((p) => p.id),
      tetoUsd: Math.max(0.1, Math.round(coletaUsd * 2 * 1000) / 1000),
      ...(opcoes.semSintese ? { semSintese: true } : {}),
    })
    return doLote.length
  })
  if (reservadas === 0) return falha(400, "nenhuma_escolhida", t("pesquisa.google.nenhumaEscolhida"))
  return { ok: true, paginas: reservadas }
}
