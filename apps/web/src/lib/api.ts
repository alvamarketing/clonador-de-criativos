import { t, type Idioma } from "./i18n"
import { caminhoGlobal, CODIGOS_DE_PROJETO_RECUSADO, projetoAtualId, projetoRecusado } from "./projeto"
import type { Ajustes, Aparencia, CustosResposta, IdiomaDoConteudo, Projeto, Provedor, StatusChave } from "./types"

/** Erro com mensagem pronta para mostrar à pessoa. */
export class ErroApi extends Error {
  readonly status: number
  /** Código que o servidor dá a alguns erros (ex.: "projeto_arquivado"), para a tela agir sem ler o texto. */
  readonly codigo?: string
  constructor(mensagem: string, status: number, codigo?: string) {
    super(mensagem)
    this.status = status
    this.codigo = codigo
  }
}

/** O servidor não respondeu: provavelmente está desligado. */
export class ServidorFora extends Error {
  constructor() {
    super(t("nucleo.api.servidorFora"))
  }
}

export async function servidor<T>(
  caminho: string,
  init?: RequestInit
): Promise<T> {
  let r: Response
  try {
    // Envio de arquivo (FormData) define o próprio tipo de conteúdo.
    const cabecalhos = new Headers(init?.headers)
    if (!(init?.body instanceof FormData) && !cabecalhos.has("Content-Type"))
      cabecalhos.set("Content-Type", "application/json")
    // Tudo o que é dado (pedidos, anúncios, perfis, marcas, custos...) pertence ao projeto atual; a configuração do app não.
    const projeto = projetoAtualId()
    if (projeto && !caminhoGlobal(caminho) && !cabecalhos.has("X-Projeto")) cabecalhos.set("X-Projeto", projeto)
    r = await fetch(`/api${caminho}`, { ...init, headers: cabecalhos })
  } catch {
    throw new ServidorFora()
  }
  if (!r.ok) {
    let mensagem: string | null = null
    let codigo: string | undefined
    try {
      const corpo = (await r.json()) as { erro?: string; codigo?: string }
      mensagem = corpo.erro ?? null
      codigo = corpo.codigo
    } catch {
      // resposta sem corpo
    }
    // O projeto foi arquivado em outra aba (ou sumiu): a tela volta ao primeiro projeto ativo.
    if (codigo && CODIGOS_DE_PROJETO_RECUSADO.includes(codigo)) projetoRecusado()
    // Erro 5xx sem corpo vem do proxy da tela quando o servidor está desligado. Com mensagem, o servidor respondeu: mostra o motivo.
    if (!mensagem && r.status >= 502 && r.status <= 504)
      throw new ServidorFora()
    throw new ErroApi(mensagem ?? t("nucleo.api.algoDeuErrado"), r.status, codigo)
  }
  return (await r.json()) as T
}

export const api = {
  listarChaves: () => servidor<StatusChave[]>("/config"),

  /** O valor viaja só até o servidor, que o valida, cifra e guarda. Nunca volta. */
  salvarChave: (provedor: Provedor, valor: string) =>
    servidor<{ ok: true; classificacoesNaFila: number }>(
      `/config/${provedor}`,
      {
        method: "PUT",
        body: JSON.stringify({ valor }),
      }
    ),

  /** Saldo e limites da chave do izi. */
  saldoIzi: () =>
    servidor<{
      disponivel: number | null
      limiteDia: number | null
      limitePorExecucao: number | null
    }>("/config/izi/saldo"),

  removerChave: (provedor: Provedor) =>
    servidor<{ ok: true }>(`/config/${provedor}`, { method: "DELETE" }),

  /** Custos do projeto atual, ou de todos os projetos. O gasto de hoje e o limite diário são sempre do app inteiro. */
  custos: (escopo: "projeto" | "todos" = "projeto") => servidor<CustosResposta>(escopo === "todos" ? "/custos?escopo=todos" : "/custos"),

  listarProjetos: () => servidor<Projeto[]>("/projetos"),
  criarProjeto: (nome: string) => servidor<Projeto>("/projetos", { method: "POST", body: JSON.stringify({ nome }) }),
  ajustarProjeto: (id: string, ajuste: { nome?: string; arquivado?: boolean }) =>
    servidor<Projeto>(`/projetos/${id}`, { method: "PATCH", body: JSON.stringify(ajuste) }),

  ajustes: () => servidor<Ajustes>("/ajustes"),
  aparencia: () => servidor<Aparencia>("/aparencia"),
  salvarAparencia: (corpo: { nome?: string; cor?: string | null; idioma?: Idioma; idiomaConteudo?: IdiomaDoConteudo }) =>
    servidor<Aparencia>("/aparencia", { method: "PUT", body: JSON.stringify(corpo) }),
  restaurarAparencia: () => servidor<Aparencia>("/aparencia", { method: "DELETE" }),
  enviarLogo: (arquivo: Blob) => {
    const form = new FormData()
    form.set("arquivo", arquivo, "logo.png")
    return servidor<Aparencia>("/aparencia/logo", { method: "PUT", body: form })
  },
  removerLogo: () => servidor<Aparencia>("/aparencia/logo", { method: "DELETE" }),

  /** Muda o limite de gasto por dia. Vale na hora para tudo que o app faz. */
  salvarOrcamento: (orcamentoUsdDia: number) =>
    servidor<{ orcamentoUsdDia: number; origem: "app" }>("/ajustes", {
      method: "PUT",
      body: JSON.stringify({ orcamentoUsdDia }),
    }),
}
