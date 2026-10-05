import { and, eq, inArray } from "drizzle-orm"
import { db } from "../../../db"
import { tarefas } from "../../../db/schema"
import { t } from "../../../i18n"
import { baixarItens, esperarColeta } from "../../../providers/apify"
import { chamarJev, MODELO_JEV, USD_POR_TOKEN_JEV } from "../../../providers/jev"
import { gerarJson, gerarJsonComImagens } from "../../../providers/openrouter"
import { enfileirar, ErroTemporario, type Tarefa } from "../../../queue"
import { obterSegredo } from "../../../segredos"
import { chaveDaUrl, compactarMarkdown, estimarVarredura, extrairLinks, extrairPrecos, juntarPrecos, leituraTemChamadaDeCompra, precosDaLeitura, recortarTexto, temSinalDeCompra, USD } from "../google"
import type { DescricaoPagina, StatusLeituraPagina } from "../google-tipos"
import { guardarCaptura, lerCaptura } from "../captura-da-pagina"
import { interpretarDescricaoPagina, montarPromptDaPagina } from "../pagina-leitura"
import { PERGUNTAS_DA_PAGINA } from "../perguntas-pagina"
import { iniciarLeituraDePaginas } from "../providers/apify-google"
import { buscasGoogle, paginasGoogle } from "../schema"
import { coletaJaCobrada } from "./custos-coleta"
import { conferirOrcamento, registrarCusto } from "./google-comum"

/**
 * Texto da página guardado no banco. O que passa disto não ajuda a leitura nem a classificação. Subiu de 40 mil para 60 mil quando o
 * markdown passou a trazer menu e rodapé (de 1,5 a 2 vezes maior: duas páginas de catálogo medidas em 5 de outubro de 2026 deram 16 mil
 * e 29 mil caracteres, e uma página de venda longa passa disso): com 40 mil, o corte tirava justamente o rodapé, onde moram os contatos.
 */
const MAX_TEXTO_GUARDADO = 60_000
/** Página com menos texto que isto não abriu de verdade (bloqueio, erro, página vazia). */
const MIN_TEXTO_DA_PAGINA = 200
const CONFIANCA_MINIMA_DO_ROTULO = 0.6

interface CargaLeitura {
  buscaId: string
  paginaIds: string[]
  tetoUsd: number
  runId?: string
  /** O fim da leitura não dispara a síntese da busca (o Funil faz a própria). Vai também para a tarefa que descreve cada página. */
  semSintese?: boolean
}

/** `quando` limita a troca às páginas que ainda estão neste estado: quem já seguiu adiante não volta a falhar. */
async function marcarFalha(ids: string[], erro: string, quando?: StatusLeituraPagina) {
  if (ids.length === 0) return
  await db
    .update(paginasGoogle)
    .set({ statusLeitura: "falhou", erro })
    .where(and(inArray(paginasGoogle.id, ids), quando ? eq(paginasGoogle.statusLeitura, quando) : undefined))
}

/**
 * Abre as páginas de uma vez pelo Apify e devolve o texto que cada uma deu. O `runId` fica guardado na carga da tarefa: se o
 * servidor cair, a tarefa retoma a mesma execução em vez de pagar outra. É o mesmo ator na varredura e na leitura funda.
 */
async function abrirPaginasNoApify(tarefa: Tarefa, carga: CargaLeitura, paginas: { url: string }[]) {
  const coletaUsd = estimarVarredura(paginas.length).coletaUsd
  let runId = carga.runId
  if (!runId) {
    await conferirOrcamento(coletaUsd)
    const execucao = await iniciarLeituraDePaginas({ urls: paginas.map((p) => p.url), tetoUsd: carga.tetoUsd })
    runId = execucao.id
    await db.update(tarefas).set({ carga: { ...carga, runId } }).where(eq(tarefas.id, tarefa.id))
  }

  const fim = await esperarColeta(runId)
  const linhas = fim.status === "FAILED" ? [] : ((await baixarItens(fim.defaultDatasetId, paginas.length * 2)) as Record<string, unknown>[])

  if (!(await coletaJaCobrada(runId))) {
    await registrarCusto({ provedor: "apify", modelo: "website-content-crawler", operacao: `coletar:${runId}`, usd: fim.usageTotalUsd || coletaUsd })
  }

  // O endereço que voltou pode ter mudado (redirecionamento): casa pelos dois.
  const porChave = new Map<string, Record<string, unknown>>()
  for (const item of linhas) {
    const crawl = (item.crawl ?? {}) as { loadedUrl?: unknown }
    for (const u of [item.url, crawl.loadedUrl]) if (typeof u === "string") porChave.set(chaveDaUrl(u), item)
  }
  return {
    falhouNoApify: fim.status === "FAILED",
    /** O endereço do print da página inteira no armazenamento do Apify, ou nulo quando a coleta não trouxe. */
    capturaDe(url: string): string | null {
      const endereco = porChave.get(chaveDaUrl(url))?.screenshotUrl
      return typeof endereco === "string" && endereco ? endereco : null
    },
    /** Texto da página, ou vazio quando ela não abriu ou veio curta demais para ser uma página de verdade. */
    textoDe(url: string): string {
      const item = porChave.get(chaveDaUrl(url))
      const conteudo = typeof item?.markdown === "string" && item.markdown.length >= MIN_TEXTO_DA_PAGINA ? item.markdown : typeof item?.text === "string" ? item.text : ""
      return conteudo.trim().length < MIN_TEXTO_DA_PAGINA ? "" : conteudo
    },
  }
}

/** Tudo o que se tira do texto da página por código, sem IA: é o que a varredura e a leitura funda guardam ao abri-la. */
const lidoDoTexto = (conteudo: string) => ({
  texto: conteudo.slice(0, MAX_TEXTO_GUARDADO),
  links: extrairLinks(conteudo),
  precos: extrairPrecos(conteudo),
  sinalDeCompra: temSinalDeCompra(conteudo),
})

/** Abre as páginas escolhidas de uma vez pelo Apify, guarda o texto e os links de cada uma e manda descrevê-las. */
export async function lerPaginasGoogle(tarefa: Tarefa) {
  const carga = tarefa.carga as unknown as CargaLeitura
  try {
    await executarLeitura(tarefa, carga)
  } catch (e) {
    if (!(e instanceof ErroTemporario)) {
      await marcarFalha(carga.paginaIds, e instanceof Error ? e.message : t("pesquisa.google.leituraFalhou"), "na_fila")
      await verificarFimDaLeitura(carga.buscaId, { sintetizar: !carga.semSintese })
    }
    throw e
  }
}

async function executarLeitura(tarefa: Tarefa, carga: CargaLeitura) {
  const paginas = (await db.select().from(paginasGoogle).where(and(eq(paginasGoogle.buscaId, carga.buscaId), inArray(paginasGoogle.id, carga.paginaIds)))).filter((p) => p.statusLeitura === "na_fila")
  if (paginas.length === 0) return

  // Página cujo texto já está guardado (a varredura ou uma leitura anterior a abriu) vai direto para a descrição, sem pagar a coleta
  // de novo. Isto vem antes do Apify para uma falha da coleta das outras nunca derrubar quem já está pronto.
  const abertas = paginas.filter((p) => p.texto)
  for (const p of abertas) {
    await db.update(paginasGoogle).set({ statusLeitura: "lendo", erro: null }).where(eq(paginasGoogle.id, p.id))
    await enfileirar("descrever_pagina_google", { paginaId: p.id, ...(carga.semSintese ? { semSintese: true } : {}) })
  }

  const aAbrir = paginas.filter((p) => !p.texto)
  if (aAbrir.length > 0) {
    const coleta = await abrirPaginasNoApify(tarefa, carga, aAbrir)
    for (const p of aAbrir) {
      const conteudo = coleta.textoDe(p.url)
      if (!conteudo) {
        await marcarFalha([p.id], coleta.falhouNoApify ? t("pesquisa.google.leituraFalhouNoApify") : t("pesquisa.google.paginaSemTexto"))
        continue
      }
      await db.update(paginasGoogle).set({ ...lidoDoTexto(conteudo), statusLeitura: "lendo", erro: null }).where(eq(paginasGoogle.id, p.id))
      // O print fica guardado antes de a descrição entrar na fila: com dois operários, ela podia começar antes dele e ler só o texto.
      await guardarCaptura(p, coleta.capturaDe(p.url))
      await enfileirar("descrever_pagina_google", { paginaId: p.id, ...(carga.semSintese ? { semSintese: true } : {}) })
    }
  }
  await verificarFimDaLeitura(carga.buscaId, { sintetizar: !carga.semSintese })
}

/**
 * Varredura barata: abre as páginas pelo Apify e guarda texto, links, preços, sinal de compra e o print da página, tudo lido por
 * código. Não chama modelo nem Jev e nunca dispara a síntese: a leitura funda é outro clique, com outro custo à vista. Uma página
 * que não abre falha sozinha; as outras seguem.
 */
export async function varrerPaginasGoogle(tarefa: Tarefa) {
  const carga = tarefa.carga as unknown as CargaLeitura
  try {
    await executarVarredura(tarefa, carga)
  } catch (e) {
    // Falha passageira volta para a fila e as páginas continuam `varrendo`; só a última tentativa as marca como falhadas.
    const ultima = e instanceof ErroTemporario ? e.contaTentativa && tarefa.tentativas >= tarefa.maxTentativas : true
    if (ultima) await marcarFalha(carga.paginaIds, e instanceof Error ? e.message : t("pesquisa.google.varreduraFalhou"), "varrendo")
    throw e
  }
}

async function executarVarredura(tarefa: Tarefa, carga: CargaLeitura) {
  const paginas = (await db.select().from(paginasGoogle).where(and(eq(paginasGoogle.buscaId, carga.buscaId), inArray(paginasGoogle.id, carga.paginaIds)))).filter((p) => p.statusLeitura === "varrendo")
  if (paginas.length === 0) return

  const coleta = await abrirPaginasNoApify(tarefa, carga, paginas)
  for (const p of paginas) {
    const conteudo = coleta.textoDe(p.url)
    if (!conteudo) {
      await marcarFalha([p.id], coleta.falhouNoApify ? t("pesquisa.google.varreduraFalhouNoApify") : t("pesquisa.google.paginaSemTexto"), "varrendo")
      continue
    }
    // Só se a página ainda está `varrendo`: se outro caminho a mudou enquanto o Apify abria (leitura funda, nova escolha), vale o dele.
    await db
      .update(paginasGoogle)
      .set({ ...lidoDoTexto(conteudo), varridaEm: new Date(), statusLeitura: "varrida", erro: null })
      .where(and(eq(paginasGoogle.id, p.id), eq(paginasGoogle.statusLeitura, "varrendo")))
    // O print serve mesmo que outro caminho tenha assumido a página enquanto o Apify abria (leitura funda): é a mesma página.
    await guardarCaptura(p, coleta.capturaDe(p.url))
  }
}

/** A tarefa que descreve uma página. A releitura (`reler`) leva também a leitura que a página tinha, para não perdê-la se falhar. */
interface CargaDescricao {
  paginaId?: string
  reler?: boolean
  leituraAnterior?: DescricaoPagina | null
  /** O fim da leitura não dispara a síntese da busca (quem pediu a leitura, o Funil, faz a própria). */
  semSintese?: boolean
}

/**
 * Descreve a página pelo modelo e, com o Jev, responde as perguntas fixas sobre ela. Os dois passos são seguros para repetir:
 * se a tarefa cair no meio, o que já foi pago não é pago de novo.
 *
 * Na releitura (`reler`) a leitura da página foi zerada e o texto guardado vale: só o modelo de leitura é chamado, nunca o Apify
 * nem o Jev, e o fim da leitura não dispara a síntese (a pessoa não pediu uma nova). Se a releitura esgota as tentativas, a página
 * volta a `lida` com a leitura de antes e o motivo vai para `erro`, em vez de ficar `falhou` sem leitura nenhuma.
 */
export async function descreverPaginaGoogle(tarefa: Tarefa) {
  const carga = tarefa.carga as CargaDescricao
  const { paginaId } = carga
  if (!paginaId) throw new Error(t("pesquisa.google.semPaginaId"))
  const [pagina] = await db.select().from(paginasGoogle).where(eq(paginasGoogle.id, paginaId))
  if (!pagina) throw new Error(t("pesquisa.google.paginaNaoEncontrada"))
  if (pagina.statusLeitura === "lida") return
  if (!pagina.texto) throw new Error(t("pesquisa.google.paginaSemTexto"))

  const releitura = carga.reler === true
  // A releitura nunca sintetiza; a leitura pedida sem síntese também não.
  const sintetizar = !releitura && !carga.semSintese
  let novaLeituraGravada = false
  try {
    // O markdown guardado traz os endereços inteiros: ao modelo e ao Jev vai a versão enxuta (o banco guarda a inteira).
    const texto = compactarMarkdown(pagina.texto)
    let leitura = pagina.leitura
    if (!leitura) {
      await conferirOrcamento(USD.descricaoDePagina)
      // Com print, o modelo lê texto e imagem na mesma chamada. Sem print (ou com o arquivo sumido), é a leitura só de texto de sempre.
      const captura = await lerCaptura(pagina.capturaCaminho)
      const prompt = montarPromptDaPagina({ url: pagina.url, titulo: pagina.titulo, texto: recortarTexto(texto) }, { comImagem: Boolean(captura) })
      const r = captura ? await gerarJsonComImagens(prompt, [captura]) : await gerarJson(prompt)
      const interpretada = interpretarDescricaoPagina(r.texto, { comImagem: Boolean(captura) })
      // O custo já foi gasto, então entra mesmo quando a resposta vem torta.
      await registrarCusto({ provedor: "openrouter", modelo: r.modelo, operacao: "ler_pagina_google", usd: r.usd, tokensEntrada: r.tokensEntrada, tokensSaida: r.tokensSaida })
      if (!interpretada.ok) throw new ErroTemporario(interpretada.erro)
      leitura = interpretada.descricao
      // O preço e a chamada de compra que a leitura achou (muitas vezes só na imagem) entram nos filtros da página, junto do que a
      // varredura leu do texto: os preços novos vão atrás dos antigos, sem repetir, e o sinal de compra só sobe, nunca desce.
      const precos = juntarPrecos(pagina.precos, precosDaLeitura(leitura))
      const sinalDeCompra = pagina.sinalDeCompra || leituraTemChamadaDeCompra(leitura)
      await db.update(paginasGoogle).set({ leitura, precos, sinalDeCompra }).where(eq(paginasGoogle.id, pagina.id))
      novaLeituraGravada = true
    }

    if (!releitura && !pagina.classificacao && (await obterSegredo("jev"))) {
      // O Jev recebe a descrição e o texto, nunca a posição no Google.
      const r = await chamarJev({ descricao: leitura, texto_da_pagina: recortarTexto(texto, 12_000) }, PERGUNTAS_DA_PAGINA)
      const labels: Record<string, { valor: string; confianca: number }> = {}
      for (const dim of Object.keys(PERGUNTAS_DA_PAGINA)) {
        const a = r.answers[dim]
        if (a?.type === "choice") labels[dim] = { valor: a.choice, confianca: Math.round(a.confidence * 1000) / 1000 }
        else if (a?.type === "noul") labels[dim] = { valor: a.noul ? "sim" : "nao", confianca: Math.round(a.confidence * 1000) / 1000 }
      }
      const rotulos = Object.entries(labels)
        .filter(([, l]) => l.confianca >= CONFIANCA_MINIMA_DO_ROTULO && l.valor !== "incerto")
        .map(([dim, l]) => `${dim}: ${l.valor}`)
      await db.update(paginasGoogle).set({ classificacao: { modelo: r.model ?? MODELO_JEV, labels }, rotulos }).where(eq(paginasGoogle.id, pagina.id))
      await registrarCusto({
        provedor: "jev",
        modelo: r.model ?? MODELO_JEV,
        operacao: "classificar_pagina_google",
        usd: r.usage.input_tokens * USD_POR_TOKEN_JEV,
        tokensEntrada: r.usage.input_tokens,
        tokensSaida: 0,
      })
    }
  } catch (e) {
    const ultimaTentativa = e instanceof ErroTemporario ? e.contaTentativa && tarefa.tentativas >= tarefa.maxTentativas : true
    if (ultimaTentativa) {
      const motivo = e instanceof Error ? e.message : t("pesquisa.google.leituraFalhou")
      // Só se devolve a leitura de antes quando nenhuma leitura nova existe (nem desta tentativa, nem de uma anterior que caiu no fim).
      if (releitura && carga.leituraAnterior && !novaLeituraGravada && !pagina.leitura) {
        await db.update(paginasGoogle).set({ leitura: carga.leituraAnterior, statusLeitura: "lida", erro: t("pesquisa.google.releituraFalhou", { motivo }) }).where(eq(paginasGoogle.id, pagina.id))
      } else {
        await marcarFalha([pagina.id], motivo)
      }
      await verificarFimDaLeitura(pagina.buscaId, { sintetizar })
    }
    throw e
  }

  await db.update(paginasGoogle).set({ statusLeitura: "lida", erro: null }).where(eq(paginasGoogle.id, pagina.id))
  await verificarFimDaLeitura(pagina.buscaId, { sintetizar })
}

/**
 * Quando nenhuma página está mais esperando nem sendo lida, a síntese começa (uma vez só).
 * A síntese precisa de ao menos duas páginas lidas: com uma só, não há o que comparar.
 * `sintetizar: false` é o fim de uma releitura (reler não é pedir uma síntese nova, e quem quiser a refaz pelo botão) ou de uma leitura
 * pedida sem síntese (o Funil faz a própria).
 */
export async function verificarFimDaLeitura(buscaId: string, { sintetizar = true }: { sintetizar?: boolean } = {}) {
  if (!sintetizar) return
  const paginas = await db.select({ status: paginasGoogle.statusLeitura }).from(paginasGoogle).where(eq(paginasGoogle.buscaId, buscaId))
  if (paginas.some((p) => p.status === "na_fila" || p.status === "lendo")) return
  const lidas = paginas.filter((p) => p.status === "lida").length
  if (lidas < 2) return
  // O "UPDATE ... WHERE" garante que só uma das tarefas que terminam ao mesmo tempo dispare a síntese.
  const [pegou] = await db
    .update(buscasGoogle)
    .set({ sinteseStatus: "gerando", sinteseErro: null, atualizadoEm: new Date() })
    .where(and(eq(buscasGoogle.id, buscaId), inArray(buscasGoogle.sinteseStatus, ["nenhuma", "falhou"])))
    .returning({ id: buscasGoogle.id })
  // Cada tentativa da síntese é paga (o modelo forte): no máximo 2.
  if (pegou) await enfileirar("sintetizar_google", { buscaId }, { maxTentativas: 2 })
}
