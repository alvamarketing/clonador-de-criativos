import { eq, sql } from "drizzle-orm"
import { orcamentoUsdDia } from "../../../ajustes"
import { coletaJaCobrada } from "./custos-coleta"
import { db } from "../../../db"
import { custos, tarefas } from "../../../db/schema"
import { t } from "../../../i18n"
import { sincronizarSemFalhar } from "../etiquetas"
import { acompanhados, perfis, publicacoes } from "../schema"
import { baixarItens, esperarColeta } from "../../../providers/apify"
import { baixarSeguro, caminhoSeguro } from "../../../midia"
import { projetoAtual } from "../../../projeto-atual"
import { enfileirar, ErroTemporario, type Tarefa } from "../../../queue"
import { gastoDoDia } from "../../../custos"
import { ehPlataforma, redeDe, type Plataforma } from "../redes"
import type { DadosDaConta } from "../redes/tipos"

interface Carga {
  perfilId: string
  usuario: string
  /** Sem ela, é Instagram (tarefas criadas antes de existirem as outras redes). */
  plataforma?: Plataforma
  limite: number
  tetoUsd: number
  /** Só publicações a partir desta data (atualização). ISO. */
  desde?: string | null
  /** Guardados assim que as coletas começam: se o servidor cair, a tarefa retoma as mesmas em vez de pagar outras. */
  runId?: string
  runIdConta?: string
}

/** Nome que o Apify dá ao ator, para o registro de custos. */
const MODELO: Record<Plataforma, string> = {
  instagram: "instagram-post-scraper",
  tiktok: "tiktok-profile-scraper",
  facebook: "facebook-posts-scraper",
  youtube: "youtube-channel-scraper",
}

const MAX_FOTO = 5 * 1024 * 1024

/** Guarda a foto de perfil na máquina. Falha aqui nunca derruba a coleta: a tela cai nas iniciais. */
async function guardarFoto(plataforma: Plataforma, usuario: string, fotoUrl: string): Promise<string | null> {
  const relativo = `fotos/${plataforma}/${usuario}.jpg`
  try {
    await baixarSeguro(fotoUrl, caminhoSeguro(relativo), MAX_FOTO)
    return relativo
  } catch {
    return null
  }
}

export async function coletarPerfil(tarefa: Tarefa) {
  const carga = tarefa.carga as unknown as Carga
  const [perfil] = await db.select().from(perfis).where(eq(perfis.id, carga.perfilId))
  if (!perfil) throw new Error(t("pesquisa.perfis.naoEncontrado"))
  const plataforma: Plataforma = ehPlataforma(perfil.plataforma) ? perfil.plataforma : "instagram"
  const rede = redeDe(plataforma)
  const desde = carga.desde ? new Date(carga.desde) : null
  const atualizacao = desde !== null

  let { runId, runIdConta } = carga
  if (!runId) {
    const gasto = await gastoDoDia()
    const limiteDoDia = await orcamentoUsdDia()
    const estimativa = rede.estimar(carga.limite, atualizacao).coletaUsd
    if (gasto + estimativa > limiteDoDia) {
      throw new ErroTemporario(
        t("nucleo.fila.orcamentoAtingido", { gasto: gasto.toFixed(3), limite: limiteDoDia.toFixed(3) }),
        3600,
        false,
      )
    }
    const execucao = await rede.iniciar({ usuario: carga.usuario, limite: carga.limite, desde, tetoUsd: carga.tetoUsd })
    runId = execucao.id
    if (rede.iniciarConta) {
      // Seguidores e foto vêm de uma coleta à parte. Se ela não começar, a coleta das publicações segue sem eles.
      try {
        runIdConta = (await rede.iniciarConta(carga.usuario)).id
      } catch {
        runIdConta = undefined
      }
    }
    await db
      .update(tarefas)
      .set({ carga: { ...carga, runId, runIdConta } })
      .where(eq(tarefas.id, tarefa.id))
  }

  let dadosDaConta: DadosDaConta = { nome: null, fotoUrl: null, seguidores: null }
  if (runIdConta && rede.normalizarConta) {
    const fimConta = await esperarColeta(runIdConta)
    if (fimConta.status === "SUCCEEDED") {
      dadosDaConta = rede.normalizarConta(await baixarItens(fimConta.defaultDatasetId, 1))
    }
    if (!(await coletaJaCobrada(runIdConta))) {
      await db.insert(custos).values({
        espacoId: projetoAtual(),
        provedor: "apify",
        modelo: `${plataforma}-profile-scraper`,
        operacao: `coletar:${runIdConta}`,
        usd: (fimConta.usageTotalUsd || rede.usdConta).toFixed(6),
      })
    }
  }

  const fim = await esperarColeta(runId)
  const linhas = fim.status === "FAILED" ? [] : await baixarItens(fim.defaultDatasetId, carga.limite)
  const coletada = rede.normalizar(linhas)
  const coletadas = coletada.publicacoes
  if (coletadas.length === 0 && (!atualizacao || fim.status === "FAILED")) {
    throw new Error(
      coletada.erros[0]
        ? t("pesquisa.coleta.erroDoAtor", { erro: coletada.erros[0] })
        : fim.status === "FAILED"
          ? t("pesquisa.coleta.falhouNoApify")
          : t("pesquisa.coleta.semPublicacoes"),
    )
  }

  if (!(await coletaJaCobrada(runId))) {
    await db.insert(custos).values({
      espacoId: projetoAtual(),
      provedor: "apify",
      modelo: MODELO[plataforma],
      operacao: `coletar:${runId}`,
      // Se o Apify ainda não fechou a conta, registra a estimativa (mais alta) em vez de zero.
      usd: (fim.usageTotalUsd || rede.estimar(carga.limite, atualizacao).coletaUsd - rede.usdConta).toFixed(6),
    })
  }

  const nome = coletada.conta.nome ?? dadosDaConta.nome ?? perfil.nome
  const seguidores = dadosDaConta.seguidores ?? coletada.conta.seguidores
  const fotoUrl = dadosDaConta.fotoUrl ?? coletada.conta.fotoUrl
  const fotoCaminho = fotoUrl ? await guardarFoto(plataforma, carga.usuario, fotoUrl) : null
  const agora = new Date()
  await db
    .update(perfis)
    .set({
      nome,
      ...(seguidores !== null ? { seguidores, seguidoresEm: agora } : {}),
      ...(fotoCaminho ? { fotoCaminho } : {}),
      coletadoEm: agora,
    })
    .where(eq(perfis.id, perfil.id))
  if (fotoCaminho && perfil.acompanhadoId) {
    // A primeira foto que chegar vira a do acompanhado; as outras redes não a trocam.
    await db
      .update(acompanhados)
      .set({ fotoCaminho })
      .where(sql`${acompanhados.id} = ${perfil.acompanhadoId} and ${acompanhados.fotoCaminho} is null`)
  }

  for (const c of coletadas) {
    const [pub] = await db
      .insert(publicacoes)
      .values({
        espacoId: projetoAtual(),
        perfilId: perfil.id,
        externoId: c.externoId,
        formato: c.formato,
        url: c.url,
        publicadoEm: c.publicadoEm,
        legenda: c.legenda,
        curtidas: c.curtidas,
        comentarios: c.comentarios,
        alcance: c.alcance,
        seguidoresNaColeta: seguidores,
        duracaoSeg: c.duracaoSeg,
        slides: c.slides,
        statusLeitura: c.lerPossivel ? "pendente" : "sem_leitor",
      })
      .onConflictDoUpdate({
        target: [publicacoes.perfilId, publicacoes.externoId],
        set: {
          curtidas: c.curtidas,
          comentarios: c.comentarios,
          alcance: c.alcance,
          legenda: c.legenda,
          ...(seguidores !== null ? { seguidoresNaColeta: seguidores } : {}),
          // Publicação que não tinha como ser lida (coletada antes de a leitura existir para o formato) volta para a fila.
          statusLeitura: sql`case when ${c.lerPossivel} and ${publicacoes.statusLeitura} = 'sem_leitor' then 'pendente' else ${publicacoes.statusLeitura} end`,
        },
      })
      .returning()
    const falta =
      !pub!.capaCaminho ||
      (c.formato === "video" && c.videoUrl !== null && !pub!.midiaCaminho) ||
      (c.formato === "carrossel" && c.laminasUrls.length > 0 && pub!.laminasCaminhos.length === 0)
    if (falta && (c.capaUrl || c.videoUrl || c.laminasUrls.length > 0)) {
      // Os endereços da mídia expiram, então a baixada entra na fila agora, com os endereços na própria tarefa.
      await enfileirar("baixar_midia", {
        perfilId: perfil.id,
        publicacaoId: pub!.id,
        capaUrl: c.capaUrl,
        videoUrl: c.videoUrl,
        laminasUrls: c.laminasUrls,
      })
    } else if (c.lerPossivel && (pub!.statusLeitura === "pendente" || pub!.statusLeitura === "falhou")) {
      // A mídia já está aqui e a leitura ficou pendente: não precisa baixar de novo.
      await enfileirar("ler_publicacao", { perfilId: perfil.id, publicacaoId: pub!.id })
    }
  }
  // A conta nova (ou o nome que a coleta trouxe) entra numa etiqueta. Falha aqui nunca derruba a coleta.
  await sincronizarSemFalhar()
}
