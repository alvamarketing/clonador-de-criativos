import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query"
import { useNavigate } from "react-router"
import { ErroApi, ServidorFora } from "@/lib/api"
import { apiFunil } from "./api"
import { andaSozinho, INTERVALO_DO_ANDAMENTO_MS } from "./andamento"
import { useValorComAtraso } from "./atraso"
import { marcacaoValida } from "./escolha"
import type { ParametrosDaEstimativa } from "./novo"
import type { NovoFunil } from "./types"

/**
 * As consultas do módulo Funil. As chaves começam por "funil" e ficam fora das globais do projeto: ao trocar de projeto elas somem,
 * e o funil de um projeto nunca aparece em outro.
 */
const CHAVE_DA_LISTA = ["funis"] as const
const chaveDoFunil = (id: string) => ["funil", id] as const

/**
 * A lista de funis. Enquanto algum anda sozinho, olha de novo a cada 4 segundos. Funil que espera a escolha não anda: não puxa o relógio.
 */
export function useFunis() {
  return useQuery({
    queryKey: CHAVE_DA_LISTA,
    queryFn: () => apiFunil.listar(),
    // O estado muda enquanto a pessoa está em outra página: ao voltar à lista, ela sempre confere de novo.
    staleTime: 0,
    refetchInterval: (q) =>
      q.state.data?.some((f) => andaSozinho(f.estado))
        ? INTERVALO_DO_ANDAMENTO_MS
        : false,
  })
}

/**
 * Um funil com as etapas, os concorrentes e a comparação. Atualiza sozinho a cada 4 segundos enquanto o funil anda. Na pausa da escolha
 * (`aguardando`) nada muda sozinho: a tela espera a pessoa, e o clique em Continuar ou Cancelar já a atualiza.
 */
export function useFunil(id: string | undefined) {
  return useQuery({
    queryKey: chaveDoFunil(id ?? ""),
    queryFn: () => apiFunil.obter(id!),
    enabled: Boolean(id),
    staleTime: 0,
    refetchInterval: (q) =>
      q.state.data && andaSozinho(q.state.data.funil.estado)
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

/** Quanto a tela espera depois do último clique numa caixa de marcar, antes de perguntar ao servidor o custo da Fase 2. */
export const ATRASO_DA_FASE2_MS = 350

/**
 * O custo da Fase 2 para os candidatos marcados (na ordem do ranking), calculado pelo servidor. Pergunta um instante depois do último
 * clique (a pessoa marca vários seguidos) e só quando a marcação vale. Enquanto o novo custo chega, o anterior continua à vista
 * (esmaecido, pelo `isPlaceholderData`); `chaveConsultada` diz de quais marcados é a consulta que vale agora.
 */
export function useFase2DoFunil(
  id: string,
  marcados: string[],
  limite: number
) {
  const cliente = useQueryClient()
  const chave = marcados.join(",")
  const chaveConsultada = useValorComAtraso(chave, ATRASO_DA_FASE2_MS)
  const idsConsultados =
    chaveConsultada === "" ? [] : chaveConsultada.split(",")
  const consulta = useQuery({
    queryKey: ["funil-fase2", id, chaveConsultada],
    queryFn: async () => {
      try {
        return await apiFunil.fase2(id, idsConsultados)
      } catch (erro) {
        // 404 e 409: o funil não é mais o que a tela mostra (cancelado em outra aba, ou já confirmado). A página o confere de novo.
        if (
          erro instanceof ErroApi &&
          (erro.status === 404 || erro.status === 409)
        )
          void cliente.invalidateQueries({ queryKey: chaveDoFunil(id) })
        throw erro
      }
    },
    enabled: marcacaoValida(idsConsultados.length, limite),
    staleTime: 0,
    retry: false,
    placeholderData: keepPreviousData,
    refetchInterval: (q) =>
      q.state.error instanceof ServidorFora ? 5000 : false,
  })
  return { consulta, chaveAtual: chave, chaveConsultada }
}

/**
 * Modo Pessoa, "Dos meus favoritos": as páginas de anúncios que o app já conhece. Olha de novo ao abrir a aba (a lista muda quando a
 * pessoa liga um perfil de anúncios a uma etiqueta em outra tela).
 */
export function usePaginasConhecidas() {
  return useQuery({
    queryKey: ["funil-paginas-conhecidas"],
    queryFn: () => apiFunil.paginasConhecidas(),
    staleTime: 0,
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

/**
 * Confirma quem entra no mapa e começa a Fase 2. É o clique que autoriza o segundo gasto: fica "pendente" até a página já mostrar o
 * novo estado. Quando o servidor recusa (409 ou 400), a mensagem dele fica em `error` e a página confere o estado de novo.
 */
export function useConfirmarFunil(id: string) {
  const cliente = useQueryClient()
  return useMutation({
    mutationFn: (candidatos: string[]) => apiFunil.confirmar(id, candidatos),
    onSuccess: () => atualizarFunil(cliente, id),
    onError: () => cliente.invalidateQueries({ queryKey: chaveDoFunil(id) }),
  })
}

/** Manda estudar os anúncios das ofertas de um funil pronto (o custo está à vista no cifrão do botão). Fica "pendente" até a página mostrar o novo estado. */
export function useEstudarAnuncios(id: string) {
  const cliente = useQueryClient()
  return useMutation({
    mutationFn: (porOferta?: number) => apiFunil.estudarAnuncios(id, porOferta),
    onSuccess: () => atualizarFunil(cliente, id),
    onError: () => cliente.invalidateQueries({ queryKey: chaveDoFunil(id) }),
  })
}

/** Manda consultar o Google para as ofertas de um funil pronto (o custo está à vista no cifrão do botão). Fica "pendente" até a página mostrar o novo estado. */
export function useConsultarGoogle(id: string) {
  const cliente = useQueryClient()
  return useMutation({
    mutationFn: () => apiFunil.consultarGoogle(id),
    onSuccess: () => atualizarFunil(cliente, id),
    onError: () => cliente.invalidateQueries({ queryKey: chaveDoFunil(id) }),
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
