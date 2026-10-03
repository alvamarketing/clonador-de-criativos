import { useState } from "react"
import { Coins } from "lucide-react"
import { EmptyState } from "@/components/empty-state"
import { Button } from "@/components/ui/button"
import { t } from "@/lib/i18n"
import type { CustosResposta } from "@/lib/types"
import { fmtHora, nomeOperacao, nomeProvedor, valorDe } from "./custo-formato"

const LIMITE_RECENTES = 5

/** Os gastos mais novos: só os 5 primeiros, e um botão abre o resto. */
export function UltimosGastos({
  recentes,
}: {
  recentes: CustosResposta["recentes"]
}) {
  const [todos, setTodos] = useState(false)
  if (recentes.length === 0) {
    return (
      <EmptyState
        icone={<Coins className="size-5" />}
        titulo={t("nucleo.custo.ultimos.vazioTitulo")}
        texto={t("nucleo.custo.ultimos.vazioTexto")}
      />
    )
  }
  const visiveis = todos ? recentes : recentes.slice(0, LIMITE_RECENTES)
  return (
    <div className="surface p-2 sm:p-3">
      <ul className="divide-y">
        {visiveis.map((r) => (
          <li
            key={r.id}
            className="flex items-start justify-between gap-4 px-3 py-2.5"
            title={r.modelo}
          >
            <div className="min-w-0">
              <p className="text-sm font-medium">{nomeOperacao(r.operacao)}</p>
              <p className="text-xs text-muted-foreground">
                {nomeProvedor(r.provedor, "curto")} · {fmtHora(r.criadoEm)}
              </p>
            </div>
            <p className="shrink-0 text-sm font-medium tabular-nums">
              {valorDe(r.usd, r.creditos)}
            </p>
          </li>
        ))}
      </ul>
      {recentes.length > LIMITE_RECENTES && (
        <div className="px-3 pt-2 pb-1">
          <Button variant="ghost" size="sm" onClick={() => setTodos(!todos)}>
            {todos
              ? t("nucleo.custo.ultimos.mostrarMenos", { n: LIMITE_RECENTES })
              : t("nucleo.custo.ultimos.verTodos", { n: recentes.length })}
          </Button>
        </div>
      )}
    </div>
  )
}
