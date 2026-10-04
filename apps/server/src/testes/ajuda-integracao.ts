/**
 * Auxiliar dos testes de integração: sobe o app de verdade (módulos, migrações, rotas) num banco só de teste.
 * Os testes de integração só rodam com TESTE_BANCO=1 e DATABASE_URL apontando para um banco chamado clonador_teste_int
 * (ele APAGA as tabelas a cada teste), para nunca tocar nos dados de ninguém. O nome pode ter um prefixo
 * (ex.: pesquisa_clonador_teste_int): é assim que várias pessoas ou agentes testam ao mesmo tempo sem se atropelar:
 *
 *   docker exec clonador-postgres psql -U clonador -d postgres -c "create database clonador_teste_int"
 *   TESTE_BANCO=1 DATABASE_URL=postgres://clonador:clonador@localhost:5433/clonador_teste_int pnpm --filter server test
 */
import { mkdtempSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { Hono } from "hono"

export const bancoLigado = Boolean(process.env.TESTE_BANCO)

/** Chamar no topo do arquivo de teste, antes de importar qualquer coisa que abra o banco. */
export function exigirBancoDeTeste() {
  if (!bancoLigado) return
  if (!/\/\w*clonador_teste_int(\?|$)/.test(process.env.DATABASE_URL ?? "")) {
    throw new Error("TESTE_BANCO exige DATABASE_URL de um banco chamado clonador_teste_int.")
  }
  process.env.STORAGE_DIR = mkdtempSync(join(tmpdir(), "clonador-int-"))
}

/** Liga o app só com os módulos pedidos (e o que eles exigem). Sem lista, liga todos os instalados. */
export async function iniciarApp(ids?: string[]) {
  const { carregarModulos } = await import("../modulos")
  const { db, prepararBanco } = await import("../db")
  const { montarApi } = await import("../routes/api")
  const modulos = await carregarModulos(ids)
  await prepararBanco(modulos)
  const { carregarIdioma } = await import("../idioma")
  await carregarIdioma()
  for (const m of modulos) await m.iniciar?.()
  const app = new Hono().route("/api", montarApi(modulos))
  const pedir = (caminho: string, init: RequestInit = {}) =>
    app.request(`/api${caminho}`, { ...init, headers: { Host: "localhost", "Content-Type": "application/json", ...init.headers } })
  return { app, pedir, db, modulos }
}

/** Esvazia as tabelas dadas (existem só as dos módulos ligados). */
export async function limparTabelas(tabelas: string[]) {
  const { db } = await import("../db")
  const { sql } = await import("drizzle-orm")
  await db.execute(sql.raw(`truncate ${tabelas.map((t) => `"${t}"`).join(", ")} cascade`))
}

/**
 * Roda `funcao` dentro de um projeto, como a API e a fila fazem. Os testes que chamam um job ou uma função de dados direto
 * (sem passar pela API) precisam disto, porque `projetoAtual()` dá erro fora de um projeto. Sem `projetoId`, usa o primeiro projeto.
 */
export async function noProjeto<T>(funcao: () => T | Promise<T>, projetoId?: string): Promise<T> {
  const { rodarNoProjeto } = await import("../projeto-atual")
  const { ESPACO_PADRAO } = await import("../db")
  return rodarNoProjeto(projetoId ?? ESPACO_PADRAO, funcao)
}

/** Roda o job de uma tarefa da fila dentro do projeto dela, como o operário faz. */
export async function rodarTarefa<T extends { espacoId: string }>(tarefa: T, job: (t: T) => Promise<void>): Promise<void> {
  const { rodarNoProjeto } = await import("../projeto-atual")
  await rodarNoProjeto(tarefa.espacoId, () => job(tarefa))
}
