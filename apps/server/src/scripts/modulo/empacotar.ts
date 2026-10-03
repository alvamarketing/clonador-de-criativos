import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { IDIOMAS } from "../../i18n"
import { instalarDaBase, instalarDoModulo } from "./docs"
import {
  arquivosDoModulo,
  caminhoDoInstalar,
  caminhosDoInstalar,
  donoDoCaminho,
  impressoes,
  lerManifesto,
  listarProjeto,
  modulosInstalados,
  type ArquivoDoModulo,
  type ListaDeArquivos,
  NOME_DO_INSTALAR,
  type ManifestoDoModulo,
} from "./arquivos"
import { t } from "./mensagens"
import { montarZip, type EntradaZip } from "./zip"

/** O que só serve a quem desenvolve o Clonador: não vai em pacote nenhum. */
const SO_DO_AUTOR = [
  /^wireframes\//,
  /^docs\/(?!modulos\/)/,
  /^apps\/web\/(?!index\.html$)[^/]+\.html$/,
  /^apps\/server\/src\/scripts\/modulo\/testar-instalacao\.ts$/,
  /^apps\/server\/src\/scripts\/(semear-teste|esquemas-todos)\.ts$/,
]

/** Comandos do package.json que dependem de arquivos que não vão no pacote. */
const SCRIPTS_SO_DO_AUTOR: Record<string, string[]> = {
  "package.json": ["pacotes:testar"],
  "apps/server/package.json": ["semear-teste"],
}

function paraOPacote(nome: string, dados: Buffer): Buffer {
  const tirar = SCRIPTS_SO_DO_AUTOR[nome]
  if (!tirar) return dados
  const json = JSON.parse(dados.toString("utf8")) as { scripts?: Record<string, string> }
  for (const s of tirar) delete json.scripts?.[s]
  return Buffer.from(JSON.stringify(json, null, 2) + "\n")
}

export const nomeDoZipDoModulo = (m: ManifestoDoModulo) => `clonador-modulo-${m.id}-${m.versao}.zip`
export const nomeDoZipDaBase = (versao: string) => `clonador-base-${versao}.zip`

function escrever(raiz: string, caminho: string, texto: string) {
  const destino = join(raiz, caminho)
  mkdirSync(dirname(destino), { recursive: true })
  writeFileSync(destino, texto)
}

/** Gera (de novo) os três INSTALAR (português, inglês e espanhol) e a lista de arquivos de um módulo, a partir do que está no disco agora. */
export function prepararModulo(raiz: string, id: string): { manifesto: ManifestoDoModulo; lista: ListaDeArquivos } {
  const manifesto = lerManifesto(raiz, id)
  const nomes: Record<string, string> = {}
  for (const d of manifesto.depende) nomes[d] = lerManifesto(raiz, d).nome
  const base = arquivosDoModulo(raiz, id)
  if (!base.some((c) => c.startsWith(`apps/server/src/modulos/${id}/`))) {
    throw new Error(t("cli.empacotar.semPasta", { id }))
  }
  const semHash: ArquivoDoModulo[] = base.map((caminho) => ({ caminho, sha256: "", bytes: 0 }))
  for (const { id: idioma } of IDIOMAS) {
    escrever(raiz, caminhoDoInstalar(id, idioma), instalarDoModulo(manifesto, semHash, nomeDoZipDoModulo(manifesto), nomes, idioma))
  }
  const caminhos = [...base, ...caminhosDoInstalar(id)].sort()
  const lista: ListaDeArquivos = { id, versao: manifesto.versao, arquivos: impressoes(raiz, caminhos) }
  escrever(raiz, `modulos/arquivos/${id}.json`, JSON.stringify(lista, null, 2) + "\n")
  return { manifesto, lista }
}

function entradasDoDisco(raiz: string, caminhos: string[]): EntradaZip[] {
  return [...new Set(caminhos)].sort().map((nome) => ({ nome, dados: readFileSync(join(raiz, nome)) }))
}

/** Zip de um módulo: só os arquivos dele, nos caminhos finais, mais a lista e os três INSTALAR. */
export function empacotarModulo(raiz: string, id: string): { nome: string; zip: Buffer; arquivos: number; modulos: string[] } {
  const { manifesto, lista } = prepararModulo(raiz, id)
  const caminhos = [...lista.arquivos.map((a) => a.caminho), `modulos/arquivos/${id}.json`]
  return { nome: nomeDoZipDoModulo(manifesto), zip: montarZip(entradasDoDisco(raiz, caminhos)), arquivos: caminhos.length, modulos: [id] }
}

/** Zip do pacote base: o núcleo mais os módulos pedidos (por padrão, os marcados "base": true), com os três INSTALAR na raiz. */
export function empacotarBase(raiz: string, incluir?: string[]): { nome: string; zip: Buffer; arquivos: number; modulos: string[] } {
  const todos = modulosInstalados(raiz)
  const escolhidos = incluir ?? todos.filter((id) => lerManifesto(raiz, id).base)
  for (const id of escolhidos) {
    if (!todos.includes(id)) throw new Error(t("cli.empacotar.naoInstalado", { id }))
  }
  for (const id of escolhidos) {
    for (const d of lerManifesto(raiz, id).depende) {
      if (!escolhidos.includes(d)) throw new Error(t("cli.empacotar.dependeFora", { id, dep: d }))
    }
  }
  const manifestos = escolhidos.map((id) => prepararModulo(raiz, id).manifesto)
  const versao = (JSON.parse(readFileSync(join(raiz, "package.json"), "utf8")) as { version: string }).version
  const nome = nomeDoZipDaBase(versao)
  for (const { id: idioma } of IDIOMAS) escrever(raiz, NOME_DO_INSTALAR[idioma], instalarDaBase(versao, manifestos, nome, idioma))

  const caminhos = listarProjeto(raiz).filter((c) => {
    if (SO_DO_AUTOR.some((p) => p.test(c))) return false
    const dono = donoDoCaminho(c)
    return dono === null || escolhidos.includes(dono)
  })
  const entradas = entradasDoDisco(raiz, caminhos).map((e) => ({ ...e, dados: paraOPacote(e.nome, e.dados) }))
  return { nome, zip: montarZip(entradas), arquivos: caminhos.length, modulos: escolhidos }
}
