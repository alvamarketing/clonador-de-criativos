import { fileURLToPath } from "node:url"
import { Hono } from "hono"
import type { ModuloServidor } from "../../modulos"
import { mensagens } from "./i18n"
import { registrarGancho } from "../../servicos"
import { baixarMidia } from "./jobs/baixar-midia"
import { classificarPublicacao, enfileirarClassificacoesPendentes } from "./jobs/classificar-publicacao"
import { coletarAnuncios } from "./jobs/coletar-anuncios"
import { buscarGoogle, classificarResultadosGoogle } from "./jobs/buscar-google"
import { coletarPerfil } from "./jobs/coletar-perfil"
import { descreverPaginaGoogle, lerPaginasGoogle } from "./jobs/paginas-google"
import { sintetizarGoogle } from "./jobs/sintetizar-google"
import { lerPublicacao } from "./jobs/ler-publicacao"
import { analises } from "./routes/analises"
import { iniciarAgenda } from "./agenda"
import { rotasAcompanhados } from "./routes/acompanhados"
import { rotasGoogle } from "./routes/google"
import { rotasPedidos } from "./routes/pedidos"
import { rotasPerfis } from "./routes/perfis"

const rotas = new Hono()
rotas.route("/analises", analises)
rotas.route("/", rotasPedidos)
rotas.route("/", rotasPerfis)
rotas.route("/", rotasAcompanhados)
rotas.route("/", rotasGoogle)

/** Módulo Pesquisa: anúncios, concorrentes e perfis orgânicos, da coleta à leitura e classificação. */
export const modulo: ModuloServidor = {
  rotas,
  tarefas: {
    coletar_perfil: coletarPerfil,
    coletar_anuncios: coletarAnuncios,
    baixar_midia: baixarMidia,
    ler_publicacao: lerPublicacao,
    classificar_publicacao: classificarPublicacao,
    buscar_google: buscarGoogle,
    classificar_resultados_google: classificarResultadosGoogle,
    ler_paginas_google: lerPaginasGoogle,
    descrever_pagina_google: descreverPaginaGoogle,
    sintetizar_google: sintetizarGoogle,
  },
  migracoes: fileURLToPath(new URL("./migracoes/", import.meta.url)),
  mensagens,
  iniciar() {
    // A atualização automática dos acompanhados roda enquanto o servidor estiver ligado.
    iniciarAgenda()
    // Com a chave do Jev recém-colada, o que já foi lido passa a ser classificado, em todos os projetos (a chave é global, e este
    // gancho roda numa rota sem projeto: cada tarefa nasce no projeto da própria publicação).
    registrarGancho("chave.salva", async (provedor) => (provedor === "jev" ? { classificacoesNaFila: await enfileirarClassificacoesPendentes() } : undefined))
  },
}
