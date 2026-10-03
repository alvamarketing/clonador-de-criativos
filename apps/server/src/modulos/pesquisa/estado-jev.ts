import { t } from "../../i18n"
import type { Formato } from "./schema"
import type { Leitura } from "./providers/leitura"
import { abertura as aberturaDe, contarPalavras, montarTrechos, type Trecho } from "./roteiro"

export interface EstadoParaJev {
  /** O que o Jev recebe. Nunca inclui curtidas, alcance nem nota: ele classifica sem saber se foi bem. */
  estado: Record<string, unknown>
  trechos: Trecho[]
  fonte: "fala" | "imagem" | "texto"
  abertura: string
}

/** Texto escrito em cada lâmina, na ordem. Lê o número da lâmina de "Lâmina 3"; sem número, é a primeira. */
export function laminasDe(leitura: Pick<Leitura, "textoNaTela">): { n: number; texto: string }[] {
  const porLamina = new Map<number, string[]>()
  for (const item of leitura.textoNaTela ?? []) {
    const texto = item.texto.trim()
    if (!texto) continue
    const n = Number(item.t.match(/\d+/)?.[0] ?? 1)
    porLamina.set(n, [...(porLamina.get(n) ?? []), texto])
  }
  return [...porLamina.entries()].sort((a, b) => a[0] - b[0]).map(([n, textos]) => ({ n, texto: textos.join(" ") }))
}

const LIMITE_CARACTERES = 48_000

export function montarEstadoJev(entrada: {
  formato: Formato
  leitura: Leitura
  legenda: string | null
  duracaoSeg: number | null
}): EstadoParaJev {
  const { formato, leitura } = entrada

  if (formato === "video") {
    let trechos = montarTrechos(leitura.fala ?? [], entrada.duracaoSeg)
    let texto = trechos.map((trecho) => trecho.texto).join(" ")
    let abertura = aberturaDe(trechos)
    let fonte: "fala" | "imagem" = "fala"
    if (contarPalavras(texto) < 6) {
      // Sem fala aproveitável: o Jev classifica pela descrição das imagens.
      fonte = "imagem"
      trechos = []
      const naTela = (leitura.textoNaTela ?? []).map((x) => x.texto).join(" | ")
      const partes = ["Vídeo sem fala aproveitável (só música ou som)."]
      if (naTela) partes.push(`Texto na tela: ${naTela}`)
      if (leitura.gancho) partes.push(`Primeiros segundos: ${leitura.gancho}`)
      if (leitura.descricaoVisual) partes.push(`Descrição: ${leitura.descricaoVisual}`)
      texto = partes.join(" ")
      abertura = (naTela || leitura.gancho || "").slice(0, 300)
    }
    if (texto.length > LIMITE_CARACTERES) throw new Error(t("pesquisa.classificacao.roteiroLongo"))
    return { estado: { abertura, roteiro_completo: texto, trechos }, trechos, fonte, abertura }
  }

  // Imagem e carrossel: o conteúdo é o texto das lâminas, a descrição da arte e a legenda. Não há fala.
  const laminas = laminasDe(leitura)
  const trechos: Trecho[] =
    formato === "carrossel" ? laminas.map((l, k) => ({ id: `s${l.n - 1}`, inicio: k, fim: k + 1, texto: l.texto })) : []
  const corpo =
    formato === "carrossel" ? laminas.map((l) => `Lâmina ${l.n}: ${l.texto}`).join(" | ") : laminas.map((l) => l.texto).join(" ")
  const abertura = (laminas[0]?.texto || leitura.gancho || "").slice(0, 300)
  const texto = `${corpo}${corpo ? " " : ""}Descrição da arte: ${leitura.descricaoVisual ?? ""}`.trim()
  if (texto.length > LIMITE_CARACTERES) throw new Error(t("pesquisa.classificacao.conteudoLongo"))
  return {
    estado: {
      abertura,
      roteiro_completo: texto,
      trechos,
      tipo_de_publicacao: formato,
      observacao:
        "Publicação estática: o conteúdo está no texto das lâminas, na arte e na legenda, não é falado. A chamada final pode estar na última lâmina ou na legenda.",
      legenda_do_post: (entrada.legenda ?? "").slice(0, 900),
    },
    trechos,
    fonte: "texto",
    abertura,
  }
}
