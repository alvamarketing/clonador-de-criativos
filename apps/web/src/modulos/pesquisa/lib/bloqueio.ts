import { t } from "@/lib/i18n"
import type { Publicacao } from "./types"

/** Por que esta publicação ainda não pode ser clonada. Nulo quando pode. */
export function motivoDeBloqueio(pub: Publicacao): string | null {
  if (pub.formato === "video") return t("pesquisa.bloqueio.video")
  if (pub.pendente) return t("pesquisa.bloqueio.pendente")
  if (pub.semLeitor) return t("pesquisa.bloqueio.semLeitor")
  if (!pub.capa && !(pub.laminas && pub.laminas > 0))
    return t("pesquisa.bloqueio.semImagem")
  return null
}
