import { useQuery } from "@tanstack/react-query"
import { api } from "./api"

export function useCustos(escopo: "projeto" | "todos" = "projeto") {
  return useQuery({ queryKey: ["custos", escopo], queryFn: () => api.custos(escopo) })
}

export function useAjustes() {
  return useQuery({ queryKey: ["ajustes"], queryFn: () => api.ajustes() })
}
