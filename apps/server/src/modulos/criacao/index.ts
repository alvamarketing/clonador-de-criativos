import { fileURLToPath } from "node:url"
import { and, eq, inArray, isNotNull, sql } from "drizzle-orm"
import { Hono } from "hono"
import { db } from "../../db"
import type { ModuloServidor } from "../../modulos"
import { mensagens } from "./i18n"
import { doProjeto } from "../../projeto-atual"
import { registrarServico } from "../../servicos"
import { perfis, publicacoes } from "../pesquisa/schema"
import { gerarImagemDoClone } from "./jobs/gerar-imagem"
import { rotasClones } from "./routes/clones"
import { rotasMarcas } from "./routes/marcas"
import { clones, marcas } from "./schema"

const rotas = new Hono()
rotas.route("/", rotasMarcas)
rotas.route("/", rotasClones)

/** Módulo Criação: marcas e materiais, clone de criativos (textos e imagens) e a lista de criativos. Precisa da Pesquisa. */
export const modulo: ModuloServidor = {
  rotas,
  tarefas: { gerar_imagem: gerarImagemDoClone },
  migracoes: fileURLToPath(new URL("./migracoes/", import.meta.url)),
  mensagens,
  iniciar() {
    // A Pesquisa mostra o nome da marca nos pedidos, mas só sabe disso se este módulo estiver instalado.
    // As marcas são de cada projeto: o projeto vem do contexto de quem chama, e marca de outro projeto não existe para a Pesquisa.
    registrarServico("marcas.nomes", async (ids) => {
      const linhas =
        ids.length > 0 ? await db.select({ id: marcas.id, nome: marcas.nome }).from(marcas).where(and(inArray(marcas.id, ids), doProjeto(marcas.espacoId))) : []
      return Object.fromEntries(linhas.map((l) => [l.id, l.nome]))
    })
    registrarServico("marcas.existe", async (id) => (await db.select({ id: marcas.id }).from(marcas).where(and(eq(marcas.id, id), doProjeto(marcas.espacoId)))).length > 0)
    // A Pesquisa conta, em cada etiqueta (pessoa ou negócio), os criativos dela. O criativo tem a etiqueta da conta que serviu de
    // referência; referência sem etiqueta não conta para ninguém.
    registrarServico("etiquetas.criativosPorEtiqueta", async () => {
      const linhas = await db
        .select({ etiquetaId: perfis.etiquetaId, total: sql<number>`count(*)::int` })
        .from(clones)
        .innerJoin(publicacoes, eq(publicacoes.id, clones.publicacaoId))
        .innerJoin(perfis, eq(perfis.id, publicacoes.perfilId))
        .where(and(doProjeto(clones.espacoId), isNotNull(perfis.etiquetaId)))
        .groupBy(perfis.etiquetaId)
      return Object.fromEntries(linhas.map((l) => [l.etiquetaId!, l.total]))
    })
  },
}
