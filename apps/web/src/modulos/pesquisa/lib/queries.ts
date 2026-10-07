import { useEffect, useRef } from "react"
import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query"
import { idiomaAtual } from "@/lib/i18n"
import { apiEtiquetas, type AjusteDeEtiqueta } from "./api-etiquetas"
import { apiGoogle } from "./api-google"
import { chaveComEtiqueta, comFavorita } from "./etiquetas"
import { buscaEmAndamento } from "./google"
import type { Etiqueta, TipoPedido } from "./types"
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

/** Os anúncios de uma pessoa ou negócio (os que ficam mais tempo no ar) e os totais. */
export function useAnunciosDaEtiqueta(etiqueta: string) {
  return useQuery({
    queryKey: ["etiqueta-anuncios", etiqueta],
    queryFn: () => apiPesquisa.anunciosDaEtiqueta(etiqueta),
  })
}

/** As páginas e sites de uma pessoa ou negócio. */
export function usePaginasDaEtiqueta(etiqueta: string) {
  return useQuery({
    queryKey: ["etiqueta-paginas", etiqueta],
    queryFn: () => apiPesquisa.paginasDaEtiqueta(etiqueta),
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

/** Lista de buscas no Google, só as de uma pessoa ou negócio quando há `etiqueta`. Enquanto alguma ainda busca, lê, escreve a síntese ou gera o modelo de página, olha de novo a cada 4 segundos. */
export function useBuscasGoogle(etiqueta?: string) {
  return useQuery({
    queryKey: chaveComEtiqueta(["buscas-google"], etiqueta),
    queryFn: () => apiGoogle.listarBuscas(etiqueta),
    refetchInterval: (q) =>
      q.state.data?.some((b) => b.status === "buscando" || b.lendo > 0 || b.varrendo > 0 || b.sinteseStatus === "gerando" || b.modeloStatus === "gerando") ? 4000 : false,
  })
}

/** Uma busca com as páginas, a síntese e o modelo de página. Atualiza sozinha enquanto algo anda. */
export function useBuscaGoogle(id: string | undefined) {
  return useQuery({
    queryKey: ["busca-google", id],
    queryFn: () => apiGoogle.obterBusca(id!),
    enabled: Boolean(id),
    refetchInterval: (q) => (q.state.data && buscaEmAndamento(q.state.data) ? 4000 : false),
  })
}

/**
 * O custo de varrer as páginas que ainda não foram abertas. `habilitada` fica falsa quando não há o que varrer, para não consultar à toa.
 * Mantém o valor anterior enquanto o novo chega: a faixa de ação não pisca.
 */
export function useEstimativaVarredura(id: string, habilitada: boolean) {
  return useQuery({
    queryKey: ["estimativa-varredura", id],
    queryFn: () => apiGoogle.estimarVarredura(id),
    enabled: habilitada,
    placeholderData: keepPreviousData,
    retry: false,
  })
}

/**
 * O custo de gerar o modelo de página. `habilitada` fica falsa quando não dá para gerar (poucas páginas lidas, ou algo andando).
 * Mantém o valor anterior enquanto o novo chega, como a varredura.
 */
export function useEstimativaModelo(id: string, habilitada: boolean) {
  return useQuery({
    queryKey: ["estimativa-modelo", id],
    queryFn: () => apiGoogle.estimarModelo(id),
    enabled: habilitada,
    placeholderData: keepPreviousData,
    retry: false,
  })
}

/** O custo de reler, com a leitura nova, as páginas lidas na antiga. `habilitada` fica falsa quando não há o que reler. */
export function useEstimativaReleitura(id: string, habilitada: boolean) {
  return useQuery({
    queryKey: ["estimativa-releitura", id],
    queryFn: () => apiGoogle.estimarReleitura(id),
    enabled: habilitada,
    placeholderData: keepPreviousData,
    retry: false,
  })
}

/** O que um trabalho da busca muda: o estado das páginas e do modelo, a lista de buscas e todos os custos (o que se gastou entra na conta do dia). */
function atualizarTelasDaBusca(cliente: QueryClient, id: string) {
  return Promise.all(
    [["busca-google", id], ["buscas-google"], ["estimativa-varredura", id], ["estimativa-leitura", id], ["estimativa-releitura", id], ["estimativa-modelo", id]].map((queryKey) =>
      cliente.invalidateQueries({ queryKey })
    )
  )
}

/**
 * Manda varrer as páginas. Fica "pendente" até a tela já ter o novo estado das páginas (varrendo), então o botão não volta
 * a aparecer entre o clique e a lista atualizada, e ninguém paga duas vezes por um clique repetido.
 */
export function useVarrerPaginas(id: string) {
  const cliente = useQueryClient()
  return useMutation({
    mutationFn: () => apiGoogle.varrerPaginas(id),
    onSuccess: () => atualizarTelasDaBusca(cliente, id),
  })
}

/** Manda reler as páginas lidas na leitura antiga. As páginas passam a "lendo": a mutação só sai de "pendente" quando a tela já as mostra assim. */
export function useReler(id: string) {
  const cliente = useQueryClient()
  return useMutation({
    mutationFn: () => apiGoogle.reler(id),
    onSuccess: () => atualizarTelasDaBusca(cliente, id),
  })
}

/** Manda gerar o modelo de página. Fica "pendente" até a tela já saber que o modelo está sendo gerado, pelo mesmo motivo da varredura. */
export function useGerarModelo(id: string) {
  const cliente = useQueryClient()
  return useMutation({
    mutationFn: () => apiGoogle.gerarModelo(id),
    onSuccess: () => atualizarTelasDaBusca(cliente, id),
  })
}

/**
 * Quando um trabalho da busca acaba (a contagem do que anda cai a zero), refaz a lista de buscas e os custos:
 * o que ele gastou já conta no limite do dia, e o que ele fez muda o que ainda dá para fazer.
 */
export function useAoTerminar(id: string, emAndamento: number) {
  const cliente = useQueryClient()
  const antes = useRef(0)
  useEffect(() => {
    if (antes.current > 0 && emAndamento === 0) void atualizarTelasDaBusca(cliente, id)
    antes.current = emAndamento
  }, [cliente, id, emAndamento])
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
    // Ligar "Mostrar ocultas" troca a chave: a lista de antes fica na tela até a nova chegar, sem piscar o esqueleto.
    placeholderData: keepPreviousData,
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

/** Troca a etiqueta `id` nas consultas que a guardam: a dela e as listas de pessoas e negócios, com ou sem ocultas. */
function mudarEtiquetaNoCache(
  cliente: QueryClient,
  id: string,
  mudar: (e: Etiqueta) => Etiqueta
) {
  cliente.setQueryData<Etiqueta>(["etiqueta", id], (e) => (e ? mudar(e) : e))
  cliente.setQueriesData<Etiqueta[]>({ queryKey: ["etiquetas"] }, (lista) =>
    lista?.map((e) => (e.id === id ? mudar(e) : e))
  )
}

/**
 * A estrela de uma etiqueta: marca se não é favorita e tira se é. A tela muda na hora e o servidor confirma em seguida;
 * se ele recusar, a estrela volta como estava. A variável é a etiqueta como a tela a viu: dela saem o valor novo e o que restaurar.
 * Favoritar uma etiqueta oculta a mostra de novo, igual ao servidor.
 * Numa lista, trocar a estrela muda o cartão de grupo e o desmonta, e com ele o estado da mutação: por isso `aoMudarErro`
 * avisa quem fica (a página) quando uma troca começa (nulo, limpa o aviso anterior) e quando o servidor a recusa (a mensagem).
 */
export function useAlternarFavorita(
  id: string,
  aoMudarErro?: (mensagem: string | null) => void
) {
  const cliente = useQueryClient()
  return useMutation({
    mutationFn: (antes: Pick<Etiqueta, "favorita" | "oculta">) =>
      apiEtiquetas.editar(id, { favorita: !antes.favorita }),
    onMutate: async (antes) => {
      aoMudarErro?.(null)
      // Uma consulta em andamento devolveria o valor antigo por cima da estrela nova.
      await Promise.all([
        cliente.cancelQueries({ queryKey: ["etiquetas"] }),
        cliente.cancelQueries({ queryKey: ["etiqueta", id] }),
      ])
      mudarEtiquetaNoCache(cliente, id, (e) => comFavorita(e, !antes.favorita))
    },
    onError: (erro, antes) => {
      mudarEtiquetaNoCache(cliente, id, (e) => ({
        ...e,
        favorita: antes.favorita,
        oculta: antes.oculta,
      }))
      aoMudarErro?.(erro.message)
    },
    onSuccess: (etiqueta) => mudarEtiquetaNoCache(cliente, id, () => etiqueta),
    // Os selos das listas também mostram a estrela: refaz tudo o que depende da etiqueta.
    onSettled: () => atualizarTelasDasEtiquetas(cliente),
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
