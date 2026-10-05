/**
 * Registro de serviços e ganchos: é como um módulo conversa com outro sem depender dele.
 *
 * - Serviço: uma função que um módulo oferece. Quem precisa usa `servico(nome)`; se o módulo dono não está instalado,
 *   volta `undefined` e quem pediu segue sem aquilo.
 * - Gancho: um aviso que o núcleo (ou um módulo) dá quando algo acontece. Cada módulo interessado se registra.
 *
 * Os nomes e as assinaturas vivem aqui, só com tipos simples, para o núcleo nunca importar código de módulo.
 */
export interface Servicos {
  /** Criação: nome de cada marca, por id. */
  "marcas.nomes": (ids: string[]) => Promise<Record<string, string>>
  /** Criação: a marca existe? */
  "marcas.existe": (id: string) => Promise<boolean>
  /** Criação: quantos criativos (clones) o projeto atual tem de cada etiqueta, por id da etiqueta. Etiqueta sem criativo não aparece. */
  "etiquetas.criativosPorEtiqueta": () => Promise<Record<string, number>>
}

export interface Ganchos {
  /** O núcleo avisa que uma chave foi salva. Quem reage (a Pesquisa, ao receber a chave do Jev ou a do OpenRouter) pode devolver um resumo. */
  "chave.salva": (provedor: string) => Promise<{ classificacoesNaFila?: number; etiquetasNaFila?: number } | void>
}

const servicos = new Map<string, unknown>()
const ganchos = new Map<string, ((...args: never[]) => unknown)[]>()

export function registrarServico<K extends keyof Servicos>(nome: K, funcao: Servicos[K]) {
  servicos.set(nome, funcao)
}

export function servico<K extends keyof Servicos>(nome: K): Servicos[K] | undefined {
  return servicos.get(nome) as Servicos[K] | undefined
}

export function registrarGancho<K extends keyof Ganchos>(nome: K, funcao: Ganchos[K]) {
  ganchos.set(nome, [...(ganchos.get(nome) ?? []), funcao])
}

export async function executarGanchos<K extends keyof Ganchos>(
  nome: K,
  ...args: Parameters<Ganchos[K]>
): Promise<Awaited<ReturnType<Ganchos[K]>>[]> {
  const lista = (ganchos.get(nome) ?? []) as unknown as ((...a: Parameters<Ganchos[K]>) => ReturnType<Ganchos[K]>)[]
  return Promise.all(lista.map((f) => f(...args))) as Promise<Awaited<ReturnType<Ganchos[K]>>[]>
}

/** Só para testes: esvazia o registro. */
export function limparRegistros() {
  servicos.clear()
  ganchos.clear()
}
