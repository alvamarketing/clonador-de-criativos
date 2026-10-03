import { useQuery } from "@tanstack/react-query"
import { api } from "./api"

export function useCustos() {
  return useQuery({ queryKey: ["custos"], queryFn: () => api.custos() })
}

export function useAjustes() {
  return useQuery({ queryKey: ["ajustes"], queryFn: () => api.ajustes() })
}
