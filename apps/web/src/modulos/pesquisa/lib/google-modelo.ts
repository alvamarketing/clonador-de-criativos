import { t } from "@/lib/i18n"
import {
  FUNCOES_DO_ROTEIRO,
  comCitacoes,
  estaVarrendo,
  type BuscaDetalhe,
  type EstimativaReleitura,
  type EstimativaVarredura,
  type FuncaoDoRoteiro,
  type ModeloDePagina,
  type PaginaDaBusca,
  type SecaoDoRoteiro,
  type StatusModelo,
} from "./google"
import { mostrarBotaoDeVarrer } from "./google-varredura"

/**
 * Regras puras do modelo de página, da releitura com a leitura nova e dos botões da faixa de ação.
 * A tela só desenha o que estas funções decidem.
 */

/** O modelo de página precisa de pelo menos 2 páginas lidas (a mesma regra do servidor). */
export const PAGINAS_MINIMAS_PARA_MODELO = 2

/** A função que a tela conhece. Valor desconhecido (ou com letra maiúscula e espaço sobrando) vira "outro". */
export function funcaoConhecida(valor: string): FuncaoDoRoteiro {
  const limpo = valor.trim().toLowerCase()
  return (FUNCOES_DO_ROTEIRO as readonly string[]).includes(limpo) ? (limpo as FuncaoDoRoteiro) : "outro"
}

/** O nome da função no idioma da tela. */
export const rotuloDaFuncao = (valor: string) => t(`pesquisa.google.modelo.funcao.${funcaoConhecida(valor)}`)

/** A página já foi lida na leitura nova: traz as seções da página. */
export const temLeituraNova = (p: Pick<PaginaDaBusca, "leitura">) => (p.leitura?.secoes?.length ?? 0) > 0

/** Páginas lidas que ainda estão na leitura antiga e podem ser relidas, sem coleta, a partir do texto guardado. */
export const paginasNaLeituraAntiga = (paginas: Pick<PaginaDaBusca, "statusLeitura" | "leitura">[]) => paginas.filter((p) => p.statusLeitura === "lida" && !temLeituraNova(p))

/** O roteiro na ordem em que o modelo o numerou. */
export const roteiroOrdenado = (m: Pick<ModeloDePagina, "roteiro">): SecaoDoRoteiro[] => [...m.roteiro].sort((a, b) => a.ordem - b.ordem)

/** Em quantas das páginas lidas a seção aparece. Páginas repetidas contam uma vez, e o total nunca fica abaixo do que foi contado. */
export function contagemDaSecao(secao: Pick<SecaoDoRoteiro, "paginas">, total: number): { n: number; total: number } {
  const n = new Set(secao.paginas).size
  return { n, total: Math.max(total, n) }
}

export interface EntradaDasAcoes {
  paginas: PaginaDaBusca[]
  progresso: BuscaDetalhe["progresso"]
  modeloStatus: StatusModelo
  temModelo: boolean
  /** Páginas marcadas que ainda podem ser lidas a fundo. */
  marcadas: number
  estimativaVarredura?: Pick<EstimativaVarredura, "paginas">
  estimativaReleitura?: Pick<EstimativaReleitura, "paginas">
}

export type PassoPrincipal = "varrer" | "ler" | "reler" | "modelo"

export interface AcoesDoPainel {
  varrer: boolean
  ler: boolean
  reler: boolean
  /** Inclui "Gerar de novo": quando já existe modelo, o botão é o mesmo. */
  gerarModelo: boolean
  /** O único botão com destaque, na ordem natural: varrer, ler, reler, gerar modelo. Sem passo pendente, nenhum. */
  principal: PassoPrincipal | null
}

/**
 * Quais botões de gasto a faixa de ação oferece agora, e qual deles é o passo principal.
 * Com qualquer trabalho andando (varredura, leitura, síntese ou modelo), nenhum aparece: a faixa mostra só o andamento.
 * O servidor tem a última palavra sobre varrer e reler: custo calculado sem nada a fazer esconde o botão; sem custo ainda, ele aparece.
 */
export function acoesDoPainel(e: EntradaDasAcoes): AcoesDoPainel {
  const p = e.progresso
  const gerandoModelo = e.modeloStatus === "gerando"
  const livre = !gerandoModelo && !e.paginas.some(estaVarrendo) && p.lendo === 0 && !p.gerandoSintese

  const varrer = !gerandoModelo && mostrarBotaoDeVarrer(e, e.estimativaVarredura)
  const ler = livre && e.marcadas > 0
  const reler = livre && paginasNaLeituraAntiga(e.paginas).length > 0 && (e.estimativaReleitura === undefined || e.estimativaReleitura.paginas > 0)
  const gerarModelo = livre && p.lidas >= PAGINAS_MINIMAS_PARA_MODELO

  // Quem ainda não varreu nenhuma página tem na varredura o primeiro passo; depois dela, segue a ordem.
  const jaVarreu = e.paginas.some((x) => x.statusLeitura === "varrida")
  const principal: PassoPrincipal | null = varrer && !jaVarreu ? "varrer" : ler ? "ler" : reler ? "reler" : gerarModelo && !e.temModelo ? "modelo" : null
  return { varrer, ler, reler, gerarModelo, principal }
}

export interface OpcoesDoTexto {
  /** A palavra da busca, que dá nome ao roteiro. */
  termo: string
  /** Põe no texto as frases de páginas de outras pessoas (exemplos das seções e frases de referência). Sem isto, nenhuma entra. */
  incluirFrases: boolean
}

/**
 * O roteiro em texto simples, para colar onde a pessoa vai escrever a página. Feito por código, sem IA.
 * Leva o título da busca, as seções numeradas (o que faz e por quê), os ângulos e os diferenciais.
 * As frases das páginas lidas só entram quando a pessoa pede: são de outras pessoas, referência e nunca cópia.
 */
export function textoDoRoteiro(m: ModeloDePagina, { termo, incluirFrases }: OpcoesDoTexto): string {
  const citar = (texto: string) => comCitacoes(texto, m.paginas)
  const origem = (indice: number) => {
    const p = m.paginas.find((x) => x.indice === indice)
    return p ? ` (#${p.posicao}, ${p.dominio})` : ""
  }
  const frase = (texto: string, pagina: number) => `"${texto}"${origem(pagina)}`

  const linhas: string[] = [t("pesquisa.google.modelo.texto.titulo", { termo }), t("pesquisa.google.modelo.texto.base", { count: m.paginasLidas })]

  const secoes = roteiroOrdenado(m)
  if (secoes.length > 0) {
    linhas.push("", t("pesquisa.google.modelo.roteiro.titulo"))
    secoes.forEach((s, i) => {
      linhas.push(`${i + 1}. ${rotuloDaFuncao(s.funcao)}: ${s.titulo}`)
      if (s.oQueFaz) linhas.push(`   ${t("pesquisa.google.modelo.roteiro.oQueFaz")}: ${citar(s.oQueFaz)}`)
      if (s.porQue) linhas.push(`   ${t("pesquisa.google.modelo.roteiro.porQue")}: ${citar(s.porQue)}`)
      if (incluirFrases && s.exemplos.length > 0) {
        linhas.push(`   ${t("pesquisa.google.modelo.texto.exemplos")}:`)
        for (const x of s.exemplos) linhas.push(`   - ${frase(x.texto, x.pagina)}`)
      }
    })
  }

  if (m.angulos.length > 0) {
    linhas.push("", t("pesquisa.google.modelo.angulos.titulo"))
    for (const a of m.angulos) linhas.push(`- ${a.titulo}: ${citar(a.descricao)}`)
  }

  if (m.diferenciais.length > 0) {
    linhas.push("", t("pesquisa.google.modelo.texto.diferenciais"))
    for (const d of m.diferenciais) linhas.push(`- ${d.titulo}: ${citar(d.descricao)}`)
  }

  if (incluirFrases && m.frasesDeReferencia.length > 0) {
    linhas.push("", t("pesquisa.google.modelo.texto.frases"))
    for (const f of m.frasesDeReferencia) linhas.push(`- ${frase(f.texto, f.pagina)}, ${rotuloDaFuncao(f.funcao).toLowerCase()}`)
  }

  return linhas.join("\n")
}
