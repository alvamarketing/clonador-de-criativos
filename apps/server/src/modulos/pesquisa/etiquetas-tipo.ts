import { jsonDaResposta } from "./json-da-resposta"
import type { TipoDeEtiqueta } from "./schema"

/** De onde veio o nome que a etiqueta ganhou: ajuda o modelo a entender o que está lendo. */
export type OrigemDaEtiqueta = "acompanhado" | "anunciante" | "site"

/** Quantas etiquetas vão numa chamada ao modelo (e numa tarefa). Uma busca de anúncios com 100 anunciantes vira 3 chamadas, não 100. */
export const ETIQUETAS_POR_LOTE = 40

const COMO_APARECEU: Record<OrigemDaEtiqueta, string> = {
  acompanhado: "conta que a pessoa acompanha nas redes sociais",
  anunciante: "página que anuncia na Meta (Facebook e Instagram)",
  site: "endereço de um site, em que o nome do negócio costuma ser a parte antes do .com",
}

/** A prioridade do nome guarda de onde ele veio: 3 acompanhado, 2 anunciante da Meta, 1 domínio. */
export const origemPelaPrioridade = (prioridade: number): OrigemDaEtiqueta => (prioridade >= 3 ? "acompanhado" : prioridade === 2 ? "anunciante" : "site")

export interface ItemParaClassificar {
  nome: string
  origem: OrigemDaEtiqueta
}

/**
 * Pergunta curta ao modelo de texto sobre um lote: cada nome, numerado a partir de 1, é de uma pessoa ou de um negócio? Só o nome e a
 * origem de cada um saem do app, nada mais.
 */
export function montarPromptDasEtiquetas(itens: ItemParaClassificar[]): string {
  return [
    "Você ajuda a organizar uma pesquisa de marketing. Para cada nome numerado abaixo, diga se é de uma PESSOA ou de um NEGÓCIO.",
    "Pessoa: especialista, criador de conteúdo ou profissional que trabalha com o próprio nome.",
    "Negócio: empresa, marca, escola, loja ou instituição.",
    "Na dúvida, responda negocio.",
    "",
    "Nomes, cada um com o jeito que apareceu:",
    ...itens.map((item, i) => `${i + 1}. ${JSON.stringify(item.nome.slice(0, 200))} (${COMO_APARECEU[item.origem]})`),
    "",
    'Responda só com um JSON que liga cada número ao tipo, neste formato: {"1":"pessoa","2":"negocio"}. Use só "pessoa" ou "negocio".',
  ].join("\n")
}

const semAcento = (texto: string) => texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim()

function comoTipo(valor: unknown): TipoDeEtiqueta | null {
  if (valor && typeof valor === "object" && !Array.isArray(valor)) return comoTipo((valor as { tipo?: unknown }).tipo)
  if (typeof valor !== "string") return null
  const limpo = semAcento(valor).replace(/^["']+|["'.]+$/g, "")
  return limpo === "pessoa" || limpo === "negocio" ? limpo : null
}

/**
 * Lê a resposta do modelo para um lote de `quantidade` nomes, com tolerância: JSON com ou sem cerca de código, "negócio" com acento,
 * maiúsculas e espaços, e até uma lista em vez de um objeto. Devolve um tipo (ou nulo) por nome, na ordem. Valor inválido ou faltando
 * vira nulo e não derruba o lote; resposta que nem é JSON deixa todos em branco (a pessoa escolhe na tela).
 */
export function interpretarTiposDasEtiquetas(resposta: string, quantidade: number): (TipoDeEtiqueta | null)[] {
  const tipos: (TipoDeEtiqueta | null)[] = Array.from({ length: quantidade }, () => null)
  let lido: unknown
  try {
    lido = jsonDaResposta(resposta)
  } catch {
    return tipos
  }
  if (Array.isArray(lido)) {
    lido.slice(0, quantidade).forEach((valor, i) => {
      tipos[i] = comoTipo(valor)
    })
  } else if (lido && typeof lido === "object") {
    for (const [chave, valor] of Object.entries(lido)) {
      const numero = Number(chave)
      if (Number.isInteger(numero) && numero >= 1 && numero <= quantidade) tipos[numero - 1] = comoTipo(valor)
    }
  }
  return tipos
}
