import { fileURLToPath } from "node:url"
import { Hono } from "hono"
import type { ModuloServidor } from "../../modulos"
import { TAREFA_CLASSIFICAR, TAREFA_SEGUIDORES } from "./acoes"
import { mensagens } from "./i18n"
import { classificarItem } from "./jobs/classificar-item"
import { lerSeguidores } from "./jobs/ler-seguidores"
import { rotasGosto } from "./routes/gosto"

const rotas = new Hono()
rotas.route("/", rotasGosto)

/**
 * Módulo Meu gosto: o histórico do Instagram vira o retrato do que a pessoa consome. Precisa da Pesquisa (o mesmo grupo de menu, o
 * ator de perfil do Apify e as perguntas do Jev). O desenho está em docs/superpowers/specs/2026-10-06-meu-gosto-design.md.
 */
export const modulo: ModuloServidor = {
  rotas,
  // Os dois passos pagos, ambos só no clique da pessoa: ler seguidores (um lote de até 50 contas) e classificar o conteúdo (um item).
  tarefas: { [TAREFA_SEGUIDORES]: lerSeguidores, [TAREFA_CLASSIFICAR]: classificarItem },
  migracoes: fileURLToPath(new URL("./migracoes/", import.meta.url)),
  mensagens,
}
