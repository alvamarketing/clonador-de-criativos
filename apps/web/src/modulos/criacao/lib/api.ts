import type {
  Clone,
  CriativoResumo,
  EstimativaClone,
  InfoGerador,
  Marca,
  MarcaResumo,
} from "./types"
import { servidor } from "@/lib/api"
import { etiquetaParaServidor, textoDeConsulta } from "@/modulos/pesquisa/lib/etiquetas"

export const apiCriacao = {
  listarMarcas: () => servidor<MarcaResumo[]>("/marcas"),

  obterMarca: (id: string) => servidor<Marca>(`/marcas/${id}`),

  criarMarca: (m: Omit<Marca, "id" | "materiais">) =>
    servidor<Marca>("/marcas", { method: "POST", body: JSON.stringify(m) }),

  atualizarMarca: (id: string, m: Omit<Marca, "id" | "materiais">) =>
    servidor<Marca>(`/marcas/${id}`, {
      method: "PUT",
      body: JSON.stringify(m),
    }),

  apagarMarca: (id: string) =>
    servidor<{ ok: true }>(`/marcas/${id}`, { method: "DELETE" }),

  enviarMaterial: (marcaId: string, arquivo: File, tipo: string) => {
    const f = new FormData()
    f.append("arquivo", arquivo)
    f.append("tipo", tipo)
    return servidor<{ id: string }>(`/marcas/${marcaId}/materiais`, {
      method: "POST",
      body: f,
    })
  },

  apagarMaterial: (id: string) =>
    servidor<{ ok: true }>(`/materiais/${id}`, { method: "DELETE" }),

  geradores: () =>
    servidor<{ geradores: InfoGerador[]; proporcoes: string[] }>("/geradores"),

  clonesDaPublicacao: (publicacaoId: string) =>
    servidor<
      {
        id: string
        status: string
        qualidade: string
        criadoEm: string
        marca: string
      }[]
    >(`/clones?publicacaoId=${publicacaoId}`),

  criarClone: (publicacaoId: string, marcaId: string) =>
    servidor<Clone>("/clones", {
      method: "POST",
      body: JSON.stringify({ publicacaoId, marcaId }),
    }),

  obterClone: (id: string) => servidor<Clone>(`/clones/${id}`),

  editarClone: (
    id: string,
    dados: {
      plano?: { n: number; texto: string; incluir: boolean }[]
      gerador?: string
      qualidade?: string
      proporcao?: string
    }
  ) =>
    servidor<Clone>(`/clones/${id}`, {
      method: "PUT",
      body: JSON.stringify(dados),
    }),

  sugerirClone: (id: string) =>
    servidor<Clone>(`/clones/${id}/sugerir`, { method: "POST" }),

  estimativaClone: (id: string) =>
    servidor<EstimativaClone>(`/clones/${id}/estimativa`),

  /** Autorizar é o que gasta: o servidor confere se o valor mostrado ainda é o real. */
  gerarClone: (id: string, autorizoAte: number) =>
    servidor<{ ok: true }>(`/clones/${id}/gerar`, {
      method: "POST",
      body: JSON.stringify({ autorizoAte }),
    }),

  aprovarImagem: (id: string, lamina: number) =>
    servidor<{ aprovada: boolean }>(`/clones/${id}/imagens/${lamina}/aprovar`, {
      method: "POST",
    }),

  regerarImagem: (id: string, lamina: number) =>
    servidor<{ ok: true }>(`/clones/${id}/imagens/${lamina}/regerar`, {
      method: "POST",
    }),

  listarCriativos: (etiqueta?: string) =>
    servidor<CriativoResumo[]>(
      `/clones${textoDeConsulta({ etiqueta: etiquetaParaServidor(etiqueta) })}`
    ),

  /** Apaga o criativo e as imagens dele. O que já foi gasto continua em Custos. */
  apagarClone: (id: string) =>
    servidor<{ ok: true }>(`/clones/${id}`, { method: "DELETE" }),
}
