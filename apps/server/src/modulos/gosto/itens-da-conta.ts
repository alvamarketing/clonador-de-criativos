import type { Classificacao, Contagens, Formato, TipoInteracao } from "./tipos"

/**
 * O painel "Ver os conteúdos" de uma conta: o que a pessoa viu, curtiu e salvou dela. Funções puras: recebem o que o banco leu e montam
 * a resposta. O banco fica em dados.ts. Tudo isto já está guardado em `gosto_itens`, então não há serviço externo nem custo.
 */

/** Até quantos itens a resposta traz. O `total` diz quantos a conta tem, para a tela avisar quando passou disto. */
export const LIMITE_DE_ITENS_DA_CONTA = 200

/** A ordem em que os tipos aparecem: o que a pessoa guardou ou escreveu pesa mais que o que só passou pela tela. */
export const ORDEM_DOS_TIPOS: readonly TipoInteracao[] = ["salvo", "comentario", "curtida", "video_assistido", "post_visto", "visto", "story_curtido"]

/** Dos quais o app não guarda o conteúdo: o texto do comentário nunca é guardado, e o link de um story some em 24 horas. Só entram na contagem. */
export const TIPOS_SEM_CONTEUDO: readonly TipoInteracao[] = ["story_curtido", "comentario"]

export const temConteudoGuardado = (tipo: TipoInteracao): boolean => !TIPOS_SEM_CONTEUDO.includes(tipo)

export interface ItemDaConta {
  id: string
  tipo: TipoInteracao
  formato: Formato
  /** Nulo para comentário (a chave interna não é um link) e para story (o link some em 24 horas). */
  url: string | null
  interagiuEm: string
  /** Vazia se não há. */
  legenda: string
  hashtags: string[]
  /** A natureza que o Jev achou, se o item já foi classificado e a resposta não é `incerto`. */
  natureza: string | null
  /** O tema que o Jev achou, com a mesma regra. */
  tema: string | null
}

export interface ItensDaConta {
  conta: { id: string; usuario: string; nome: string | null; seguidores: number | null }
  itens: ItemDaConta[]
  /** Quantos itens com conteúdo a conta tem no total (a lista traz até `LIMITE_DE_ITENS_DA_CONTA`). */
  total: number
  /** Contagem de TODOS os itens da conta, inclusive stories curtidos e comentários. */
  porTipo: Contagens
  /** Stories curtidos mais comentários: o app não guarda o conteúdo deles. */
  semConteudo: number
}

/** O que o banco lê de cada item. */
export interface LinhaDeItem {
  id: string
  tipo: TipoInteracao
  formato: Formato
  url: string
  interagiuEm: Date
  legenda: string
  hashtags: string[] | null
  classificacao: Classificacao | null
}

/** O lugar do tipo na ordem da lista. Tipo desconhecido vai para o fim. */
export const posicaoDoTipo = (tipo: string): number => {
  const i = ORDEM_DOS_TIPOS.indexOf(tipo as TipoInteracao)
  return i < 0 ? ORDEM_DOS_TIPOS.length : i
}

/** Por tipo na ordem acima; dentro do tipo, o mais recente primeiro; no empate, pelo id (a ordem nunca pula entre duas chamadas). */
export const compararItens = (a: Pick<ItemDaConta, "id" | "tipo" | "interagiuEm">, b: Pick<ItemDaConta, "id" | "tipo" | "interagiuEm">): number =>
  posicaoDoTipo(a.tipo) - posicaoDoTipo(b.tipo) || Date.parse(b.interagiuEm) - Date.parse(a.interagiuEm) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)

export const ordenarItens = <T extends Pick<ItemDaConta, "id" | "tipo" | "interagiuEm">>(itens: readonly T[]): T[] => [...itens].sort(compararItens)

/** O valor que o Jev respondeu, ou nulo quando ainda não classificou ou ficou em dúvida (`incerto`). */
const valorCerto = (valor: string | undefined): string | null => (valor && valor !== "incerto" ? valor : null)

export function montarItem(linha: LinhaDeItem): ItemDaConta {
  const guardado = temConteudoGuardado(linha.tipo)
  return {
    id: linha.id,
    tipo: linha.tipo,
    formato: linha.formato,
    // Comentário não tem link (a chave é interna) e o de um story já não abre: nos dois casos a tela não mostra "Ver no Instagram".
    url: linha.tipo === "comentario" || linha.formato === "story" ? null : linha.url,
    interagiuEm: linha.interagiuEm.toISOString(),
    legenda: guardado ? linha.legenda : "",
    hashtags: guardado && Array.isArray(linha.hashtags) ? linha.hashtags : [],
    natureza: valorCerto(linha.classificacao?.natureza),
    tema: valorCerto(linha.classificacao?.labels?.tema?.valor),
  }
}

/** Quantos itens com conteúdo a conta tem: tudo o que não é story curtido nem comentário. */
export const totalComConteudo = (porTipo: Contagens): number =>
  Object.entries(porTipo).reduce((soma, [tipo, n]) => (temConteudoGuardado(tipo as TipoInteracao) ? soma + (n ?? 0) : soma), 0)

/** Stories curtidos mais comentários. */
export const totalSemConteudo = (porTipo: Contagens): number => (porTipo.story_curtido ?? 0) + (porTipo.comentario ?? 0)

/**
 * A resposta. A lista só leva tipos com conteúdo guardado (story curtido e comentário só entram na contagem), na ordem de `compararItens`,
 * até o limite. O banco já traz os itens na mesma ordem e só os primeiros do limite; a ordem final é a daqui.
 */
export function montarItensDaConta(entrada: { conta: ItensDaConta["conta"]; linhas: readonly LinhaDeItem[]; porTipo: Contagens }): ItensDaConta {
  const itens = ordenarItens(entrada.linhas.filter((l) => temConteudoGuardado(l.tipo)).map(montarItem)).slice(0, LIMITE_DE_ITENS_DA_CONTA)
  return {
    conta: entrada.conta,
    itens,
    total: totalComConteudo(entrada.porTipo),
    porTipo: entrada.porTipo,
    semConteudo: totalSemConteudo(entrada.porTipo),
  }
}
