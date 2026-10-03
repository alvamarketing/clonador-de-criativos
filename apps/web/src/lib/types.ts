import type { Idioma } from "./i18n"

export type Provedor = "openrouter" | "jev" | "apify" | "izi"

export interface StatusChave {
  provedor: Provedor
  nome: string
  configurada: boolean
  fonte: "app" | "ambiente" | null
  atualizadoEm: string | null
}

export type Unidade = "usd" | "creditos"

export interface CustosResposta {
  hojeUsd: number
  mesUsd: number
  orcamentoUsdDia: number
  porProvedor: {
    provedor: string
    chamadas: number
    usd: number
    creditos: number
  }[]
  porOperacao: {
    provedor: string
    operacao: string
    chamadas: number
    usd: number
  }[]
  /** Últimos 14 dias, em ordem. Dias sem gasto não aparecem. `dia` é AAAA-MM-DD. */
  porDia: { dia: string; usd: number }[]
  recentes: {
    id: string
    provedor: string
    modelo: string
    operacao: string
    usd: number
    creditos: number | null
    criadoEm: string
  }[]
}

/** Limite de gasto por dia. `origem` diz se veio do app ou do arquivo .env do servidor. */
export interface Ajustes {
  orcamentoUsdDia: number
  origem: "app" | "ambiente"
  hojeUsd: number
  minimo: number
  maximo: number
}

/** Como o app se apresenta: nome, cor de destaque (#rrggbb, ou nada para o azul do produto) e logo. */
export interface Aparencia {
  nome: string
  cor: string | null
  logoUrl: string | null
  /** Idioma que a pessoa escolheu para o app. Null enquanto ela não escolheu. */
  idioma: Idioma | null
  /** Em que idioma a IA escreve: o mesmo do app, o da referência, ou um idioma fixo. */
  idiomaConteudo: IdiomaDoConteudo
}

export type IdiomaDoConteudo = "app" | "referencia" | Idioma
