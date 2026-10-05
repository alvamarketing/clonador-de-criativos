import { and, eq, like, sql } from "drizzle-orm"
import { db } from "./db"
import { custos } from "./db/schema"
import { chamar } from "./providers/apify"

/**
 * O Apify fecha a conta de uma execução DEPOIS que ela termina: o ator que lê páginas cobra por uso do navegador, e a conta final
 * ficou de 30% a 40% acima do que o app tinha registrado (12 páginas: US$ 0,0299 registrado e US$ 0,0400 cobrado; 5 páginas:
 * US$ 0,0367 e US$ 0,0485). Esta conferência lê o total de volta e corrige o custo registrado, para a página Custos e o limite
 * diário mostrarem o que de fato se paga.
 *
 * Mexe nos custos de TODOS os projetos de propósito (é manutenção interna: cada correção mira a própria linha, e o total do Apify
 * não pertence a projeto nenhum). `desdeMin` e `ateMin` são a idade, em minutos, da janela de custos a conferir.
 */
export async function conferirCustosDoApify(opcoes: { desdeMin?: number; ateMin?: number } = {}): Promise<{ conferidos: number; corrigidos: number }> {
  const desde = opcoes.desdeMin ?? 24 * 60
  const ate = opcoes.ateMin ?? 0
  const linhas = await db
    .select({ id: custos.id, operacao: custos.operacao, usd: custos.usd })
    .from(custos)
    .where(
      and(
        eq(custos.provedor, "apify"),
        like(custos.operacao, "coletar:%"),
        sql`${custos.criadoEm} >= now() - make_interval(mins => ${desde})`,
        sql`${custos.criadoEm} <= now() - make_interval(mins => ${ate})`,
      ),
    )
  let corrigidos = 0
  for (const l of linhas) {
    const execucao = l.operacao.slice("coletar:".length)
    try {
      const r = await chamar<{ data: { usageTotalUsd?: number } }>(`/v2/actor-runs/${encodeURIComponent(execucao)}`)
      const total = r.data.usageTotalUsd
      if (typeof total !== "number" || !Number.isFinite(total) || total < 0) continue
      if (Math.abs(total - Number(l.usd)) <= 0.00005) continue
      await db.update(custos).set({ usd: total.toFixed(6) }).where(eq(custos.id, l.id))
      corrigidos += 1
    } catch {
      // Sem chave, sem rede ou execução que o Apify já apagou: o custo registrado fica como está.
    }
  }
  return { conferidos: linhas.length, corrigidos }
}

/**
 * Liga a conferência: uma vez ao subir (custos das últimas 24 horas) e a cada 5 minutos para o que acabou de terminar (entre 2 e
 * 40 minutos de idade). Devolve a função que desliga.
 */
export function iniciarConferenciaDeCustos(): () => void {
  const rodar = (opcoes: { desdeMin?: number; ateMin?: number }) =>
    void conferirCustosDoApify(opcoes)
      .then((r) => r.corrigidos > 0 && console.log(`[custos] ${r.corrigidos} custo(s) do Apify corrigido(s) pelo total que o Apify fechou`))
      .catch((e) => console.error("[custos]", e instanceof Error ? e.message : e))
  rodar({ desdeMin: 24 * 60 })
  const relogio = setInterval(() => rodar({ desdeMin: 40, ateMin: 2 }), 5 * 60_000)
  relogio.unref()
  return () => clearInterval(relogio)
}
