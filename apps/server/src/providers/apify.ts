import { t } from "../i18n"
import { ErroTemporario } from "../queue"
import { obterSegredo } from "../segredos"

const BASE = "https://api.apify.com"
/** Chamada à API do Apify, com a chave guardada e os erros já traduzidos. Os módulos usam isto para falar com os seus atores. */
export async function chamar<T>(caminho: string, init: RequestInit = {}): Promise<T> {
  const token = await obterSegredo("apify")
  if (!token) throw new Error(t("nucleo.provedor.semChave", { servico: "Apify" }))
  let resposta: Response
  try {
    resposta = await fetch(`${BASE}${caminho}`, {
      ...init,
      headers: { ...init.headers, Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      signal: AbortSignal.timeout(120_000),
    })
  } catch {
    throw new ErroTemporario(t("nucleo.provedor.semConexao", { servico: "Apify" }))
  }
  if (resposta.status === 429 || resposta.status >= 500) {
    throw new ErroTemporario(t("nucleo.provedor.indisponivel", { servico: "Apify", status: resposta.status }))
  }
  if (resposta.status === 401 || resposta.status === 403) {
    throw new Error(t("nucleo.apify.recusouChave"))
  }
  if (resposta.status === 402) {
    throw new Error(t("nucleo.apify.semCredito"))
  }
  if (!resposta.ok) {
    throw new Error(t("nucleo.provedor.respostaHttp", { servico: "Apify", status: resposta.status, detalhe: (await resposta.text()).slice(0, 200) }))
  }
  return (await resposta.json()) as T
}

export interface ExecucaoApify {
  id: string
  status: string
  defaultDatasetId: string
  usageTotalUsd?: number
}

const FINAIS = new Set(["SUCCEEDED", "FAILED", "ABORTED", "TIMED-OUT"])

/** Espera a coleta acabar. Passou do tempo, devolve o estado atual e quem chamou decide. */
export async function esperarColeta(id: string, limiteSeg = 600): Promise<ExecucaoApify> {
  const inicio = Date.now()
  let execucao = (await chamar<{ data: ExecucaoApify }>(`/v2/actor-runs/${id}`)).data
  while (!FINAIS.has(execucao.status)) {
    if ((Date.now() - inicio) / 1000 > limiteSeg) {
      throw new ErroTemporario(t("nucleo.apify.demorando"), 30, false)
    }
    await new Promise((r) => setTimeout(r, 3000))
    execucao = (await chamar<{ data: ExecucaoApify }>(`/v2/actor-runs/${id}`)).data
  }
  // No instante em que o status vira final, o Apify ainda não fechou a conta, e eventos cobrados no fim (como os anúncios pagos
  // do Google) entram depois: numa busca real, a primeira leitura deu US$ 0,023 e o total final foi US$ 0,034.
  // Lê de novo até o total parar de mudar (duas leituras iguais, 3 segundos uma da outra), no máximo 6 vezes.
  let atual = execucao
  for (let i = 0; i < 6; i++) {
    await new Promise((r) => setTimeout(r, i === 0 ? 4000 : 3000))
    const proxima = (await chamar<{ data: ExecucaoApify }>(`/v2/actor-runs/${id}`)).data
    const estavel = i > 0 && proxima.usageTotalUsd === atual.usageTotalUsd
    atual = proxima
    if (estavel) break
  }
  return atual
}

export async function baixarItens(datasetId: string, limite: number): Promise<unknown[]> {
  const itens: unknown[] = []
  for (let inicio = 0; inicio < limite; inicio += 250) {
    const tamanho = Math.min(250, limite - inicio)
    const pagina = await chamar<unknown[]>(
      `/v2/datasets/${datasetId}/items?clean=true&format=json&offset=${inicio}&limit=${tamanho}`,
    )
    itens.push(...pagina)
    if (pagina.length < tamanho) break
  }
  return itens
}

/** Teto de um arquivo baixado do armazenamento do Apify (o print de uma página inteira tem de 0,5 a 0,6 MB). */
const MAX_BYTES_ARQUIVO = 8 * 1024 * 1024
const SALTOS_MAX = 3
const REDIRECIONAMENTOS = new Set([301, 302, 303, 307, 308])

/** O endereço (já resolvido contra `base`, se for relativo) é do próprio Apify, em https e sem usuário, senha nem porta? Senão, nulo. */
function enderecoDoApify(endereco: string, base?: URL): URL | null {
  try {
    const u = new URL(endereco, base)
    return u.protocol === "https:" && u.hostname === new URL(BASE).hostname && !u.username && !u.password && !u.port ? u : null
  } catch {
    return null
  }
}

/**
 * Baixa um arquivo que uma coleta guardou no armazenamento do Apify (o print de uma página, por exemplo), com a chave no cabeçalho.
 * O endereço vem do resultado da coleta, que é dado de terceiros: só `https://api.apify.com/` é aceito, e qualquer outro é recusado
 * antes de qualquer chamada (a chave nem é lida). Um redirecionamento também só vale para o Apify, porque a chave vai junto.
 * Passou de 8 MB ou de 60 segundos (contados do começo ao fim, redirecionamentos e leitura inclusos), desiste.
 * Os erros saem traduzidos como os de `chamar`.
 */
export async function baixarArquivoDoApify(endereco: string): Promise<Buffer> {
  const inicial = enderecoDoApify(endereco)
  if (!inicial) throw new Error(t("nucleo.apify.enderecoNaoApify"))
  let alvo: URL = inicial
  const token = await obterSegredo("apify")
  if (!token) throw new Error(t("nucleo.provedor.semChave", { servico: "Apify" }))
  const sinal = AbortSignal.timeout(60_000)
  const passaDeMais = () => new Error(t("nucleo.apify.arquivoPassaDe", { mb: MAX_BYTES_ARQUIVO / 1048576 }))

  for (let salto = 0; ; salto++) {
    let resposta: Response
    try {
      resposta = await fetch(alvo.toString(), { headers: { Authorization: `Bearer ${token}` }, redirect: "manual", signal: sinal })
    } catch {
      throw new ErroTemporario(t("nucleo.provedor.semConexao", { servico: "Apify" }))
    }
    if (REDIRECIONAMENTOS.has(resposta.status)) {
      const destino = resposta.headers.get("location")
      const proximo: URL | null = destino && salto < SALTOS_MAX ? enderecoDoApify(destino, alvo) : null
      if (!proximo) throw new Error(t("nucleo.apify.enderecoNaoApify"))
      alvo = proximo
      continue
    }
    if (resposta.status === 429 || resposta.status >= 500) {
      throw new ErroTemporario(t("nucleo.provedor.indisponivel", { servico: "Apify", status: resposta.status }))
    }
    if (resposta.status === 401 || resposta.status === 403) throw new Error(t("nucleo.apify.recusouChave"))
    if (resposta.status === 402) throw new Error(t("nucleo.apify.semCredito"))
    if (!resposta.ok || !resposta.body) {
      throw new Error(t("nucleo.provedor.respostaHttp", { servico: "Apify", status: resposta.status, detalhe: (await resposta.text().catch(() => "")).slice(0, 200) }))
    }
    // Quando o tamanho já vem no cabeçalho, nem começa a ler.
    if (Number(resposta.headers.get("content-length")) > MAX_BYTES_ARQUIVO) {
      await resposta.body.cancel().catch(() => undefined)
      throw passaDeMais()
    }
    // Lê em partes e para ao passar do teto: o cabeçalho pode faltar ou mentir.
    const partes: Uint8Array[] = []
    let total = 0
    let estourou = false
    const leitor = resposta.body.getReader()
    try {
      for (;;) {
        const { done, value } = await leitor.read()
        if (done) break
        total += value.length
        if (total > MAX_BYTES_ARQUIVO) {
          estourou = true
          await leitor.cancel().catch(() => undefined)
          break
        }
        partes.push(value)
      }
    } catch {
      throw new ErroTemporario(t("nucleo.provedor.semConexao", { servico: "Apify" }))
    }
    if (estourou) throw passaDeMais()
    return Buffer.concat(partes)
  }
}
