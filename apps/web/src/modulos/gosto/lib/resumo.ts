import { t } from "@/lib/i18n"
import {
  dimensoesComDados,
  formatosComDados,
  mesesEmOrdem,
  somaDe,
} from "./barras"
import {
  escaparMarkdown,
  fmtInteiro,
  fmtSeguidores,
  nomeDoMes,
  pct,
  textoDoPeriodo,
} from "./formato"
import {
  nomeDaDimensao,
  nomeDaNatureza,
  nomeDoFormato,
  nomeDoTipo,
  nomeDoValor,
  textoDaContagem,
} from "./rotulos"
import { TIPOS_DE_INTERACAO, type AnaliseGosto, type Contagens } from "./types"

/** O texto do retrato: a base, os blocos em Markdown e a frase de limite. Serve à tela (a base) e ao botão "Copiar resumo". */

export const textoDeInteracoes = (n: number): string =>
  t("gosto.n.interacoes", { count: n })
export const textoDeContas = (n: number): string =>
  t("gosto.n.contas", { count: n })

export interface FrasesDaBase {
  /** "Baseado em 612 interações de 301 contas, de 7 de outubro de 2025 a 6 de outubro de 2026." */
  base: string
  /** O que fica de fora por regra: as contas marcadas como Relação ou Ignorar. */
  fora: string
  /** O que acontece com as contas sem decisão, ou nada quando não há nenhuma. */
  semDecisao: string | null
}

export function frasesDaBase(
  base: AnaliseGosto["base"],
  incluirSemDecisao: boolean
): FrasesDaBase {
  const periodo = textoDoPeriodo(base.periodoInicio, base.periodoFim)
  const params = {
    interacoes: textoDeInteracoes(base.interacoes),
    contas: textoDeContas(base.contas),
    periodo,
  }
  const semDecisao =
    base.contasSemDecisao <= 0
      ? null
      : t(
          incluirSemDecisao
            ? "gosto.analise.semDecisaoEntram"
            : "gosto.analise.semDecisaoFora",
          { count: base.contasSemDecisao }
        )
  return {
    base: t(
      periodo ? "gosto.analise.baseComPeriodo" : "gosto.analise.base",
      params
    ),
    fora: t("gosto.analise.fora"),
    semDecisao,
  }
}

/** "18 curtidas, 1 salvo, 79 stories". Só os tipos que têm interação, na ordem do desenho. */
export function contagensEmTexto(c: Contagens): string {
  return TIPOS_DE_INTERACAO.filter((tipo) => (c[tipo] ?? 0) > 0)
    .map((tipo) => textoDaContagem(tipo, c[tipo]!))
    .join(", ")
}

/** O texto vem do arquivo do Instagram: uma linha só, sem quebra que desmonte a lista. */
const umaLinha = (texto: string): string => texto.replace(/\s+/g, " ").trim()

/** O resumo inteiro em Markdown, no idioma da tela. */
export function resumoEmMarkdown(
  a: AnaliseGosto,
  incluirSemDecisao: boolean
): string {
  const frases = frasesDaBase(a.base, incluirSemDecisao)
  const linhas: string[] = [
    `# ${t("gosto.resumo.titulo")}`,
    "",
    [frases.base, frases.fora, frases.semDecisao].filter(Boolean).join(" "),
    "",
    `> ${t("gosto.limite")}`,
  ]
  const secao = (titulo: string, itens: string[]) => {
    if (itens.length === 0) return
    linhas.push("", `## ${titulo}`, "", ...itens.map((i) => `- ${i}`))
  }

  const formatos = formatosComDados(a.porFormato)
  const totalDeFormatos = somaDe(formatos.map((f) => f.n))
  secao(
    t("gosto.analise.formatos.titulo"),
    formatos.map(
      (f) =>
        `${nomeDoFormato(f.formato)}: ${pct(f.n, totalDeFormatos)}% (${fmtInteiro(f.n)})`
    )
  )
  const interacoes = contagensEmTexto(a.porTipo)
  if (interacoes)
    linhas.push("", `${t("gosto.resumo.interacoes")}: ${interacoes}.`)

  if (a.classificados > 0) {
    const totalDaNatureza = somaDe(a.natureza.map((x) => x.n))
    secao(
      t("gosto.analise.natureza.titulo"),
      a.natureza.map(
        (x) =>
          `${nomeDaNatureza(x.valor)}: ${pct(x.n, totalDaNatureza)}% (${t("gosto.resumo.salvos", { count: x.salvos })})`
      )
    )
    for (const d of dimensoesComDados(a.dimensoes)) {
      secao(
        nomeDaDimensao(d),
        a.dimensoes[d]!.map(
          (v) =>
            `${nomeDoValor(v.valor)}: ${pct(v.n, a.classificados)}% (${fmtInteiro(v.n)})`
        )
      )
    }
  } else {
    linhas.push("", t("gosto.resumo.semClassificacao"))
  }

  secao(
    t("gosto.analise.hashtags.titulo"),
    a.hashtags.map((h) => `#${escaparMarkdown(h.tag)}: ${fmtInteiro(h.n)}`)
  )
  secao(
    t("gosto.analise.contas.titulo"),
    a.topContas.map((c) => {
      const usuario = `@${escaparMarkdown(c.usuario)}`
      const quem = c.nome
        ? `${usuario} (${escaparMarkdown(umaLinha(c.nome))})`
        : usuario
      const detalhes = [
        c.seguidores === null
          ? ""
          : t("gosto.resumo.seguidores", {
              valor: fmtSeguidores(c.seguidores),
            }),
        contagensEmTexto(c.contagens),
      ]
        .filter(Boolean)
        .join(". ")
      return detalhes ? `${quem}: ${detalhes}` : quem
    })
  )
  secao(
    t("gosto.analise.meses.titulo"),
    mesesEmOrdem(a.porMes).map(
      (m) =>
        `${nomeDoMes(m.mes)}: ${textoDaContagem("curtida", m.curtidas)}, ${textoDaContagem("salvo", m.salvos)}`
    )
  )
  secao(
    `${t("gosto.analise.aberturas.titulo")} (${t("gosto.analise.aberturas.aviso")})`,
    a.aberturas.map(
      (x) =>
        `"${escaparMarkdown(umaLinha(x.texto))}" (@${escaparMarkdown(x.usuario)}, ${nomeDoTipo(x.tipo)})`
    )
  )
  // O Intl separa número e unidade com espaço sem quebra ("2,3 mi"): no texto copiado vira espaço comum.
  return linhas.join("\n").replace(/\u00a0/g, " ") + "\n"
}
