import { t } from "../../i18n"
import en from "../pesquisa/i18n/en"
import es from "../pesquisa/i18n/es"
import pt from "../pesquisa/i18n/pt"
import type { ModoDoFunil } from "./schema"

/** O erro que a Pesquisa guardou no pedido é uma destas mensagens, em qualquer um dos três idiomas? (A pessoa pode ter trocado o idioma do app entre a falha e o "Continuar".) */
function ehUmaDestasMensagens(erro: string | null, chaves: readonly string[]): boolean {
  if (erro === null) return false
  const dicionarios: Record<string, string>[] = [pt, en, es]
  return chaves.some((chave) => dicionarios.some((d) => d[chave] === erro))
}

/**
 * O pedido falhou porque a Meta não devolveu anúncio algum (e não por um erro do Apify, que vale tentar de novo)? A Pesquisa só guarda a
 * mensagem do erro, então se compara com ela. Repetir esse pedido seria pagar de novo por um resultado que a Meta já mostrou vazio.
 */
export const falhaPorFaltaDeAnuncios = (erro: string | null) => ehUmaDestasMensagens(erro, ["pesquisa.coleta.semAnunciosPalavras", "pesquisa.coleta.semAnunciosPagina", "pesquisa.coleta.semMidiaParaLer"])

/**
 * A própria execução do Apify terminou como falha (e não um erro depois dela, como baixar os anúncios)? Retomar a mesma execução daria
 * a mesma falha: aí o pedido novo é a saída, e o "Continuar" o paga uma vez por clique.
 */
export const falhaDaExecucaoNoApify = (erro: string | null) => ehUmaDestasMensagens(erro, ["pesquisa.coleta.buscaFalhouNoApify"])

/** O que o funil diz quando não há anúncio ativo para mapear: a palavra não achou (modo `anuncios`), ou a página não tem nenhum agora (modo `pessoa`). */
export const mensagemSemAnuncios = (modo: ModoDoFunil) => (modo === "pessoa" ? t("pesquisa.coleta.semAnunciosPagina") : t("funil.semAnunciosAtivos"))

/** O que o funil diz quando há anúncios, mas nenhum leva a página, WhatsApp nem checkout. */
export const mensagemSemCandidatos = (modo: ModoDoFunil) => (modo === "pessoa" ? t("funil.semCandidatosDaPagina") : t("funil.semCandidatos"))
