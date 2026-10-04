import { and, eq } from "drizzle-orm"
import { db } from "../../../db"
import { doProjeto } from "../../../projeto-atual"
import { publicacoes } from "../schema"
import { basesDoFormato, calcularNota, type Metricas } from "../nota"

/** Abaixo disso, a mediana do formato não diz nada: melhor não dar nota. */
const MINIMO_PARA_NOTA = 3

/** Recalcula a nota de todas as publicações classificadas de um perfil, pois a mediana do formato muda a cada leitura nova. */
export async function recalcularNotas(perfilId: string) {
  const todas = await db.select().from(publicacoes).where(and(eq(publicacoes.perfilId, perfilId), doProjeto(publicacoes.espacoId)))
  const comMetricas = todas.map((p) => ({
    p,
    m: { formato: p.formato, curtidas: p.curtidas, comentarios: p.comentarios, alcance: p.alcance } satisfies Metricas,
  }))
  for (const formato of ["video", "imagem", "carrossel"] as const) {
    const grupo = comMetricas.filter((x) => x.p.classificacao && x.m.formato === formato)
    if (grupo.length === 0) continue
    if (grupo.length < MINIMO_PARA_NOTA) {
      for (const { p } of grupo) await db.update(publicacoes).set({ nota: null }).where(eq(publicacoes.id, p.id))
      continue
    }
    const bases = basesDoFormato(grupo.map((x) => x.m))
    for (const { p, m } of grupo) {
      const labels = (p.classificacao as { labels?: Record<string, { valor: string; confianca: number }> }).labels ?? {}
      const nota = calcularNota(m, bases, {
        especificidade: labels.especificidade?.valor,
        confiancas: Object.values(labels).map((l) => l.confianca),
      })
      await db.update(publicacoes).set({ nota }).where(eq(publicacoes.id, p.id))
    }
  }
}
