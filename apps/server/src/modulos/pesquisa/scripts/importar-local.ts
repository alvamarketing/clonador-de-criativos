/**
 * Importa um vídeo que já está no seu computador como uma publicação e põe a leitura na fila.
 * Serve para testar o caminho completo sem depender da coleta.
 *
 *   pnpm --filter server importar-local --usuario perfil.exemplo --video /caminho/video.mp4 [--id codigo] [--legenda "texto"]
 */
import { copyFile, mkdir } from "node:fs/promises"
import { basename, extname, resolve } from "node:path"
import { and, eq } from "drizzle-orm"
import { config } from "../../../config"
import { cliente, db, ESPACO_PADRAO, prepararBanco } from "../../../db"
import { projetoAtual, rodarNoProjeto } from "../../../projeto-atual"
import { perfis, publicacoes } from "../schema"
import { enfileirar } from "../../../queue"

function arg(nome: string) {
  const i = process.argv.indexOf(`--${nome}`)
  return i >= 0 ? process.argv[i + 1] : undefined
}

const usuario = arg("usuario")
const video = arg("video")
if (!usuario || !video) {
  console.error("uso: importar-local --usuario <perfil> --video <arquivo.mp4> [--id <codigo>] [--legenda <texto>]")
  process.exit(1)
}

await prepararBanco()
// O script não passa por requisição nem por tarefa, então abre o projeto sozinho: o primeiro, que é onde o app começa.
await rodarNoProjeto(ESPACO_PADRAO, async () => {
  const externoId = arg("id") ?? basename(video, extname(video))
  const destinoRel = `midia/${usuario}/${externoId}.mp4`
  await mkdir(resolve(config.pastaArmazenamento, `midia/${usuario}`), { recursive: true })
  await copyFile(video, resolve(config.pastaArmazenamento, destinoRel))

  await db
    .insert(perfis)
    .values({ espacoId: projetoAtual(), usuario, nome: usuario })
    .onConflictDoNothing()
  const [perfil] = await db
    .select()
    .from(perfis)
    .where(and(eq(perfis.usuario, usuario), eq(perfis.espacoId, projetoAtual())))
  const [pub] = await db
    .insert(publicacoes)
    .values({
      espacoId: projetoAtual(),
      perfilId: perfil!.id,
      externoId,
      formato: "video",
      legenda: arg("legenda") ?? null,
      midiaCaminho: destinoRel,
    })
    .onConflictDoUpdate({
      target: [publicacoes.perfilId, publicacoes.externoId],
      set: { midiaCaminho: destinoRel, statusLeitura: "pendente" },
    })
    .returning()
  const tarefa = await enfileirar("ler_publicacao", { publicacaoId: pub!.id })
  console.log(JSON.stringify({ perfilId: perfil!.id, publicacaoId: pub!.id, tarefaId: tarefa.id }))
})
await cliente.end()
