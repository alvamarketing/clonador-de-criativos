import { createHash } from "node:crypto"
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs"
import { join, sep } from "node:path"
import { fileURLToPath } from "node:url"
import { IDIOMAS, type Idioma } from "../../i18n"
import { compararVersoes, conferirDependeVersoes, ehVersaoValida } from "../../versao"
import { t } from "./mensagens"

export { compararVersoes }

/** Raiz do projeto: apps/server/src/scripts/modulo/ fica cinco pastas abaixo dela. */
export const RAIZ_PADRAO = fileURLToPath(new URL("../../../../../", import.meta.url))

/** O que o autor escreve em modulos/<id>.json. Só id, nome e versao são obrigatórios. */
export interface ManifestoDoModulo {
  id: string
  nome: string
  versao: string
  depende: string[]
  /** Versão mínima de cada módulo de `depende` em que este módulo funciona (id do módulo: "1.10.0"). Sem a linha de um módulo, vale qualquer versão dele. */
  dependeVersoes?: Record<string, string>
  descricao: string
  /** Entra no pacote base (o app que já vem com este módulo). */
  base?: boolean
  /** Versão mínima do núcleo (a do package.json da raiz) em que este módulo funciona. Sem ela, vale qualquer núcleo. */
  nucleoMinimo?: string
  /** Chaves que o módulo usa, em palavras: "OpenRouter", "Apify". */
  chaves?: string[]
  /** Telas que aparecem no menu depois de instalar. */
  telas?: string[]
  /** Encaixes (pontos livres da tela) que este módulo preenche. */
  preenche?: string[]
  /** Encaixes que este módulo deixa livres para outros módulos. */
  oferece?: string[]
  /** Textos do INSTALAR em inglês e espanhol. O que faltar sai em português (o texto de `descricao` e `telas`). */
  traducoes?: Partial<Record<Exclude<Idioma, "pt">, { descricao?: string; telas?: string[] }>>
}

export interface ArquivoDoModulo {
  caminho: string
  sha256: string
  bytes: number
}

/** modulos/arquivos/<id>.json: a lista exata do que o módulo traz, com a impressão digital de cada arquivo. */
export interface ListaDeArquivos {
  id: string
  versao: string
  arquivos: ArquivoDoModulo[]
}

const ID = "[a-z][a-z0-9-]*"

/** O guia de instalação de cada idioma. Só o nome do arquivo muda: o conteúdo é o mesmo texto, no idioma. */
export const NOME_DO_INSTALAR: Record<Idioma, string> = { pt: "INSTALAR.md", en: "INSTALL.md", es: "INSTALAR.es.md" }

/** Caminho do guia de instalação de um módulo, no idioma. */
export const caminhoDoInstalar = (id: string, idioma: Idioma) => `docs/modulos/${id}/${NOME_DO_INSTALAR[idioma]}`

/** Os três guias de instalação de um módulo (português, inglês e espanhol). São arquivos gerados: nunca se editam à mão. */
export const caminhosDoInstalar = (id: string): string[] => IDIOMAS.map((i) => caminhoDoInstalar(id, i.id))

const INSTALAR_GERADO = new RegExp(`^docs/modulos/${ID}/(${Object.values(NOME_DO_INSTALAR).map((n) => n.replace(/\./g, "\\.")).join("|")})$`)

/** O caminho é um dos três guias de instalação gerados de um módulo? */
export const ehInstalarGerado = (caminho: string) => INSTALAR_GERADO.test(caminho)

/** Primeiros itens de uma lista, para uma linha de mensagem: "a, b, c, d, e, ...". */
export const listaCurta = (itens: readonly string[], max = 5) => `${itens.slice(0, max).join(", ")}${itens.length > max ? ", ..." : ""}`

/** Quem é dono de um caminho do projeto: o id de um módulo, ou null quando é do núcleo. */
export function donoDoCaminho(caminho: string): string | null {
  const padroes = [
    new RegExp(`^modulos/(${ID})\\.json$`),
    new RegExp(`^modulos/arquivos/(${ID})\\.json$`),
    new RegExp(`^apps/server/src/modulos/(${ID})/`),
    new RegExp(`^apps/web/src/modulos/(${ID})/`),
    new RegExp(`^docs/modulos/(${ID})/`),
  ]
  for (const p of padroes) {
    const m = p.exec(caminho)
    if (m) return m[1]!
  }
  return null
}

export const sha256 = (dados: Buffer | string) => createHash("sha256").update(dados).digest("hex")

/** Lixo de máquina e de cada instalação: nunca entra em pacote nem conta como arquivo do módulo. */
const SEMPRE_IGNORADO = [
  /(^|\/)node_modules(\/|$)/,
  /(^|\/)\.git(\/|$)/,
  /(^|\/)dist(\/|$)/,
  /(^|\/)storage(\/|$)/,
  /(^|\/)pacotes(\/|$)/,
  /(^|\/)\.clonador-backup(\/|$)/,
  /(^|\/)\.DS_Store$/,
  /\.log$/,
  /\.tsbuildinfo$/,
  /(^|\/)\.env($|\.)(?!example$)/,
]

export const ehIgnorado = (caminho: string) => SEMPRE_IGNORADO.some((p) => p.test(caminho))

/** Todos os arquivos do projeto (caminhos com "/"), em ordem alfabética, sem o lixo. */
export function listarProjeto(raiz: string): string[] {
  const saida: string[] = []
  const anda = (pasta: string, prefixo: string) => {
    for (const nome of readdirSync(pasta).sort()) {
      const relativo = prefixo ? `${prefixo}/${nome}` : nome
      if (ehIgnorado(relativo)) continue
      const caminho = join(pasta, nome)
      if (statSync(caminho).isDirectory()) anda(caminho, relativo)
      else saida.push(relativo.split(sep).join("/"))
    }
  }
  anda(raiz, "")
  return saida
}

/** Manifestos de módulos instalados nesta raiz (modulos/<id>.json). */
export function modulosInstalados(raiz: string): string[] {
  const pasta = join(raiz, "modulos")
  if (!existsSync(pasta)) return []
  return readdirSync(pasta)
    .filter((n) => new RegExp(`^${ID}\\.json$`).test(n))
    .map((n) => n.slice(0, -5))
    .sort()
}

export function lerManifesto(raiz: string, id: string): ManifestoDoModulo {
  return interpretarManifesto(readFileSync(join(raiz, "modulos", `${id}.json`), "utf8"), id)
}

export function interpretarManifesto(texto: string, idEsperado: string): ManifestoDoModulo {
  let m: Partial<ManifestoDoModulo>
  try {
    m = JSON.parse(texto) as Partial<ManifestoDoModulo>
  } catch {
    throw new Error(t("cli.manifesto.invalido", { id: idEsperado }))
  }
  if (m.id !== idEsperado || !m.nome || !m.versao) {
    throw new Error(t("cli.manifesto.incompleto", { id: idEsperado }))
  }
  if (!ehVersaoValida(m.versao)) throw new Error(t("cli.manifesto.versao", { versao: String(m.versao), id: idEsperado }))
  if (m.nucleoMinimo !== undefined && !ehVersaoValida(m.nucleoMinimo)) throw new Error(t("cli.manifesto.nucleoMinimo", { versao: String(m.nucleoMinimo), id: idEsperado }))
  const depende = m.depende ?? []
  const problema = conferirDependeVersoes(m.dependeVersoes, depende)
  if (problema?.tipo === "formato") throw new Error(t("cli.manifesto.dependeVersoes", { id: idEsperado }))
  if (problema?.tipo === "semDepende") throw new Error(t("cli.manifesto.dependeVersoesSemDepende", { dep: problema.dep, id: idEsperado }))
  if (problema?.tipo === "versao") throw new Error(t("cli.manifesto.dependeVersoesVersao", { versao: problema.versao, dep: problema.dep, id: idEsperado }))
  return { ...m, id: idEsperado, nome: m.nome, versao: m.versao, depende, descricao: m.descricao ?? "" }
}

/** Arquivos que pertencem a um módulo hoje, lidos do disco (sem a lista de arquivos e sem os três INSTALAR, que são gerados depois). */
export function arquivosDoModulo(raiz: string, id: string): string[] {
  return listarProjeto(raiz).filter((c) => donoDoCaminho(c) === id && c !== `modulos/arquivos/${id}.json` && !ehInstalarGerado(c))
}

export function lerLista(raiz: string, id: string): ListaDeArquivos | null {
  const caminho = join(raiz, "modulos", "arquivos", `${id}.json`)
  if (!existsSync(caminho)) return null
  return JSON.parse(readFileSync(caminho, "utf8")) as ListaDeArquivos
}

export function impressoes(raiz: string, caminhos: string[]): ArquivoDoModulo[] {
  return caminhos.map((caminho) => {
    const dados = readFileSync(join(raiz, caminho))
    return { caminho, sha256: sha256(dados), bytes: dados.length }
  })
}

