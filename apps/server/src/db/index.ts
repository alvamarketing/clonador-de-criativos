import { eq } from "drizzle-orm"
import { drizzle } from "drizzle-orm/postgres-js"
import postgres from "postgres"
import { config } from "../config"
import { aplicarMigracoes } from "../migrador"
import { carregarModulos, type ModuloCarregado } from "../modulos"
import { espacos } from "./schema"

// Os avisos "já existe, pulando" do Postgres a cada início são normais e só poluem o terminal.
const semAvisos = () => undefined

export const cliente = postgres(config.bancoUrl, { max: 10, onnotice: semAvisos })
export const db = drizzle(cliente)

/** O espaço padrão da instalação própria. Na versão hospedada cada empresa terá o seu. */
export const ESPACO_PADRAO = "00000000-0000-0000-0000-000000000001"

/** Aplica as migrações do núcleo e dos módulos e garante o espaço padrão. Sem lista de módulos, descobre os instalados. */
export async function prepararBanco(modulos?: ModuloCarregado[]) {
  const lista = modulos ?? (await carregarModulos())
  await aplicarMigracoes(lista.map((m) => ({ id: m.id, pasta: m.migracoes })))
  const [existe] = await db.select().from(espacos).where(eq(espacos.id, ESPACO_PADRAO))
  if (!existe) {
    await db.insert(espacos).values({ id: ESPACO_PADRAO, nome: "Meu espaço" })
  }
}
