import { randomUUID } from "node:crypto"
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises"
import { dirname } from "node:path"
import { eq } from "drizzle-orm"
import { db } from "../../db"
import { t } from "../../i18n"
import { tipoDaImagem } from "../../imagem"
import { caminhoSeguro } from "../../midia"
import { baixarArquivoDoApify } from "../../providers/apify"
import { paginasGoogle } from "./schema"

/** O print de uma página é uma imagem de página inteira (um JPEG de 1376 pixels de largura, medido em 5 de outubro de 2026). */
export type TipoDeCaptura = "image/jpeg" | "image/png"

/**
 * JPEG ou PNG, pelos primeiros bytes. O endereço do print vem do resultado de uma coleta (dado de terceiros): o que ele devolve só vira
 * arquivo e só vai ao modelo se for mesmo uma dessas duas imagens. O nome e o cabeçalho do download não contam.
 */
export function tipoDaCaptura(bytes: Uint8Array): TipoDeCaptura | null {
  const tipo = tipoDaImagem(bytes)
  return tipo === "image/jpeg" || tipo === "image/png" ? tipo : null
}

/** Onde o print de uma página mora em `storage/`, pelo tipo que os bytes têm. */
export const caminhoDaCaptura = (paginaId: string, tipo: TipoDeCaptura) => `paginas/${paginaId}.${tipo === "image/png" ? "png" : "jpg"}`

/**
 * Guarda o print de uma página: baixa do Apify, confere que é JPEG ou PNG, grava em `storage/paginas/<id>.jpg` (ou `.png`) e anota o
 * caminho em `captura_caminho`. Falhar aqui NUNCA falha a página nem a tarefa: o print é um extra, e sem ele a página segue só com o
 * texto. O erro vai para o registro do servidor e mais nada. Página que já tem print não baixa de novo, e sem endereço não há o que fazer.
 */
export async function guardarCaptura(pagina: { id: string; capturaCaminho: string | null }, endereco: string | null): Promise<void> {
  if (!endereco || pagina.capturaCaminho) return
  try {
    const bytes = await baixarArquivoDoApify(endereco)
    const tipo = tipoDaCaptura(bytes)
    if (!tipo) throw new Error(t("pesquisa.google.capturaNaoEhImagem"))
    const relativo = caminhoDaCaptura(pagina.id, tipo)
    const destino = caminhoSeguro(relativo)
    await mkdir(dirname(destino), { recursive: true })
    // Grava num arquivo temporário e só no fim troca pelo nome certo: ninguém lê um print pela metade.
    const temporario = `${destino}.${randomUUID()}.tmp`
    try {
      await writeFile(temporario, bytes)
      await rename(temporario, destino)
    } catch (e) {
      await rm(temporario, { force: true })
      throw e
    }
    await db.update(paginasGoogle).set({ capturaCaminho: relativo }).where(eq(paginasGoogle.id, pagina.id))
  } catch (e) {
    console.error("[captura]", pagina.id, e instanceof Error ? e.message : String(e))
  }
}

/** O print guardado, pronto para ir ao modelo. Nulo quando a página não tem print ou o arquivo sumiu: a leitura segue só com o texto. */
export async function lerCaptura(caminho: string | null): Promise<{ mime: TipoDeCaptura; base64: string } | null> {
  if (!caminho) return null
  try {
    const bytes = await readFile(caminhoSeguro(caminho))
    const mime = tipoDaCaptura(bytes)
    return mime ? { mime, base64: bytes.toString("base64") } : null
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "ENOENT") console.error("[captura]", caminho, e instanceof Error ? e.message : String(e))
    return null
  }
}
