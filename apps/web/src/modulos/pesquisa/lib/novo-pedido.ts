/**
 * Lógica pura da página Novo pedido: um pedido só para todas as fontes. A pessoa escolhe "Onde buscar" (a fonte) e
 * "Buscar por" (o alvo). A escolha mora na URL (?fonte= e ?por=), e o formato antigo (?tipo=) continua valendo.
 * Sem React, para testar fácil.
 */

/** Onde buscar. */
export type Fonte = "anuncios" | "google" | "redes"

/** Buscar por. */
export type Alvo = "palavra" | "site" | "perfil"

export const FONTES: readonly Fonte[] = ["anuncios", "google", "redes"]
export const ALVOS: readonly Alvo[] = ["palavra", "site", "perfil"]

export const ehFonte = (v: unknown): v is Fonte => FONTES.some((f) => f === v)
export const ehAlvo = (v: unknown): v is Alvo => ALVOS.some((a) => a === v)

/** A combinação funciona hoje ("tem") ou fica para uma próxima etapa ("embreve"). Combinação que não está na tabela não faz sentido e nunca aparece. */
type Situacao = "tem" | "embreve"

const COMBINACOES: Record<Fonte, Partial<Record<Alvo, Situacao>>> = {
  anuncios: { palavra: "tem", site: "tem", perfil: "embreve" },
  google: { palavra: "tem", site: "embreve" },
  redes: { palavra: "embreve", perfil: "tem" },
}

export interface OpcaoDeAlvo {
  alvo: Alvo
  /** Falso para a combinação que ainda não existe: ela aparece desabilitada, com a dica "em breve". */
  disponivel: boolean
}

/** Os alvos que aparecem para uma fonte, na ordem palavra, site, perfil. Os que não fazem sentido para a fonte ficam de fora. */
export function alvosDaFonte(fonte: Fonte): OpcaoDeAlvo[] {
  return ALVOS.flatMap((alvo) => {
    const situacao = COMBINACOES[fonte][alvo]
    return situacao === undefined
      ? []
      : [{ alvo, disponivel: situacao === "tem" }]
  })
}

/** A combinação existe de verdade e dá para pedir. */
export const combinacaoExiste = (fonte: Fonte, alvo: Alvo): boolean =>
  COMBINACOES[fonte][alvo] === "tem"

/** O alvo que já vem escolhido ao entrar numa fonte: o primeiro que existe. */
export function alvoPadrao(fonte: Fonte): Alvo {
  return alvosDaFonte(fonte).find((o) => o.disponivel)?.alvo ?? "palavra"
}

export interface Combinacao {
  fonte: Fonte
  por: Alvo
}

/** O formato antigo (?tipo=) conhecia 3 jeitos de pedir: palavra e site eram de anúncios; perfil era de redes sociais. */
const FONTE_DO_TIPO_ANTIGO: Record<Alvo, Fonte> = {
  palavra: "anuncios",
  site: "anuncios",
  perfil: "redes",
}

export const PARAM_FONTE = "fonte"
export const PARAM_POR = "por"
export const PARAM_TIPO_ANTIGO = "tipo"

/**
 * A combinação que a URL pede. `?fonte=` vale primeiro; sem ele vale o formato antigo `?tipo=`; sem os dois, `?por=` acha a primeira
 * fonte que o tem; sem nada, Anúncios. Um `por` que não existe na fonte (em breve, ou que não faz sentido) cai no padrão da fonte.
 */
export function combinacaoDaUrl(params: URLSearchParams): Combinacao {
  const fonteParam = params.get(PARAM_FONTE)
  const porParam = params.get(PARAM_POR)
  const tipoAntigo = params.get(PARAM_TIPO_ANTIGO)

  const fonte: Fonte = ehFonte(fonteParam)
    ? fonteParam
    : ehAlvo(tipoAntigo)
      ? FONTE_DO_TIPO_ANTIGO[tipoAntigo]
      : ehAlvo(porParam)
        ? (FONTES.find((f) => combinacaoExiste(f, porParam)) ?? "anuncios")
        : "anuncios"

  const pedido = ehAlvo(porParam)
    ? porParam
    : ehAlvo(tipoAntigo)
      ? tipoAntigo
      : null
  return {
    fonte,
    por:
      pedido !== null && combinacaoExiste(fonte, pedido)
        ? pedido
        : alvoPadrao(fonte),
  }
}

/** Uma cópia dos parâmetros com a combinação escrita. O `?tipo=` antigo sai, e os outros parâmetros ficam como estão. */
export function escreverCombinacaoNaUrl(
  params: URLSearchParams,
  c: Combinacao
): URLSearchParams {
  const novo = new URLSearchParams(params)
  novo.delete(PARAM_TIPO_ANTIGO)
  novo.set(PARAM_FONTE, c.fonte)
  novo.set(PARAM_POR, c.por)
  return novo
}

/** A URL ainda está no formato antigo e deve ser reescrita no novo. */
export const urlNoFormatoAntigo = (params: URLSearchParams): boolean =>
  params.has(PARAM_TIPO_ANTIGO)

/** Trocar a fonte mantém o alvo quando ele existe na fonte nova; senão vai para o padrão dela. */
export function trocarFonte(atual: Combinacao, fonte: Fonte): Combinacao {
  return {
    fonte,
    por: combinacaoExiste(fonte, atual.por) ? atual.por : alvoPadrao(fonte),
  }
}

/** Trocar o alvo só vale se a combinação existe; senão a escolha fica como está. */
export function trocarAlvo(atual: Combinacao, por: Alvo): Combinacao {
  return combinacaoExiste(atual.fonte, por)
    ? { fonte: atual.fonte, por }
    : atual
}

/**
 * Para onde leva o botão "Novo pedido" de cada tela de histórico: a página Novo pedido já na fonte da tela.
 * Com `por`, já no alvo também (por exemplo, o "Fazer novo pedido" de uma busca por site que falhou).
 */
export function enderecoDoNovoPedido(fonte: Fonte, por?: Alvo): string {
  if (por) return `/?fonte=${fonte}&por=${por}`
  return fonte === "anuncios"
    ? "/?fonte=anuncios"
    : `/?fonte=${fonte}&por=${alvoPadrao(fonte)}`
}

/** Pedido de anúncios por palavra abre a página do pedido; por site, a do concorrente. */
export const destinoDeAnuncios = (
  por: "palavra" | "site",
  id: string
): string => (por === "site" ? `/concorrentes/${id}` : `/anuncios/${id}`)

/** A busca no Google abre a página da busca. */
export const destinoDoGoogle = (id: string): string =>
  `/concorrentes/google/${id}`

/** A análise de um perfil abre o acompanhado (a marca ou o criador); sem ele, o perfil da conta. */
export function destinoDeRedes(r: {
  acompanhadoId: string | null
  perfilId: string
}): string {
  return r.acompanhadoId
    ? `/organico/${r.acompanhadoId}`
    : `/perfil/${r.perfilId}`
}
