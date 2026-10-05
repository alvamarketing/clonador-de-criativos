import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query"
import { useNavigate } from "react-router"
import { ServidorFora } from "@/lib/api"
import { apiFunil } from "./api"
import { emAndamento, INTERVALO_DO_ANDAMENTO_MS } from "./andamento"
import type { ParametrosDaEstimativa } from "./novo"
import type { NovoFunil } from "./types"

/**
 * As consultas do módulo Funil. As chaves começam por "funil" e ficam fora das globais do projeto: ao trocar de projeto elas somem,
 * e o funil de um projeto nunca aparece em outro.
 */
const CHAVE_DA_LISTA = ["funis"] as const
const chaveDoFunil = (id: string) => ["funil", id] as const

/** A lista de funis. Enquanto algum anda, olha de novo a cada 4 segundos. */
export function useFunis() {
  return useQuery({
    queryKey: CHAVE_DA_LISTA,
    queryFn: () => apiFunil.listar(),
    // O estado muda enquanto a pessoa está em outra página: ao voltar à lista, ela sempre confere de novo.
    staleTime: 0,
    refetchInterval: (q) =>
      q.state.data?.some((f) => emAndamento(f.estado))
        ? INTERVALO_DO_ANDAMENTO_MS
        : false,
  })
}

/** Um funil com as etapas, os concorrentes e a comparação. Atualiza sozinho a cada 4 segundos enquanto o estado não é final. */
export function useFunil(id: string | undefined) {
  return useQuery({
    queryKey: chaveDoFunil(id ?? ""),
    queryFn: () => apiFunil.obter(id!),
    enabled: Boolean(id),
    staleTime: 0,
    refetchInterval: (q) =>
      q.state.data && emAndamento(q.state.data.funil.estado)
        ? INTERVALO_DO_ANDAMENTO_MS
        : false,
  })
}

/**
 * O custo do funil com as escolhas atuais, sempre de novo (o gasto de hoje muda a cada pedido). Mantém o valor anterior
 * enquanto o novo chega: a conta não pisca ao trocar uma escolha.
 */
export function useEstimativaDoFunil(params: ParametrosDaEstimativa) {
  return useQuery({
    queryKey: ["funil-estimativa", params],
    queryFn: () => apiFunil.estimar(params),
    staleTime: 0,
    retry: false,
    placeholderData: keepPreviousData,
    refetchInterval: (q) =>
      q.state.error instanceof ServidorFora ? 5000 : false,
  })
}

/** O que um funil mexe: a página dele, a lista e o custo do dia (o que se gastou entra na conta). */
function atualizarFunil(cliente: QueryClient, id: string) {
  return Promise.all([
    cliente.invalidateQueries({ queryKey: chaveDoFunil(id) }),
    cliente.invalidateQueries({ queryKey: CHAVE_DA_LISTA }),
    cliente.invalidateQueries({ queryKey: ["funil-estimativa"] }),
  ])
}

/** Cria o funil e abre a página dele. É o clique que autoriza o gasto: o botão fica travado até o servidor responder. */
export function useCriarFunil() {
  const cliente = useQueryClient()
  const navegar = useNavigate()
  return useMutation({
    mutationFn: (corpo: NovoFunil) => apiFunil.criar(corpo),
    onSuccess: async (r) => {
      await cliente.invalidateQueries({ queryKey: CHAVE_DA_LISTA })
      navegar(`/funil/${r.id}`)
    },
  })
}

/** Manda continuar um funil que falhou. Fica "pendente" até a página já mostrar o novo estado, para o botão não voltar entre o clique e a lista. */
export function useContinuarFunil(id: string) {
  const cliente = useQueryClient()
  return useMutation({
    mutationFn: () => apiFunil.continuar(id),
    onSuccess: () => atualizarFunil(cliente, id),
  })
}

/** Manda cancelar. Pelo mesmo motivo do continuar, fica "pendente" até a página mostrar o estado novo. */
export function useCancelarFunil(id: string) {
  const cliente = useQueryClient()
  return useMutation({
    mutationFn: () => apiFunil.cancelar(id),
    onSuccess: () => atualizarFunil(cliente, id),
  })
}

/** Tira o funil da lista. Os dados que ele coletou continuam na Pesquisa. */
export function useApagarFunil(id: string) {
  const cliente = useQueryClient()
  return useMutation({
    mutationFn: () => apiFunil.apagar(id),
    onSuccess: async () => {
      cliente.removeQueries({ queryKey: chaveDoFunil(id) })
      await cliente.invalidateQueries({ queryKey: CHAVE_DA_LISTA })
    },
  })
}
