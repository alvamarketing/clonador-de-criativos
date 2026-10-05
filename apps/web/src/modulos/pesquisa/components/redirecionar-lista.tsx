import { Navigate, useSearchParams } from "react-router"
import { enderecoComEtiqueta } from "@/modulos/pesquisa/lib/etiquetas"

/**
 * Endereço antigo de uma lista (/concorrentes, /concorrentes/google, /organico) que passou para outra. Quem guardou o link não perde nada:
 * vai para a lista nova, com a etiqueta escolhida (?etiqueta=) quando havia.
 */
export function RedirecionarLista({ para }: { para: string }) {
  const [busca] = useSearchParams()
  return <Navigate to={enderecoComEtiqueta(para, busca)} replace />
}
