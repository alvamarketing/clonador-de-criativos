import type { TipoPedido } from "@/modulos/pesquisa/lib/types"

/** Os três jeitos de pedir. Perfil do Instagram usa outra rota do servidor, mas a tela é a mesma. */
export type TipoNovo = TipoPedido | "perfil"

export const TIPOS_NOVO: TipoNovo[] = ["palavra", "site", "perfil"]
export const ehTipoNovo = (v: string | null): v is TipoNovo =>
  TIPOS_NOVO.some((t) => t === v)

/** Faixa de quantidade aceita pelo servidor em cada tipo (no site, a tela pede ao menos 10). */
export const FAIXA: Record<
  TipoNovo,
  { min: number; max: number; atalhos: number[]; padrao: number }
> = {
  palavra: { min: 5, max: 100, atalhos: [10, 25, 50, 100], padrao: 25 },
  site: { min: 10, max: 100, atalhos: [10, 25, 50, 100], padrao: 25 },
  perfil: { min: 1, max: 50, atalhos: [10, 20, 30, 50], padrao: 20 },
}

export const MAX_PALAVRAS = 3

/** Palavras separadas por vírgula ou ponto e vírgula, como o servidor lê. Palavra de uma letra só não conta. */
export function palavrasDeBusca(texto: string): string[] {
  return texto
    .split(/[,;]/)
    .map((p) => p.trim().replace(/\s+/g, " "))
    .filter((p) => p.length >= 2)
}

/** "https://www.Loja.com.br/oferta?x=1" e "loja.com.br" viram "loja.com.br". O que não parece site vira nulo. */
export function dominioDoSite(bruto: string): string | null {
  const sem =
    bruto
      .trim()
      .toLowerCase()
      .replace(/^[a-z]+:\/\//, "")
      .replace(/^www\./, "")
      .split(/[/?#]/)[0] ?? ""
  return /^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(sem) ? sem : null
}

/** "@perfil", "perfil" e "instagram.com/perfil" viram "perfil". O que não parece perfil vira nulo. */
export function usuarioDoInstagram(texto: string): string | null {
  let t = texto.trim()
  const doEndereco = t.match(/instagram\.com\/([A-Za-z0-9_.]+)/i)
  if (doEndereco?.[1]) t = doEndereco[1]
  t = t.replace(/^@/, "").replace(/\/+$/, "")
  return /^[A-Za-z0-9_.]{1,30}$/.test(t) ? t : null
}

/** Número inteiro dentro da faixa, ou nulo. */
export function quantidadeNaFaixa(
  texto: string,
  min: number,
  max: number
): number | null {
  if (!/^\d+$/.test(texto.trim())) return null
  const n = Number(texto)
  return n >= min && n <= max ? n : null
}
