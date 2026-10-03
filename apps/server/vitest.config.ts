import { defineConfig } from "vitest/config"

export default defineConfig({
  test: {
    // Os testes de integração dividem um banco só de teste: rodam um arquivo por vez para não se atropelarem.
    fileParallelism: false,
    setupFiles: ["./src/testes/preparar-idiomas.ts"],
  },
})
