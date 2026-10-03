import type { Formato, Publicacao } from "./types"

export const NOME_FORMATO: Record<Formato, string> = {
  video: "Vídeo",
  imagem: "Imagem",
  carrossel: "Carrossel",
}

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

export const fmtNum = (n: number) =>
  n >= 1_000_000
    ? `${(n / 1_000_000).toFixed(1).replace(".", ",")} mi`
    : n >= 1_000
      ? `${(n / 1_000).toFixed(1).replace(".", ",")} mil`
      : String(Math.round(n))

export const fmtData = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleDateString("pt-BR", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : "sem data"

/** Abaixo de 1 dólar mostra até 3 casas, porque imagem e leitura custam centavos: US$ 0,034 e não "0,03". */
export const fmtUsd = (n: number) =>
  `US$ ${(n < 1 ? n.toFixed(3).replace(/0$/, "") : n.toFixed(2)).replace(".", ",")}`

const NOME_DIMENSAO: Record<string, string> = {
  tema: "Tema",
  abertura: "Abertura",
  mecanismo: "Por que prende",
  estrutura: "Estrutura",
  evidencia: "Apoio",
  emocao: "Emoção",
  especificidade: "Conselho",
  cta: "Chamada final",
  gancho: "Gancho",
  fala: "Fala",
}

/** Os valores do classificador não têm acento. Aqui ficam como se lê. */
const NOME_VALOR: Record<string, string> = {
  historia: "história",
  historia_pessoal: "história pessoal",
  problema_solucao: "problema e solução",
  perguntas_respostas: "perguntas e respostas",
  produto_servico: "produto ou serviço",
  mito_erro: "mito ou erro",
  resultado_caso: "resultado ou caso",
  bastidores_rotina: "bastidores e rotina",
  dica_pratica: "dica prática",
  comprar_agendar: "comprar ou agendar",
  aspiracao: "aspiração",
  preocupacao: "preocupação",
  alivio: "alívio",
  acao: "ação",
  principio: "princípio",
  sequencia: "sequência",
  afirmacao: "afirmação",
  dialogo: "diálogo",
  contradicao: "contradição",
  comparacao: "comparação",
  opiniao: "opinião",
  explicacao: "explicação",
  numeros: "números",
  raciocinio: "raciocínio",
  varias: "várias",
  pratica: "prática",
}

/** "mecanismo: curiosidade" vira "Por que prende: curiosidade". Rótulos que não conhecemos passam como estão. */
export function rotuloLegivel(rotulo: string): string {
  const [dim, ...resto] = rotulo.split(": ")
  const bruto = resto.join(": ")
  const valor = NOME_VALOR[bruto] ?? bruto.replaceAll("_", " ")
  const nome = NOME_DIMENSAO[dim ?? ""]
  return nome ? `${nome}: ${valor}` : rotulo.replaceAll("_", " ")
}

/** Custo na unidade do gerador: dólares no OpenRouter, créditos no izi. */
export const fmtCusto = (valor: number, unidade: "usd" | "creditos") =>
  unidade === "usd"
    ? fmtUsd(valor)
    : `${Number.isInteger(valor) ? valor : valor.toFixed(1).replace(".", ",")} cr`
