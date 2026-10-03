import { fileURLToPath } from "node:url"
import { inArray, eq } from "drizzle-orm"
import { Hono } from "hono"
import { db } from "../../db"
import type { ModuloServidor } from "../../modulos"
import { mensagens } from "./i18n"
import { registrarServico } from "../../servicos"
import { gerarImagemDoClone } from "./jobs/gerar-imagem"
import { rotasClones } from "./routes/clones"
import { rotasMarcas } from "./routes/marcas"
import { marcas } from "./schema"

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
    registrarServico("marcas.nomes", async (ids) => {
      const linhas = ids.length > 0 ? await db.select({ id: marcas.id, nome: marcas.nome }).from(marcas).where(inArray(marcas.id, ids)) : []
      return Object.fromEntries(linhas.map((l) => [l.id, l.nome]))
    })
    registrarServico("marcas.existe", async (id) => (await db.select({ id: marcas.id }).from(marcas).where(eq(marcas.id, id))).length > 0)
  },
}
