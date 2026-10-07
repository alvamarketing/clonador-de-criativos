import { randomUUID } from "node:crypto"
import { and, eq, inArray, isNull } from "drizzle-orm"
import { db } from "../../db"
import { doProjeto, projetoAtual } from "../../projeto-atual"
import { sincronizarEtiquetas } from "../pesquisa/etiquetas"
import { redeDe } from "../pesquisa/redes"
import { acompanhados, perfis } from "../pesquisa/schema"
import { chaveDoUsuario, escolherInteresse, ligacoesPorUsuario, nomeParaAcompanhar, perfisPorUsuario, planejarAcompanhar, type ContaParaAcompanhar, type PerfilDaPesquisa, type Plano } from "./ligacao"
import { emPartes, perfisDoInstagram, travarContas, type Executor } from "./dados"
import { gostoContas } from "./schema"

/**
 * "Acompanhar": manda contas do Meu gosto para Redes sociais e Pessoas e negócios, do mesmo jeito que a Pesquisa cria uma conta nova
 * (um acompanhado e um perfil do Instagram), mas SEM coleta e SEM gasto: nada entra na fila e nenhum serviço pago é chamado. Para
 * trazer as publicações de cada um, a pessoa usa Atualizar em Redes sociais, que mostra o custo antes.
 */

export type PedidoDeAcompanhar = { ids: string[] } | { classe: "interesse" }

export interface ResultadoDeAcompanhar {
  /** Acompanhados que nasceram agora. */
  criados: number
  /** Contas do pedido que já eram acompanhadas (nada mudou nelas). */
  jaAcompanhados: number
  /** Contas de Interesse que passaram do limite da chamada e esperam uma nova rodada. */
  restantes: number
}

/** Liga o perfil ao acompanhado novo, mas só se ele ainda estiver solto (outra chamada pode ter chegado antes). */
async function ligarPerfil(ex: Executor, perfilId: string, acompanhadoId: string): Promise<boolean> {
  const ligados = await ex
    .update(perfis)
    .set({ acompanhadoId })
    .where(and(eq(perfis.id, perfilId), doProjeto(perfis.espacoId), isNull(perfis.acompanhadoId)))
    .returning({ id: perfis.id })
  return ligados.length > 0
}

/**
 * O trabalho de escrita, tudo na mesma transação: os acompanhados novos (com o id sorteado aqui, para ligar sem depender da ordem do
 * banco), os perfis novos e a ligação dos perfis soltos. Devolve quantos acompanhados nasceram e quantas contas se mostraram já
 * acompanhadas só na hora de gravar (outra pessoa, ou a própria Pesquisa, chegou antes).
 */
async function gravar(tx: Executor, plano: Plano<ContaParaAcompanhar>): Promise<{ criados: number; jaNaCorrida: number }> {
  const espacoId = projetoAtual()
  const instagram = redeDe("instagram")
  // O @ do Meu gosto sempre passa na limpeza da Pesquisa (minúsculo, letras, números, ponto e sublinhado); se um dia não passar, a conta fica de fora.
  const novas = plano.criar.flatMap(({ conta }) => {
    const usuario = instagram.limparUsuario(conta.usuario)
    return usuario ? [{ conta, usuario, acompanhadoId: randomUUID() }] : []
  })
  const soltas = plano.ligar.map(({ conta, perfilId }) => ({ conta, perfilId, acompanhadoId: randomUUID() }))

  for (const parte of emPartes([...novas, ...soltas], 500)) {
    await tx.insert(acompanhados).values(parte.map((p) => ({ id: p.acompanhadoId, espacoId, nome: nomeParaAcompanhar(p.conta) })))
  }

  let criados = 0
  let jaNaCorrida = 0
  const desistir = async (acompanhadoId: string) => {
    jaNaCorrida += 1
    await tx.delete(acompanhados).where(and(eq(acompanhados.id, acompanhadoId), doProjeto(acompanhados.espacoId)))
  }

  for (const parte of emPartes(novas, 500)) {
    const gravados = await tx
      .insert(perfis)
      .values(parte.map((p) => ({ espacoId, acompanhadoId: p.acompanhadoId, plataforma: "instagram", usuario: p.usuario, nome: nomeParaAcompanhar(p.conta) })))
      .onConflictDoNothing()
      .returning({ usuario: perfis.usuario })
    criados += gravados.length
    // O perfil já existia (a Pesquisa o criou entre a leitura e a escrita): ele passa pelo caminho de quem já estava lá.
    const gravadosPorUsuario = new Set(gravados.map((g) => g.usuario))
    const conflitos = parte.filter((p) => !gravadosPorUsuario.has(p.usuario))
    if (conflitos.length === 0) continue
    const existentes = perfisPorUsuario(await perfisDoInstagram(tx, conflitos.map((c) => chaveDoUsuario(c.usuario))))
    for (const c of conflitos) {
      const existente: PerfilDaPesquisa | undefined = existentes.get(chaveDoUsuario(c.usuario))
      if (existente && existente.acompanhadoId === null && (await ligarPerfil(tx, existente.id, c.acompanhadoId))) criados += 1
      else await desistir(c.acompanhadoId)
    }
  }

  for (const s of soltas) {
    if (await ligarPerfil(tx, s.perfilId, s.acompanhadoId)) criados += 1
    else await desistir(s.acompanhadoId)
  }

  return { criados, jaNaCorrida }
}

/**
 * Acompanha as contas do pedido: `{ ids }` (até 500 contas, de qualquer classe) ou `{ classe: "interesse" }` (as de Interesse que ainda não
 * são acompanhadas, as de mais pontos primeiro, até 500 por chamada). Ids de outro projeto são ignorados, como se não existissem.
 * É idempotente: quem já é acompanhado conta como tal e nada se duplica. Pega a mesma trava por projeto das outras escritas em lote do módulo.
 * Terminada a gravação, sincroniza as etiquetas UMA vez (cada acompanhado vira uma etiqueta favorita, ou entra na de mesmo nome).
 */
export async function acompanharContas(pedido: PedidoDeAcompanhar): Promise<ResultadoDeAcompanhar> {
  const resultado = await db.transaction(async (tx) => {
    await travarContas(tx)

    const colunas = { id: gostoContas.id, usuario: gostoContas.usuario, nome: gostoContas.nome, decisao: gostoContas.decisao, sugestao: gostoContas.sugestao, pontos: gostoContas.pontos }
    const paraConta = (l: { id: string; usuario: string; nome: string | null; decisao: ContaParaAcompanhar["decisao"]; sugestao: ContaParaAcompanhar["sugestao"]; pontos: string }): ContaParaAcompanhar => ({ ...l, pontos: Number(l.pontos) })

    let contas: ContaParaAcompanhar[]
    let restantes = 0
    let doInstagram: PerfilDaPesquisa[]
    if ("ids" in pedido) {
      const linhas = await tx.select(colunas).from(gostoContas).where(and(doProjeto(gostoContas.espacoId), inArray(gostoContas.id, [...new Set(pedido.ids)])))
      // Na ordem em que a pessoa pediu, e só as contas deste projeto: id de outro projeto não volta daqui e é ignorado.
      const porId = new Map(linhas.map((l) => [l.id, paraConta(l)]))
      contas = [...new Set(pedido.ids)].flatMap((id) => porId.get(id) ?? [])
      doInstagram = await perfisDoInstagram(tx, contas.map((c) => chaveDoUsuario(c.usuario)))
    } else {
      const linhas = await tx.select(colunas).from(gostoContas).where(doProjeto(gostoContas.espacoId))
      doInstagram = await perfisDoInstagram(tx)
      const escolha = escolherInteresse(linhas.map(paraConta), ligacoesPorUsuario(doInstagram))
      contas = escolha.escolhidas
      restantes = escolha.restantes
    }

    const plano = planejarAcompanhar(contas, perfisPorUsuario(doInstagram))
    const { criados, jaNaCorrida } = await gravar(tx, plano)
    return {
      criados,
      jaAcompanhados: plano.jaAcompanhadas.length + jaNaCorrida,
      restantes,
      // Quem já era acompanhado mas ainda não tem etiqueta (a sincronização de uma chamada anterior falhou) também pede a sincronização.
      semEtiqueta: plano.jaAcompanhadas.filter((j) => j.etiquetaId === null).length,
    }
  })

  // Depois de gravar (a sincronização usa outra conexão e só enxerga o que já foi confirmado). Uma falha aqui não desfaz o que foi
  // gravado: a conta já é acompanhada, e a próxima sincronização (ao acompanhar de novo, ou ao ligar o app) cria a etiqueta.
  if (resultado.criados > 0 || resultado.semEtiqueta > 0) {
    await sincronizarEtiquetas().catch((e: unknown) => console.error("[gosto] etiquetas:", e instanceof Error ? e.message : e))
  }
  return { criados: resultado.criados, jaAcompanhados: resultado.jaAcompanhados, restantes: resultado.restantes }
}
