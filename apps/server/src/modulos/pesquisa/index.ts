import { fileURLToPath } from "node:url"
import { Hono } from "hono"
import type { ModuloServidor } from "../../modulos"
import { mensagens } from "./i18n"
import { registrarGancho } from "../../servicos"
import { baixarMidia } from "./jobs/baixar-midia"
import { classificarEtiquetas } from "./jobs/classificar-etiquetas"
import { classificarPublicacao, enfileirarClassificacoesPendentes } from "./jobs/classificar-publicacao"
import { coletarAnuncios } from "./jobs/coletar-anuncios"
import { buscarGoogle, classificarResultadosGoogle } from "./jobs/buscar-google"
import { coletarPerfil } from "./jobs/coletar-perfil"
import { gerarModeloGoogle } from "./jobs/gerar-modelo"
import { descreverPaginaGoogle, lerPaginasGoogle, varrerPaginasGoogle } from "./jobs/paginas-google"
import { sintetizarGoogle } from "./jobs/sintetizar-google"
import { lerPublicacao } from "./jobs/ler-publicacao"
import { analises } from "./routes/analises"
import { iniciarAgenda } from "./agenda"
import { preencherPrecosDasPaginas } from "./precos-retroativos"
import { enfileirarTiposPendentes, sincronizarProjetosAtivos } from "./etiquetas"
import { rotasAcompanhados } from "./routes/acompanhados"
import { rotasEtiquetas } from "./routes/etiquetas"
import { rotasEtiquetasConteudo } from "./routes/etiquetas-conteudo"
import { rotasGoogle } from "./routes/google"
import { rotasPedidos } from "./routes/pedidos"
import { rotasPerfis } from "./routes/perfis"

const rotas = new Hono()
rotas.route("/analises", analises)
rotas.route("/", rotasPedidos)
rotas.route("/", rotasPerfis)
rotas.route("/", rotasAcompanhados)
rotas.route("/", rotasGoogle)
rotas.route("/", rotasEtiquetas)
rotas.route("/", rotasEtiquetasConteudo)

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
    varrer_paginas_google: varrerPaginasGoogle,
    ler_paginas_google: lerPaginasGoogle,
    descrever_pagina_google: descreverPaginaGoogle,
    sintetizar_google: sintetizarGoogle,
    gerar_modelo_google: gerarModeloGoogle,
    classificar_etiquetas: classificarEtiquetas,
  },
  migracoes: fileURLToPath(new URL("./migracoes/", import.meta.url)),
  mensagens,
  iniciar() {
    // A atualização automática dos acompanhados roda enquanto o servidor estiver ligado.
    iniciarAgenda()
    // As etiquetas dos dados que já existem nascem na subida, em cada projeto ativo, sem segurar a subida. Nos testes quem chama é
    // cada teste, para uma sincronização solta não atropelar as tabelas deles (a agenda faz o mesmo).
    if (!process.env.VITEST) void sincronizarProjetosAtivos()
    // As páginas lidas antes da varredura ganham preço e sinal de compra a partir do texto que já guardam. Não segura a subida.
    if (!process.env.VITEST) void preencherPrecosDasPaginas()
    // Com a chave do Jev recém-colada, o que já foi lido passa a ser classificado, em todos os projetos (a chave é global, e este
    // gancho roda numa rota sem projeto: cada tarefa nasce no projeto da própria publicação). Com a do OpenRouter, as etiquetas que
    // nasceram sem tipo entram na fila do tipo. Falha nessa parte não pode desfazer o salvamento da chave.
    registrarGancho("chave.salva", async (provedor) => {
      if (provedor === "jev") return { classificacoesNaFila: await enfileirarClassificacoesPendentes() }
      if (provedor !== "openrouter") return undefined
      try {
        return { etiquetasNaFila: await enfileirarTiposPendentes() }
      } catch (e) {
        console.error("[etiquetas]", e instanceof Error ? e.message : e)
        return { etiquetasNaFila: 0 }
      }
    })
  },
}
