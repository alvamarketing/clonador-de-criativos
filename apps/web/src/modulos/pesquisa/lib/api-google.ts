import { servidor } from "@/lib/api"
import { etiquetaParaServidor, textoDeConsulta } from "./etiquetas"
import type {
  BuscaDetalhe,
  BuscaResumo,
  EstimativaBusca,
  EstimativaLeitura,
  EstimativaModelo,
  EstimativaReleitura,
  EstimativaVarredura,
  NovaBusca,
} from "./google"

/** Busca por palavra no Google. Criar a busca, varrer, ler, reler e gerar o modelo de página são os momentos que autorizam gasto: a tela mostra a estimativa antes de cada um. */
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

  estimarVarredura: (id: string) =>
    servidor<EstimativaVarredura>(`/buscas-google/${id}/estimativa-varredura`),

  /** Abre as páginas relevantes e acha checkout, WhatsApp e preço, sem IA. Sem `paginaIds`, varre todas as que ainda não foram varridas nem lidas. */
  varrerPaginas: (id: string, paginaIds?: string[]) =>
    servidor<{ paginas: number; tetoUsd: number }>(`/buscas-google/${id}/varrer`, {
      method: "POST",
      body: JSON.stringify(paginaIds ? { paginaIds } : {}),
    }),

  estimarModelo: (id: string) =>
    servidor<EstimativaModelo>(`/buscas-google/${id}/estimativa-modelo`),

  estimarReleitura: (id: string) =>
    servidor<EstimativaReleitura>(`/buscas-google/${id}/estimativa-releitura`),

  /** Gera o modelo de página com as páginas lidas. Gasta o custo do modelo forte, de novo a cada vez. */
  gerarModelo: (id: string) =>
    servidor<{ ok: true }>(`/buscas-google/${id}/modelo`, { method: "POST" }),

  /** Relê, com a leitura nova, o texto já guardado das páginas lidas na antiga. Sem `paginaIds`, relê todas as que ainda não têm as seções. Não coleta nada de novo. */
  reler: (id: string, paginaIds?: string[]) =>
    servidor<{ paginas: number }>(`/buscas-google/${id}/reler`, {
      method: "POST",
      body: JSON.stringify(paginaIds ? { paginaIds } : {}),
    }),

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
