import { t, type Idioma } from "./i18n"
import type { Ajustes, Aparencia, CustosResposta, IdiomaDoConteudo, Provedor, StatusChave } from "./types"

/** Erro com mensagem pronta para mostrar à pessoa. */
export class ErroApi extends Error {
  readonly status: number
  constructor(mensagem: string, status: number) {
    super(mensagem)
    this.status = status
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
    r = await fetch(`/api${caminho}`, { ...init, headers: cabecalhos })
  } catch {
    throw new ServidorFora()
  }
  if (!r.ok) {
    let mensagem: string | null = null
    try {
      mensagem = ((await r.json()) as { erro?: string }).erro ?? null
    } catch {
      // resposta sem corpo
    }
    // Erro 5xx sem corpo vem do proxy da tela quando o servidor está desligado. Com mensagem, o servidor respondeu: mostra o motivo.
    if (!mensagem && r.status >= 502 && r.status <= 504)
      throw new ServidorFora()
    throw new ErroApi(mensagem ?? t("nucleo.api.algoDeuErrado"), r.status)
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

  custos: () => servidor<CustosResposta>("/custos"),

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
