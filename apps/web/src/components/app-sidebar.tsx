import { NavLink, useLocation } from "react-router"
import {
  CirclePlus,
  Coins,
  Images,
  Megaphone,
  Radar,
  Settings,
  Sprout,
  WandSparkles,
} from "lucide-react"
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
import { usePerfis } from "@/lib/queries"
import { Logo } from "./logo"

const GRUPOS = [
  {
    rotulo: "Pesquisar",
    itens: [
      { para: "/anuncios", texto: "Anúncios", icone: Megaphone },
      { para: "/concorrentes", texto: "Concorrentes", icone: Radar },
      {
        para: "/organico",
        texto: "Orgânico",
        icone: Sprout,
        tambem: "/perfil",
      },
    ],
  },
  {
    rotulo: "Criar",
    itens: [
      {
        para: "/criativos",
        texto: "Criativos",
        icone: WandSparkles,
        tambem: "/clonar",
      },
      { para: "/marcas", texto: "Marcas e materiais", icone: Images },
    ],
  },
  {
    rotulo: "Ajustes",
    itens: [
      { para: "/custos", texto: "Custos", icone: Coins },
      { para: "/config", texto: "Configurações", icone: Settings },
    ],
  },
]

export function AppSidebar() {
  const { pathname } = useLocation()
  const { data } = usePerfis()
  const ativo = (para: string, tambem?: string) =>
    pathname === para ||
    pathname.startsWith(`${para}/`) ||
    (tambem !== undefined && pathname.startsWith(tambem))

  // Recolhido, o menu vira uma faixa estreita só com os ícones; o nome da página aparece numa dica ao passar o mouse.
  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="px-4 py-5 group-data-[collapsible=icon]:px-2">
        <div className="flex items-center gap-2.5 group-data-[collapsible=icon]:justify-center">
          <Logo />
          <span className="text-[17px] font-semibold tracking-tight group-data-[collapsible=icon]:hidden">
            Clonador
          </span>
        </div>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton
                asChild
                tooltip="Novo pedido"
                isActive={pathname === "/"}
                className="bg-brand/15 font-medium text-foreground hover:bg-brand/25"
              >
                <NavLink to="/">
                  <CirclePlus />
                  <span>Novo pedido</span>
                </NavLink>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarGroup>
        {GRUPOS.map((g) => (
          <SidebarGroup key={g.rotulo}>
            <SidebarGroupLabel>{g.rotulo}</SidebarGroupLabel>
            <SidebarMenu>
              {g.itens.map((i) => (
                <SidebarMenuItem key={i.para}>
                  <SidebarMenuButton
                    asChild
                    tooltip={i.texto}
                    isActive={ativo(
                      i.para,
                      "tambem" in i ? i.tambem : undefined
                    )}
                  >
                    <NavLink to={i.para}>
                      <i.icone />
                      <span>{i.texto}</span>
                    </NavLink>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroup>
        ))}
      </SidebarContent>
      {data?.modoDemo && (
        <SidebarFooter className="p-3 group-data-[collapsible=icon]:hidden">
          <div className="rounded-lg border bg-accent/40 p-3 text-xs leading-relaxed text-muted-foreground">
            <p className="mb-1 font-medium text-foreground">
              Modo demonstração
            </p>
            {data.servidorFora
              ? "O servidor está desligado. Você está vendo perfis fictícios."
              : "Você ainda não tem perfis analisados. No Orgânico, os perfis são fictícios."}
          </div>
        </SidebarFooter>
      )}
    </Sidebar>
  )
}
