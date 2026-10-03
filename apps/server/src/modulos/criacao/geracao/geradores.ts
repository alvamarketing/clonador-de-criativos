import type { IdGerador } from "../schema"
import { t } from "../../../i18n"
import { geradorIzi } from "./gerador-izi"
import { geradorOpenRouter } from "./gerador-openrouter"

export type Unidade = "usd" | "creditos"

export interface Referencia {
  /** Nome que o gerador usa para a imagem, por exemplo "Logo da marca". */
  rotulo: string
  /** Caminho relativo à pasta de armazenamento. */
  caminho: string
}

export interface EntradaGeracao {
  nivel: string
  proporcao: string
  prompt: string
  referencias: Referencia[]
  /** Estável por tentativa: repetir o mesmo valor não cobra de novo. */
  chaveDeIdempotencia: string
  /** Teto aprovado para esta imagem, na unidade do gerador. */
  tetoPorImagem: number
  /** Já houve envio: retoma o acompanhamento em vez de enviar de novo (e pagar de novo). */
  retomarDe?: string
  /** Chamado assim que o gerador aceita o pedido, para guardar o identificador. */
  aoEnviar?: (id: string) => Promise<void>
}

export interface ResultadoGeracao {
  bytes: Buffer
  mime: string
  modelo: string
  /** Custo real, na unidade do gerador. */
  custo: number
  tokensEntrada?: number
}

export interface NivelInfo {
  id: string
  rotulo: string
  descricao: string
  modelo: string
  /** Custo estimado por imagem, na unidade do gerador. */
  custoPorImagem: number
  sugerido?: boolean
}

export interface SituacaoGerador {
  configurado: boolean
  motivo?: string
}

export interface Gerador {
  id: IdGerador
  nome: string
  unidade: Unidade
  /** Rótulo e descrição saem no idioma do app na hora em que alguém lê esta lista (por isso é um getter nos geradores). */
  readonly niveis: NivelInfo[]
  nivelPadrao: string
  situacao(): Promise<SituacaoGerador>
  gerar(entrada: EntradaGeracao): Promise<ResultadoGeracao>
}

export const GERADORES: Record<IdGerador, Gerador> = { openrouter: geradorOpenRouter, izi: geradorIzi }

export function obterGerador(id: string): Gerador {
  const g = (GERADORES as Record<string, Gerador | undefined>)[id]
  if (!g) throw new Error(t("criacao.gerador.desconhecido", { id }))
  return g
}

export function nivelDoGerador(gerador: Gerador, nivelId: string): NivelInfo {
  return gerador.niveis.find((n) => n.id === nivelId) ?? gerador.niveis.find((n) => n.id === gerador.nivelPadrao)!
}

/** Custo estimado de `n` imagens, na unidade do gerador. */
export function estimarGeracao(gerador: Gerador, nivelId: string, n: number) {
  const nivel = nivelDoGerador(gerador, nivelId)
  const porImagem = nivel.custoPorImagem
  const total = gerador.unidade === "usd" ? Math.round(n * porImagem * 10_000) / 10_000 : Math.round(n * porImagem * 100) / 100
  return { nivel: nivel.id, porImagem, total, unidade: gerador.unidade }
}
