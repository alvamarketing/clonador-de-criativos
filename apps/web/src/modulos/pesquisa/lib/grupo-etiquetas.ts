import { useCallback, useEffect } from "react"
import { useSearchParams } from "react-router"
import {
  escreverGrupoNaUrl,
  grupoPadrao,
  lerGrupoDaUrl,
  type GrupoDeEtiquetas,
} from "./etiquetas"
import type { EtiquetaResumo } from "./types"

/**
 * O grupo aberto na página Pessoas e negócios, guardado na URL (?grupo=favoritos ou ?grupo=outros): assim ele sobrevive a
 * recarregar a página e ao Voltar, vindo da página de uma etiqueta. Sem grupo na URL, vale o padrão (Favoritos, ou "Apareceram
 * nas pesquisas" quando não há favorito) e ele é escrito na URL assim que as etiquetas chegam. Escrever o padrão evita um
 * salto: marcar a primeira estrela não pode trocar a aba debaixo da pessoa. As trocas substituem a entrada do histórico,
 * então o Voltar leva à tela anterior e não a uma aba antiga.
 */
export function useGrupoDeEtiquetas(
  etiquetas: Pick<EtiquetaResumo, "favorita">[] | undefined
) {
  const [params, setParams] = useSearchParams()
  const daUrl = lerGrupoDaUrl(params)
  const padrao = etiquetas ? grupoPadrao(etiquetas) : undefined

  const definir = useCallback(
    (grupo: GrupoDeEtiquetas) =>
      setParams((antes) => escreverGrupoNaUrl(antes, grupo), { replace: true }),
    [setParams]
  )

  useEffect(() => {
    if (!daUrl && padrao) definir(padrao)
  }, [daUrl, padrao, definir])

  return { grupo: daUrl ?? padrao, definir }
}
