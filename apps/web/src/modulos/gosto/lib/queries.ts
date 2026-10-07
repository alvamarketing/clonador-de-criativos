import { useEffect, useRef, useState } from "react"
import {
  keepPreviousData,
  useMutation,
  useMutationState,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query"
import { projetoAtualId } from "@/lib/projeto"
import { chavesParaInvalidarAoAcompanhar } from "./acompanhar"
import { apiGosto } from "./api"
import {
  comDecisaoNaResposta,
  comSugestoesNaResposta,
  limparAoApagar,
} from "./cache"
import { chavesDoGosto } from "./chaves"
import type { FiltroDeClasse, OrdemDasContas } from "./contas"
import { emFilaPorConta } from "./fila"
import {
  algoRodando,
  chaveDoLoteGuardado,
  INTERVALO_DO_ANDAMENTO_MS,
  lerLoteGuardado,
  loteDoPedido,
  proximoLote,
  textoDoLoteGuardado,
  type LoteDeSeguidores,
} from "./passos"
import type {
  Classe,
  EscopoSeguidores,
  PedidoDeAcompanhar,
  RespostaDasContas,
} from "./types"

/**
 * As consultas do módulo Meu gosto. As chaves (lib/chaves.ts) começam por "gosto", que não está entre as globais do projeto, e levam o id
 * do projeto: ao trocar de projeto elas somem, e o arquivo de um projeto nunca aparece em outro, nem numa aba que ficou para trás.
 * A lógica que dá para testar sem tela mora em funções puras (cache.ts, fila.ts, contas.ts, passos.ts); aqui só se liga tudo ao TanStack Query.
 */

/** Com o trabalho rodando, a lista de contas é buscada de novo a cada 20 segundos, para os seguidores novos aparecerem. */
const INTERVALO_DA_LISTA_MS = INTERVALO_DO_ANDAMENTO_MS * 5

/** O estado do projeto: o arquivo, o resumo, o que roda agora. Enquanto algo roda, olha de novo a cada 4 segundos. */
export function useEstado() {
  return useQuery({
    queryKey: chavesDoGosto.estado(),
    queryFn: () => apiGosto.estado(),
    // O trabalho anda enquanto a pessoa está em outra página: ao voltar, confere sempre de novo.
    staleTime: 0,
    refetchInterval: (q) =>
      q.state.data && algoRodando(q.state.data)
        ? INTERVALO_DO_ANDAMENTO_MS
        : false,
  })
}

/**
 * As contas, todas de uma vez (até o limite do servidor). `atualizarSozinha` liga a busca periódica: só vale com algo rodando
 * e com a aba Contas à vista (a aba fica montada, mas escondida, e escondida não precisa gastar chamada).
 */
export function useContasTodas(ativa: boolean, atualizarSozinha: boolean) {
  return useQuery({
    queryKey: chavesDoGosto.contasTodas(),
    queryFn: () => apiGosto.contas(),
    enabled: ativa,
    staleTime: 0,
    refetchInterval: atualizarSozinha ? INTERVALO_DA_LISTA_MS : false,
  })
}

/** As contas já filtradas, buscadas e ordenadas pelo servidor: só para quem tem mais contas do que cabe numa resposta. */
export function useContasDoServidor(
  pedido: { filtro: FiltroDeClasse; busca: string; ordem: OrdemDasContas },
  ativa: boolean,
  atualizarSozinha: boolean
) {
  return useQuery({
    queryKey: chavesDoGosto.contasDoServidor(
      pedido.filtro,
      pedido.busca,
      pedido.ordem
    ),
    queryFn: () =>
      apiGosto.contas({
        classe: pedido.filtro,
        q: pedido.busca,
        ordem: pedido.ordem,
      }),
    enabled: ativa,
    staleTime: 0,
    placeholderData: keepPreviousData,
    refetchInterval: atualizarSozinha ? INTERVALO_DA_LISTA_MS : false,
  })
}

/**
 * O que a pessoa viu, curtiu e salvou de uma conta (o painel "Ver os conteúdos"). Sem id, a consulta não sai: o painel fechado não pede nada.
 * Sempre de novo ao abrir (a classificação pode ter chegado), mas o que já estava em cache aparece na hora.
 */
export function useItensDaConta(contaId: string | null) {
  return useQuery({
    queryKey: chavesDoGosto.itensDaConta(contaId ?? ""),
    queryFn: () => apiGosto.itensDaConta(contaId!),
    enabled: contaId !== null,
    staleTime: 0,
  })
}

/** O que a pessoa viu de uma pessoa ou negócio da Pesquisa. Sempre de novo ao abrir a página, porque a classificação pode ter chegado. */
export function useItensDaEtiqueta(etiquetaId: string) {
  return useQuery({
    queryKey: chavesDoGosto.itensDaEtiqueta(etiquetaId),
    queryFn: () => apiGosto.itensDaEtiqueta(etiquetaId),
    staleTime: 0,
  })
}

/** O retrato. Ao ligar ou desligar "incluir contas sem decisão", mantém o anterior na tela até o novo chegar. */
export function useAnalise(incluirSemDecisao: boolean) {
  return useQuery({
    queryKey: chavesDoGosto.analiseDe(incluirSemDecisao),
    queryFn: () => apiGosto.analise(incluirSemDecisao),
    staleTime: 0,
    placeholderData: keepPreviousData,
  })
}

/** O custo de ler os seguidores no escopo escolhido. Sempre de novo (o gasto de hoje muda a cada pedido) e sem piscar ao trocar o escopo. */
export function useEstimativaDeSeguidores(
  escopo: EscopoSeguidores,
  ativa: boolean
) {
  return useQuery({
    queryKey: chavesDoGosto.estimativaSeguidores(escopo),
    queryFn: () => apiGosto.estimarSeguidores(escopo),
    enabled: ativa,
    staleTime: 0,
    retry: false,
    placeholderData: keepPreviousData,
  })
}

export function useEstimativaDeClassificacao(ativa: boolean) {
  return useQuery({
    queryKey: chavesDoGosto.estimativaClassificacao(),
    queryFn: () => apiGosto.estimarClassificacao(),
    enabled: ativa,
    staleTime: 0,
    retry: false,
    placeholderData: keepPreviousData,
  })
}

/**
 * Sobe o zip. Fica "pendente" até a tela já mostrar o estado novo (a mutação devolve a promessa da atualização),
 * para o cartão de importação não voltar entre o clique e a lista.
 */
export function useImportar() {
  const cliente = useQueryClient()
  return useMutation({
    mutationFn: (arquivo: File) => apiGosto.importar(arquivo),
    onSuccess: () =>
      cliente.invalidateQueries({ queryKey: chavesDoGosto.raiz() }),
  })
}

/**
 * A decisão da pessoa entra na lista na hora (em toda lista em cache, a inteira e as filtradas pelo servidor) e volta ao que era se o
 * servidor recusar. Só a conta que falhou volta: outras decisões feitas no meio tempo continuam como estão. As chamadas da mesma conta
 * seguem em fila (dois cliques rápidos chegam ao servidor na ordem em que foram dados). A lista só é buscada de novo quando a última
 * decisão pendente termina.
 */
export function useDecidir() {
  const cliente = useQueryClient()
  return useMutation({
    mutationKey: chavesDoGosto.decidir(),
    mutationFn: ({
      id,
      decisao,
    }: {
      id: string
      decisao: Classe | null
      anterior: Classe | null
    }) => emFilaPorConta(id, () => apiGosto.decidir(id, decisao)),
    onMutate: async ({ id, decisao }) => {
      await cliente.cancelQueries({ queryKey: chavesDoGosto.contas() })
      cliente.setQueriesData<RespostaDasContas>(
        { queryKey: chavesDoGosto.contas() },
        (r) => comDecisaoNaResposta(r, id, decisao)
      )
    },
    onError: (_erro, { id, anterior }) => {
      cliente.setQueriesData<RespostaDasContas>(
        { queryKey: chavesDoGosto.contas() },
        (r) => comDecisaoNaResposta(r, id, anterior)
      )
    },
    onSettled: () => {
      void cliente.invalidateQueries({ queryKey: chavesDoGosto.estado() })
      void cliente.invalidateQueries({ queryKey: chavesDoGosto.analise() })
      // Esta mutação ainda conta como pendente aqui: com mais de uma, outra decisão está a caminho e buscaria a lista antes da hora.
      if (cliente.isMutating({ mutationKey: chavesDoGosto.decidir() }) <= 1)
        void cliente.invalidateQueries({ queryKey: chavesDoGosto.contas() })
    },
  })
}

/** Aceita todas as sugestões de uma vez. Entra nas listas em cache na hora e volta ao que era se o servidor recusar. */
export function useAceitarSugestoes() {
  const cliente = useQueryClient()
  return useMutation({
    mutationFn: () => apiGosto.aceitarSugestoes(),
    onMutate: async () => {
      await cliente.cancelQueries({ queryKey: chavesDoGosto.contas() })
      const antes = cliente.getQueriesData<RespostaDasContas>({
        queryKey: chavesDoGosto.contas(),
      })
      cliente.setQueriesData<RespostaDasContas>(
        { queryKey: chavesDoGosto.contas() },
        (r) => comSugestoesNaResposta(r)
      )
      return { antes }
    },
    onError: (_erro, _vars, contexto) => {
      for (const [chave, dados] of contexto?.antes ?? [])
        cliente.setQueryData(chave, dados)
    },
    onSettled: () =>
      Promise.all([
        cliente.invalidateQueries({ queryKey: chavesDoGosto.contas() }),
        cliente.invalidateQueries({ queryKey: chavesDoGosto.estado() }),
        cliente.invalidateQueries({ queryKey: chavesDoGosto.analise() }),
      ]),
  })
}

/**
 * Manda contas para Redes sociais e Pessoas e negócios (uma linha, ou todas as de Interesse). Não coleta nada e não gasta. Sem atualização
 * otimista: fica "pendente" até as consultas novas chegarem (as contas, o estado e as telas da Pesquisa), para o botão não voltar entre o
 * clique e o selo "Acompanhando".
 */
export function useAcompanhar() {
  const cliente = useQueryClient()
  return useMutation({
    mutationKey: chavesDoGosto.acompanhar(),
    mutationFn: (pedido: PedidoDeAcompanhar) => apiGosto.acompanhar(pedido),
    onSuccess: () =>
      Promise.all(
        chavesParaInvalidarAoAcompanhar().map((queryKey) =>
          cliente.invalidateQueries({ queryKey })
        )
      ),
  })
}

/** Os pedidos de acompanhar que ainda estão a caminho, de qualquer lugar da tela (podem ser vários: duas linhas clicadas em seguida). */
export function useAcompanharEmEnvio(): PedidoDeAcompanhar[] {
  return useMutationState({
    filters: { mutationKey: chavesDoGosto.acompanhar(), status: "pending" },
    select: (m) => m.state.variables as PedidoDeAcompanhar,
  })
}

/**
 * Pede a leitura dos seguidores. O total do lote é a quantidade de contas da estimativa que a pessoa viu (o `tarefas` da resposta conta
 * lotes de até 50 contas). `aoPedir` recebe o lote antes de a mutação sair de "pendente": a faixa nunca passa um instante sem andamento.
 * Fica pendente até o estado novo (com "trabalhando") chegar.
 */
export function useLerSeguidores(aoPedir: (lote: LoteDeSeguidores) => void) {
  const cliente = useQueryClient()
  return useMutation({
    mutationFn: ({
      escopo,
    }: {
      escopo: EscopoSeguidores
      quantidade: number
      semAntes: number
    }) => apiGosto.lerSeguidores(escopo),
    onSuccess: (resposta, pedido) => {
      const lote = loteDoPedido(pedido, resposta)
      if (lote) aoPedir(lote)
      return Promise.all([
        cliente.invalidateQueries({ queryKey: chavesDoGosto.estado() }),
        cliente.invalidateQueries({ queryKey: chavesDoGosto.estimativas() }),
      ])
    },
  })
}

export function useClassificar() {
  const cliente = useQueryClient()
  return useMutation({
    mutationFn: () => apiGosto.classificar(),
    onSuccess: () =>
      Promise.all([
        cliente.invalidateQueries({ queryKey: chavesDoGosto.estado() }),
        cliente.invalidateQueries({ queryKey: chavesDoGosto.estimativas() }),
      ]),
  })
}

/** Apaga tudo do projeto. A ordem de limpar o cache está em `limparAoApagar` (cache.ts). */
export function useApagarDados() {
  const cliente = useQueryClient()
  return useMutation({
    mutationFn: () => apiGosto.apagar(),
    onSuccess: () =>
      limparAoApagar(
        {
          atualizarEstado: () =>
            cliente.invalidateQueries({ queryKey: chavesDoGosto.estado() }),
          remover: (chave) => cliente.removeQueries({ queryKey: chave }),
        },
        [
          chavesDoGosto.contas(),
          chavesDoGosto.itens(),
          chavesDoGosto.analise(),
          chavesDoGosto.estimativas(),
        ]
      ),
  })
}

/** Quando o trabalho termina (de rodando para parado), busca tudo de novo: seguidores, sugestões e classificação mudaram. */
export function useAoTerminarDeRodar(rodando: boolean) {
  const cliente = useQueryClient()
  const antes = useRef(rodando)
  useEffect(() => {
    if (antes.current && !rodando)
      void cliente.invalidateQueries({ queryKey: chavesDoGosto.raiz() })
    antes.current = rodando
  }, [rodando, cliente])
}

function lerGuardado(chave: string): string | null {
  try {
    return sessionStorage.getItem(chave)
  } catch {
    return null
  }
}

function guardar(chave: string, texto: string | null) {
  try {
    if (texto === null) sessionStorage.removeItem(chave)
    else sessionStorage.setItem(chave, texto)
  } catch {
    // navegador com armazenamento bloqueado: o lote vale só enquanto a página estiver aberta
  }
}

/**
 * O lote de leitura que esta tela pediu, guardado também no sessionStorage (uma entrada por projeto): recarregar a página com a leitura
 * rodando continua mostrando "N de M". Some quando a leitura termina, e só é lido de volta com a leitura rodando.
 */
export function useLoteDeSeguidores(rodando: boolean) {
  const chave = chaveDoLoteGuardado(projetoAtualId())
  const [lote, setLote] = useState<LoteDeSeguidores | null>(() =>
    rodando ? lerLoteGuardado(lerGuardado(chave)) : null
  )
  const [rodandoAntes, setRodandoAntes] = useState(rodando)
  if (rodandoAntes !== rodando) {
    setRodandoAntes(rodando)
    setLote(proximoLote(lote, { rodandoAntes, rodando }))
  }
  useEffect(() => {
    guardar(chave, lote ? textoDoLoteGuardado(lote) : null)
  }, [chave, lote])
  return [lote, setLote] as const
}
