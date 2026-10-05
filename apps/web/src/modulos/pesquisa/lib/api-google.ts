import { servidor } from "@/lib/api"
import { etiquetaParaServidor, textoDeConsulta } from "./etiquetas"
import type {
  BuscaDetalhe,
  BuscaResumo,
  EstimativaBusca,
  EstimativaLeitura,
  NovaBusca,
} from "./google"

/** Busca por palavra no Google. Criar a busca e mandar ler as páginas são os dois momentos que autorizam gasto: a tela mostra a estimativa antes de cada um. */
export const apiGoogle = {
  estimarBusca: (resultados: number, comAnuncios: boolean) =>
    servidor<EstimativaBusca>(
      `/buscas-google/estimativa?resultados=${resultados}&comAnuncios=${comAnuncios}`
    ),

  criarBusca: (b: NovaBusca) =>
    servidor<{ id: string }>("/buscas-google", {
      method: "POST",
      body: JSON.stringify(b),
    }),

  listarBuscas: (etiqueta?: string) =>
    servidor<BuscaResumo[]>(
      `/buscas-google${textoDeConsulta({ etiqueta: etiquetaParaServidor(etiqueta) })}`
    ),

  obterBusca: (id: string) => servidor<BuscaDetalhe>(`/buscas-google/${id}`),

  escolherPaginas: (id: string, paginaIds: string[]) =>
    servidor<{ ok: true }>(`/buscas-google/${id}/escolha`, {
      method: "PUT",
      body: JSON.stringify({ paginaIds }),
    }),

  estimarLeitura: (id: string) =>
    servidor<EstimativaLeitura>(`/buscas-google/${id}/estimativa-leitura`),

  lerPaginas: (id: string) =>
    servidor<{ ok: true; paginas: number }>(`/buscas-google/${id}/ler`, {
      method: "POST",
    }),

  refazerSintese: (id: string) =>
    servidor<{ ok: true }>(`/buscas-google/${id}/sintese`, { method: "POST" }),

  /** Tenta de novo uma busca que falhou. Gasta de novo o custo da busca. */
  repetirBusca: (id: string) =>
    servidor<{ ok: true }>(`/buscas-google/${id}/repetir`, { method: "POST" }),

  apagarBusca: (id: string) =>
    servidor<{ ok: true }>(`/buscas-google/${id}`, { method: "DELETE" }),
}
