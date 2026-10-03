import { cloneElement, Fragment, type ReactElement, type ReactNode } from "react"
import { t, type Params } from "@/lib/i18n"

/** Parte "texto <tag>dentro</tag> texto <outra/>" em pedaços de React. Marcação que não está em `componentes` aparece como texto. */
export function renderizarMarcacao(texto: string, componentes: Record<string, ReactElement>): ReactNode[] {
  const saida: ReactNode[] = []
  let resto = texto
  let n = 0
  while (resto.length > 0) {
    const abre = /<(\w+)(\/?)>/.exec(resto)
    if (!abre || !(abre[1]! in componentes)) {
      // sem marcação conhecida: o resto é texto (e uma marca desconhecida vira texto também)
      if (abre && !(abre[1]! in componentes)) {
        const ate = abre.index + abre[0].length
        saida.push(resto.slice(0, ate))
        resto = resto.slice(ate)
        continue
      }
      saida.push(resto)
      break
    }
    const [marca, nome, fechaSozinha] = abre as unknown as [string, string, string]
    if (abre.index > 0) saida.push(resto.slice(0, abre.index))
    const elemento = componentes[nome]!
    const depois = resto.slice(abre.index + marca.length)
    if (fechaSozinha) {
      saida.push(cloneElement(elemento, { key: n++ }))
      resto = depois
      continue
    }
    const fecha = depois.indexOf(`</${nome}>`)
    if (fecha < 0) {
      saida.push(marca)
      resto = depois
      continue
    }
    saida.push(cloneElement(elemento, { key: n++ }, ...renderizarMarcacao(depois.slice(0, fecha), componentes)))
    resto = depois.slice(fecha + nome.length + 3)
  }
  return saida
}

/**
 * Texto traduzido com pedaços de marcação: no dicionário vai `"Sem marcas. <link>Criar uma marca</link>."`,
 * e aqui `componentes={{ link: <Link to="/marcas" /> }}` diz o que cada marca vira. O tradutor mexe só no texto.
 */
export function Trans({ chave, params, componentes }: { chave: string; params?: Params; componentes: Record<string, ReactElement> }) {
  return <Fragment>{renderizarMarcacao(t(chave, params), componentes)}</Fragment>
}
