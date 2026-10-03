import { fileURLToPath } from "node:url"
import { Hono } from "hono"
import type { ModuloServidor } from "../../modulos"
import { mensagens } from "./i18n"
import { registrarGancho } from "../../servicos"
import { baixarMidia } from "./jobs/baixar-midia"
import { classificarPublicacao, enfileirarClassificacoesPendentes } from "./jobs/classificar-publicacao"
import { coletarAnuncios } from "./jobs/coletar-anuncios"
import { coletarPerfil } from "./jobs/coletar-perfil"
import { lerPublicacao } from "./jobs/ler-publicacao"
import { analises } from "./routes/analises"
import { rotasPedidos } from "./routes/pedidos"
import { rotasPerfis } from "./routes/perfis"

const rotas = new Hono()
rotas.route("/analises", analises)
rotas.route("/", rotasPedidos)
rotas.route("/", rotasPerfis)

/** Módulo Pesquisa: anúncios, concorrentes e perfis orgânicos, da coleta à leitura e classificação. */
export const modulo: ModuloServidor = {
  rotas,
  tarefas: {
    coletar_perfil: coletarPerfil,
    coletar_anuncios: coletarAnuncios,
    baixar_midia: baixarMidia,
    ler_publicacao: lerPublicacao,
    classificar_publicacao: classificarPublicacao,
  },
  migracoes: fileURLToPath(new URL("./migracoes/", import.meta.url)),
  mensagens,
  iniciar() {
    // Com a chave do Jev recém-colada, o que já foi lido passa a ser classificado.
    registrarGancho("chave.salva", async (provedor) => (provedor === "jev" ? { classificacoesNaFila: await enfileirarClassificacoesPendentes() } : undefined))
  },
}
