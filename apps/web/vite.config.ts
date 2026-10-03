import { resolve } from "node:path"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // Porta própria, fora das que os outros projetos usam (5173 é do Easy, 5273 e 5274 são de outros).
    // strictPort faz o Vite recusar em vez de pular em silêncio para outra porta e abrir o app errado.
    port: 5310,
    strictPort: true,
    proxy: { "/api": process.env.API_URL ?? "http://127.0.0.1:3310" },
  },
  resolve: {
    alias: {
      "@": resolve(import.meta.dirname, "./src"),
    },
  },
})
