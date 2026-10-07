import { t } from "@/lib/i18n"
import { fmtMegas } from "./formato"

/** O que a tela confere no arquivo antes de enviar. O servidor confere de novo (zip de verdade, tamanho, conteúdo), mas assim o erro sai na hora. */

/** O mesmo limite do servidor: 150 MB. */
export const TAMANHO_MAXIMO_BYTES = 150 * 1024 * 1024

/** O texto do erro do arquivo escolhido, ou nulo quando ele pode seguir. */
export function erroDoArquivo(arquivo: {
  name: string
  size: number
}): string | null {
  if (!/\.zip$/i.test(arquivo.name.trim())) return t("gosto.erro.naoZip")
  if (arquivo.size <= 0) return t("gosto.erro.vazio")
  if (arquivo.size > TAMANHO_MAXIMO_BYTES)
    return t("gosto.erro.grande", {
      tamanho: fmtMegas(arquivo.size),
      limite: fmtMegas(TAMANHO_MAXIMO_BYTES),
    })
  return null
}

/**
 * O arrasto leva arquivos (e não um texto ou um link)? Enquanto a página está aberta, um arquivo solto fora da área de soltar não pode
 * fazer o navegador abrir o zip no lugar da página.
 */
export const arrastoDeArquivos = (
  tipos: readonly string[] | undefined
): boolean => tipos?.includes("Files") ?? false
