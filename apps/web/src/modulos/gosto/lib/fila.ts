/**
 * Fila por chave: tarefas da mesma chave rodam uma depois da outra, na ordem em que entraram; chaves diferentes andam em paralelo.
 * Serve às decisões de uma mesma conta: dois cliques rápidos viram duas chamadas ao servidor, e a última a ser pedida é a última a valer.
 * Uma tarefa que falha não trava a seguinte, e quem pediu recebe o erro dela.
 */
export function criarFilaPorChave() {
  const caudas = new Map<string, Promise<unknown>>()
  return function emFila<T>(
    chave: string,
    tarefa: () => Promise<T>
  ): Promise<T> {
    const anterior = caudas.get(chave) ?? Promise.resolve()
    // A cauda guardada nunca rejeita: o erro de uma tarefa vai só para quem a pediu.
    const atual = anterior.then(tarefa)
    const cauda = atual.then(
      () => undefined,
      () => undefined
    )
    caudas.set(chave, cauda)
    void cauda.then(() => {
      if (caudas.get(chave) === cauda) caudas.delete(chave)
    })
    return atual
  }
}

/** A fila das decisões: uma chave por conta. */
export const emFilaPorConta = criarFilaPorChave()
