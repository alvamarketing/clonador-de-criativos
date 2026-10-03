import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { MotionConfig } from "motion/react"

import "./index.css"
import "./i18n"
import App from "./App.tsx"
import { AparenciaProvider } from "@/components/aparencia-provider"
import { ThemeProvider } from "@/components/theme-provider.tsx"
import { TooltipProvider } from "@/components/ui/tooltip"

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 60_000, refetchOnWindowFocus: false },
  },
})

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ThemeProvider defaultTheme="dark" storageKey="clonador-tema">
      <QueryClientProvider client={queryClient}>
        <AparenciaProvider>
          <MotionConfig reducedMotion="user">
            <TooltipProvider>
              <App />
            </TooltipProvider>
          </MotionConfig>
        </AparenciaProvider>
      </QueryClientProvider>
    </ThemeProvider>
  </StrictMode>
)
