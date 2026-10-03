/**
 * Preparação dos testes: põe no ar as mensagens de cada módulo instalado.
 * No servidor de verdade quem faz isso é o carregador de módulos; os testes de unidade chamam funções soltas, sem passar por ele.
 */
import { existsSync, readdirSync } from "node:fs"
import { fileURLToPath, pathToFileURL } from "node:url"
import { registrarMensagens, type Mensagens } from "../i18n"

const PASTA = fileURLToPath(new URL("../modulos/", import.meta.url))

for (const id of readdirSync(PASTA, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name)) {
  const arquivo = `${PASTA}${id}/i18n/index.ts`
  if (!existsSync(arquivo)) continue
  const { mensagens } = (await import(/* @vite-ignore */ pathToFileURL(arquivo).href)) as { mensagens: Partial<Mensagens> }
  registrarMensagens(mensagens)
}
