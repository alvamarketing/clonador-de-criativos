import { useQuery } from "@tanstack/react-query"
import { apiCriacao } from "@/modulos/criacao/lib/api"

export function useMarcas() {
  return useQuery({
    queryKey: ["marcas"],
    queryFn: () => apiCriacao.listarMarcas(),
  })
}

export function useCriativos() {
  return useQuery({
    queryKey: ["criativos"],
    queryFn: () => apiCriacao.listarCriativos(),
    refetchInterval: (q) =>
      q.state.data?.some((c) => c.status === "gerando") ? 4000 : false,
  })
}
