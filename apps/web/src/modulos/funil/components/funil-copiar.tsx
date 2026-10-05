import { useEffect, useRef, useState } from "react"
import { Check, ClipboardCopy } from "lucide-react"
import { Button } from "@/components/ui/button"
import { t } from "@/lib/i18n"
import { textoDoMapa } from "../lib/mapa-texto"
import type { FunilDetalhe } from "../lib/types"

type Estado = "parado" | "copiado" | "recusado"

/**
 * "Copiar mapa do funil": copia o mapa em texto simples. A cópia sai dentro do clique (o navegador só deixa escrever na área de transferência
 * a partir de um gesto da pessoa). Se ele recusar, o texto aparece selecionado numa área, para copiar à mão.
 */
export function CopiarMapa({ detalhe }: { detalhe: FunilDetalhe }) {
  const [estado, setEstado] = useState<Estado>("parado")
  const area = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    if (estado !== "copiado") return
    const espera = setTimeout(() => setEstado("parado"), 4000)
    return () => clearTimeout(espera)
  }, [estado])

  useEffect(() => {
    if (estado !== "recusado") return
    area.current?.focus()
    area.current?.select()
  }, [estado])

  async function copiar() {
    const texto = textoDoMapa(detalhe)
    try {
      if (!navigator.clipboard) throw new Error("sem área de transferência")
      await navigator.clipboard.writeText(texto)
      setEstado("copiado")
    } catch {
      setEstado("recusado")
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button
          type="button"
          variant="outline"
          onClick={() => void copiar()}
          className="gap-2"
        >
          <ClipboardCopy className="size-4" aria-hidden />
          {t("funil.copiar.botao")}
        </Button>
        <span
          role="status"
          className="flex items-center gap-1.5 text-sm text-ok"
        >
          {estado === "copiado" && (
            <>
              <Check className="size-4" aria-hidden />
              {t("funil.copiar.copiado")}
            </>
          )}
        </span>
      </div>
      {estado === "recusado" && (
        <div className="space-y-2">
          <p role="alert" className="text-sm text-destructive">
            {t("funil.copiar.falhou")}
          </p>
          <textarea
            ref={area}
            readOnly
            rows={10}
            value={textoDoMapa(detalhe)}
            aria-label={t("funil.copiar.texto")}
            onFocus={(ev) => ev.currentTarget.select()}
            className="w-full rounded-lg border bg-background p-3 font-mono text-xs leading-relaxed focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>
      )}
    </div>
  )
}
