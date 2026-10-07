/**
 * O termo que o funil entrega à Pesquisa nas buscas que ele cria sem a pessoa: a busca de páginas (confirmação) e a busca do cruzamento.
 * A Pesquisa recusa termo com mais de 200 caracteres ou mais de 32 palavras, e uma recusa ali depois de a Fase 1 paga faria o Confirmar
 * falhar para sempre. Por isso essas buscas nunca recebem o termo do funil como está: recebem a primeira palavra-chave, já cortada para
 * caber. (A criação do funil confere o termo inteiro antes de pagar; isto vale também para o funil que já existia.)
 */
import { palavrasDoPedido } from "../pesquisa/anuncios"

const MAX_CARACTERES = 200
const MAX_PALAVRAS = 32

export function termoSeguro(termo: string): string {
  const primeira = palavrasDoPedido(termo)[0] ?? termo
  const cortado = primeira.replace(/\s+/g, " ").trim().split(" ").slice(0, MAX_PALAVRAS).join(" ").slice(0, MAX_CARACTERES).trim()
  return cortado.length >= 2 ? cortado : "funil"
}
