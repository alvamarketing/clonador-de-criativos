import { NavLink, useLocation } from "react-router"
import { Coins, Settings } from "lucide-react"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar"
import {
  Encaixe,
  MODULOS,
  temEncaixe,
  type ItemDeMenu,
} from "@/registro-modulos"
import { t } from "@/lib/i18n"
import { useAparencia } from "./aparencia-provider"
import { MarcaLogo } from "./marca"
import { ProjetoSeletor } from "./projeto-seletor"

interface Grupo {
  rotulo: string
  ordem: number
  itens: ItemDeMenu[]
}

/** O menu nasce dos módulos instalados: cada um traz seus itens, o núcleo só acrescenta Ajustes. */
function montarMenu() {
  const itensMenu = MODULOS.flatMap((m) => m.menu)
  const destaques = itensMenu.filter((i) => i.destaque || !i.grupo)
  const grupos = new Map<string, Grupo>()
  for (const i of itensMenu) {
    if (i.destaque || !i.grupo) continue
    const g = grupos.get(i.grupo) ?? {
      rotulo: i.grupo,
      ordem: i.ordemGrupo ?? 50,
      itens: [],
    }
    g.itens.push(i)
    grupos.set(i.grupo, g)
  }
  const ajustes: Grupo = {
    rotulo: "nucleo.menu.ajustes",
    ordem: 1000,
    itens: [
      { para: "/custos", texto: "nucleo.menu.custos", icone: Coins },
      { para: "/config", texto: "nucleo.menu.configuracoes", icone: Settings },
    ],
  }
  return {
    destaques,
    grupos: [...grupos.values(), ajustes].sort((a, b) => a.ordem - b.ordem),
  }
}

/** O ícone do item aberto ganha a cor do produto, e os outros ficam neutros. */
const CLASSE_ICONE_ATIVO = "[&_svg]:transition-colors data-[active=true]:[&_svg]:text-brand-soft"

const MENU = montarMenu()
const TEM_RODAPE = temEncaixe("menu-rodape")

export function AppSidebar() {
  const { pathname } = useLocation()
  const { nome } = useAparencia()
  const ativo = ({ para, tambem }: ItemDeMenu) =>
    para === "/"
      ? pathname === "/"
      : pathname === para ||
        pathname.startsWith(`${para}/`) ||
        (tambem !== undefined && pathname.startsWith(tambem))

  // Recolhido, o menu vira uma faixa estreita só com os ícones; o nome da página aparece numa dica ao passar o mouse.
  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="px-4 py-5 group-data-[collapsible=icon]:px-2">
        <div className="flex items-center gap-2.5 group-data-[collapsible=icon]:justify-center">
          <MarcaLogo />
          <span className="truncate text-[17px] font-semibold tracking-tight group-data-[collapsible=icon]:hidden">
            {nome}
          </span>
        </div>
      </SidebarHeader>
      <SidebarContent>
        <ProjetoSeletor />
        {MENU.destaques.length > 0 && (
          <SidebarGroup>
            <SidebarMenu>
              {MENU.destaques.map((i) => (
                <SidebarMenuItem key={i.para}>
                  <SidebarMenuButton
                    asChild
                    tooltip={t(i.texto)}
                    isActive={ativo(i)}
                    className={CLASSE_ICONE_ATIVO + " bg-brand/15 font-medium text-foreground hover:bg-brand/25"}
                  >
                    <NavLink to={i.para}>
                      <i.icone />
                      <span>{t(i.texto)}</span>
                    </NavLink>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroup>
        )}
        {MENU.grupos.map((g) => (
          <SidebarGroup key={g.rotulo}>
            <SidebarGroupLabel>{t(g.rotulo)}</SidebarGroupLabel>
            <SidebarMenu>
              {g.itens.map((i) => (
                <SidebarMenuItem key={i.para}>
                  <SidebarMenuButton
                    asChild
                    tooltip={t(i.texto)}
                    isActive={ativo(i)}
                    className={CLASSE_ICONE_ATIVO}
                  >
                    <NavLink to={i.para}>
                      <i.icone />
                      <span>{t(i.texto)}</span>
                    </NavLink>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroup>
        ))}
      </SidebarContent>
      {TEM_RODAPE && (
        <SidebarFooter className="p-3 group-data-[collapsible=icon]:hidden">
          <Encaixe nome="menu-rodape" props={{}} />
        </SidebarFooter>
      )}
    </Sidebar>
  )
}
