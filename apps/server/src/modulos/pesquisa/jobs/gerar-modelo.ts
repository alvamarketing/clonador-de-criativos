import { and, eq } from "drizzle-orm"
import { config } from "../../../config"
import { db } from "../../../db"
import { t } from "../../../i18n"
import { gerarSintese } from "../../../providers/openrouter"
import { ErroTemporario, type Tarefa } from "../../../queue"
import { contarPadroes, PAGINAS_MINIMAS_DO_MODELO, USD, type ClassificacaoDaPagina } from "../google"
import { interpretarModelo, montarPromptDoModelo } from "../modelo-pagina"
import { buscasGoogle, paginasGoogle } from "../schema"
import { conferirOrcamento, registrarCusto } from "./google-comum"

/**
 * Junta as descrições das páginas lidas no Modelo de página: o roteiro de uma landing nova, os ângulos de copy, as frases de
 * referência e o que ninguém faz. É uma chamada só ao modelo forte (o mesmo da síntese), de no máximo 2 tentativas, e só nasce do
 * clique da pessoa. As contagens são feitas aqui, em código; o modelo escreve, e o código confere as frases e as citações.
 */
export async function gerarModeloGoogle(tarefa: Tarefa) {
  const { buscaId } = tarefa.carga as { buscaId?: string }
  if (!buscaId) throw new Error(t("pesquisa.google.semBuscaId"))
  try {
    await executar(buscaId)
  } catch (e) {
    // Só a última tentativa marca a falha: enquanto houver tentativa, a busca continua `gerando`.
    const ultima = e instanceof ErroTemporario ? e.contaTentativa && tarefa.tentativas >= tarefa.maxTentativas : true
    if (ultima) {
      await db
        .update(buscasGoogle)
        .set({ modeloStatus: "falhou", modeloErro: e instanceof Error ? e.message : t("pesquisa.google.modeloFalhou"), atualizadoEm: new Date() })
        .where(eq(buscasGoogle.id, buscaId))
    }
    throw e
  }
}

async function executar(buscaId: string) {
  const [busca] = await db.select().from(buscasGoogle).where(eq(buscasGoogle.id, buscaId))
  if (!busca) throw new Error(t("pesquisa.google.naoEncontrada"))
  const paginas = (await db.select().from(paginasGoogle).where(and(eq(paginasGoogle.buscaId, buscaId), eq(paginasGoogle.statusLeitura, "lida"))))
    .sort((a, b) => a.posicao - b.posicao)
    .filter((p) => p.leitura)
    // O prompt cresce com cada página: as 20 mais bem colocadas no Google bastam (e mantêm o custo perto da estimativa).
    .slice(0, 20)
  if (paginas.length < PAGINAS_MINIMAS_DO_MODELO) throw new Error(t("pesquisa.google.poucasPaginasModelo"))

  await conferirOrcamento(USD.modelo)
  const paraOModelo = paginas.map((p) => ({ posicao: p.posicao, dominio: p.dominio, url: p.url, tipo: p.tipo, descricao: p.leitura! }))
  const prompt = montarPromptDoModelo({
    termo: busca.termo,
    pais: busca.pais,
    paginas: paraOModelo,
    contagens: contarPadroes(paginas.map((p) => ({ posicao: p.posicao, classificacao: p.classificacao as ClassificacaoDaPagina | null }))),
  })
  const r = await gerarSintese(prompt)
  // O custo já foi gasto, então entra a cada tentativa, mesmo quando a resposta vem torta.
  await registrarCusto({ provedor: "openrouter", modelo: r.modelo, operacao: "modelo_pagina_google", usd: r.usd, tokensEntrada: r.tokensEntrada, tokensSaida: r.tokensSaida })

  const interpretada = interpretarModelo(r.texto, { paginas: paraOModelo, modelo: r.modelo || config.openrouter.modeloSintese })
  if (!interpretada.ok) throw new ErroTemporario(interpretada.erro)
  await db.update(buscasGoogle).set({ modelo: interpretada.modelo, modeloStatus: "pronto", modeloErro: null, atualizadoEm: new Date() }).where(eq(buscasGoogle.id, buscaId))
}
