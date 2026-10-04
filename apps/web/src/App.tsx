import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router"
import { motion } from "motion/react"
import { PackageOpen } from "lucide-react"
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar"
import { AppSidebar } from "@/components/app-sidebar"
import { ProjetoProvider } from "@/components/projeto-provider"
import { FundoDeLuz } from "@/components/fundo-de-luz"
import { EmptyState } from "@/components/empty-state"
import { t } from "@/lib/i18n"
import { Configuracoes } from "@/pages/config"
import { CustosPage } from "@/pages/custos"
import { Encaixe, MODULOS } from "@/registro-modulos"

const ROTAS = MODULOS.flatMap((m) => m.rotas)
const TEM_INICIO = ROTAS.some((r) => r.path === "/")

function SemModulos() {
  return (
    <EmptyState
      icone={<PackageOpen className="size-5" />}
      titulo={t("nucleo.semModulos.titulo")}
      texto={t("nucleo.semModulos.texto", {
        configuracoes: t("nucleo.menu.configuracoes"),
        custos: t("nucleo.menu.custos"),
      })}
    />
  )
}

/** Cada página entra com um fade curto e sobe 8 px. Com "reduzir movimento" no sistema, a MotionConfig do main.tsx tira o deslize. */
function Rotas() {
  const { pathname } = useLocation()
  return (
    <motion.div key={pathname} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.22, ease: "easeOut" }}>
      <Routes>
        {ROTAS.map((r) => (
          <Route key={r.path} path={r.path} element={r.elemento} />
        ))}
        <Route path="/custos" element={<CustosPage />} />
        <Route path="/config" element={<Configuracoes />} />
        {!TEM_INICIO && <Route path="/" element={<SemModulos />} />}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </motion.div>
  )
}

export function App() {
  return (
    <BrowserRouter>
      <FundoDeLuz />
      <ProjetoProvider>
      <SidebarProvider>
        <AppSidebar />
        <SidebarInset className="bg-transparent">
          <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b bg-background/70 px-4 backdrop-blur-md">
            <SidebarTrigger />
            <Encaixe nome="cabecalho" props={{}} />
          </header>
          <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-8 sm:py-10">
            <Rotas />
          </main>
        </SidebarInset>
      </SidebarProvider>
      </ProjetoProvider>
    </BrowserRouter>
  )
}

export default App
