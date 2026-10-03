import { fileURLToPath } from "node:url"
import { eq } from "drizzle-orm"
import { drizzle } from "drizzle-orm/postgres-js"
import { migrate } from "drizzle-orm/postgres-js/migrator"
import postgres from "postgres"
import { config } from "../config"
import { espacos } from "./schema"

// Os avisos "já existe, pulando" do Postgres a cada início são normais e só poluem o terminal.
const semAvisos = () => undefined

export const cliente = postgres(config.bancoUrl, { max: 10, onnotice: semAvisos })
export const db = drizzle(cliente)

/** O espaço padrão da instalação própria. Na versão hospedada cada empresa terá o seu. */
export const ESPACO_PADRAO = "00000000-0000-0000-0000-000000000001"

export async function prepararBanco() {
  const migrador = postgres(config.bancoUrl, { max: 1, onnotice: semAvisos })
  try {
    await migrate(drizzle(migrador), {
      migrationsFolder: fileURLToPath(new URL("../../drizzle", import.meta.url)),
    })
  } finally {
    await migrador.end()
  }
  const [existe] = await db.select().from(espacos).where(eq(espacos.id, ESPACO_PADRAO))
  if (!existe) {
    await db.insert(espacos).values({ id: ESPACO_PADRAO, nome: "Meu espaço" })
  }
}
