import { servidor } from "@/lib/api"
import { consultaDasContas, type PedidoDeContas } from "./contas"
import type {
  AnaliseGosto,
  Classe,
  ContaGosto,
  EscopoSeguidores,
  EstadoGosto,
  Estimativa,
  ItensDaConta,
  PedidoDeAcompanhar,
  RespostaDaImportacao,
  RespostaDeAcompanhar,
  RespostaDasContas,
} from "./types"

/**
 * O módulo Meu gosto no servidor. Importar e decidir são grátis. Ler seguidores (Apify) e classificar o conteúdo (Jev) são os únicos
 * cliques que gastam: a tela mostra a estimativa antes e o servidor confere a chave e o limite do dia de novo.
 */
export const apiGosto = {
  estado: () => servidor<EstadoGosto>("/gosto/estado"),

  /** O arquivo .zip vai em multipart. O tipo do conteúdo fica por conta do navegador, que acrescenta o boundary. */
  importar: (arquivo: File) => {
    const form = new FormData()
    form.set("arquivo", arquivo, arquivo.name)
    return servidor<RespostaDaImportacao>("/gosto/importar", {
      method: "POST",
      body: form,
    })
  },

  /**
   * As contas. Sem argumentos, todas de uma vez (até o limite do servidor): filtro, busca e ordem acontecem na tela. Com mais contas do que
   * o limite, a tela pede já filtrado, buscado e ordenado pelo servidor.
   */
  contas: (pedido: PedidoDeContas = {}) =>
    servidor<RespostaDasContas>(`/gosto/contas?${consultaDasContas(pedido)}`),

  /** O que a pessoa viu, curtiu e salvou desta conta. Só lê o que já está guardado: grátis, sem serviço externo. */
  /** O que a pessoa viu, curtiu e salvou de uma pessoa ou negócio da Pesquisa (a etiqueta). Sem conta no Meu gosto, nulo. */
  itensDaEtiqueta: (etiquetaId: string) =>
    servidor<ItensDaConta | null>(`/gosto/etiquetas/${encodeURIComponent(etiquetaId)}/itens`),
  itensDaConta: (id: string) =>
    servidor<ItensDaConta>(`/gosto/contas/${encodeURIComponent(id)}/itens`),

  decidir: (id: string, decisao: Classe | null) =>
    servidor<ContaGosto>(`/gosto/contas/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify({ decisao }),
    }),

  aceitarSugestoes: () =>
    servidor<{ alteradas: number }>("/gosto/contas/decisao", {
      method: "POST",
      body: JSON.stringify({ aceitarSugestoes: true }),
    }),

  /** Manda contas para Redes sociais e Pessoas e negócios. Não coleta nada e não gasta: é só criar o acompanhado. */
  acompanhar: (pedido: PedidoDeAcompanhar) =>
    servidor<RespostaDeAcompanhar>("/gosto/contas/acompanhar", {
      method: "POST",
      body: JSON.stringify(pedido),
    }),

  estimarSeguidores: (escopo: EscopoSeguidores) =>
    servidor<Estimativa>(`/gosto/seguidores/estimativa?escopo=${escopo}`),

  lerSeguidores: (escopo: EscopoSeguidores) =>
    servidor<{ tarefas: number }>("/gosto/seguidores", {
      method: "POST",
      body: JSON.stringify({ escopo }),
    }),

  estimarClassificacao: () =>
    servidor<Estimativa>("/gosto/classificacao/estimativa"),

  classificar: () =>
    servidor<{ tarefas: number }>("/gosto/classificacao", {
      method: "POST",
      body: JSON.stringify({}),
    }),

  analise: (incluirSemDecisao: boolean) =>
    servidor<AnaliseGosto>(
      `/gosto/analise?incluirSemDecisao=${incluirSemDecisao}`
    ),

  /** Apaga o arquivo, as contas, as decisões e a classificação deste projeto. */
  apagar: () => servidor<{ ok: boolean }>("/gosto", { method: "DELETE" }),
}
