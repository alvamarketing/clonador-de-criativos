import { servidor } from "@/lib/api"
import { consultaDaFase2 } from "./escolha"
import { consultaDaEstimativa, type ParametrosDaEstimativa } from "./novo"
import type {
  EstimativaDoFunil,
  Fase2DoFunil,
  FunilDetalhe,
  FunilResumo,
  NovoFunil,
  PaginaConhecida,
} from "./types"

/** O módulo Funil no servidor. Criar um funil é o único clique que gasta: a tela mostra a estimativa antes. */
export const apiFunil = {
  listar: () => servidor<FunilResumo[]>("/funis"),

  estimar: (p: ParametrosDaEstimativa) =>
    servidor<EstimativaDoFunil>(`/funis/estimativa?${consultaDaEstimativa(p)}`),

  criar: (corpo: NovoFunil) =>
    servidor<{ id: string }>("/funis", {
      method: "POST",
      body: JSON.stringify(corpo),
    }),

  obter: (id: string) =>
    servidor<FunilDetalhe>(`/funis/${encodeURIComponent(id)}`),

  /**
   * Modo Pessoa: as páginas de anúncios que o app já conhece, ligadas a etiquetas de Pessoas e negócios (perfis de anúncios), as favoritas
   * primeiro. Sem custo.
   */
  paginasConhecidas: () =>
    servidor<PaginaConhecida[]>("/funis/paginas-conhecidas"),

  /**
   * Modo Anúncios, na pausa da escolha: o custo da Fase 2 para os candidatos marcados, com a mesma conta do Confirmar e a mesma regra do
   * limite do dia. 404 (funil que não existe), 409 (o funil não espera escolha) e 400 (id inválido, lista vazia ou acima do limite)
   * trazem a mensagem do servidor.
   */
  fase2: (id: string, candidatos: string[]) =>
    servidor<Fase2DoFunil>(
      `/funis/${encodeURIComponent(id)}/fase2?${consultaDaFase2(candidatos)}`
    ),

  /**
   * Modo Anúncios, na pausa da escolha: confirma quem entra no mapa e começa a Fase 2 (paga). Os ids são de `candidatos`, de 1 até o
   * número de concorrentes pedido. O servidor recusa com 409 (o funil não espera escolha, ou o limite do dia não comporta a Fase 2) e
   * com 400 (id que não é candidato deste funil, ou quantidade fora do intervalo): a mensagem dele vai à tela.
   */
  confirmar: (id: string, candidatos: string[]) =>
    servidor<{ ok: boolean }>(`/funis/${encodeURIComponent(id)}/confirmar`, {
      method: "POST",
      body: JSON.stringify({ candidatos }),
    }),

  /** Volta à etapa que falhou. O que já foi pago não é pago de novo. */
  continuar: (id: string) =>
    servidor<{ ok: boolean }>(`/funis/${encodeURIComponent(id)}/continuar`, {
      method: "POST",
    }),

  /** Estuda os anúncios das ofertas de um funil pronto, com a mesma análise da página Anúncios, e refaz o resumo. */
  estudarAnuncios: (id: string, porOferta?: number) =>
    servidor<{ ok: boolean }>(`/funis/${encodeURIComponent(id)}/estudar-anuncios`, {
      method: "POST",
      body: JSON.stringify(porOferta === undefined ? {} : { porOferta }),
    }),

  /** Consulta o Google (Transparency Center) para as ofertas de um funil pronto, e refaz o resumo com o que ele mostrou. */
  consultarGoogle: (id: string) =>
    servidor<{ ok: boolean }>(`/funis/${encodeURIComponent(id)}/consultar-google`, { method: "POST" }),

  cancelar: (id: string) =>
    servidor<{ ok: boolean }>(`/funis/${encodeURIComponent(id)}/cancelar`, {
      method: "POST",
    }),

  /** Só tira o funil da lista: a busca, as páginas e os anúncios que ele coletou ficam na Pesquisa. */
  apagar: (id: string) =>
    servidor<{ ok: boolean }>(`/funis/${encodeURIComponent(id)}`, {
      method: "DELETE",
    }),
}
