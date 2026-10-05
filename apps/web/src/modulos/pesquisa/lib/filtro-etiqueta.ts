import { useCallback } from "react"
import { useSearchParams } from "react-router"
import { escreverEtiquetaNaUrl, lerEtiquetaDaUrl } from "./etiquetas"

/**
 * A etiqueta escolhida nesta tela, guardada na URL (?etiqueta=...): assim o filtro sobrevive a recarregar a página,
 * vale para o botão Voltar e pode ser copiado como link. Os outros parâmetros da URL ficam como estão.
 */
export function useFiltroDeEtiqueta() {
  const [params, setParams] = useSearchParams()
  const etiqueta = lerEtiquetaDaUrl(params)
  const definir = useCallback(
    (id: string | null) =>
      setParams((antes) => escreverEtiquetaNaUrl(antes, id)),
    [setParams]
  )
  return { etiqueta, definir }
}
