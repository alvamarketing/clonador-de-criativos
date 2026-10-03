import { t } from "@/lib/i18n"
import type { Formato, Publicacao, TipoTrecho } from "./types"

/** Nome do formato na tela. O valor técnico ("video", "imagem", "carrossel") continua sendo o identificador. */
export const nomeDoFormato = (f: Formato): string => t(`pesquisa.formato.${f}`)

/** Nome do papel de um trecho do roteiro (gancho, prova, chamada...). */
export const nomeDoTrecho = (tipo: TipoTrecho): string =>
  t(`pesquisa.trecho.${tipo}`)

/** Interações de uma publicação: curtidas mais comentários. Vazio quando a coleta ainda não trouxe os números. */
export const inter = (p: Publicacao): number | null =>
  p.curtidas === null && p.comentarios === null
    ? null
    : (p.curtidas ?? 0) + (p.comentarios ?? 0)

const media = (xs: number[]) =>
  xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0

const comValor = (xs: (number | null)[]) =>
  xs.filter((x): x is number => x !== null)

export interface LinhaMix {
  formato: Formato
  qtd: number
  pct: number
  /** Vazias quando ainda não há nota ou números de desempenho. */
  notaMedia: number | null
  interMedia: number | null
}

export function mixPorFormato(pubs: Publicacao[]): LinhaMix[] {
  const formatos: Formato[] = ["video", "imagem", "carrossel"]
  return formatos
    .map((formato) => {
      const grupo = pubs.filter((p) => p.formato === formato)
      const notas = comValor(grupo.map((p) => p.nota))
      const inters = comValor(grupo.map(inter))
      return {
        formato,
        qtd: grupo.length,
        pct: pubs.length ? (grupo.length / pubs.length) * 100 : 0,
        notaMedia: notas.length ? media(notas) : null,
        interMedia: inters.length ? media(inters) : null,
      }
    })
    .filter((l) => l.qtd > 0)
}

export interface Padrao {
  rotulo: string
  qtd: number
  notaCom: number
  notaSem: number
  /** Diferença entre a nota média com e sem o rótulo. */
  ganho: number
}

/** Padrões com pelo menos `minimo` publicações com nota, do que mais ajuda ao que mais atrapalha. */
export function padroes(pubs: Publicacao[], minimo = 3): Padrao[] {
  const comNota = pubs.filter(
    (p): p is Publicacao & { nota: number } => p.nota !== null
  )
  const todos = new Set(comNota.flatMap((p) => p.rotulos))
  const saida: Padrao[] = []
  for (const rotulo of todos) {
    const com = comNota.filter((p) => p.rotulos.includes(rotulo))
    const sem = comNota.filter((p) => !p.rotulos.includes(rotulo))
    if (com.length < minimo || sem.length < minimo) continue
    const notaCom = media(com.map((p) => p.nota))
    const notaSem = media(sem.map((p) => p.nota))
    saida.push({
      rotulo,
      qtd: com.length,
      notaCom,
      notaSem,
      ganho: notaCom - notaSem,
    })
  }
  return saida.sort((a, b) => b.ganho - a.ganho)
}

/** O texto da chave, ou nulo quando o dicionário não a conhece (rótulo novo vindo do classificador). */
function textoDe(chave: string): string | null {
  const texto = t(chave)
  return texto === chave ? null : texto
}

/**
 * "mecanismo: curiosidade" vira "Por que prende: curiosidade" (no idioma da tela). Os valores do classificador não
 * têm acento: o dicionário os traz como se leem. Rótulos que não conhecemos passam como estão.
 */
export function rotuloLegivel(rotulo: string): string {
  const [dim, ...resto] = rotulo.split(": ")
  const bruto = resto.join(": ")
  const valor =
    textoDe("pesquisa.rotulo.valor." + bruto) ?? bruto.replaceAll("_", " ")
  const nome = textoDe("pesquisa.rotulo.dimensao." + (dim ?? ""))
  return nome
    ? t("pesquisa.rotulo.par", { dimensao: nome, valor })
    : rotulo.replaceAll("_", " ")
}
