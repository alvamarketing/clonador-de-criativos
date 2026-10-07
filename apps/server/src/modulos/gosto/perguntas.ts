import { escolha, PERGUNTAS_ORGANICO, type Pergunta } from "../../providers/jev"
import type { Formato } from "./tipos"

/**
 * O que o Jev recebe de uma publicação que a pessoa curtiu ou salvou. SÓ a legenda (até `LEGENDA_PARA_O_JEV` caracteres, com as menções
 * trocadas por @conta) e o formato: nunca o @ ou o nome da conta dona, o número de seguidores nem a data. A exportação do Instagram não traz o vídeo nem a imagem, então o Jev lê o
 * que está escrito e classifica com a mesma régua da Pesquisa (`PERGUNTAS_ORGANICO`), mais a natureza do conteúdo.
 */

export const LEGENDA_PARA_O_JEV = 1_500

/** Abaixo desta confiança a resposta vira `incerto`: melhor não afirmar do que contar um chute como dado. */
export const CONFIANCA_MINIMA = 0.6

export const NATUREZAS = ["relato_pessoal", "ensina", "opiniao_ou_noticia", "entretenimento", "divulgacao_ou_venda", "outro"] as const
export type Natureza = (typeof NATUREZAS)[number]

const NATUREZA = escolha("Que tipo de conteúdo é esta publicação, pelo que a legenda diz? Escolha a natureza principal, não o assunto.", {
  relato_pessoal: "Quem escreve conta a própria vida, uma experiência, bastidores ou uma opinião pessoal, falando de si",
  ensina: "Ensina algo: dica, passo a passo, explicação ou método",
  opiniao_ou_noticia: "Dá uma opinião sobre um assunto, uma notícia ou uma tendência, sem falar da própria vida",
  entretenimento: "Humor, meme, frase de efeito ou conteúdo feito para divertir ou inspirar",
  divulgacao_ou_venda: "Divulga ou vende produto, serviço, curso, evento ou vaga",
  outro: "Um tipo claro fora dos outros",
})

/** A natureza mais as oito dimensões da Pesquisa, com as mesmas chaves de opção (os rótulos traduzidos da tela servem aos dois). */
export const PERGUNTAS_DO_GOSTO: Record<string, Pergunta> = { natureza: NATUREZA, ...PERGUNTAS_ORGANICO }

/** As chaves de opção que cada pergunta aceita, para recusar um valor que o Jev inventasse. */
export const OPCOES_VALIDAS: Record<string, Set<string>> = Object.fromEntries(
  Object.entries(PERGUNTAS_DO_GOSTO).map(([pergunta, p]) => [pergunta, new Set(p.type === "choice" ? Object.keys(p.criteria) : [])]),
)

/**
 * Troca cada menção (@alguém) por @conta: a legenda de um post cita outras contas, e o Jev não precisa de nenhum nome de conta para
 * classificar. O e-mail (a@b.com) não é menção: o @ dele vem colado numa letra.
 */
export const mascararMencoes = (texto: string): string => texto.replace(/(?<![\w@])@\w+(?:\.\w+)*/g, "@conta")

/** O `state` da chamada ao Jev. As chaves seguem as da Pesquisa, que é o que as perguntas das dimensões esperam ler. */
export function estadoParaOJev(legenda: string, formato: Formato): Record<string, unknown> {
  const texto = mascararMencoes(legenda.trim()).slice(0, LEGENDA_PARA_O_JEV)
  return {
    abertura: texto.split(/\r?\n/).find((l) => l.trim() !== "")?.trim().slice(0, 300) ?? "",
    roteiro_completo: texto,
    tipo_de_publicacao: formato,
    observacao:
      "Só a legenda escrita da publicação: o vídeo ou a imagem não foram vistos e nada é falado. Trate a legenda como o roteiro inteiro e a sua primeira linha como a abertura.",
  }
}
