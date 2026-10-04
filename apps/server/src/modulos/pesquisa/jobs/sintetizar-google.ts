import { and, eq } from "drizzle-orm"
import { db } from "../../../db"
import { t } from "../../../i18n"
import { gerarSintese } from "../../../providers/openrouter"
import { ErroTemporario, type Tarefa } from "../../../queue"
import { config } from "../../../config"
import { contarPadroes, USD, type ClassificacaoDaPagina } from "../google"
import { interpretarSintese, montarPromptDaSintese } from "../sintese"
import { buscasGoogle, paginasGoogle } from "../schema"
import { conferirOrcamento, registrarCusto } from "./google-comum"

/**
 * Junta as páginas lidas numa conclusão: o que as bem posicionadas têm em comum, como montam a oferta, que provas e objeções
 * aparecem e o que ninguém faz. A contagem é feita aqui, em código; o modelo forte só escreve a leitura delas.
 */
export async function sintetizarGoogle(tarefa: Tarefa) {
  const { buscaId } = tarefa.carga as { buscaId?: string }
  if (!buscaId) throw new Error(t("pesquisa.google.semBuscaId"))
  try {
    await executar(buscaId)
  } catch (e) {
    const ultima = e instanceof ErroTemporario ? e.contaTentativa && tarefa.tentativas >= tarefa.maxTentativas : true
    if (ultima) {
      await db
        .update(buscasGoogle)
        .set({ sinteseStatus: "falhou", sinteseErro: e instanceof Error ? e.message : t("pesquisa.google.sinteseFalhou"), atualizadoEm: new Date() })
        .where(eq(buscasGoogle.id, buscaId))
    }
    throw e
  }
}

async function executar(buscaId: string) {
  const [busca] = await db.select().from(buscasGoogle).where(eq(buscasGoogle.id, buscaId))
  if (!busca) throw new Error(t("pesquisa.google.naoEncontrada"))
  const paginas = (await db.select().from(paginasGoogle).where(and(eq(paginasGoogle.buscaId, buscaId), eq(paginasGoogle.statusLeitura, "lida")))).sort((a, b) => a.posicao - b.posicao).filter((p) => p.leitura)
  if (paginas.length < 2) throw new Error(t("pesquisa.google.poucasPaginas"))

  await conferirOrcamento(USD.sintese)
  const prompt = montarPromptDaSintese({
    termo: busca.termo,
    pais: busca.pais,
    paginas: paginas.map((p) => ({ posicao: p.posicao, dominio: p.dominio, tipo: p.tipo, descricao: p.leitura! })),
    contagens: contarPadroes(paginas.map((p) => ({ posicao: p.posicao, classificacao: p.classificacao as ClassificacaoDaPagina | null }))),
    anunciosPagos: busca.anunciosPagos,
  })
  const r = await gerarSintese(prompt)
  await registrarCusto({ provedor: "openrouter", modelo: r.modelo, operacao: "sintese_google", usd: r.usd, tokensEntrada: r.tokensEntrada, tokensSaida: r.tokensSaida })

  const interpretada = interpretarSintese(r.texto, { paginasLidas: paginas.length, paginas: paginas.map((p, i) => ({ indice: i + 1, posicao: p.posicao, dominio: p.dominio, url: p.url })), anunciosPagos: Math.min(busca.anunciosPagos.length, 12), modelo: r.modelo || config.openrouter.modeloSintese })
  if (!interpretada.ok) throw new ErroTemporario(interpretada.erro)
  await db.update(buscasGoogle).set({ sintese: interpretada.sintese, sinteseStatus: "pronta", sinteseErro: null, atualizadoEm: new Date() }).where(eq(buscasGoogle.id, buscaId))
}
