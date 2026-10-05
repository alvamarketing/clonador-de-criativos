import { t } from "@/lib/i18n"
import type { PassoDoCaminho } from "./types"

/** O caminho que o cliente percorre num concorrente, escrito em uma linha. O servidor monta a ordem; a tela só a lê. */

const PASSOS: readonly PassoDoCaminho[] = [
  "anuncio",
  "pagina",
  "checkout",
  "whatsapp",
  "formulario",
  "redes",
]

const ehPasso = (v: unknown): v is PassoDoCaminho => PASSOS.some((p) => p === v)

/** O rótulo de um passo no idioma da tela: "Anúncio", "Página", "Checkout", "WhatsApp", "Formulário", "Redes". */
export const rotuloDoPasso = (passo: PassoDoCaminho): string =>
  t(`funil.caminho.${passo}`)

/**
 * Os passos na ordem em que o servidor os mandou. Passo repetido conta uma vez, e um passo que a tela não conhece
 * (o servidor pode ganhar um novo antes da tela) fica de fora em vez de aparecer como chave solta.
 */
export function passosDoCaminho(
  caminho: readonly string[] | null | undefined
): PassoDoCaminho[] {
  const vistos = new Set<PassoDoCaminho>()
  for (const p of caminho ?? []) if (ehPasso(p)) vistos.add(p)
  return [...vistos]
}

/** "Anúncio, Página, WhatsApp". Sem nenhum passo achado, diz isso em vez de ficar em branco. */
export function resumoDoCaminho(
  caminho: readonly string[] | null | undefined
): string {
  const passos = passosDoCaminho(caminho)
  return passos.length === 0
    ? t("funil.caminho.nenhum")
    : passos.map(rotuloDoPasso).join(", ")
}
