import { t } from "@/lib/i18n"
import type { Classe, TipoInteracao } from "./types"

/** Os nomes das coisas na tela. Valor que o dicionário não conhece (o servidor ou o Jev pode trazer um novo) aparece como veio, sem quebrar. */

function traduzirOuCru(chave: string, cru: string): string {
  const texto = t(chave)
  return texto === chave ? cru.replaceAll("_", " ") : texto
}

export const nomeDaClasse = (c: Classe): string => t(`gosto.classe.${c}`)

/** "18 curtidas", "1 salvo", "79 stories". */
export const textoDaContagem = (tipo: TipoInteracao, n: number): string =>
  t(`gosto.contagem.${tipo}`, { count: n })

/** O código do motivo em palavras: "poucos seguidores". */
export const motivoEmPalavras = (motivo: string): string =>
  traduzirOuCru(`gosto.motivo.${motivo}`, motivo)

/** "poucos seguidores, você curte os stories". */
export const motivosEmPalavras = (motivos: readonly string[]): string =>
  motivos.map(motivoEmPalavras).join(", ")

export const nomeDaNatureza = (valor: string): string =>
  traduzirOuCru(`gosto.natureza.${valor}`, valor)

export const nomeDoFormato = (formato: string): string =>
  traduzirOuCru(`gosto.formato.${formato}`, formato)

/** Os nomes das dimensões e dos valores são os que a Pesquisa já traduz: "Por que prende", "dica prática". */
export const nomeDaDimensao = (dimensao: string): string =>
  traduzirOuCru(`pesquisa.rotulo.dimensao.${dimensao}`, dimensao)

export const nomeDoValor = (valor: string): string =>
  traduzirOuCru(`pesquisa.rotulo.valor.${valor}`, valor)

/** O tipo da interação, no singular, para o rótulo de uma abertura de exemplo ("salvo", "curtida"). */
export const nomeDoTipo = (tipo: string): string =>
  traduzirOuCru(`gosto.tipo.${tipo}`, tipo)

/** O que a pessoa fez com a publicação, no passado: "Salvou", "Curtiu", "Viu o vídeo". */
export const nomeDaAcao = (tipo: TipoInteracao): string =>
  traduzirOuCru(`gosto.itens.acao.${tipo}`, tipo)

/** O formato de UMA publicação, no singular ("Reel", "Post"). `nomeDoFormato` é o do gráfico, no plural. */
export const nomeDoFormatoDoItem = (formato: string): string =>
  traduzirOuCru(`gosto.itens.formato.${formato}`, formato)
