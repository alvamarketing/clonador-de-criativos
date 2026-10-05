import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query"
import { idiomaAtual } from "@/lib/i18n"
import { apiEtiquetas, type AjusteDeEtiqueta } from "./api-etiquetas"
import { apiGoogle } from "./api-google"
import { chaveComEtiqueta } from "./etiquetas"
import { buscaEmAndamento } from "./google"
import type { TipoPedido } from "./types"
import { apiPesquisa } from "@/modulos/pesquisa/lib/api"

/**
 * Lista de perfis. Com o servidor fora do ar, tenta de novo a cada 5 segundos até ele voltar.
 * O idioma entra na chave porque os perfis de exemplo trazem textos no idioma da tela.
 * Com `etiqueta`, os acompanhados são só os dessa pessoa ou negócio.
 */
export function usePerfis(etiqueta?: string) {
  return useQuery({
    queryKey: chaveComEtiqueta(["perfis", idiomaAtual()], etiqueta),
    queryFn: () => apiPesquisa.listarPerfis(etiqueta),
    refetchInterval: (q) => (q.state.data?.servidorFora ? 5000 : false),
  })
}

/** Lista de pedidos, só os de uma pessoa ou negócio quando há `etiqueta`. Enquanto algum ainda está coletando, olha de novo a cada 4 segundos. */
export function usePedidos(tipo?: TipoPedido, etiqueta?: string) {
  return useQuery({
    queryKey: chaveComEtiqueta(["pedidos", tipo ?? "todos"], etiqueta),
    queryFn: () => apiPesquisa.listarPedidos(tipo, etiqueta),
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

/** Lista de buscas no Google, só as de uma pessoa ou negócio quando há `etiqueta`. Enquanto alguma ainda busca, lê ou escreve a síntese, olha de novo a cada 4 segundos. */
export function useBuscasGoogle(etiqueta?: string) {
  return useQuery({
    queryKey: chaveComEtiqueta(["buscas-google"], etiqueta),
    queryFn: () => apiGoogle.listarBuscas(etiqueta),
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

/**
 * Pessoas e negócios do projeto, as mais cheias primeiro. O servidor sincroniza antes de responder, então
 * a lista é sempre buscada de novo ao abrir uma tela (staleTime 0). `habilitada` deixa a janela fechada sem consultar.
 */
export function useEtiquetas(ocultas = false, habilitada = true) {
  return useQuery({
    queryKey: ["etiquetas", ocultas ? "com-ocultas" : "visiveis"],
    queryFn: () => apiEtiquetas.listar(ocultas),
    enabled: habilitada,
    staleTime: 0,
  })
}

/** Uma etiqueta com as contagens. Dá 404 quando ela não existe neste projeto. */
export function useEtiqueta(id: string | undefined, habilitada = true) {
  return useQuery({
    queryKey: ["etiqueta", id],
    queryFn: () => apiEtiquetas.obter(id!),
    enabled: Boolean(id) && habilitada,
    staleTime: 0,
  })
}

/**
 * O nome de uma etiqueta aparece nos selos de todas as listas: mudar, juntar ou ocultar refaz essas consultas.
 * `exceto` é uma etiqueta que acabou de deixar de existir (a de origem de uma junção): não adianta pedi-la de novo.
 */
function atualizarTelasDasEtiquetas(cliente: QueryClient, exceto?: string) {
  void cliente.invalidateQueries({
    queryKey: ["etiqueta"],
    predicate: (q) => q.queryKey[1] !== exceto,
  })
  for (const chave of ["etiquetas", "pedidos", "buscas-google", "perfis", "criativos"])
    void cliente.invalidateQueries({ queryKey: [chave] })
}

/** Renomear, trocar o tipo ou ocultar. Devolve a etiqueta já atualizada. */
export function useEditarEtiqueta(id: string) {
  const cliente = useQueryClient()
  return useMutation({
    mutationFn: (ajuste: AjusteDeEtiqueta) => apiEtiquetas.editar(id, ajuste),
    onSuccess: (etiqueta) => {
      cliente.setQueryData(["etiqueta", id], etiqueta)
      atualizarTelasDasEtiquetas(cliente)
    },
  })
}

/** Junta a etiqueta `id` dentro de outra. A de origem deixa de existir; devolve a de destino. */
export function useJuntarEtiquetas(id: string) {
  const cliente = useQueryClient()
  return useMutation({
    mutationFn: (comId: string) => apiEtiquetas.juntar(id, comId),
    onSuccess: () => {
      // Esquecer, e não só deixar de refazer: com o dado antigo guardado, o Voltar mostraria uma etiqueta que já não existe.
      cliente.removeQueries({ queryKey: ["etiqueta", id] })
      atualizarTelasDasEtiquetas(cliente, id)
    },
  })
}
