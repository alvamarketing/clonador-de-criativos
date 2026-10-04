import { useState } from "react"
import { useIsMutating } from "@tanstack/react-query"
import { Check, ChevronsUpDown, Plus, Settings2 } from "lucide-react"
import { SidebarGroup, SidebarMenu, SidebarMenuButton, SidebarMenuItem } from "@/components/ui/sidebar"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { t } from "@/lib/i18n"
import { useProjetos } from "./projeto-provider"
import { ProjetosDialog, type ModoDoDialogo } from "./projetos-dialog"

/** A inicial do projeto, no quadradinho que sobra quando o menu está recolhido. */
const inicial = (nome: string) => (Array.from(nome.trim())[0] ?? "?").toLocaleUpperCase()

/**
 * Seletor de projeto, no topo do menu, acima de "Novo pedido". Troca o projeto em que tudo o que se faz passa a valer.
 * Fica travado enquanto algo está sendo enviado, para uma resposta atrasada não cair no projeto errado.
 */
export function ProjetoSeletor() {
  const { ativos, atual, trocar } = useProjetos()
  const ocupado = useIsMutating() > 0
  const [dialogo, setDialogo] = useState<ModoDoDialogo | null>(null)
  if (!atual) return null

  return (
    <SidebarGroup className="pb-0">
      <SidebarMenu>
        <SidebarMenuItem>
          <DropdownMenu>
            <DropdownMenuTrigger asChild disabled={ocupado}>
              <SidebarMenuButton tooltip={t("nucleo.projeto.dica", { nome: atual.nome })} aria-label={t("nucleo.projeto.trocar")} className="h-10 border bg-card/60">
                <span className="grid size-6 shrink-0 place-items-center rounded-md bg-brand/20 text-xs font-semibold text-brand-soft">{inicial(atual.nome)}</span>
                <span className="truncate font-medium">{atual.nome}</span>
                <ChevronsUpDown className="ml-auto size-4 opacity-60" aria-hidden />
              </SidebarMenuButton>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-(--radix-dropdown-menu-trigger-width) min-w-56">
              <DropdownMenuLabel>{t("nucleo.projeto.projetos")}</DropdownMenuLabel>
              {ativos.map((p) => (
                <DropdownMenuItem key={p.id} onSelect={() => trocar(p.id)} aria-current={p.id === atual.id}>
                  <span className="truncate">{p.nome}</span>
                  {p.id === atual.id && <Check className="ml-auto" aria-hidden />}
                </DropdownMenuItem>
              ))}
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => setDialogo("novo")}>
                <Plus aria-hidden />
                {t("nucleo.projeto.novo")}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setDialogo("gerenciar")}>
                <Settings2 aria-hidden />
                {t("nucleo.projeto.gerenciar")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </SidebarMenuItem>
      </SidebarMenu>
      <ProjetosDialog modo={dialogo} aoMudarModo={setDialogo} />
    </SidebarGroup>
  )
}
