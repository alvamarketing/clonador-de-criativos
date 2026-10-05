import { Filter } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { t } from "@/lib/i18n"

/** Marca discreta das buscas que deixaram de fora os sites .gov.br, .edu.br e .jus.br. */
export function SeloTiraRuido() {
  return (
    <Badge variant="outline" title={t("pesquisa.google.tiraRuido.seloDica")} className="gap-1 text-muted-foreground">
      <Filter aria-hidden />
      {t("pesquisa.google.tiraRuido.selo")}
    </Badge>
  )
}
