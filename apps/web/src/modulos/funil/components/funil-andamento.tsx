import {
  Check,
  CircleAlert,
  CircleDashed,
  CircleMinus,
  Hand,
  LoaderCircle,
  type LucideIcon,
} from "lucide-react"
import { t } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import {
  aguardandoEscolha,
  andaSozinho,
  contadorDoAndamento,
  estadoVisivelDaEtapa,
  resumoDasEtapas,
} from "../lib/andamento"
import type { EstadoDaEtapa, EstadoDoFunil, EtapaDoFunil } from "../lib/types"

/** `espera`: o funil está parado de propósito, esperando a pessoa escolher. Mão levantada, nunca relógio girando. */
const ICONE: Record<
  EstadoDaEtapa | "espera",
  { icone: LucideIcon; classe: string }
> = {
  pendente: { icone: CircleDashed, classe: "text-muted-foreground" },
  andando: { icone: LoaderCircle, classe: "animate-spin text-brand-soft" },
  pronta: { icone: Check, classe: "text-ok" },
  pulada: { icone: CircleMinus, classe: "text-muted-foreground" },
  falhou: { icone: CircleAlert, classe: "text-destructive" },
  espera: { icone: Hand, classe: "text-warn" },
}

function Etapa({
  etapa,
  estadoDoFunil,
}: {
  etapa: EtapaDoFunil
  estadoDoFunil: EstadoDoFunil
}) {
  const visivel = estadoVisivelDaEtapa(etapa, estadoDoFunil)
  const { icone: Icone, classe } = ICONE[visivel]
  const estado = t(`funil.etapa.${visivel}`)
  return (
    <li
      aria-current={
        visivel === "andando" || visivel === "espera" ? "step" : undefined
      }
      className={cn(
        "flex items-start gap-2.5 rounded-lg border p-3",
        visivel === "andando" && "border-brand-soft/40 bg-brand/10",
        visivel === "espera" && "border-warn/40 bg-warn/10",
        visivel === "falhou" && "border-destructive/40 bg-destructive/10"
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
            (visivel === "pendente" || visivel === "pulada") &&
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
  const contador = contadorDoAndamento(estado, resumo)
  return (
    <section
      aria-labelledby="funil-andamento"
      className="surface space-y-3 p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="funil-andamento" className="eyebrow">
          {t("funil.andamento.titulo")}
        </h2>
        {contador?.tipo === "escolher" && (
          <p className="text-xs font-medium text-warn">
            {t("funil.andamento.escolher")}
          </p>
        )}
        {contador?.tipo === "feitas" && (
          <p className="text-xs text-muted-foreground tabular-nums">
            {t("funil.andamento.feitas", {
              feitas: contador.feitas,
              total: contador.total,
            })}
          </p>
        )}
      </div>
      <ol className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        {etapas.map((e) => (
          <Etapa key={e.id} etapa={e} estadoDoFunil={estado} />
        ))}
      </ol>
      {andaSozinho(estado) && (
        <p className="text-xs leading-relaxed text-muted-foreground">
          {t("funil.andamento.nota")}
        </p>
      )}
      {aguardandoEscolha(estado) && (
        <p className="text-xs leading-relaxed text-muted-foreground">
          {t("funil.andamento.notaEspera")}
        </p>
      )}
    </section>
  )
}
