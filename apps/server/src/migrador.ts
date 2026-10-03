import { readdir, readFile } from "node:fs/promises"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import postgres from "postgres"
import { config } from "./config"

const PASTA_NUCLEO = fileURLToPath(new URL("./db/migracoes/", import.meta.url))

export interface AlvoDeMigracao {
  id: string
  /** Pasta com os arquivos NNNN_nome.sql. */
  pasta: string
}

/** Quantas migrações do esquema antigo (um arquivo só, do Drizzle) um banco precisa ter para ser adotado. */
const MIGRACOES_DO_ESQUEMA_ANTIGO = 9

/** Módulos que já existiam como partes do app antigo. Um módulo novo nunca é "adotado": ele cria as próprias tabelas. */
const MODULOS_DO_ESQUEMA_ANTIGO = ["pesquisa", "criacao"]

type Sql = ReturnType<typeof postgres>

/**
 * Banco criado antes da separação em módulos: as tabelas já existem e o histórico está na tabela do Drizzle.
 * Em vez de criar tudo de novo, marca como aplicadas as migrações iniciais de cada módulo. As seguintes rodam normalmente.
 */
async function adotarBancoAntigo(sql: Sql, ids: string[]) {
  const [antigo] = await sql<{ t: string | null }[]>`select to_regclass('drizzle.__drizzle_migrations') as t`
  if (!antigo?.t) return
  const n = (await sql<{ n: number }[]>`select count(*)::int as n from drizzle.__drizzle_migrations`)[0]?.n ?? 0
  if (n < MIGRACOES_DO_ESQUEMA_ANTIGO) {
    throw new Error(
      `Este banco tem só ${n} das ${MIGRACOES_DO_ESQUEMA_ANTIGO} migrações da versão anterior. Rode a versão anterior do app até o fim antes de atualizar.`,
    )
  }
  const iniciais: [string, string][] = [
    ["nucleo", "0001_nucleo.sql"],
    ...ids.filter((id) => MODULOS_DO_ESQUEMA_ANTIGO.includes(id)).map((id): [string, string] => [id, `0001_${id}.sql`]),
  ]
  for (const [modulo, arquivo] of iniciais) {
    await sql`insert into _migracoes (modulo, arquivo) values (${modulo}, ${arquivo}) on conflict do nothing`
  }
}

/** Todas as tabelas que a migração cria já existem? */
async function tabelasJaExistem(sql: Sql, comandos: string[]) {
  const nomes = comandos.map((c) => /^CREATE TABLE "(\w+)"/.exec(c)?.[1]).filter((n): n is string => Boolean(n))
  if (nomes.length === 0) return false
  for (const nome of nomes) {
    const [linha] = await sql<{ t: string | null }[]>`select to_regclass(${`public."${nome}"`}) as t`
    if (!linha?.t) return false
  }
  return true
}

/** Aplica, em ordem, as migrações do núcleo e de cada módulo (já na ordem das dependências). Cada arquivo roda numa transação. */
export async function aplicarMigracoes(modulos: AlvoDeMigracao[]) {
  const sql = postgres(config.bancoUrl, { max: 1, onnotice: () => undefined })
  try {
    await sql`create table if not exists _migracoes (
      modulo text not null,
      arquivo text not null,
      aplicada_em timestamptz not null default now(),
      primary key (modulo, arquivo)
    )`
    const feitas0 = (await sql<{ n: number }[]>`select count(*)::int as n from _migracoes`)[0]?.n ?? 0
    if (feitas0 === 0) await adotarBancoAntigo(sql, modulos.map((m) => m.id))

    for (const alvo of [{ id: "nucleo", pasta: PASTA_NUCLEO }, ...modulos]) {
      const arquivos = (await readdir(alvo.pasta)).filter((a) => a.endsWith(".sql")).sort()
      const feitas = new Set((await sql<{ arquivo: string }[]>`select arquivo from _migracoes where modulo = ${alvo.id}`).map((r) => r.arquivo))
      for (const arquivo of arquivos) {
        if (feitas.has(arquivo)) continue
        const comandos = (await readFile(join(alvo.pasta, arquivo), "utf8")).split("--> statement-breakpoint").map((c) => c.trim()).filter(Boolean)
        // Migração inicial de um banco que já tem as tabelas (versão antiga do app): só registra, não cria de novo.
        if (arquivo.startsWith("0001_") && (await tabelasJaExistem(sql, comandos))) {
          await sql`insert into _migracoes (modulo, arquivo) values (${alvo.id}, ${arquivo}) on conflict do nothing`
          continue
        }
        await sql.begin(async (tx) => {
          for (const comando of comandos) await tx.unsafe(comando)
          await tx`insert into _migracoes (modulo, arquivo) values (${alvo.id}, ${arquivo})`
        })
      }
    }
  } finally {
    await sql.end()
  }
}

/** Para testes e para o comando de verificação: quais migrações já foram aplicadas, por módulo. */
export async function migracoesAplicadas(): Promise<Record<string, string[]>> {
  const sql = postgres(config.bancoUrl, { max: 1, onnotice: () => undefined })
  try {
    const linhas = await sql<{ modulo: string; arquivo: string }[]>`select modulo, arquivo from _migracoes order by modulo, arquivo`
    const saida: Record<string, string[]> = {}
    for (const l of linhas) (saida[l.modulo] ??= []).push(l.arquivo)
    return saida
  } finally {
    await sql.end()
  }
}
