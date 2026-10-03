import { t } from "./i18n"

/** Maior lado do logo guardado, em pixels. Passa disso, a imagem é reduzida antes de ir para o servidor. */
export const LADO_MAXIMO_LOGO = 256
export const TIPOS_DE_LOGO = ["image/png", "image/jpeg", "image/webp"]
export const TAMANHO_MAXIMO_ORIGINAL = 10 * 1024 * 1024

/** Dimensões finais: cabe em `maximo` nos dois lados, sem distorcer e sem ampliar. */
export function dimensoesDoLogo(largura: number, altura: number, maximo = LADO_MAXIMO_LOGO): { largura: number; altura: number } {
  const escala = Math.min(1, maximo / Math.max(largura, altura))
  return { largura: Math.max(1, Math.round(largura * escala)), altura: Math.max(1, Math.round(altura * escala)) }
}

/** Reduz o logo e o devolve como PNG (mantém a transparência). Quem envia uma foto de 4000 px não sobrecarrega o servidor. */
export async function prepararLogo(arquivo: File): Promise<Blob> {
  if (!TIPOS_DE_LOGO.includes(arquivo.type)) throw new Error(t("nucleo.marca.logo.erroTipo"))
  if (arquivo.size > TAMANHO_MAXIMO_ORIGINAL) throw new Error(t("nucleo.marca.logo.erroTamanho"))
  let imagem: ImageBitmap
  try {
    imagem = await createImageBitmap(arquivo)
  } catch {
    throw new Error(t("nucleo.marca.logo.erroAbrir"))
  }
  const { largura, altura } = dimensoesDoLogo(imagem.width, imagem.height)
  const tela = document.createElement("canvas")
  tela.width = largura
  tela.height = altura
  const contexto = tela.getContext("2d")
  if (!contexto) throw new Error(t("nucleo.marca.logo.erroNavegador"))
  contexto.imageSmoothingQuality = "high"
  contexto.drawImage(imagem, 0, 0, largura, altura)
  imagem.close()
  const png = await new Promise<Blob | null>((ok) => tela.toBlob(ok, "image/png"))
  if (!png) throw new Error(t("nucleo.marca.logo.erroPreparar"))
  return png
}
