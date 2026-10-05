import {
  Check,
  CircleAlert,
  CircleDashed,
  CircleMinus,
  LoaderCircle,
  type LucideIcon,
} from "lucide-react"
import { t } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { emAndamento, resumoDasEtapas } from "../lib/andamento"
import type { EstadoDaEtapa, EstadoDoFunil, EtapaDoFunil } from "../lib/types"

const ICONE: Record<EstadoDaEtapa, { icone: LucideIcon; classe: string }> = {
  pendente: { icone: CircleDashed, classe: "text-muted-foreground" },
  andando: { icone: LoaderCircle, classe: "animate-spin text-brand-soft" },
  pronta: { icone: Check, classe: "text-ok" },
  pulada: { icone: CircleMinus, classe: "text-muted-foreground" },
  falhou: { icone: CircleAlert, classe: "text-destructive" },
}

function Etapa({ etapa }: { etapa: EtapaDoFunil }) {
  const { icone: Icone, classe } = ICONE[etapa.estado]
  const estado = t(`funil.etapa.${etapa.estado}`)
  return (
    <li
      aria-current={etapa.estado === "andando" ? "step" : undefined}
      className={cn(
        "flex items-start gap-2.5 rounded-lg border p-3",
        etapa.estado === "andando" && "border-brand-soft/40 bg-brand/10",
        etapa.estado === "falhou" && "border-destructive/40 bg-destructive/10"
      )}
    >
      <Icone
        role="img"
        aria-label={estado}
        className={cn("mt-0.5 size-4 shrink-0", classe)}
      />
      <div className="min-w-0">
        <p
          className={cn(
            "text-sm font-medium",
            (etapa.estado === "pendente" || etapa.estado === "pulada") &&
              "text-muted-foreground"
          )}
        >
          {etapa.rotulo}
        </p>
        <p className="text-xs leading-relaxed text-muted-foreground">
          {etapa.detalhe || estado}
        </p>
      </div>
    </li>
  )
}

/**
 * A faixa de andamento: cada etapa do funil com o estado e o que já foi feito nela. Fica logo abaixo do cabeçalho,
 * para a pessoa ver em que pé o funil está sem rolar a página.
 */
export function FunilAndamento({
  etapas,
  estado,
}: {
  etapas: EtapaDoFunil[]
  estado: EstadoDoFunil
}) {
  if (etapas.length === 0) return null
  const resumo = resumoDasEtapas(etapas)
  return (
    <section
      aria-labelledby="funil-andamento"
      className="surface space-y-3 p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="funil-andamento" className="eyebrow">
          {t("funil.andamento.titulo")}
        </h2>
        <p className="text-xs text-muted-foreground tabular-nums">
          {t("funil.andamento.feitas", {
            feitas: resumo.feitas,
            total: resumo.total,
          })}
        </p>
      </div>
      <ol className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        {etapas.map((e) => (
          <Etapa key={e.id} etapa={e} />
        ))}
      </ol>
      {emAndamento(estado) && (
        <p className="text-xs leading-relaxed text-muted-foreground">
          {t("funil.andamento.nota")}
        </p>
      )}
    </section>
  )
}
