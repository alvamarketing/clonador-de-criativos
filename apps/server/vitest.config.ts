import { defineConfig } from "vitest/config"

export default defineConfig({
  test: {
    // Os testes de integração dividem um banco só de teste: rodam um arquivo por vez para não se atropelarem.
    fileParallelism: false,
    // Testes que abrem o comando `pnpm modulo` de verdade (tsx) passam de 5 s quando o computador está ocupado.
    testTimeout: 30_000,
    setupFiles: ["./src/testes/preparar-idiomas.ts"],
  },
})
