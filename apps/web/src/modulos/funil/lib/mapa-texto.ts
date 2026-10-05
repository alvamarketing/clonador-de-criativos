import { fmtData } from "@/lib/analise"
import { localeAtual, t } from "@/lib/i18n"
import { textoMaisAntigo } from "@/modulos/pesquisa/components/anuncios-util"
import {
  comCitacoes,
  nomeDoPais,
  type AchadoDaSintese,
} from "@/modulos/pesquisa/lib/google"
import { rotuloDoPasso, passosDoCaminho } from "./caminho"
import {
  degrausDoConcorrente,
  formatosPresentes,
  nomeDaRede,
  rotuloDoTipo,
  textoDaFalta,
  type Degrau,
  type DegrausDoConcorrente,
  type Endereco,
} from "./degraus"
import { citadosDoAchado, numerosCitaveis } from "./sintese"
import type { ConcorrenteDoFunil, FunilDetalhe, SinteseDoFunil } from "./types"

/**
 * O mapa do funil em texto simples, para colar num documento ou numa conversa. Feito por código, sem IA, com o mesmo
 * que a tela mostra: a palavra, a comparação e, por concorrente, os quatro degraus com os dados e os links.
 */

const RECUO = "   "

function linhasDoAchado(a: AchadoDaSintese, sintese: SinteseDoFunil): string {
  const citados = citadosDoAchado(a, sintese)
  const quem =
    citados.length > 0
      ? ` [${citados.map((c) => `#${c.indice} ${c.dominio}`).join(", ")}]`
      : ""
  return `- ${a.titulo} (${t(`pesquisa.google.confianca.${a.confianca}`).toLowerCase()}): ${comCitacoes(a.descricao, numerosCitaveis(sintese))}${quem}`
}

function linhasDaSintese(sintese: SinteseDoFunil): string[] {
  const linhas = [
    "",
    t("funil.sintese.titulo"),
    t("funil.sintese.feitaPor", {
      modelo: sintese.modelo,
      data: fmtData(sintese.geradaEm),
    }),
  ]
  if (sintese.padroes.length > 0)
    linhas.push(
      "",
      t("funil.sintese.padroes"),
      ...sintese.padroes.map((a) => linhasDoAchado(a, sintese))
    )
  if (sintese.diferenciais.length > 0)
    linhas.push(
      "",
      t("funil.sintese.diferenciais"),
      ...sintese.diferenciais.map((a) => linhasDoAchado(a, sintese))
    )
  if (sintese.ressalvas.length > 0)
    linhas.push(
      "",
      t("funil.sintese.ressalvas"),
      ...sintese.ressalvas.map((r) => `- ${r}`)
    )
  return linhas
}

/** "Rótulo: o que há". Degrau sem dado diz por quê, na mesma linha. */
function linha<D>(
  rotulo: string,
  degrau: Degrau<D>,
  escrever: (d: D) => string
): string {
  return `${RECUO}${rotulo}: ${degrau.achado ? escrever(degrau.dados) : textoDaFalta(degrau.motivo)}`
}

/** No texto vai o endereço inteiro, que a pessoa cola e abre. Sem link seguro, vai o que a página mostrou. */
const enderecoNoTexto = (e: Endereco): string => e.url ?? e.texto

function linhasDosDegraus(g: DegrausDoConcorrente): string[] {
  const anuncios = linha(t("funil.degrau.anuncios"), g.anuncios, (a) => {
    const contagem = [
      t("pesquisa.anuncios.contagem", { count: a.total }),
      t("pesquisa.anuncios.ativosNoAr", { n: a.ativos }),
      textoMaisAntigo(a.diasDoMaisAntigo),
    ].filter((x): x is string => x !== null)
    const partes = [contagem.join(", ")]
    const formatos = formatosPresentes(a.formatos).map(
      (f) => `${t(`pesquisa.formato.${f.formato}`)} ${f.n}`
    )
    if (formatos.length > 0) partes.push(formatos.join(", "))
    if (a.destino)
      partes.push(
        t("funil.anuncios.destino", { destino: enderecoNoTexto(a.destino) })
      )
    return partes.join(". ")
  })

  const pagina = linha(t("funil.degrau.pagina"), g.pagina, (p) => {
    const partes = [
      `${p.titulo} (${rotuloDoTipo(p.tipo)}), ${enderecoNoTexto(p.endereco)}`,
    ]
    if (p.promessa) partes.push(`${t("funil.pagina.promessa")}: ${p.promessa}`)
    if (p.oferta) partes.push(`${t("funil.pagina.oferta")}: ${p.oferta}`)
    if (p.preco) partes.push(`${t("funil.pagina.preco")}: ${p.preco}`)
    return partes.join(". ")
  })

  const chamada = linha(t("funil.degrau.chamada"), g.chamada, (c) => {
    const partes = [
      ...c.checkout.map(
        (x) =>
          `${x.plataforma ? t("funil.chamada.checkoutDe", { plataforma: x.plataforma }) : t("funil.chamada.checkout")}: ${enderecoNoTexto(x)}`
      ),
      ...c.whatsapp.map(
        (x) => `${t("funil.chamada.whatsapp")}: ${enderecoNoTexto(x)}`
      ),
    ]
    if (c.formulario) partes.push(t("funil.chamada.formulario"))
    return partes.join(". ")
  })

  const redes = linha(t("funil.degrau.redes"), g.redes, (r) =>
    r.redes
      .map((x) => `${nomeDaRede(x.rede)}: ${enderecoNoTexto(x)}`)
      .join(". ")
  )

  return [anuncios, pagina, chamada, redes]
}

function linhasDoConcorrente(
  c: ConcorrenteDoFunil,
  funil: FunilDetalhe["funil"]
): string[] {
  const degraus = degrausDoConcorrente(c, {
    opcoes: funil.opcoes,
    estado: funil.estado,
  })
  return [
    "",
    `${c.indice}. ${c.dominio} (${t("funil.concorrente.posicao", { n: c.posicao })})`,
    `${RECUO}${t("funil.caminho.titulo")}: ${passosDoCaminho(c.caminho).map(rotuloDoPasso).join(", ") || t("funil.caminho.nenhum")}`,
    ...linhasDosDegraus(degraus),
  ]
}

export function textoDoMapa(d: FunilDetalhe): string {
  const { funil, concorrentes, sintese } = d
  const linhas = [
    t("funil.mapa.titulo", { termo: funil.termo }),
    t("funil.mapa.contexto", {
      pais: nomeDoPais(funil.pais, localeAtual()),
      data: fmtData(funil.criadoEm),
      count: concorrentes.length,
    }),
  ]
  if (sintese) linhas.push(...linhasDaSintese(sintese))
  if (concorrentes.length > 0) {
    linhas.push("", t("funil.mapa.concorrentes"))
    for (const c of concorrentes) linhas.push(...linhasDoConcorrente(c, funil))
  }
  return linhas.join("\n")
}
