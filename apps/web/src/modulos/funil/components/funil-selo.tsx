import { Ban, Check, CircleAlert, LoaderCircle } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { t } from "@/lib/i18n"
import type { EstadoDoFunil } from "../lib/types"

/** Em que pé o funil está: andando (com o nome da etapa), pronto, falhou ou cancelado. */
export function SeloDoFunil({ estado }: { estado: EstadoDoFunil }) {
  const texto = t(`funil.estado.${estado}`)
  if (estado === "pronto")
    return (
      <Badge variant="outline" className="gap-1 text-ok">
        <Check aria-hidden />
        {texto}
      </Badge>
    )
  if (estado === "falhou")
    return (
      <Badge variant="destructive">
        <CircleAlert aria-hidden />
        {texto}
      </Badge>
    )
  if (estado === "cancelado")
    return (
      <Badge variant="outline" className="gap-1 text-muted-foreground">
        <Ban aria-hidden />
        {texto}
      </Badge>
    )
  return (
    <Badge variant="outline" className="gap-1.5 text-brand-soft">
      <LoaderCircle className="animate-spin" aria-hidden />
      {texto}
    </Badge>
  )
}
