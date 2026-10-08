import { fmtData } from "@/lib/analise"
import { localeAtual, t } from "@/lib/i18n"
import { textoMaisAntigo } from "@/modulos/pesquisa/components/anuncios-util"
import {
  comCitacoes,
  nomeDoPais,
  type AchadoDaSintese,
} from "@/modulos/pesquisa/lib/google"
import {
  entradaParaMostrar,
  formatosDoAnunciante,
  resumoDasMetricas,
  textoDaDistribuicao,
  resumoDaTransparencia,
  urlDaBibliotecaDoAnunciante,
} from "./anunciante"
import { rotuloDoPasso, passosDoCaminho } from "./caminho"
import {
  degrausDoConcorrente,
  enderecoDe,
  formatosPresentes,
  nomeDaRede,
  rotuloDoTipo,
  textoDaFalta,
  type Degrau,
  type DegrausDoConcorrente,
  type Endereco,
} from "./degraus"
import {
  blocosDoResumo,
  citadosDoAchado,
  leadTemConteudo,
  numerosCitaveis,
} from "./sintese"
import type {
  ConcorrenteDoFunil,
  EntradaDoFunil,
  FormularioDaPagina,
  FunilDetalhe,
  GoogleDoConcorrente,
  LeadDoResumo,
  SinteseDoFunil,
} from "./types"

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

/** O lead do resumo: quem é, o nível, a consciência e a dor, com a confiança e as ofertas que sustentam a leitura. */
function linhasDoLead(lead: LeadDoResumo, sintese: SinteseDoFunil): string[] {
  const citados = citadosDoAchado({ paginas: lead.ofertas ?? [] }, sintese)
  const quem =
    citados.length > 0
      ? ` [${citados.map((c) => `#${c.indice} ${c.dominio}`).join(", ")}]`
      : ""
  const campo = (rotulo: string, valor: string): string[] =>
    typeof valor === "string" && valor.trim()
      ? [`${RECUO}${rotulo}: ${valor.trim()}`]
      : []
  return [
    `${t("funil.resumo.lead")} (${t(`pesquisa.google.confianca.${lead.confianca}`).toLowerCase()})${quem}`,
    ...campo(t("funil.resumo.leadQuem"), lead.quem),
    ...campo(t("funil.resumo.leadNivel"), lead.nivel),
    ...campo(t("funil.resumo.leadConsciencia"), lead.consciencia),
    ...campo(t("funil.resumo.leadDor"), lead.dor),
  ]
}

/** O resumo executivo (modo Pessoa): o lead e, em cada bloco, os achados com as ofertas que os sustentam. */
function linhasDoResumo(sintese: SinteseDoFunil): string[] {
  const resumo = sintese.resumo
  if (!resumo) return []
  const linhas: string[] = []
  if (leadTemConteudo(resumo.lead))
    linhas.push("", ...linhasDoLead(resumo.lead, sintese))
  for (const bloco of blocosDoResumo(resumo))
    linhas.push(
      "",
      bloco.titulo,
      ...bloco.achados.map((a) => linhasDoAchado(a, sintese))
    )
  return linhas
}

function linhasDaSintese(sintese: SinteseDoFunil, ehPessoa: boolean): string[] {
  const linhas = [
    "",
    t(ehPessoa ? "funil.sintese.tituloPessoa" : "funil.sintese.titulo"),
    t("funil.sintese.feitaPor", {
      modelo: sintese.modelo,
      data: fmtData(sintese.geradaEm),
    }),
    ...linhasDoResumo(sintese),
  ]
  if (sintese.padroes.length > 0)
    linhas.push(
      "",
      t(ehPessoa ? "funil.sintese.padroesPessoa" : "funil.sintese.padroes"),
      ...sintese.padroes.map((a) => linhasDoAchado(a, sintese))
    )
  if (sintese.diferenciais.length > 0)
    linhas.push(
      "",
      t(
        ehPessoa
          ? "funil.sintese.diferenciaisPessoa"
          : "funil.sintese.diferenciais"
      ),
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

/** O formulário que a página mostra, em uma frase: os campos e o botão. Só texto. */
export function textoDoFormulario(f: FormularioDaPagina): string {
  const partes: string[] = []
  if (f.campos.length > 0)
    partes.push(`${t("funil.formulario.campos")}: ${f.campos.join(", ")}`)
  if (f.botao) partes.push(`${t("funil.formulario.botao")}: ${f.botao}`)
  return `${t("funil.formulario.titulo")} (${partes.join("; ")})`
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
    // Modo Anúncios: as métricas do anunciante, no lugar da contagem do pedido por concorrente.
    if (a.metricas) {
      const partes = [resumoDasMetricas(a.metricas).join(", ")]
      const formatos = formatosDoAnunciante(a.metricas.formatos).map(
        (f) => `${t(`pesquisa.formato.${f.formato}`)} ${f.n}`
      )
      if (formatos.length > 0) partes.push(formatos.join(", "))
      partes.push(
        `${t("funil.idade.titulo")}: ${textoDaDistribuicao(a.metricas.distribuicao)}`
      )
      return partes.join(". ")
    }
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
    if (p.formulario) partes.push(textoDoFormulario(p.formulario))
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

/** A entrada do anunciante: a página, o WhatsApp direto ou o checkout direto (este só registrado, com o aviso). */
function linhaDaEntrada(e: EntradaDoFunil): string {
  const entrada = entradaParaMostrar(e)
  const endereco = enderecoDe(e.url)
  const partes = [entrada.rotulo]
  if (endereco) partes.push(enderecoNoTexto(endereco))
  const nota = entrada.tipo === "checkout" ? entrada.nota : null
  return `${RECUO}${t("funil.entrada.titulo")}: ${partes.join(", ")}${nota ? ` (${nota})` : ""}`
}

/** O que o Google mostrou do concorrente: anúncios pagos, posição, ou nada. */
function linhaDoGoogle(g: GoogleDoConcorrente): string {
  if (g.transparencia) {
    const tr = g.transparencia
    const partes = [resumoDaTransparencia(tr)]
    if (tr.status === "ok" && tr.anunciantes.length > 0) partes.push(`${t("funil.google.quemAnuncia")}: ${tr.anunciantes.map((a) => `${a.nome} (${a.anuncios})`).join(", ")}`)
    if (tr.status !== "falhou") partes.push(t("funil.google.valeParaODominio", { dominio: tr.dominio }))
    return `${RECUO}${partes.join(". ")} (${tr.url})`
  }
  const sinais = [
    g.anunciosPagos ? t("funil.google.anunciosPagos") : null,
    g.posicao !== null ? t("funil.google.posicao", { n: g.posicao }) : null,
  ].filter((x): x is string => x !== null)
  return `${RECUO}${t("funil.google.titulo")}: ${sinais.length > 0 ? sinais.join(", ") : t("funil.google.nenhum")}`
}

/** No modo Anúncios o número é a posição no ranking; no modo Google, a posição que a página tinha no Google. */
const posicaoEscrita = (c: ConcorrenteDoFunil): string =>
  c.anunciante
    ? t("funil.concorrente.ranking", { n: c.posicao })
    : t("funil.concorrente.posicao", { n: c.posicao })

function linhasDoConcorrente(
  c: ConcorrenteDoFunil,
  funil: FunilDetalhe["funil"]
): string[] {
  const degraus = degrausDoConcorrente(c, {
    opcoes: funil.opcoes,
    estado: funil.estado,
  })
  const { anunciante, google } = c
  return [
    "",
    `${c.indice}. ${c.dominio} (${posicaoEscrita(c)})`,
    ...(anunciante
      ? [
          // No modo Pessoa o nome do anunciante é o destino da oferta, que a linha de cima já escreve; a página de anúncios é uma só e vai no topo.
          ...(funil.modo === "pessoa"
            ? []
            : [
                `${RECUO}${t("funil.anunciante.titulo")}: ${anunciante.nome}${anunciante.pageUrl ? `, ${anunciante.pageUrl}` : ""}`,
              ]),
          linhaDaEntrada(anunciante.entrada),
        ]
      : []),
    ...(google ? [linhaDoGoogle(google)] : []),
    `${RECUO}${t("funil.caminho.titulo")}: ${passosDoCaminho(c.caminho).map(rotuloDoPasso).join(", ") || t("funil.caminho.nenhum")}`,
    ...linhasDosDegraus(degraus),
  ]
}

export function textoDoMapa(d: FunilDetalhe): string {
  const { funil, concorrentes, sintese } = d
  const ehPessoa = funil.modo === "pessoa"
  const linhas = [
    t("funil.mapa.titulo", { termo: funil.termo }),
    t(ehPessoa ? "funil.mapa.contextoPessoa" : "funil.mapa.contexto", {
      pais: nomeDoPais(funil.pais, localeAtual()),
      data: fmtData(funil.criadoEm),
      count: concorrentes.length,
    }),
  ]
  const biblioteca = funil.opcoes.anunciante
    ? urlDaBibliotecaDoAnunciante(funil.opcoes.anunciante.id)
    : null
  if (ehPessoa && biblioteca)
    linhas.push(t("funil.mapa.paginaDeAnuncios", { url: biblioteca }))
  if (sintese) linhas.push(...linhasDaSintese(sintese, ehPessoa))
  if (concorrentes.length > 0) {
    linhas.push(
      "",
      t(ehPessoa ? "funil.mapa.ofertas" : "funil.mapa.concorrentes")
    )
    for (const c of concorrentes) linhas.push(...linhasDoConcorrente(c, funil))
  }
  return linhas.join("\n")
}
