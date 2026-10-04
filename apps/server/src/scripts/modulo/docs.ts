import { IDIOMAS, localeAtual, type Idioma } from "../../i18n"
import { caminhosDoInstalar, NOME_DO_INSTALAR, type ArquivoDoModulo, type ManifestoDoModulo } from "./arquivos"
import { noIdioma, t } from "./mensagens"

/**
 * Os guias INSTALAR são gerados em três idiomas por UMA função só: a estrutura (títulos, listas, comandos e caminhos) mora aqui,
 * e cada frase vem do dicionário "cli.doc.*" de mensagens.ts, no idioma pedido. Comandos de terminal e caminhos de arquivo
 * ficam no código e por isso saem idênticos nos três idiomas. As frases em que o guia cita o que o comando imprime
 * (como "Tudo certo.") usam as mesmas chaves do comando, então nunca divergem dele.
 */

/** O que cada tipo de pasta guarda, em uma frase, para quem lê a lista de arquivos. Fala o idioma atual (veja `noIdioma`). */
export function descricaoDaPasta(pasta: string): string {
  if (pasta === "modulos") return t("cli.doc.pasta.modulos")
  if (pasta === "modulos/arquivos") return t("cli.doc.pasta.arquivos")
  if (/^docs\/modulos\//.test(pasta)) return t("cli.doc.pasta.docs")
  if (/^apps\/server\/src\/modulos\/[^/]+$/.test(pasta)) return t("cli.doc.pasta.servidorRaiz")
  if (/^apps\/(server|web)\/src\/modulos\/[^/]+\/i18n/.test(pasta)) return t("cli.doc.pasta.i18n")
  if (/^apps\/server\/src\/modulos\/[^/]+\/routes/.test(pasta)) return t("cli.doc.pasta.routes")
  if (/^apps\/server\/src\/modulos\/[^/]+\/jobs/.test(pasta)) return t("cli.doc.pasta.jobs")
  if (/^apps\/server\/src\/modulos\/[^/]+\/providers/.test(pasta)) return t("cli.doc.pasta.providers")
  if (/^apps\/server\/src\/modulos\/[^/]+\/migracoes/.test(pasta)) return t("cli.doc.pasta.migracoes")
  if (/^apps\/server\/src\/modulos\/[^/]+\/scripts/.test(pasta)) return t("cli.doc.pasta.scripts")
  if (/^apps\/server\/src\/modulos\/[^/]+\//.test(pasta)) return t("cli.doc.pasta.servidorApoio")
  if (/^apps\/web\/src\/modulos\/[^/]+$/.test(pasta)) return t("cli.doc.pasta.telaRaiz")
  if (/^apps\/web\/src\/modulos\/[^/]+\/pages/.test(pasta)) return t("cli.doc.pasta.pages")
  if (/^apps\/web\/src\/modulos\/[^/]+\/components/.test(pasta)) return t("cli.doc.pasta.components")
  if (/^apps\/web\/src\/modulos\/[^/]+\/lib/.test(pasta)) return t("cli.doc.pasta.lib")
  if (/^apps\/web\/src\/modulos\/[^/]+\/data/.test(pasta)) return t("cli.doc.pasta.data")
  return t("cli.doc.pasta.padrao")
}

function agruparPorPasta(arquivos: string[]): [string, string[]][] {
  const grupos = new Map<string, string[]>()
  for (const c of arquivos) {
    const i = c.lastIndexOf("/")
    const pasta = i < 0 ? "." : c.slice(0, i)
    grupos.set(pasta, [...(grupos.get(pasta) ?? []), c.slice(i + 1)])
  }
  return [...grupos.entries()].sort(([a], [b]) => a.localeCompare(b))
}

/** "A e B" em português, "A and B" em inglês, "A y B" em espanhol. Fala o idioma atual. */
const juntar = (itens: string[]) => new Intl.ListFormat(localeAtual(), { style: "long", type: "conjunction" }).format(itens)

/** A linha do topo que aponta para os guias dos outros dois idiomas (arquivos irmãos, na mesma pasta). */
function linhaDosOutrosIdiomas(idioma: Idioma): string {
  const [a, b] = IDIOMAS.filter((i) => i.id !== idioma).map((i) => `[${i.nome}](${NOME_DO_INSTALAR[i.id]})`)
  return `> ${t("cli.doc.outrosIdiomas", { a: a!, b: b! })}`
}

/** O INSTALAR de um módulo, no idioma pedido. Sai sempre igual para a mesma lista de arquivos e o mesmo idioma. */
export function instalarDoModulo(
  m: ManifestoDoModulo,
  arquivos: ArquivoDoModulo[],
  nomeDoZip: string,
  dependenciasNomes: Record<string, string>,
  idioma: Idioma = "pt",
): string {
  return noIdioma(idioma, () => montarInstalarDoModulo(m, arquivos, nomeDoZip, dependenciasNomes, idioma))
}

function montarInstalarDoModulo(m: ManifestoDoModulo, arquivos: ArquivoDoModulo[], nomeDoZip: string, dependenciasNomes: Record<string, string>, idioma: Idioma): string {
  const caminhos = [...arquivos.map((a) => a.caminho), `modulos/arquivos/${m.id}.json`, ...caminhosDoInstalar(m.id)].filter((c, i, l) => l.indexOf(c) === i).sort()
  const migracoes = caminhos.filter((c) => /\/migracoes\/.+\.sql$/.test(c)).map((c) => c.split("/").pop()!)
  const traducao = idioma === "pt" ? undefined : m.traducoes?.[idioma]
  const descricao = traducao?.descricao ?? m.descricao
  const telas = traducao?.telas ?? m.telas
  const linhas: string[] = []
  const l = (texto = "") => linhas.push(texto)

  l(`# ${t("cli.doc.modulo.titulo", { nome: m.nome, versao: m.versao })}`)
  l()
  l(linhaDosOutrosIdiomas(idioma))
  l()
  l(descricao)
  l()
  l(`## ${t("cli.doc.modulo.antes")}`)
  l()
  l(`- ${t("cli.doc.modulo.baseInstalada")}`)
  if (m.depende.length > 0) l(`- ${t("cli.doc.modulo.precisaDe", { precisa: juntar(m.depende.map((d) => `**${dependenciasNomes[d] ?? d}**`)) })}`)
  if (m.nucleoMinimo) l(`- ${t("cli.doc.modulo.precisaDoNucleo", { versao: m.nucleoMinimo })}`)
  else l(`- ${t("cli.doc.modulo.naoPrecisa")}`)
  if (m.chaves && m.chaves.length > 0) l(`- ${t("cli.doc.modulo.chaves", { chaves: m.chaves.join(", ") })}`)
  l(`- ${t("cli.doc.modulo.arquivoRecebido", { zip: nomeDoZip })}`)
  l(`- ${t("cli.doc.idiomaDoComando")}`)
  l()
  l(`## ${t("cli.doc.modulo.caminhoAuto")}`)
  l()
  l(`1. ${t("cli.doc.modulo.auto1")}`)
  l(`2. ${t("cli.doc.modulo.auto2")}`)
  l()
  l("```bash")
  l(`pnpm modulo instalar ~/Downloads/${nomeDoZip}`)
  l("```")
  l()
  l(`3. ${t("cli.doc.modulo.auto3", { proximoPasso: t("cli.instalar.proximoPasso") })}`)
  l(`4. ${t("cli.doc.modulo.auto4")}`)
  l()
  l(`## ${t("cli.doc.modulo.caminhoManual")}`)
  l()
  l(t("cli.doc.modulo.manualIntro"))
  l()
  l(`1. ${t("cli.doc.modulo.manualMac")}`)
  l()
  l("```bash")
  l(`unzip -o ~/Downloads/${nomeDoZip} -d .`)
  l("```")
  l()
  l(`   ${t("cli.doc.modulo.manualWindows")}`)
  l()
  l("```powershell")
  l(`Expand-Archive -Force $HOME\\Downloads\\${nomeDoZip} .`)
  l("```")
  l()
  l(`2. ${t("cli.doc.modulo.manualReiniciar")}`)
  l(`3. ${t("cli.doc.modulo.manualVerificar")}`)
  l()
  l("```bash")
  l(`pnpm modulo verificar ${m.id}`)
  l("```")
  l()
  l(t("cli.doc.modulo.manualNucleo"))
  l()
  l(`## ${t("cli.doc.modulo.confirmar")}`)
  l()
  l(`- ${t("cli.doc.modulo.confirmaTerminal", { id: m.id, sucesso: t("cli.verificar.tudoCerto") })}`)
  l(`- ${t("cli.doc.modulo.confirmaServidor", { id: m.id })}`)
  if (telas && telas.length > 0) l(`- ${t("cli.doc.modulo.confirmaMenu", { telas: telas.map((x) => `**${x}**`).join(", ") })}`)
  if (m.preenche && m.preenche.length > 0) l(`- ${t("cli.doc.modulo.confirmaEncaixes", { encaixes: m.preenche.map((e) => `\`${e}\``).join(", ") })}`)
  l()
  l(`## ${t("cli.doc.modulo.banco")}`)
  l()
  if (migracoes.length > 0) l(t("cli.doc.modulo.bancoMigracoes", { migracoes: migracoes.map((n) => `\`${n}\``).join(", ") }))
  else l(t("cli.doc.modulo.bancoNada"))
  l()
  l(`## ${t("cli.doc.modulo.arquivos")}`)
  l()
  l(t("cli.doc.modulo.arquivosIntro"))
  l()
  for (const [pasta, nomes] of agruparPorPasta(caminhos)) {
    l(`**\`${pasta}/\`**: ${descricaoDaPasta(pasta)}`)
    l()
    for (const n of nomes) l(`- \`${pasta}/${n}\``)
    l()
  }
  l(t("cli.doc.modulo.arquivosTotal", { n: String(caminhos.length) }))
  l()
  l(`## ${t("cli.doc.modulo.erro")}`)
  l()
  l(t("cli.doc.tabelaErro"))
  l("|---|---|")
  l(t("cli.doc.modulo.erroPrecisa", { id: m.id }))
  l(t("cli.doc.modulo.erroConflito"))
  l(t("cli.doc.modulo.erroFaltando", { id: m.id }))
  l(t("cli.doc.modulo.erroMenu"))
  l()
  l(`## ${t("cli.doc.modulo.remover")}`)
  l()
  l("```bash")
  l(`pnpm modulo remover ${m.id}`)
  l("```")
  l()
  l(t("cli.doc.modulo.removerTexto"))
  l()
  return linhas.join("\n")
}

/** O INSTALAR do pacote base, no idioma pedido: do zip vazio até o app aberto no navegador. */
export function instalarDaBase(versao: string, modulos: ManifestoDoModulo[], nomeDoZip: string, idioma: Idioma = "pt"): string {
  return noIdioma(idioma, () => montarInstalarDaBase(versao, modulos, nomeDoZip, idioma))
}

function montarInstalarDaBase(versao: string, modulos: ManifestoDoModulo[], nomeDoZip: string, idioma: Idioma): string {
  const lista = juntar(modulos.map((m) => `**${m.nome}** ${m.versao}`))
  const chaves = [...new Set(modulos.flatMap((m) => m.chaves ?? []))]
  const l: string[] = []
  const p = (texto = "") => l.push(texto)
  p(`# ${t("cli.doc.base.titulo", { versao })}`)
  p()
  p(linhaDosOutrosIdiomas(idioma))
  p()
  p(t("cli.doc.base.intro", { lista }))
  p()
  p(`## ${t("cli.doc.base.requisitos")}`)
  p()
  p(t("cli.doc.base.reqCabecalho"))
  p("|---|---|---|")
  p(t("cli.doc.base.reqNode"))
  p(t("cli.doc.base.reqPnpm"))
  p(t("cli.doc.base.reqDocker"))
  p()
  p(t("cli.doc.base.reqDockerNota"))
  p()
  p(`## ${t("cli.doc.base.passos")}`)
  p()
  p(t("cli.doc.base.passosIntro"))
  p()
  p(`1. ${t("cli.doc.base.p1")}`)
  p()
  p("```bash")
  p(`unzip ${nomeDoZip} -d clonador && cd clonador`)
  p("```")
  p()
  p(`2. ${t("cli.doc.base.p2")}`)
  p()
  p("```bash")
  p("cp .env.example .env")
  p("```")
  p()
  p(`3. ${t("cli.doc.base.p3")}`)
  p()
  p("```bash")
  p("pnpm install")
  p("```")
  p()
  p(`4. ${t("cli.doc.base.p4")}`)
  p()
  p("```bash")
  p("pnpm db:subir")
  p("```")
  p()
  p(`5. ${t("cli.doc.base.p5")}`)
  p()
  p("```bash")
  p("pnpm dev:all")
  p("```")
  p()
  p(`6. ${t("cli.doc.base.p6")}`)
  p()
  p(`7. ${chaves.length > 0 ? t("cli.doc.base.p7Chaves", { chaves: chaves.join(", ") }) : t("cli.doc.base.p7")}`)
  p()
  p(`8. ${t("cli.doc.base.p8")}`)
  p()
  p("```bash")
  p("pnpm modulo verificar")
  p("```")
  p()
  p(t("cli.doc.base.p8Resultado", { sucesso: t("cli.verificar.tudoCerto") }))
  p()
  p(`## ${t("cli.doc.base.outroModulo")}`)
  p()
  p(t("cli.doc.base.outroModuloTexto"))
  p()
  p("```bash")
  p("pnpm modulo instalar caminho/do/zip-do-modulo.zip")
  p("```")
  p()
  p(t("cli.doc.base.outroModuloDepois", { proximoPasso: t("cli.instalar.proximoPasso") }))
  p()
  p(`## ${t("cli.doc.base.comandos")}`)
  p()
  p(t("cli.doc.base.comandosCabecalho"))
  p("|---|---|")
  p(`| \`pnpm modulo listar\` | ${t("cli.doc.base.cmdListar")} |`)
  p(`| \`pnpm modulo verificar [id]\` | ${t("cli.doc.base.cmdVerificar")} |`)
  p(`| \`pnpm modulo instalar <zip>\` | ${t("cli.doc.base.cmdInstalar")} |`)
  p(`| \`pnpm modulo remover <id>\` | ${t("cli.doc.base.cmdRemover")} |`)
  p(`| \`pnpm typecheck\`, \`pnpm lint\`, \`pnpm test\` | ${t("cli.doc.base.cmdQualidade")} |`)
  p()
  p(`## ${t("cli.doc.base.idioma")}`)
  p()
  p(t("cli.doc.idiomaDoComando"))
  p()
  p(`## ${t("cli.doc.base.agente")}`)
  p()
  p(t("cli.doc.base.agenteTexto"))
  p()
  p(`## ${t("cli.doc.base.erro")}`)
  p()
  p(t("cli.doc.tabelaErro"))
  p("|---|---|")
  p(t("cli.doc.base.erroPorta"))
  p(t("cli.doc.base.erroBanco"))
  p(t("cli.doc.base.erroModulo"))
  p(t("cli.doc.base.erroTela"))
  p()
  return l.join("\n")
}
