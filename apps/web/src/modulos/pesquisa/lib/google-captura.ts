import { t } from "@/lib/i18n"
import type { DescricaoPagina, MidiaDaPagina } from "./google"

/**
 * Regras puras do print da página e do que a leitura viu nele (imagens, vídeo, contatos, o que ficou ilegível).
 * A folha da página só desenha o que estas funções decidem.
 */

/** O endereço da imagem do print (página inteira). Vai em `<img src>` e `<a href>`, que não mandam cabeçalho de projeto: o servidor acha pelo id. */
export const enderecoDaCaptura = (buscaId: string, paginaId: string) =>
  `/api/buscas-google/${encodeURIComponent(buscaId)}/paginas/${encodeURIComponent(paginaId)}/captura`

/** Quantos itens as listas curtas (contatos, ilegível) mostram. Lista maior que isso vira ruído numa folha estreita. */
export const ITENS_NA_LISTA_CURTA = 8

/** Tira os vazios e os repetidos (sem diferenciar maiúscula) e corta no limite. Aceita lista ausente. */
export function listaCurta(itens: readonly string[] | null | undefined, limite = ITENS_NA_LISTA_CURTA): string[] {
  const vistos = new Set<string>()
  const saida: string[] = []
  for (const bruto of itens ?? []) {
    const texto = typeof bruto === "string" ? bruto.trim() : ""
    const chave = texto.toLowerCase()
    if (!texto || vistos.has(chave)) continue
    vistos.add(chave)
    saida.push(texto)
    if (saida.length === limite) break
  }
  return saida
}

const IMAGENS_CONHECIDAS: Record<string, string> = {
  nenhuma: "pesquisa.google.pagina.midia.imagens.nenhuma",
  poucas: "pesquisa.google.pagina.midia.imagens.poucas",
  muitas: "pesquisa.google.pagina.midia.imagens.muitas",
}

export interface ResumoDaMidia {
  /** Os selos de uma linha, já no idioma da tela: "Muitas imagens", "Tem vídeo". */
  selos: string[]
  observacao: string
}

/**
 * O que mostrar da mídia da página. "Tem vídeo" só aparece quando a leitura afirmou (verdadeiro): falso e "não deu para ver" não dizem nada.
 * Quantidade de imagens fora de nenhuma, poucas e muitas aparece como a leitura a escreveu. Sem nada a dizer, devolve nulo e o bloco some.
 */
export function resumoDaMidia(midia: MidiaDaPagina | null | undefined): ResumoDaMidia | null {
  if (!midia) return null
  const selos: string[] = []
  const quantidade = typeof midia.quantidadeDeImagens === "string" ? midia.quantidadeDeImagens.trim() : ""
  if (quantidade) {
    const conhecida = quantidade.toLowerCase()
    selos.push(Object.hasOwn(IMAGENS_CONHECIDAS, conhecida) ? t(IMAGENS_CONHECIDAS[conhecida]!) : t("pesquisa.google.pagina.midia.imagens.outra", { quantidade }))
  }
  if (midia.temVideo === true) selos.push(t("pesquisa.google.pagina.midia.video"))
  const observacao = typeof midia.observacao === "string" ? midia.observacao.trim() : ""
  if (selos.length === 0 && !observacao) return null
  return { selos, observacao }
}

export interface BlocosDaImagem {
  midia: ResumoDaMidia | null
  contatos: string[]
  ilegivel: string[]
  /** Mostra o selo "Lida com o print". Leitura antiga, ou só de texto, não tem. */
  comImagem: boolean
}

/** Quais blocos a leitura com o print ganha na folha. Cada um só existe com conteúdo; leitura antiga volta tudo vazio. */
export function blocosDaImagem(leitura: Pick<DescricaoPagina, "midia" | "contatos" | "ilegivel" | "leituraComImagem">): BlocosDaImagem {
  return {
    midia: resumoDaMidia(leitura.midia),
    contatos: listaCurta(leitura.contatos),
    ilegivel: listaCurta(leitura.ilegivel),
    comImagem: leitura.leituraComImagem === true,
  }
}
