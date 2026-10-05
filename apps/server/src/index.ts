import net from "node:net"
import { serve } from "@hono/node-server"
import { Hono } from "hono"
import { config } from "./config"
import { cliente, prepararBanco } from "./db"
import { iniciarConferenciaDeCustos } from "./custos-apify"
import { t } from "./i18n"
import { carregarIdioma } from "./idioma"
import { carregarModulos, ErroDeModulo } from "./modulos"
import { iniciarOperarios, recuperarTravadas, type Handler } from "./queue"
import { montarApi } from "./routes/api"

// O Node dá só 250 ms para cada tentativa de conexão (IPv4, depois IPv6). Os servidores de imagem do Instagram
// ficam longe do Brasil e passam disso: o download falhava com "fetch failed" (ETIMEDOUT). 3 s resolve.
net.setDefaultAutoSelectFamilyAttemptTimeout(3000)

let modulos: Awaited<ReturnType<typeof carregarModulos>>
try {
  modulos = await carregarModulos()
} catch (e) {
  if (e instanceof ErroDeModulo) {
    console.error(`[módulos] ${e.message}`)
    process.exit(1)
  }
  throw e
}
await prepararBanco(modulos)
await carregarIdioma()
for (const m of modulos) await m.iniciar?.()
const api = montarApi(modulos)
console.log(`[módulos] instalados: ${modulos.map((m) => `${m.nome} ${m.versao}`).join(", ") || "nenhum"}`)
const recuperadas = await recuperarTravadas()
if (recuperadas > 0) console.log(`[fila] ${recuperadas} tarefa(s) travada(s) voltaram para a fila`)

const app = new Hono()
app.route("/api", api)
app.onError((erro, c) => {
  console.error("[api]", erro.message)
  return c.json({ erro: t("nucleo.erro.interno") }, 500)
})

const tarefas: Record<string, Handler> = Object.assign({}, ...modulos.map((m) => m.tarefas ?? {}))
const parar = iniciarOperarios(tarefas, config.operarios)
// O Apify fecha a conta de uma coleta depois que ela termina: corrige o custo registrado com o total final.
iniciarConferenciaDeCustos()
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
