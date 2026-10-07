import type { Classe, Contagens, MotivoSugestao, Sugestao } from "./tipos"

/**
 * A sugestão de "Interesse" ou "Relação" para uma conta. É só um palpite com os motivos à vista: quem decide é a pessoa, e a decisão
 * dela nunca é sobrescrita. Cada sinal soma pontos de PROXIMIDADE (positivo aponta para relação, negativo para interesse).
 * Todos os limites ficam aqui, nomeados, para o Tai ajustar depois de ver dados reais: nenhum deles foi medido ainda.
 */

// Seguidores: conta pequena costuma ser gente que a pessoa conhece; conta grande, criador ou marca.
export const SEGUIDORES_MUITO_POUCOS = 1_000
export const SEGUIDORES_POUCOS = 5_000
export const SEGUIDORES_MODERADOS = 20_000
export const SEGUIDORES_MUITOS = 100_000
export const SEGUIDORES_ENORME = 1_000_000

export const PONTOS_MUITO_POUCOS_SEGUIDORES = 3
export const PONTOS_POUCOS_SEGUIDORES = 2
export const PONTOS_SEGUIDORES_MODERADOS = 1
export const PONTOS_MUITOS_SEGUIDORES = -2
export const PONTOS_SEGUIDORES_ENORME = -3

export const PONTOS_VERIFICADA = -2
export const PONTOS_CONTA_DE_NEGOCIO = -1

// Stories: quase só se curte story de quem se conhece.
export const STORIES_CURTIDOS_MINIMO = 5
/** Os stories curtidos têm de ser ao menos tantas vezes as curtidas e os salvos somados. */
export const STORIES_CONTRA_POSTS = 3
export const PONTOS_CURTE_OS_STORIES = 2

export const PONTOS_VOCE_COMENTOU = 1

// O que o Jev achou do conteúdo (só conta com itens classificados).
export const CLASSIFICADOS_MINIMO_PESSOAL = 2
export const PESSOAL_MINIMO = 0.5
export const PONTOS_CONTEUDO_PESSOAL = 3
export const CLASSIFICADOS_MINIMO_PROFISSIONAL = 3
export const PESSOAL_MAXIMO_PROFISSIONAL = 0.1
export const PONTOS_CONTEUDO_PROFISSIONAL = -1

export const SALVOS_MINIMO = 2
export const PONTOS_SALVOU_CONTEUDO = -2

/** A soma de proximidade a partir da qual a sugestão é "relação", e a até a qual é "interesse". Entre as duas não há sugestão. */
export const SOMA_PARA_RELACAO = 3
export const SOMA_PARA_INTERESSE = -1

export interface EntradaDaSugestao {
  /** Nulo quando não foi lido (ou a conta não foi encontrada): sem número, não há sinal de seguidores. */
  seguidores: number | null
  verificada: boolean | null
  empresa: boolean | null
  contagens: Contagens
  /** Itens da conta já classificados pelo Jev. */
  classificados: number
  /** Dos classificados, quantos têm natureza `relato_pessoal`. */
  pessoais: number
}

export interface ResultadoDaSugestao {
  sugestao: Sugestao | null
  /** Só os sinais que apontam para a sugestão (nunca os contrários). Vazio quando não há sugestão. */
  motivos: MotivoSugestao[]
  /** A soma de proximidade, para conferir a conta. */
  pontuacao: number
}

/** Cada sinal que disparou, com os pontos dele, na ordem do desenho. */
export function sinaisDaConta(e: EntradaDaSugestao): { motivo: MotivoSugestao; pontos: number }[] {
  const sinais: { motivo: MotivoSugestao; pontos: number }[] = []
  const c = e.contagens
  const seguidores = e.seguidores

  if (seguidores !== null) {
    if (seguidores < SEGUIDORES_MUITO_POUCOS) sinais.push({ motivo: "poucos_seguidores", pontos: PONTOS_MUITO_POUCOS_SEGUIDORES })
    else if (seguidores < SEGUIDORES_POUCOS) sinais.push({ motivo: "poucos_seguidores", pontos: PONTOS_POUCOS_SEGUIDORES })
    else if (seguidores < SEGUIDORES_MODERADOS) sinais.push({ motivo: "poucos_seguidores", pontos: PONTOS_SEGUIDORES_MODERADOS })
    else if (seguidores >= SEGUIDORES_ENORME) sinais.push({ motivo: "muitos_seguidores", pontos: PONTOS_SEGUIDORES_ENORME })
    else if (seguidores >= SEGUIDORES_MUITOS) sinais.push({ motivo: "muitos_seguidores", pontos: PONTOS_MUITOS_SEGUIDORES })
  }
  if (e.verificada === true) sinais.push({ motivo: "verificada", pontos: PONTOS_VERIFICADA })
  if (e.empresa === true) sinais.push({ motivo: "conta_de_negocio", pontos: PONTOS_CONTA_DE_NEGOCIO })

  const stories = c.story_curtido ?? 0
  const posts = (c.curtida ?? 0) + (c.salvo ?? 0)
  if (stories >= STORIES_CURTIDOS_MINIMO && stories >= STORIES_CONTRA_POSTS * posts) sinais.push({ motivo: "curte_os_stories", pontos: PONTOS_CURTE_OS_STORIES })

  if ((c.comentario ?? 0) >= 1 && (seguidores === null || seguidores < SEGUIDORES_MODERADOS)) sinais.push({ motivo: "voce_comentou", pontos: PONTOS_VOCE_COMENTOU })

  if (e.classificados >= CLASSIFICADOS_MINIMO_PESSOAL && e.pessoais / e.classificados >= PESSOAL_MINIMO) sinais.push({ motivo: "conteudo_pessoal", pontos: PONTOS_CONTEUDO_PESSOAL })
  if (e.classificados >= CLASSIFICADOS_MINIMO_PROFISSIONAL && e.pessoais / e.classificados <= PESSOAL_MAXIMO_PROFISSIONAL) sinais.push({ motivo: "conteudo_profissional", pontos: PONTOS_CONTEUDO_PROFISSIONAL })

  if ((c.salvo ?? 0) >= SALVOS_MINIMO) sinais.push({ motivo: "salvou_conteudo", pontos: PONTOS_SALVOU_CONTEUDO })
  return sinais
}

/** Soma os sinais: a partir de `SOMA_PARA_RELACAO` sugere relação, até `SOMA_PARA_INTERESSE` sugere interesse, no meio não sugere. */
export function sugerirClasse(entrada: EntradaDaSugestao): ResultadoDaSugestao {
  const sinais = sinaisDaConta(entrada)
  const pontuacao = sinais.reduce((soma, s) => soma + s.pontos, 0)
  if (pontuacao >= SOMA_PARA_RELACAO) return { sugestao: "relacao", motivos: sinais.filter((s) => s.pontos > 0).map((s) => s.motivo), pontuacao }
  if (pontuacao <= SOMA_PARA_INTERESSE) return { sugestao: "interesse", motivos: sinais.filter((s) => s.pontos < 0).map((s) => s.motivo), pontuacao }
  return { sugestao: null, motivos: [], pontuacao }
}

/** A classe que vale: a decisão da pessoa, senão a sugestão, senão nenhuma ("sem decisão"). */
export const classeEfetiva = (decisao: Classe | null, sugestao: Sugestao | null): Classe | null => decisao ?? sugestao ?? null
