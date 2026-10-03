import { serve } from "@hono/node-server"
import { Hono } from "hono"
import { config } from "./config"
import { cliente, prepararBanco } from "./db"
import { baixarMidia } from "./jobs/baixar-midia"
import { classificarPublicacao } from "./jobs/classificar-publicacao"
import { coletarAnuncios } from "./jobs/coletar-anuncios"
import { coletarPerfil } from "./jobs/coletar-perfil"
import { gerarImagemDoClone } from "./jobs/gerar-imagem"
import { lerPublicacao } from "./jobs/ler-publicacao"
import { iniciarOperarios, recuperarTravadas } from "./queue"
import { api } from "./routes/api"

await prepararBanco()
const recuperadas = await recuperarTravadas()
if (recuperadas > 0) console.log(`[fila] ${recuperadas} tarefa(s) travada(s) voltaram para a fila`)

const app = new Hono()
app.route("/api", api)
app.onError((erro, c) => {
  console.error("[api]", erro.message)
  return c.json({ erro: "erro interno" }, 500)
})

const parar = iniciarOperarios(
  {
    coletar_perfil: coletarPerfil,
    coletar_anuncios: coletarAnuncios,
    baixar_midia: baixarMidia,
    gerar_imagem: gerarImagemDoClone,
    ler_publicacao: lerPublicacao,
    classificar_publicacao: classificarPublicacao,
  },
  config.operarios,
)
const servidor = serve({ fetch: app.fetch, port: config.porta, hostname: config.host }, (info) => {
  console.log(`Clonador: API em http://${info.address}:${info.port}/api | ${config.operarios} operário(s) | modelo ${config.openrouter.modeloLeitura}`)
})

servidor.on("error", (erro: NodeJS.ErrnoException) => {
  if (erro.code === "EADDRINUSE") {
    console.error(
      `A porta ${config.porta} já está em uso por outro programa. Troque PORT no .env (hoje o padrão do Clonador é 3310).`,
    )
  } else {
    console.error("Erro no servidor:", erro.message)
  }
  process.exit(1)
})

async function encerrar() {
  console.log("Encerrando...")
  servidor.close()
  await parar()
  await cliente.end()
  process.exit(0)
}
process.on("SIGINT", encerrar)
process.on("SIGTERM", encerrar)
