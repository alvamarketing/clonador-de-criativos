import type { ExecucaoApify } from "../../../providers/apify"
import type { Coletada } from "../coleta"

/** As redes sociais cujas contas o app acompanha. */
export type Plataforma = "instagram" | "tiktok" | "facebook" | "youtube"
export const PLATAFORMAS: readonly Plataforma[] = ["instagram", "tiktok", "facebook", "youtube"]
export const ehPlataforma = (v: unknown): v is Plataforma => PLATAFORMAS.includes(v as Plataforma)

/** O que a coleta descobriu sobre a conta em si, além das publicações. */
export interface DadosDaConta {
  nome: string | null
  fotoUrl: string | null
  seguidores: number | null
}

export interface ColetaNormalizada {
  publicacoes: Coletada[]
  conta: DadosDaConta
  /** Mensagens de erro que o ator devolveu no lugar de publicações (conta privada, não existe...). */
  erros: string[]
}

export interface OpcoesDeColeta {
  usuario: string
  limite: number
  /** Só publicações a partir desta data (atualização). Sem ela, as mais recentes até o limite. */
  desde: Date | null
  /** O Apify para sozinho quando o gasto chega a este valor. */
  tetoUsd: number
}

/** Custo de uma coleta, em dólares. */
export interface CustoDeColeta {
  coletaUsd: number
  leituraUsd: number
  totalUsd: number
}

/** Tudo que muda de uma rede para outra: o ator do Apify, o jeito de ler a saída e o preço. */
export interface Rede {
  id: Plataforma
  /** Aceita "@conta", "conta" ou o endereço da conta. Devolve o nome canônico, ou null se não parecer válido. */
  limparUsuario(texto: string): string | null
  urlDoPerfil(usuario: string): string
  /** Estimativa antes de gastar. `atualizacao` é a coleta só do que é novo (alguns atores cobram a mais pelo filtro de data). */
  estimar(limite: number, atualizacao: boolean): CustoDeColeta
  /** Começa a coleta das publicações. */
  iniciar(opcoes: OpcoesDeColeta): Promise<ExecucaoApify>
  /** Coleta à parte para saber seguidores e foto (só o Instagram precisa: as outras redes trazem isso junto das publicações). */
  iniciarConta?(usuario: string): Promise<ExecucaoApify>
  /** Custo estimado da coleta à parte, em dólares. */
  usdConta: number
  normalizar(linhas: unknown[]): ColetaNormalizada
  normalizarConta?(linhas: unknown[]): DadosDaConta
  /** A rede entrega o arquivo de vídeo para a leitura por IA? Sem ele, o vídeo aparece com números e capa, sem leitura. */
  leVideos: boolean
}
