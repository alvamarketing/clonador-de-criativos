import { useEffect } from "react"
import { ServidorFora } from "@/lib/api"
import { rotuloLegivel } from "@/lib/analise"
import type { Anuncio, GrupoDestino } from "@/lib/types"
import { motivoDeBloqueio } from "@/pages/clonar/passo-referencia"

export const plural = (n: number, um: string, varios: string) =>
  `${n} ${n === 1 ? um : varios}`

/** As palavras de um pedido de busca chegam separadas por vírgula. */
export const palavrasDoTermo = (termo: string) =>
  termo
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean)

/** O endereço vem de terceiros: só http e https viram link. */
export function urlSegura(endereco: string | null | undefined): string | null {
  if (!endereco) return null
  try {
    const u = new URL(endereco)
    return u.protocol === "https:" || u.protocol === "http:"
      ? u.toString()
      : null
  } catch {
    return null
  }
}

/** Mesma regra do servidor: domínio mais caminho, sem parâmetros de rastreio e sem barra no fim. */
export function chaveDoAnuncio(a: Anuncio): string | null {
  const { destino, dominio } = a.anuncio
  if (!destino || !dominio) return null
  try {
    return `${dominio}${new URL(destino).pathname.replace(/\/+$/, "").toLowerCase()}`
  } catch {
    return null
  }
}

/** "/oferta" para uma página interna e "/" para a página inicial. */
export function caminhoDoGrupo(
  g: Pick<GrupoDestino, "chave" | "dominio">
): string {
  return g.chave.slice(g.dominio.length) || "/"
}

export function textoDeDias(dias: number | null): string {
  if (dias === null) return "sem data de início"
  if (dias === 0) return "no ar desde hoje"
  return `${dias} ${dias === 1 ? "dia" : "dias"} no ar`
}

/** Quantos dias o mais antigo roda, em frase curta. */
export function textoMaisAntigo(dias: number | null): string | null {
  if (dias === null) return null
  if (dias === 0) return "começou hoje"
  return `o mais antigo roda há ${dias} ${dias === 1 ? "dia" : "dias"}`
}

export function tituloDoAnuncio(a: Anuncio): string {
  return (
    a.anuncio.titulo.trim() ||
    a.anuncio.texto.trim().slice(0, 90) ||
    a.anuncio.cta.trim() ||
    "Anúncio sem título"
  )
}

const NOME_PLATAFORMA: Record<string, string> = {
  facebook: "Facebook",
  instagram: "Instagram",
  messenger: "Messenger",
  audience_network: "Audience Network",
  whatsapp: "WhatsApp",
  threads: "Threads",
}

export const nomePlataforma = (p: string) =>
  NOME_PLATAFORMA[p.toLowerCase()] ??
  p.replaceAll("_", " ").replace(/^./, (c) => c.toUpperCase())

export type EstadoDaLeitura = "lida" | "pendente" | "falhou" | "sem"

export function estadoDaLeitura(a: Anuncio): EstadoDaLeitura {
  if (a.falhou) return "falhou"
  if (a.pendente) return "pendente"
  if (a.semLeitor) return "sem"
  return "lida"
}

/** Por que este anúncio ainda não pode ser clonado. Nulo quando pode. */
export function motivoDeBloqueioAnuncio(a: Anuncio): string | null {
  if (a.falhou)
    return "A leitura deste anúncio falhou, então ainda não dá para clonar."
  if (a.pendente)
    return "Este anúncio ainda está na fila de leitura. Quando a leitura terminar, dá para clonar."
  const motivo = motivoDeBloqueio(a)
  const semImagem =
    a.formato !== "video" &&
    !a.semLeitor &&
    !a.capa &&
    !(a.laminas && a.laminas > 0)
  // A frase padrão manda "analisar o perfil de novo", que não faz sentido para anúncio.
  if (motivo && semImagem)
    return "A imagem deste anúncio não está guardada no servidor, então não dá para clonar."
  if (motivo && a.semLeitor)
    return "Este anúncio foi coletado antes de o app ler imagem e carrossel, então não dá para clonar."
  return motivo
}

export const linkDeClonar = (a: Anuncio, voltarPara: string) =>
  `/clonar/${a.perfilId}/${a.id}?de=${encodeURIComponent(voltarPara)}`

export interface RotuloFrequente {
  rotulo: string
  qtd: number
  /** Parte dos anúncios lidos que têm o rótulo, de 0 a 100. */
  pct: number
}

/** Os rótulos mais comuns entre os anúncios que já foram lidos. */
export function rotulosFrequentes(
  anuncios: Anuncio[],
  max = 8
): RotuloFrequente[] {
  const lidos = anuncios.filter((a) => a.rotulos.length > 0)
  const contagem = new Map<string, number>()
  for (const a of lidos)
    for (const r of new Set(a.rotulos))
      contagem.set(r, (contagem.get(r) ?? 0) + 1)
  return [...contagem.entries()]
    .map(([rotulo, qtd]) => ({ rotulo, qtd, pct: (qtd / lidos.length) * 100 }))
    .sort(
      (x, y) =>
        y.qtd - x.qtd ||
        rotuloLegivel(x.rotulo).localeCompare(rotuloLegivel(y.rotulo), "pt-BR")
    )
    .slice(0, max)
}

/** O terço dos anúncios lidos que está há mais tempo no ar. Com menos de 6, não há comparação que valha. */
export function tercoMaisAntigo(anuncios: Anuncio[]): Anuncio[] {
  const lidos = anuncios.filter(
    (a) => a.rotulos.length > 0 && a.diasNoAr !== null
  )
  if (lidos.length < 6) return []
  return [...lidos]
    .sort((x, y) => (y.diasNoAr ?? 0) - (x.diasNoAr ?? 0))
    .slice(0, Math.ceil(lidos.length / 3))
}

/** Com o servidor desligado a consulta fica em erro: tenta de novo a cada 5 segundos até ele voltar. */
export function useTentarDeNovoSeForaDoAr(
  erro: unknown,
  refazer: () => unknown
) {
  const fora = erro instanceof ServidorFora
  useEffect(() => {
    if (!fora) return
    const relogio = setInterval(() => void refazer(), 5000)
    return () => clearInterval(relogio)
  }, [fora, refazer])
}

/** Texto para mostrar quando uma consulta falha. */
export function mensagemDeErro(erro: unknown): {
  fora: boolean
  texto: string
} {
  if (erro instanceof ServidorFora) {
    return {
      fora: true,
      texto:
        "Não consegui falar com o servidor. Ele pode estar reiniciando: esta página tenta de novo sozinha.",
    }
  }
  return {
    fora: false,
    texto:
      erro instanceof Error ? erro.message : "Algo deu errado. Tente de novo.",
  }
}
