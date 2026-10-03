import { eq } from "drizzle-orm"
import { db } from "../../../db"
import { t } from "../../../i18n"
import { perfis, publicacoes } from "../schema"
import { baixarSeguro, caminhoSeguro, ErroMidia } from "../../../midia"
import { enfileirar, ErroTemporario, type Tarefa } from "../../../queue"

const MAX_CAPA = 15 * 1024 * 1024
const MAX_VIDEO = 400 * 1024 * 1024
const MAX_LAMINA = 15 * 1024 * 1024

interface Carga {
  perfilId: string
  publicacaoId: string
  capaUrl?: string | null
  videoUrl?: string | null
  laminasUrls?: string[]
}

/** Baixa a capa e, no caso de vídeo, o arquivo. A mídia de terceiros fica só nesta máquina, em storage/. */
export async function baixarMidia(tarefa: Tarefa) {
  const carga = tarefa.carga as unknown as Carga
  const [linha] = await db
    .select({ pub: publicacoes, usuario: perfis.usuario, plataforma: perfis.plataforma })
    .from(publicacoes)
    .innerJoin(perfis, eq(perfis.id, publicacoes.perfilId))
    .where(eq(publicacoes.id, carga.publicacaoId))
  if (!linha) throw new Error(t("pesquisa.publicacoes.naoEncontrada"))
  const { pub, usuario, plataforma } = linha
  // O Instagram guarda no lugar de sempre (já há mídia ali). As outras redes ganham a própria pasta, porque o mesmo nome pode existir em duas.
  const base = plataforma === "instagram" || plataforma === "meta_ads" ? `midia/${usuario}/${pub.externoId}` : `midia/${plataforma}/${usuario}/${pub.externoId}`

  try {
    if (carga.capaUrl && !pub.capaCaminho) {
      await baixarSeguro(carga.capaUrl, caminhoSeguro(`${base}.jpg`), MAX_CAPA)
      await db.update(publicacoes).set({ capaCaminho: `${base}.jpg` }).where(eq(publicacoes.id, pub.id))
    }
    if (pub.formato === "video" && carga.videoUrl && !pub.midiaCaminho) {
      await baixarSeguro(carga.videoUrl, caminhoSeguro(`${base}.mp4`), MAX_VIDEO)
      await db.update(publicacoes).set({ midiaCaminho: `${base}.mp4` }).where(eq(publicacoes.id, pub.id))
    }
    if (pub.formato === "carrossel" && carga.laminasUrls?.length && pub.laminasCaminhos.length === 0) {
      const caminhos: string[] = []
      for (const [k, endereco] of carga.laminasUrls.entries()) {
        const rel = `${base}_${String(k + 1).padStart(2, "0")}.jpg`
        await baixarSeguro(endereco, caminhoSeguro(rel), MAX_LAMINA)
        caminhos.push(rel)
      }
      await db.update(publicacoes).set({ laminasCaminhos: caminhos }).where(eq(publicacoes.id, pub.id))
    }
  } catch (e) {
    // Falha de rede passa; link expirado ou endereço recusado não adianta tentar de novo.
    if (e instanceof ErroMidia) throw e
    throw new ErroTemporario(e instanceof Error ? e.message : t("pesquisa.midia.falhaAoBaixar"))
  }

  // Com a mídia pronta, a leitura entra na fila (uma vez só: quem já foi lida não volta).
  const [atual] = await db.select().from(publicacoes).where(eq(publicacoes.id, pub.id))
  const precisaLer = atual && ["pendente", "falhou", "sem_leitor"].includes(atual.statusLeitura)
  const mediaPronta =
    atual &&
    (atual.formato === "video" ? Boolean(atual.midiaCaminho) : Boolean(atual.capaCaminho) || atual.laminasCaminhos.length > 0)
  if (precisaLer && mediaPronta) await enfileirar("ler_publicacao", { perfilId: pub.perfilId, publicacaoId: pub.id })
}
