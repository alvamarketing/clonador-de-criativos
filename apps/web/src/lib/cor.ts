/** Cores de destaque que a pessoa pode escolher em Configurações, mais as contas que garantem texto legível sobre qualquer uma. */

export interface Destaque {
  /** Também é a parte final da chave do nome: "nucleo.aparencia.cor.<id>". */
  id: string
  hex: string
}

/** O azul do produto é a primeira da lista e o padrão. Cada tom foi escolhido para o texto branco ler bem em cima (Laranja e Âmbar são claros e levam texto escuro). */
export const DESTAQUES: Destaque[] = [
  { id: "azul", hex: "#286eea" },
  { id: "violeta", hex: "#7c4dff" },
  { id: "rosa", hex: "#d6336f" },
  { id: "vermelho", hex: "#d93a40" },
  { id: "laranja", hex: "#ea6a12" },
  { id: "ambar", hex: "#f2a516" },
  { id: "verde", hex: "#17855a" },
  { id: "turquesa", hex: "#0a7f8a" },
]

export const AZUL_PADRAO = DESTAQUES[0]!.hex

const HEX = /^#[0-9a-f]{6}$/i

export const ehHex = (v: string): boolean => HEX.test(v.trim())

/** Aceita "e5484d", "#E5484D" e "#d93a40". Devolve #rrggbb em minúsculas, ou null. */
export function normalizarHex(v: string): string | null {
  const limpo = v.trim().replace(/^#?/, "#").toLowerCase()
  return HEX.test(limpo) ? limpo : null
}

export function hexParaRgb(hex: string): [number, number, number] {
  const n = Number.parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/** Luminância relativa, como na norma de acessibilidade WCAG: 0 é preto e 1 é branco. */
export function luminancia(hex: string): number {
  const [r, g, b] = hexParaRgb(hex).map((c) => {
    const x = c / 255
    return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4
  }) as [number, number, number]
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** Razão de contraste entre duas cores, de 1 a 21. Texto normal pede pelo menos 4,5. */
export function contraste(a: string, b: string): number {
  const [claro, escuro] = [luminancia(a), luminancia(b)].sort((x, y) => y - x) as [number, number]
  return (claro + 0.05) / (escuro + 0.05)
}

const BRANCO = "#ffffff"
const TINTA = "#0c1322"

/** A cor de texto (branco ou tinta escura) que se lê melhor sobre o fundo dado. */
export function corSobre(fundo: string): string {
  return contraste(fundo, BRANCO) >= contraste(fundo, TINTA) ? BRANCO : TINTA
}

/** Aplica a cor de destaque no documento. Sem cor, volta ao azul do CSS. */
export function aplicarDestaque(raiz: HTMLElement, hex: string | null) {
  if (hex && ehHex(hex)) {
    raiz.style.setProperty("--brand", hex)
    raiz.style.setProperty("--on-brand", corSobre(hex))
  } else {
    raiz.style.removeProperty("--brand")
    raiz.style.removeProperty("--on-brand")
  }
}

/** Ícone da aba do navegador na cor de destaque, como endereço de dados (não precisa de arquivo). */
export function faviconDoDestaque(hex: string): string {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32' fill='none'><rect width='32' height='32' rx='8' fill='#05070b'/><circle cx='16' cy='16' r='10' stroke='${hex}' stroke-opacity='.6' stroke-width='1.5'/><circle cx='16' cy='16' r='5' fill='${hex}'/><circle cx='23.4' cy='9.6' r='2' fill='${hex}'/></svg>`
  return `data:image/svg+xml,${encodeURIComponent(svg)}`
}
