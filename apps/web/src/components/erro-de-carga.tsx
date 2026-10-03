import { RefreshCw, ServerOff, TriangleAlert } from "lucide-react"
import { ServidorFora } from "@/lib/api"
import { t } from "@/lib/i18n"
import { Aviso } from "./aviso"
import { Trans } from "./trans"
import { Button } from "./ui/button"

/** Erro ao carregar uma página: servidor desligado ganha o passo a passo, os demais mostram a mensagem do servidor. */
export function ErroDeCarga({
  erro,
  aoTentar,
}: {
  erro: Error
  aoTentar: () => void
}) {
  const fora = erro instanceof ServidorFora
  return (
    <div className="space-y-3">
      <Aviso
        icone={
          fora ? (
            <ServerOff className="size-4" />
          ) : (
            <TriangleAlert className="size-4" />
          )
        }
        tom={fora ? "info" : "perigo"}
      >
        {fora ? (
          <Trans
            chave="nucleo.erroDeCarga.servidorDesligado"
            params={{ comando: "pnpm dev:all" }}
            componentes={{
              codigo: (
                <code className="rounded bg-background/60 px-1.5 py-0.5 text-foreground" />
              ),
            }}
          />
        ) : (
          erro.message
        )}
      </Aviso>
      <Button variant="outline" size="sm" onClick={aoTentar} className="gap-2">
        <RefreshCw className="size-3.5" />
        {t("nucleo.comum.tentarDeNovo")}
      </Button>
    </div>
  )
}
