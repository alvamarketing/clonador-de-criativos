import { useQuery } from "@tanstack/react-query"
import { api } from "./api"
import type { TipoPedido } from "./types"

/** Lista de perfis. Com o servidor fora do ar, tenta de novo a cada 5 segundos até ele voltar. */
export function usePerfis() {
  return useQuery({
    queryKey: ["perfis"],
    queryFn: () => api.listarPerfis(),
    refetchInterval: (q) => (q.state.data?.servidorFora ? 5000 : false),
  })
}

/** Lista de pedidos. Enquanto algum ainda está coletando, olha de novo a cada 4 segundos. */
export function usePedidos(tipo?: TipoPedido) {
  return useQuery({
    queryKey: ["pedidos", tipo ?? "todos"],
    queryFn: () => api.listarPedidos(tipo),
    refetchInterval: (q) =>
      q.state.data?.some((p) => p.status === "coletando") ? 4000 : false,
  })
}

/** Um pedido com os anúncios e a análise. Atualiza sozinho enquanto a coleta ou a leitura andam. */
export function usePedido(id: string | undefined) {
  return useQuery({
    queryKey: ["pedido", id],
    queryFn: () => api.obterPedido(id!),
    enabled: Boolean(id),
    refetchInterval: (q) => {
      const p = q.state.data?.progresso
      return p && (p.coletando || p.emAndamento > 0) ? 4000 : false
    },
  })
}

export function useMarcas() {
  return useQuery({ queryKey: ["marcas"], queryFn: () => api.listarMarcas() })
}

export function useCustos() {
  return useQuery({ queryKey: ["custos"], queryFn: () => api.custos() })
}

export function useCriativos() {
  return useQuery({
    queryKey: ["criativos"],
    queryFn: () => api.listarCriativos(),
    refetchInterval: (q) =>
      q.state.data?.some((c) => c.status === "gerando") ? 4000 : false,
  })
}

export function useAjustes() {
  return useQuery({ queryKey: ["ajustes"], queryFn: () => api.ajustes() })
}
