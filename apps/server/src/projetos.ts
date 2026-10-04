import { asc, eq, isNull } from "drizzle-orm"
import { db } from "./db"
import { espacos } from "./db/schema"

/** Um projeto é uma linha de `espacos`. O nome "espaço" fica no banco (as migrações dos módulos o usam); na tela e na API é "projeto". */
export type Projeto = typeof espacos.$inferSelect

export async function obterProjeto(id: string): Promise<Projeto | null> {
  const [linha] = await db.select().from(espacos).where(eq(espacos.id, id))
  return linha ?? null
}

/** Todos os projetos, do mais antigo para o mais novo. */
export async function listarProjetos(): Promise<Projeto[]> {
  return db.select().from(espacos).orderBy(asc(espacos.criadoEm), asc(espacos.id))
}

/** O projeto ativo mais antigo. É onde cai uma chamada que não diz o projeto (scripts, testes, imagens por endereço). */
export async function projetoPadrao(): Promise<Projeto | null> {
  const [linha] = await db.select().from(espacos).where(isNull(espacos.arquivadoEm)).orderBy(asc(espacos.criadoEm), asc(espacos.id)).limit(1)
  return linha ?? null
}
