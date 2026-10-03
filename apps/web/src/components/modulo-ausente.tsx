import { Lock } from "lucide-react"
import { Button } from "@/components/ui/button"
import { t } from "@/lib/i18n"

/** O que aparece no lugar de algo que pertence a um módulo que não está instalado. `modulo` e `acao` já vêm traduzidos. */
export function ModuloAusente({ modulo, acao }: { modulo: string; acao: string }) {
  return (
    <div className="space-y-1.5">
      <Button disabled className="w-full gap-2">
        <Lock className="size-4" />
        {acao}
      </Button>
      <p className="text-xs text-muted-foreground">{t("nucleo.moduloAusente.aviso", { modulo })}</p>
    </div>
  )
}
