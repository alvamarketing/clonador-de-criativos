import { servidor } from "@/lib/api"
import { consultaDaEstimativa, type ParametrosDaEstimativa } from "./novo"
import type {
  EstimativaDoFunil,
  FunilDetalhe,
  FunilResumo,
  NovoFunil,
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

  /** Volta à etapa que falhou. O que já foi pago não é pago de novo. */
  continuar: (id: string) =>
    servidor<{ ok: boolean }>(`/funis/${encodeURIComponent(id)}/continuar`, {
      method: "POST",
    }),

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
