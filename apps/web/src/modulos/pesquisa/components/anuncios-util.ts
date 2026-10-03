import { useEffect } from "react"
import { ServidorFora } from "@/lib/api"
import { localeAtual, t } from "@/lib/i18n"
import { rotuloLegivel } from "@/modulos/pesquisa/lib/analise"
import type { Anuncio, GrupoDestino } from "@/modulos/pesquisa/lib/types"
import { motivoDeBloqueio } from "@/modulos/pesquisa/lib/bloqueio"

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
  if (dias === null) return t("pesquisa.anuncio.semDataInicio")
  if (dias === 0) return t("pesquisa.anuncio.noArDesdeHoje")
  return t("pesquisa.anuncio.diasNoAr", { count: dias })
}

/** Quantos dias o mais antigo roda, em frase curta. */
export function textoMaisAntigo(dias: number | null): string | null {
  if (dias === null) return null
  if (dias === 0) return t("pesquisa.anuncio.comecouHoje")
  return t("pesquisa.anuncio.maisAntigo", { count: dias })
}

export function tituloDoAnuncio(a: Anuncio): string {
  return (
    a.anuncio.titulo.trim() ||
    a.anuncio.texto.trim().slice(0, 90) ||
    a.anuncio.cta.trim() ||
    t("pesquisa.anuncio.semTitulo")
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
  if (a.falhou) return t("pesquisa.bloqueio.anuncioFalhou")
  if (a.pendente) return t("pesquisa.bloqueio.anuncioPendente")
  const motivo = motivoDeBloqueio(a)
  const semImagem =
    a.formato !== "video" &&
    !a.semLeitor &&
    !a.capa &&
    !(a.laminas && a.laminas > 0)
  // A frase padrão manda "analisar o perfil de novo", que não faz sentido para anúncio.
  if (motivo && semImagem) return t("pesquisa.bloqueio.anuncioSemImagem")
  if (motivo && a.semLeitor) return t("pesquisa.bloqueio.anuncioSemLeitor")
  return motivo
}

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
        rotuloLegivel(x.rotulo).localeCompare(
          rotuloLegivel(y.rotulo),
          localeAtual()
        )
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
      texto: t("pesquisa.erro.servidorNaoFalou"),
    }
  }
  return {
    fora: false,
    texto: erro instanceof Error ? erro.message : t("pesquisa.erro.inesperado"),
  }
}
