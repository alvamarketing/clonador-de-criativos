import { facebook } from "./facebook"
import { instagram } from "./instagram"
import { tiktok } from "./tiktok"
import type { Plataforma, Rede } from "./tipos"
import { youtube } from "./youtube"

export { ehPlataforma, PLATAFORMAS } from "./tipos"
export type { Plataforma, Rede } from "./tipos"

const REDES: Record<Plataforma, Rede> = { instagram, tiktok, facebook, youtube }

export const redeDe = (plataforma: Plataforma): Rede => REDES[plataforma]
