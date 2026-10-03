import { Wand2 } from "lucide-react"
import { Link } from "react-router"
import { Button } from "@/components/ui/button"
import { t } from "@/lib/i18n"
import type { Encaixes } from "@/registro-modulos"

/** O botão "Clonar este criativo" que a Pesquisa mostra nos painéis. Sem `motivo`, leva ao clone; com motivo, fica apagado e explica. */
export function BotaoClonar({
  perfilId,
  publicacaoId,
  motivo,
  voltarPara,
}: Encaixes["pesquisa:clonar"]) {
  if (motivo) {
    return (
      <div className="space-y-1.5">
        <Button disabled className="w-full gap-2">
          <Wand2 className="size-4" />
          {t("criacao.botaoClonar.rotulo")}
        </Button>
        <p className="text-xs text-muted-foreground">{motivo}</p>
      </div>
    )
  }
  const destino = `/clonar/${perfilId}/${publicacaoId}`
  return (
    <Button asChild className="w-full gap-2">
      <Link to={voltarPara ? `${destino}?de=${encodeURIComponent(voltarPara)}` : destino}>
        <Wand2 className="size-4" />
        {t("criacao.botaoClonar.rotulo")}
      </Link>
    </Button>
  )
}
