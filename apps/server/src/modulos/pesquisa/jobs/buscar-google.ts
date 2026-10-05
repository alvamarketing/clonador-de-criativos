import { and, eq, isNull } from "drizzle-orm"
import { db } from "../../../db"
import { tarefas } from "../../../db/schema"
import { t } from "../../../i18n"
import { baixarItens, esperarColeta } from "../../../providers/apify"
import { chamarJev, MODELO_JEV, USD_POR_TOKEN_JEV } from "../../../providers/jev"
import { enfileirar, ErroTemporario, type Tarefa } from "../../../queue"
import { obterSegredo } from "../../../segredos"
import {
  PAGINAS_ESCOLHIDAS_PADRAO,
  consultaParaOGoogle,
  ehRedeSocial,
  escolhaInicial,
  estimarBuscaGoogle,
  normalizarBusca,
  paginasDeResultados,
  type PaisBusca,
} from "../google"
import { sincronizarSemFalhar } from "../etiquetas"
import { TIPOS_DE_PAGINA, type TipoDePagina } from "../google-tipos"
import { perguntaDoTipo } from "../perguntas-pagina"
import { iniciarBuscaGoogle } from "../providers/apify-google"
import { buscasGoogle, paginasGoogle } from "../schema"
import { coletaJaCobrada } from "./custos-coleta"
import { conferirOrcamento, registrarCusto } from "./google-comum"

interface Carga {
  buscaId: string
  tetoUsd: number
  /** Guardado assim que a busca começa: se o servidor cair, a tarefa retoma a mesma busca em vez de pagar outra. */
  runId?: string
}

async function falhar(buscaId: string, erro: string): Promise<never> {
  await db.update(buscasGoogle).set({ status: "falhou", erro, atualizadoEm: new Date() }).where(eq(buscasGoogle.id, buscaId))
  throw new Error(erro)
}

/** Busca a palavra no Google pelo Apify, guarda as páginas que aparecem e manda classificar cada uma pelo tipo. */
export async function buscarGoogle(tarefa: Tarefa) {
  const carga = tarefa.carga as unknown as Carga
  try {
    await executarBusca(tarefa, carga)
  } catch (e) {
    // Falha que não se resolve sozinha (chave recusada, sem crédito): a busca mostra o motivo em vez de ficar buscando.
    if (!(e instanceof ErroTemporario)) {
      await db
        .update(buscasGoogle)
        .set({ status: "falhou", erro: e instanceof Error ? e.message : t("pesquisa.google.buscaFalhou"), atualizadoEm: new Date() })
        .where(eq(buscasGoogle.id, carga.buscaId))
    }
    throw e
  }
}

async function executarBusca(tarefa: Tarefa, carga: Carga) {
  const [busca] = await db.select().from(buscasGoogle).where(eq(buscasGoogle.id, carga.buscaId))
  if (!busca) throw new Error(t("pesquisa.google.naoEncontrada"))
  if (busca.status === "buscado") return

  const estimativa = estimarBuscaGoogle(busca.resultados, busca.comAnuncios)
  let runId = carga.runId
  if (!runId) {
    await conferirOrcamento(estimativa.totalUsd)
    const execucao = await iniciarBuscaGoogle({
      termo: consultaParaOGoogle(busca.termo, busca.pais, busca.tiraRuido),
      pais: busca.pais as PaisBusca,
      paginas: paginasDeResultados(busca.resultados),
      comAnuncios: busca.comAnuncios,
      tetoUsd: carga.tetoUsd,
    })
    runId = execucao.id
    await db.update(tarefas).set({ carga: { ...carga, runId } }).where(eq(tarefas.id, tarefa.id))
  }

  const fim = await esperarColeta(runId)
  const linhas = fim.status === "FAILED" ? [] : await baixarItens(fim.defaultDatasetId, 30)

  if (!(await coletaJaCobrada(runId))) {
    // Se o Apify ainda não fechou a conta, registra a estimativa (mais alta) em vez de zero.
    await registrarCusto({ provedor: "apify", modelo: "google-search-scraper", operacao: `coletar:${runId}`, usd: fim.usageTotalUsd || estimativa.totalUsd })
  }

  if (fim.status === "FAILED") await falhar(busca.id, t("pesquisa.google.buscaFalhouNoApify"))
  const { paginas, anuncios } = normalizarBusca(linhas, busca.resultados)
  if (paginas.length === 0) await falhar(busca.id, t("pesquisa.google.semResultados"))

  await db
    .insert(paginasGoogle)
    .values(
      paginas.map((p) => ({
        buscaId: busca.id,
        posicao: p.posicao,
        url: p.url,
        dominio: p.dominio,
        titulo: p.titulo,
        trecho: p.trecho,
        // Rede social não precisa de IA para ser classificada.
        ...(ehRedeSocial(p.dominio) ? { tipo: "rede_social" as const, tipoConfianca: 1 } : {}),
      })),
    )
    .onConflictDoNothing()
  await db.update(buscasGoogle).set({ status: "buscado", erro: null, anunciosPagos: anuncios, atualizadoEm: new Date() }).where(eq(buscasGoogle.id, busca.id))
  await enfileirar("classificar_resultados_google", { buscaId: busca.id })
}

/** Confiança abaixo disto: o tipo fica em branco e a página não entra na escolha automática. */
const CONFIANCA_MINIMA_DO_TIPO = 0.5

/**
 * Classifica cada página pelo tipo (vende, captura, conteúdo...) só pelo que o Google mostra, e marca para leitura as que vendem.
 * Sem a chave do Jev, não há tipo: ficam marcadas as primeiras páginas que não são rede social.
 */
export async function classificarResultadosGoogle(tarefa: Tarefa) {
  const { buscaId } = tarefa.carga as { buscaId?: string }
  if (!buscaId) throw new Error(t("pesquisa.google.semBuscaId"))
  const jev = Boolean(await obterSegredo("jev"))
  const [busca] = await db.select({ termo: buscasGoogle.termo }).from(buscasGoogle).where(eq(buscasGoogle.id, buscaId))
  if (!busca) throw new Error(t("pesquisa.google.naoEncontrada"))

  if (jev) {
    const pendentes = await db
      .select()
      .from(paginasGoogle)
      .where(and(eq(paginasGoogle.buscaId, buscaId), isNull(paginasGoogle.tipo)))
      .orderBy(paginasGoogle.posicao)
    for (const p of pendentes) {
      // O Jev não recebe a posição: classifica sem saber se a página está bem colocada.
      const r = await chamarJev({ busca: busca.termo, endereco: p.url, dominio: p.dominio, titulo: p.titulo, trecho_do_google: p.trecho }, perguntaDoTipo(busca.termo))
      const a = r.answers.tipo
      const tipo = a?.type === "choice" && a.confidence >= CONFIANCA_MINIMA_DO_TIPO && (TIPOS_DE_PAGINA as readonly string[]).includes(a.choice) ? (a.choice as TipoDePagina) : null
      await db.update(paginasGoogle).set({ tipo, tipoConfianca: a?.type === "choice" ? Math.round(a.confidence * 1000) / 1000 : null }).where(eq(paginasGoogle.id, p.id))
      await registrarCusto({
        provedor: "jev",
        modelo: r.model ?? MODELO_JEV,
        operacao: "classificar_resultado_google",
        usd: r.usage.input_tokens * USD_POR_TOKEN_JEV,
        tokensEntrada: r.usage.input_tokens,
        tokensSaida: 0,
      })
    }
  }

  const todas = await db.select().from(paginasGoogle).where(eq(paginasGoogle.buscaId, buscaId)).orderBy(paginasGoogle.posicao)
  let escolhidas = escolhaInicial(todas)
  if (escolhidas.length === 0) {
    // Nenhuma classificada como página que vende (ou sem Jev): as primeiras que não são rede social.
    escolhidas = todas
      .filter((p) => p.tipo !== "rede_social" && p.tipo !== "marketplace" && p.tipo !== "comparador" && p.tipo !== "fora_do_assunto")
      .slice(0, PAGINAS_ESCOLHIDAS_PADRAO / 2)
      .map((p) => p.id)
  }
  for (const p of todas) {
    if (p.statusLeitura !== "nao_lida") continue
    await db.update(paginasGoogle).set({ escolhida: escolhidas.includes(p.id) }).where(eq(paginasGoogle.id, p.id))
  }
  // Com o tipo de cada página decidido, os domínios dos negócios viram etiqueta. Falha aqui nunca derruba a classificação.
  await sincronizarSemFalhar()
}
