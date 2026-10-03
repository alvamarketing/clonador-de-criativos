import { useId, useState } from "react"
import { ChevronDown, Coins } from "lucide-react"
import { EmptyState } from "@/components/empty-state"
import { Button } from "@/components/ui/button"
import type { CustosResposta } from "@/lib/types"
import { cn } from "@/lib/utils"
import {
  fmtUsdFino,
  nomeOperacao,
  nomeProvedor,
  plural,
  valorDe,
} from "./custo-formato"

function Barra({ pct, fina = false }: { pct: number; fina?: boolean }) {
  return (
    <div
      className={cn(
        "overflow-hidden rounded-full bg-white/[0.06]",
        fina ? "h-1.5" : "h-2"
      )}
      aria-hidden
    >
      <div
        className="h-full rounded-full bg-brand"
        style={{ width: `${pct}%` }}
      />
    </div>
  )
}

/**
 * Uma linha por serviço, com o que cada passo custou até agora. As operações de cada serviço ficam recolhidas.
 * Espera os dados já sem o serviço que a tela esconde (ver semEscondidos).
 */
export function OndeFoi({ dados }: { dados: CustosResposta }) {
  const [aberto, setAberto] = useState(false)
  const idLista = useId()
  const provedores = [...dados.porProvedor].sort(
    (a, b) => b.usd - a.usd || b.creditos - a.creditos
  )
  if (provedores.length === 0) {
    return (
      <EmptyState
        icone={<Coins className="size-5" />}
        titulo="Nada gasto ainda"
        texto="Quando você pedir uma análise ou autorizar uma geração, o gasto aparece aqui, separado por serviço."
      />
    )
  }
  // Uma escala só para serviços e operações: barras do mesmo tamanho valem o mesmo dinheiro.
  const maior = Math.max(...provedores.map((p) => p.usd))
  const largura = (usd: number) =>
    maior > 0 && usd > 0 ? Math.max(2, (usd / maior) * 100) : 0
  return (
    <div className="surface p-4 sm:p-5">
      <ul id={idLista} className="space-y-4">
        {provedores.map((p) => {
          const operacoes = dados.porOperacao.filter(
            (o) => o.provedor === p.provedor
          )
          return (
            <li key={p.provedor} className="space-y-1.5">
              <div className="flex items-baseline justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="text-sm font-medium">
                    {nomeProvedor(p.provedor)}
                  </h3>
                  <p className="text-xs text-muted-foreground tabular-nums">
                    {plural(p.chamadas, "chamada", "chamadas")}
                  </p>
                </div>
                <p className="shrink-0 font-medium tabular-nums">
                  {valorDe(p.usd, p.creditos)}
                </p>
              </div>
              <Barra pct={largura(p.usd)} />
              {aberto && operacoes.length > 0 && (
                <ul className="space-y-2.5 border-l pt-2 pl-4">
                  {operacoes.map((o) => (
                    <li key={o.operacao} className="space-y-1">
                      <div className="flex items-baseline justify-between gap-3 text-sm">
                        <span className="min-w-0">
                          {nomeOperacao(o.operacao)}
                          <span className="ml-2 text-xs text-muted-foreground tabular-nums">
                            {plural(o.chamadas, "chamada", "chamadas")}
                          </span>
                        </span>
                        <span className="shrink-0 text-muted-foreground tabular-nums">
                          {o.usd > 0 || p.creditos === 0
                            ? fmtUsdFino(o.usd)
                            : "em créditos"}
                        </span>
                      </div>
                      <Barra pct={largura(o.usd)} fina />
                    </li>
                  ))}
                </ul>
              )}
            </li>
          )
        })}
      </ul>
      <div className="mt-4 space-y-3 border-t pt-3">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setAberto(!aberto)}
          aria-expanded={aberto}
          aria-controls={idLista}
        >
          <ChevronDown
            className={cn("transition-transform", aberto && "rotate-180")}
          />
          {aberto ? "Esconder detalhes" : "Ver detalhes"}
        </Button>
        <p className="text-xs leading-relaxed text-muted-foreground">
          Cada valor foi registrado no momento da chamada, com o que o serviço
          informou. Se o Apify ainda não tinha fechado a conta, o app anota uma
          estimativa um pouco mais alta no lugar.
        </p>
      </div>
    </div>
  )
}
