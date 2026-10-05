import { and, asc, eq, gt, isNotNull, isNull, sql } from "drizzle-orm"
import { db } from "../../db"
import { extrairPrecos, temSinalDeCompra } from "./google"
import { paginasGoogle } from "./schema"

/** Quantas páginas se lê do banco por vez: cada uma traz até 40 KB de texto. */
const LOTE = 25

/**
 * Páginas lidas antes da varredura existir têm o texto guardado e `precos` vazio e `sinal_de_compra` falso, mesmo quando a página
 * tem preço e botão. Esta manutenção, chamada na subida do servidor, calcula os dois de novo a partir do texto guardado e grava só
 * essas duas colunas: nunca mexe em `varrida_em` nem no estado da página.
 *
 * Atravessa todos os projetos de propósito (roda fora de qualquer projeto, e por isso não usa `doProjeto`): cada gravação mira a
 * própria linha pelo id. Pode rodar quantas vezes for: página que já tem preço ou sinal, ou que a varredura preencheu
 * (`varrida_em`), não é lida. Falha aqui nunca derruba a subida: o erro vai para o log e a próxima subida tenta de novo.
 * Devolve quantas páginas ganharam preço ou sinal.
 */
export async function preencherPrecosDasPaginas(): Promise<number> {
  let preenchidas = 0
  try {
    let ultimo: string | null = null
    for (;;) {
      const lote: { id: string; texto: string | null }[] = await db
        .select({ id: paginasGoogle.id, texto: paginasGoogle.texto })
        .from(paginasGoogle)
        .where(
          and(
            isNotNull(paginasGoogle.texto),
            isNull(paginasGoogle.varridaEm),
            sql`${paginasGoogle.precos} = '[]'::jsonb`,
            eq(paginasGoogle.sinalDeCompra, false),
            ultimo ? gt(paginasGoogle.id, ultimo) : undefined,
          ),
        )
        .orderBy(asc(paginasGoogle.id))
        .limit(LOTE)
      for (const p of lote) {
        const precos = extrairPrecos(p.texto!)
        const sinalDeCompra = temSinalDeCompra(p.texto!)
        if (precos.length === 0 && !sinalDeCompra) continue
        await db.update(paginasGoogle).set({ precos, sinalDeCompra }).where(eq(paginasGoogle.id, p.id))
        preenchidas += 1
      }
      if (lote.length < LOTE) break
      ultimo = lote[lote.length - 1]!.id
    }
  } catch (e) {
    console.error("[precos]", e instanceof Error ? e.message : e)
  }
  return preenchidas
}
