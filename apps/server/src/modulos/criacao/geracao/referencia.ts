import type { publicacoes } from "../../pesquisa/schema"
import { laminasDe } from "../../pesquisa/estado-jev"
import type { LaminaOriginal } from "./plano"
import type { Leitura } from "../../pesquisa/providers/leitura"

type Publicacao = typeof publicacoes.$inferSelect

/** Número de lâminas da referência: as do carrossel guardadas ou, em imagem única, uma. */
export function totalDeLaminas(pub: Publicacao) {
  return pub.formato === "carrossel" ? Math.max(pub.laminasCaminhos.length, 1) : 1
}

/** Texto e papel de cada lâmina da referência, a partir da leitura do modelo e da classificação do Jev. */
export function laminasOriginais(pub: Publicacao): LaminaOriginal[] {
  const leitura = pub.leitura as Leitura | null
  const textos = leitura ? laminasDe(leitura) : []
  const trechos = ((pub.classificacao as { trechos?: { id: string; papel?: string }[] } | null)?.trechos ?? []).filter((t) => t.papel)
  return Array.from({ length: totalDeLaminas(pub) }, (_, i) => ({
    n: i + 1,
    papel: trechos.find((t) => t.id === `s${i}`)?.papel ?? (i === 0 ? "gancho" : ""),
    texto: textos.find((t) => t.n === i + 1)?.texto ?? "",
  }))
}
