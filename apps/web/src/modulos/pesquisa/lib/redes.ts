import { Camera, Music2, Play, ThumbsUp, type LucideIcon } from "lucide-react"

/** As redes que o app acompanha. A mesma lista do servidor. */
export type Rede = "instagram" | "tiktok" | "facebook" | "youtube"

export interface InfoDaRede {
  id: Rede
  /** O ícone é genérico de propósito: o Lucide não tem as marcas, e o nome vem escrito ao lado. */
  icone: LucideIcon
  /** O nome da marca não se traduz. */
  nome: string
  /** Exemplo para o campo da conta (também não se traduz: é endereço). */
  exemplo: string
  /** Aceita "@conta", "conta" ou o endereço do perfil. Devolve a conta, ou null se não parece válida. As regras espelham as do servidor. */
  limpar: (texto: string) => string | null
  /** A rede entrega o vídeo para a IA ler? (YouTube e os vídeos do Facebook, não.) */
  lePublicacoes: boolean
}

function limparInstagram(texto: string): string | null {
  let t = texto.trim()
  const doEndereco = t.match(/instagram\.com\/([A-Za-z0-9_.]+)/i)
  if (doEndereco?.[1]) t = doEndereco[1]
  t = t.replace(/^@/, "").replace(/\/+$/, "")
  return /^[A-Za-z0-9_.]{1,30}$/.test(t) ? t : null
}

function limparTiktok(texto: string): string | null {
  let t = texto.trim()
  const doEndereco = t.match(/tiktok\.com\/@([A-Za-z0-9_.]+)/i)
  if (doEndereco?.[1]) t = doEndereco[1]
  t = t.replace(/^@/, "").replace(/\/+$/, "")
  return /^[A-Za-z0-9_.]{2,24}$/.test(t) ? t : null
}

function limparFacebook(texto: string): string | null {
  let t = texto.trim()
  const comId = t.match(/facebook\.com\/profile\.php\?id=(\d{5,})/i)
  if (comId?.[1]) return comId[1]
  const doEndereco = t.match(/facebook\.com\/(?:pg\/)?([A-Za-z0-9.-]+)/i)
  if (doEndereco?.[1]) t = doEndereco[1]
  t = t.replace(/^@/, "").replace(/\/+$/, "")
  return /^[A-Za-z0-9.-]{3,80}$/.test(t) && !["profile.php", "pages", "groups", "watch", "people"].includes(t.toLowerCase()) ? t : null
}

function limparYoutube(texto: string): string | null {
  let t = texto.trim()
  const id = t.match(/youtube\.com\/channel\/(UC[\w-]{22})/i) ?? t.match(/^(UC[\w-]{22})$/)
  if (id?.[1]) return id[1]
  const doEndereco = t.match(/youtube\.com\/(?:@|c\/|user\/)([A-Za-z0-9_.-]+)/i)
  if (doEndereco?.[1]) t = doEndereco[1]
  t = t.replace(/^@/, "").replace(/\/+$/, "")
  return /^[A-Za-z0-9_.-]{3,60}$/.test(t) ? t : null
}

export const REDES: InfoDaRede[] = [
  { id: "instagram", icone: Camera, nome: "Instagram", exemplo: "@nomedoperfil", limpar: limparInstagram, lePublicacoes: true },
  { id: "tiktok", icone: Music2, nome: "TikTok", exemplo: "@nomedoperfil", limpar: limparTiktok, lePublicacoes: true },
  { id: "facebook", icone: ThumbsUp, nome: "Facebook", exemplo: "facebook.com/nomedapagina", limpar: limparFacebook, lePublicacoes: true },
  { id: "youtube", icone: Play, nome: "YouTube", exemplo: "@nomedocanal", limpar: limparYoutube, lePublicacoes: false },
]

export const redeDe = (id: string): InfoDaRede => REDES.find((r) => r.id === id) ?? REDES[0]!
export const ehRede = (v: unknown): v is Rede => REDES.some((r) => r.id === v)

/** Taxa de engajamento (0,034) como "3,4%" no idioma da tela. Sem taxa, null. */
export function formatarTaxa(taxa: number | null, locale: string): string | null {
  if (taxa === null || !Number.isFinite(taxa)) return null
  const pct = taxa * 100
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: pct < 10 ? 2 : 1, minimumFractionDigits: pct < 10 ? 1 : 0 }).format(pct)}%`
}
