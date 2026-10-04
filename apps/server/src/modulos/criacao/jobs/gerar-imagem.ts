import { and, eq, sql } from "drizzle-orm"
import { mkdir, writeFile } from "node:fs/promises"
import { orcamentoUsdDia } from "../../../ajustes"
import { config } from "../../../config"
import { db } from "../../../db"
import { doProjeto, projetoAtual } from "../../../projeto-atual"
import { cloneImagens, clones, marcas, materiais } from "../schema"
import { custos, tarefas } from "../../../db/schema"
import { publicacoes } from "../../pesquisa/schema"
import { estimarGeracao, obterGerador, type Referencia } from "../geracao/geradores"
import { montarPromptClone } from "../geracao/prompt"
import { laminasOriginais, totalDeLaminas } from "../geracao/referencia"
import { caminhoSeguro } from "../../../midia"
import { enfileirar, ErroTemporario, type Tarefa } from "../../../queue"
import { gastoDoDia } from "../../../custos"
import { t } from "../../../i18n"

const EXTENSAO: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" }

/** Arquivo da referência para a lâmina `n`: a própria lâmina do carrossel ou, na imagem única, a capa. */
export function arquivoDaReferencia(pub: typeof publicacoes.$inferSelect, n: number): string | null {
  if (pub.formato === "carrossel" && pub.laminasCaminhos.length > 0) return pub.laminasCaminhos[n - 1] ?? null
  return n === 1 ? pub.capaCaminho : null
}

/** Fecha o clone quando não resta imagem na fila: pronto se alguma saiu, erro se nenhuma. */
async function fecharSeAcabou(cloneId: string) {
  const imagens = await db.select().from(cloneImagens).where(and(eq(cloneImagens.cloneId, cloneId), doProjeto(cloneImagens.espacoId)))
  if (imagens.some((i) => i.status === "pendente" || i.status === "gerando")) return
  const prontas = imagens.filter((i) => i.status === "pronta").length
  await db
    .update(clones)
    .set({
      status: prontas > 0 ? "pronto" : "erro",
      erro: prontas > 0 ? null : (imagens.find((i) => i.erro)?.erro ?? t("criacao.clones.nenhumaImagem")),
      atualizadoEm: sql`now()`,
    })
    .where(and(eq(clones.id, cloneId), doProjeto(clones.espacoId)))
}

/** Roda dentro do projeto da tarefa (a fila abre o contexto): tudo o que lê, grava e enfileira aqui é desse projeto. */
export async function gerarImagemDoClone(tarefa: Tarefa) {
  const carga = tarefa.carga as { cloneId?: string; lamina?: number; execId?: string }
  const { cloneId, lamina } = carga
  if (!cloneId || !lamina) throw new Error(t("criacao.tarefa.semCloneOuLamina"))
  const [clone] = await db.select().from(clones).where(and(eq(clones.id, cloneId), doProjeto(clones.espacoId)))
  const [imagem] = await db
    .select()
    .from(cloneImagens)
    .where(and(eq(cloneImagens.cloneId, cloneId), eq(cloneImagens.lamina, lamina), doProjeto(cloneImagens.espacoId)))
  if (!clone || !imagem) throw new Error(t("criacao.tarefa.cloneOuImagemNaoEncontrados"))
  if (imagem.status === "pronta") return

  const gerador = obterGerador(clone.gerador)
  const situacao = await gerador.situacao()
  if (!situacao.configurado) throw new Error(situacao.motivo ?? t("criacao.gerador.naoConfigurado"))
  const um = estimarGeracao(gerador, clone.qualidade, 1)
  if (gerador.unidade === "usd") {
    const gasto = await gastoDoDia()
    const limiteDoDia = await orcamentoUsdDia()
    if (gasto + um.total > limiteDoDia) {
      throw new ErroTemporario(t("criacao.tarefa.orcamentoAtingido", { gasto: gasto.toFixed(3), limite: limiteDoDia.toFixed(3) }), 3600, false)
    }
  }

  const [pub] = await db.select().from(publicacoes).where(and(eq(publicacoes.id, clone.publicacaoId), doProjeto(publicacoes.espacoId)))
  const [marca] = await db.select().from(marcas).where(and(eq(marcas.id, clone.marcaId), doProjeto(marcas.espacoId)))
  if (!pub || !marca) throw new Error(t("criacao.tarefa.referenciaOuMarcaNaoEncontradas"))
  const material = await db.select().from(materiais).where(and(eq(materiais.marcaId, marca.id), doProjeto(materiais.espacoId)))

  const incluidas = clone.plano.filter((l) => l.incluir).map((l) => l.n)
  const primeira = Math.min(...incluidas)
  const [ancora] =
    lamina === primeira
      ? []
      : await db
          .select()
          .from(cloneImagens)
          .where(and(eq(cloneImagens.cloneId, cloneId), eq(cloneImagens.lamina, primeira), eq(cloneImagens.status, "pronta"), doProjeto(cloneImagens.espacoId)))

  await db
    .update(cloneImagens)
    .set({ status: "gerando", erro: null, atualizadoEm: sql`now()` })
    .where(and(eq(cloneImagens.id, imagem.id), doProjeto(cloneImagens.espacoId)))

  try {
    const logo = material.find((m) => m.tipo === "logo")
    const fotos = material.filter((m) => m.tipo === "foto" || m.tipo === "produto").slice(0, 2)
    const total = totalDeLaminas(pub)
    // A imagem do post original NÃO vai ao gerador: a peça nasce da ideia, do texto novo e da marca, para não virar cópia.
    const referencias: Referencia[] = []
    if (logo) referencias.push({ rotulo: "Logo da marca", caminho: logo.caminho })
    for (const f of fotos) referencias.push({ rotulo: "Foto da marca", caminho: f.caminho })
    if (ancora?.caminho) referencias.push({ rotulo: "Lâmina já criada", caminho: ancora.caminho })
    const plano = clone.plano.find((l) => l.n === lamina)

    const r = await gerador.gerar({
      nivel: clone.qualidade,
      proporcao: clone.proporcao,
      referencias,
      tetoPorImagem: um.porImagem,
      chaveDeIdempotencia: `clone-${cloneId}-${lamina}-${tarefa.id}`,
      retomarDe: carga.execId,
      // Guarda o identificador na tarefa: se o servidor cair, a retomada acompanha a mesma geração em vez de pagar outra.
      aoEnviar: async (id) => {
        await db.update(tarefas).set({ carga: { ...carga, execId: id } }).where(eq(tarefas.id, tarefa.id))
      },
      prompt: montarPromptClone({
        marca: { nome: marca.nome, oQueVende: marca.oQueVende, publico: marca.publico, oferta: marca.oferta, tom: marca.tom, cores: marca.cores },
        texto: plano?.texto ?? "",
        lamina,
        total,
        papel: laminasOriginais(pub).find((l) => l.n === lamina)?.papel || undefined,
        proporcao: clone.proporcao,
        temLogo: Boolean(logo),
        temFotos: fotos.length > 0,
        temAncora: Boolean(ancora?.caminho),
        ordemDasImagens: referencias.map((x) => x.rotulo),
      }),
    })

    const relativo = `clones/${cloneId}/${String(lamina).padStart(2, "0")}.${EXTENSAO[r.mime] ?? "png"}`
    await mkdir(caminhoSeguro(`clones/${cloneId}`), { recursive: true })
    await writeFile(caminhoSeguro(relativo), r.bytes)
    await db.transaction(async (tx) => {
      await tx
        .update(cloneImagens)
        .set({
          status: "pronta",
          caminho: relativo,
          modelo: r.modelo,
          texto: plano?.texto ?? "",
          usd: r.custo.toFixed(6),
          custoUnidade: gerador.unidade,
          aprovada: false,
          erro: null,
          atualizadoEm: sql`now()`,
        })
        .where(and(eq(cloneImagens.id, imagem.id), doProjeto(cloneImagens.espacoId)))
      await tx.insert(custos).values({
        espacoId: projetoAtual(),
        provedor: gerador.id,
        modelo: r.modelo,
        operacao: "gerar_imagem",
        tokensEntrada: r.tokensEntrada,
        usd: gerador.unidade === "usd" ? r.custo.toFixed(6) : "0",
        creditos: gerador.unidade === "creditos" ? r.custo.toFixed(2) : null,
      })
    })
  } catch (e) {
    const temporario = e instanceof ErroTemporario
    const mensagem = e instanceof Error ? e.message : String(e)
    // Erro passageiro volta para a fila; só marca falha quando é definitivo ou as tentativas acabaram.
    const ultima = tarefa.tentativas >= tarefa.maxTentativas
    await db
      .update(cloneImagens)
      .set({ status: temporario && !ultima ? "pendente" : "falhou", erro: mensagem, atualizadoEm: sql`now()` })
      .where(and(eq(cloneImagens.id, imagem.id), doProjeto(cloneImagens.espacoId)))
    if (!temporario || ultima) await fecharSeAcabou(cloneId)
    throw e
  }

  // A primeira lâmina define o estilo. Com ela pronta, as outras podem sair (em paralelo).
  if (lamina === primeira) {
    const restantes = await db
      .select({ lamina: cloneImagens.lamina })
      .from(cloneImagens)
      .where(and(eq(cloneImagens.cloneId, cloneId), eq(cloneImagens.status, "pendente"), doProjeto(cloneImagens.espacoId)))
    for (const x of restantes.filter((y) => y.lamina !== primeira)) {
      await enfileirar("gerar_imagem", { cloneId, lamina: x.lamina })
    }
  }
  await fecharSeAcabou(cloneId)
}
