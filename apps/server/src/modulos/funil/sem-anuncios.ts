import en from "../pesquisa/i18n/en"
import es from "../pesquisa/i18n/es"
import pt from "../pesquisa/i18n/pt"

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
export const falhaPorFaltaDeAnuncios = (erro: string | null) => ehUmaDestasMensagens(erro, ["pesquisa.coleta.semAnunciosPalavras", "pesquisa.coleta.semMidiaParaLer"])

/**
 * A própria execução do Apify terminou como falha (e não um erro depois dela, como baixar os anúncios)? Retomar a mesma execução daria
 * a mesma falha: aí o pedido novo é a saída, e o "Continuar" o paga uma vez por clique.
 */
export const falhaDaExecucaoNoApify = (erro: string | null) => ehUmaDestasMensagens(erro, ["pesquisa.coleta.buscaFalhouNoApify"])
