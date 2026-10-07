import { useEffect, useState } from "react"

/**
 * O valor de agora, mas só depois de ficar parado por `ms` milissegundos. Serve a quem pergunta ao servidor a cada mudança de um
 * campo que a pessoa mexe em sequência (como as caixas de marcar): a pergunta sai depois do último clique, não a cada um.
 */
export function useValorComAtraso<T>(valor: T, ms: number): T {
  const [atrasado, setAtrasado] = useState(valor)
  useEffect(() => {
    const espera = setTimeout(() => setAtrasado(valor), ms)
    return () => clearTimeout(espera)
  }, [valor, ms])
  return atrasado
}
