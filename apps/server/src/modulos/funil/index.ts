import { fileURLToPath } from "node:url"
import { Hono } from "hono"
import type { ModuloServidor } from "../../modulos"
import { mensagens } from "./i18n"
import { funilAvancar } from "./jobs/avancar"
import { consultarTransparencia } from "./jobs/transparencia"
import { rotasFunis } from "./routes/funis"

const rotas = new Hono()
rotas.route("/", rotasFunis)

/**
 * Módulo Funil: monta o mapa do funil (do anúncio à página, da página à chamada e às redes), em cima do que a Pesquisa já faz. Precisa
 * da Pesquisa. Três modos: `google` parte da busca no Google (docs/superpowers/specs/2026-10-05-funil-design.md); `anuncios` parte dos
 * anúncios da Meta que a palavra encontra, ranqueia quem sustenta mais criativos por mais tempo e para para a pessoa escolher quem entra
 * (docs/superpowers/specs/2026-10-06-funil-pelos-anuncios-design.md); `pessoa` parte de UMA página da Meta, agrupa os anúncios dela pelo
 * destino (cada destino é uma oferta), para para a pessoa escolher quais ofertas entram e escreve um resumo executivo
 * (docs/superpowers/specs/2026-10-07-funil-por-pessoa-design.md). No modo `pessoa`, uma consulta ao Transparency Center do Google por
 * domínio de oferta (a tarefa `consultar_transparencia`) mostra quem anuncia no Google para aquele negócio.
 */
export const modulo: ModuloServidor = {
  rotas,
  // Uma tarefa por funil, idempotente: cada chamada olha o estado real e faz no máximo o próximo passo (veja jobs/avancar.ts).
  tarefas: { funil_avancar: funilAvancar, consultar_transparencia: consultarTransparencia },
  migracoes: fileURLToPath(new URL("./migracoes/", import.meta.url)),
  mensagens,
}
