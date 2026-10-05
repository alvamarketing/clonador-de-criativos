import { useQuery } from "@tanstack/react-query"
import { apiCriacao } from "@/modulos/criacao/lib/api"
import { chaveComEtiqueta } from "@/modulos/pesquisa/lib/etiquetas"

export function useMarcas() {
  return useQuery({
    queryKey: ["marcas"],
    queryFn: () => apiCriacao.listarMarcas(),
  })
}

/** Os criativos do projeto, só os de uma pessoa ou negócio quando há `etiqueta`. */
export function useCriativos(etiqueta?: string) {
  return useQuery({
    queryKey: chaveComEtiqueta(["criativos"], etiqueta),
    queryFn: () => apiCriacao.listarCriativos(etiqueta),
    refetchInterval: (q) =>
      q.state.data?.some((c) => c.status === "gerando") ? 4000 : false,
  })
}
