import { Badge } from "@/components/ui/badge"
import { t } from "@/lib/i18n"
import { usePerfis } from "@/modulos/pesquisa/lib/queries"

/** Selo do cabeçalho: aparece enquanto as Redes sociais mostram perfis fictícios. */
export function SeloDemonstracao() {
  const { data } = usePerfis()
  if (!data?.modoDemo) return null
  return (
    <Badge variant="outline" className="gap-1.5 text-brand-soft">
      <span className="size-1.5 rounded-full bg-brand-soft" />
      {t("pesquisa.demo.titulo")}
    </Badge>
  )
}

/** Aviso do rodapé do menu, com a explicação. */
export function AvisoDemonstracao() {
  const { data } = usePerfis()
  if (!data?.modoDemo) return null
  return (
    <div className="rounded-lg border bg-accent/40 p-3 text-xs leading-relaxed text-muted-foreground">
      <p className="mb-1 font-medium text-foreground">
        {t("pesquisa.demo.titulo")}
      </p>
      {data.servidorFora
        ? t("pesquisa.demo.servidorDesligado")
        : t("pesquisa.demo.semPerfis")}
    </div>
  )
}
