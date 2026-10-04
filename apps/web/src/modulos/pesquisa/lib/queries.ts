import { useQuery } from "@tanstack/react-query"
import { idiomaAtual } from "@/lib/i18n"
import { apiGoogle } from "./api-google"
import { buscaEmAndamento } from "./google"
import type { TipoPedido } from "./types"
import { apiPesquisa } from "@/modulos/pesquisa/lib/api"

/**
 * Lista de perfis. Com o servidor fora do ar, tenta de novo a cada 5 segundos até ele voltar.
 * O idioma entra na chave porque os perfis de exemplo trazem textos no idioma da tela.
 */
export function usePerfis() {
  return useQuery({
    queryKey: ["perfis", idiomaAtual()],
    queryFn: () => apiPesquisa.listarPerfis(),
    refetchInterval: (q) => (q.state.data?.servidorFora ? 5000 : false),
  })
}

/** Lista de pedidos. Enquanto algum ainda está coletando, olha de novo a cada 4 segundos. */
export function usePedidos(tipo?: TipoPedido) {
  return useQuery({
    queryKey: ["pedidos", tipo ?? "todos"],
    queryFn: () => apiPesquisa.listarPedidos(tipo),
    refetchInterval: (q) =>
      q.state.data?.some((p) => p.status === "coletando") ? 4000 : false,
  })
}

/** Um pedido com os anúncios e a análise. Atualiza sozinho enquanto a coleta ou a leitura andam. */
export function usePedido(id: string | undefined) {
  return useQuery({
    queryKey: ["pedido", id],
    queryFn: () => apiPesquisa.obterPedido(id!),
    enabled: Boolean(id),
    refetchInterval: (q) => {
      const p = q.state.data?.progresso
      return p && (p.coletando || p.emAndamento > 0) ? 4000 : false
    },
  })
}

/** Um acompanhado com as contas. Enquanto alguma conta tem coleta ou leitura andando, olha de novo a cada 4 segundos. */
export function useAcompanhado(id: string | undefined) {
  return useQuery({
    queryKey: ["acompanhado", id],
    queryFn: () => apiPesquisa.obterAcompanhado(id!),
    enabled: Boolean(id),
    refetchInterval: (q) =>
      q.state.data?.contas.some((c) => (c.emAndamento ?? 0) > 0) ? 4000 : false,
  })
}

/** Lista de buscas no Google. Enquanto alguma ainda busca, lê ou escreve a síntese, olha de novo a cada 4 segundos. */
export function useBuscasGoogle() {
  return useQuery({
    queryKey: ["buscas-google"],
    queryFn: () => apiGoogle.listarBuscas(),
    refetchInterval: (q) =>
      q.state.data?.some((b) => b.status === "buscando" || b.lendo > 0 || b.sinteseStatus === "gerando") ? 4000 : false,
  })
}

/** Uma busca com as páginas e a síntese. Atualiza sozinha enquanto algo anda. */
export function useBuscaGoogle(id: string | undefined) {
  return useQuery({
    queryKey: ["busca-google", id],
    queryFn: () => apiGoogle.obterBusca(id!),
    enabled: Boolean(id),
    refetchInterval: (q) => (q.state.data && buscaEmAndamento(q.state.data) ? 4000 : false),
  })
}
