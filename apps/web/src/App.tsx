import { BrowserRouter, Route, Routes, useLocation } from "react-router"
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar"
import { Badge } from "@/components/ui/badge"
import { AppSidebar } from "@/components/app-sidebar"
import { usePerfis } from "@/lib/queries"
import { ClonarPage } from "@/pages/clonar"
import { AnunciosPage } from "@/pages/anuncios"
import { PedidoPage } from "@/pages/anuncios/pedido"
import { ConcorrentesPage } from "@/pages/concorrentes"
import { ConcorrentePage } from "@/pages/concorrentes/concorrente"
import { Configuracoes } from "@/pages/config"
import { CriativosPage } from "@/pages/criativos"
import { CustosPage } from "@/pages/custos"
import { MarcasPage } from "@/pages/marcas"
import { NovoPedidoPage } from "@/pages/novo"
import { Organico } from "@/pages/organico"
import { PerfilPage } from "@/pages/perfil"

/** Muda de clone pelo mesmo endereço (?clone=...): a chave recomeça a página. */
function ClonarComChave() {
  const { search } = useLocation()
  return <ClonarPage key={search} />
}

export function App() {
  const { data } = usePerfis()
  return (
    <BrowserRouter>
      <SidebarProvider>
        <AppSidebar />
        <SidebarInset className="bg-transparent">
          <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b bg-background/70 px-4 backdrop-blur-md">
            <SidebarTrigger />
            {data?.modoDemo && (
              <Badge variant="outline" className="gap-1.5 text-brand-soft">
                <span className="size-1.5 rounded-full bg-brand-soft" />
                Modo demonstração
              </Badge>
            )}
          </header>
          <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-8 sm:py-10">
            <Routes>
              <Route path="/" element={<NovoPedidoPage />} />
              <Route path="/anuncios" element={<AnunciosPage />} />
              <Route path="/anuncios/:id" element={<PedidoPage />} />
              <Route path="/concorrentes" element={<ConcorrentesPage />} />
              <Route path="/concorrentes/:id" element={<ConcorrentePage />} />
              <Route path="/organico" element={<Organico />} />
              <Route path="/perfil/:id" element={<PerfilPage />} />
              <Route path="/criativos" element={<CriativosPage />} />
              <Route path="/marcas" element={<MarcasPage />} />
              <Route path="/custos" element={<CustosPage />} />
              <Route path="/config" element={<Configuracoes />} />
              <Route
                path="/clonar/:perfilId/:publicacaoId"
                element={<ClonarComChave />}
              />
              <Route path="*" element={<NovoPedidoPage />} />
            </Routes>
          </main>
        </SidebarInset>
      </SidebarProvider>
    </BrowserRouter>
  )
}

export default App
