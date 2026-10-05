import { Building2, Tag, UserRound } from "lucide-react"
import { t } from "@/lib/i18n"
import type {
  EtiquetaResumo,
  TipoDeEtiqueta,
} from "@/modulos/pesquisa/lib/types"

const CHAVE_DO_TIPO: Record<TipoDeEtiqueta, string> = {
  pessoa: "pesquisa.etiquetas.tipo.pessoa",
  negocio: "pesquisa.etiquetas.tipo.negocio",
}

/** "Pessoa", "Negócio", ou "Sem tipo" enquanto o app não decidiu. */
export const nomeDoTipoDeEtiqueta = (tipo: TipoDeEtiqueta | null): string =>
  tipo ? t(CHAVE_DO_TIPO[tipo]) : t("pesquisa.etiquetas.tipo.semTipo")

/** "Pedro Sobral (Pessoa)": o nome com o tipo, quando há. Serve para dicas e leitores de tela. */
export const rotuloDaEtiqueta = (
  e: Pick<EtiquetaResumo, "nome" | "tipo">
): string => (e.tipo ? `${e.nome} (${nomeDoTipoDeEtiqueta(e.tipo)})` : e.nome)

/** O ícone que diferencia pessoa de negócio. Sem tipo, uma etiqueta genérica. */
export function IconeDeTipo({
  tipo,
  className,
}: {
  tipo: TipoDeEtiqueta | null
  className?: string
}) {
  const Icone =
    tipo === "pessoa" ? UserRound : tipo === "negocio" ? Building2 : Tag
  return <Icone className={className} aria-hidden />
}
