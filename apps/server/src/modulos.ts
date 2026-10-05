import { access, readdir, readFile } from "node:fs/promises"
import { fileURLToPath, pathToFileURL } from "node:url"
import type { Hono } from "hono"
import { registrarMensagens, type Mensagens } from "./i18n"
import type { Handler } from "./queue"
import { compararVersoes, conferirDependeVersoes, dependenciasAbaixoDoMinimo, versaoDoNucleo } from "./versao"

/** O que um módulo entrega ao núcleo. Id, nome e versão vêm do manifesto (`modulos/<id>.json`, na raiz do projeto). */
export interface ModuloServidor {
  /** Rotas HTTP do módulo. São montadas dentro de /api, atrás da guarda local. */
  rotas?: Hono
  /** Funções que a fila executa, por tipo de tarefa. */
  tarefas?: Record<string, Handler>
  /** Pasta com as migrações SQL do módulo (arquivos NNNN_nome.sql, aplicados em ordem). */
  migracoes: string
  /** Chamado uma vez ao ligar, depois das migrações. Registra serviços e ganchos. */
  iniciar?: () => void | Promise<void>
  /** Mensagens do módulo em cada idioma (pasta i18n do módulo). As chaves começam pelo id do módulo. */
  mensagens?: Partial<Mensagens>
}

export interface Manifesto {
  id: string
  nome: string
  versao: string
  /** Módulos que precisam estar instalados antes deste. */
  depende: string[]
  /** Versão mínima de cada módulo de `depende` em que este módulo funciona (id do módulo: "1.10.0"). Sem a linha de um módulo, vale qualquer versão dele. */
  dependeVersoes?: Record<string, string>
  descricao: string
  /** Versão mínima do núcleo em que o módulo funciona (a do package.json da raiz). */
  nucleoMinimo?: string
}

export interface ModuloCarregado extends ModuloServidor, Manifesto {}

const RAIZ = fileURLToPath(new URL("../../../", import.meta.url))

export class ErroDeModulo extends Error {}

async function lerManifesto(raiz: string, id: string): Promise<Manifesto> {
  let bruto: string
  try {
    bruto = await readFile(`${raiz}modulos/${id}.json`, "utf8")
  } catch {
    throw new ErroDeModulo(`O módulo "${id}" está sem o manifesto modulos/${id}.json. Descompacte o zip do módulo de novo, na raiz do projeto.`)
  }
  const m = JSON.parse(bruto) as Partial<Manifesto>
  if (m.id !== id || !m.nome || !m.versao) throw new ErroDeModulo(`O manifesto modulos/${id}.json está incompleto (precisa de id, nome e versao).`)
  const depende = m.depende ?? []
  const problema = conferirDependeVersoes(m.dependeVersoes, depende)
  if (problema?.tipo === "formato") throw new ErroDeModulo(`O campo dependeVersoes do manifesto modulos/${id}.json precisa ser uma lista de módulo e versão mínima, como "pesquisa": "1.10.0".`)
  if (problema?.tipo === "semDepende") throw new ErroDeModulo(`O manifesto modulos/${id}.json pede uma versão mínima do módulo "${problema.dep}" em dependeVersoes, mas "${problema.dep}" não está em depende. Ponha "${problema.dep}" em depende ou tire essa linha.`)
  if (problema?.tipo === "versao") throw new ErroDeModulo(`A versão mínima "${problema.versao}" do módulo "${problema.dep}" em dependeVersoes de modulos/${id}.json precisa ter o formato 1.2.3.`)
  return { id, nome: m.nome, versao: m.versao, depende, dependeVersoes: m.dependeVersoes, descricao: m.descricao ?? "", nucleoMinimo: m.nucleoMinimo }
}

/** Põe cada módulo depois dos que ele precisa. Dependência que não está instalada é erro com instrução clara. */
export function ordenarPorDependencia<T extends { id: string; depende: string[] }>(lista: T[]): T[] {
  const porId = new Map(lista.map((m) => [m.id, m]))
  for (const m of lista) {
    for (const d of m.depende) {
      if (!porId.has(d)) throw new ErroDeModulo(`O módulo "${m.id}" precisa do módulo "${d}", que não está instalado. Instale "${d}" primeiro.`)
    }
  }
  const pronto: T[] = []
  const visitando = new Set<string>()
  const visita = (m: T) => {
    if (pronto.includes(m)) return
    if (visitando.has(m.id)) throw new ErroDeModulo(`Os módulos "${m.id}" e os que dependem dele formam um ciclo.`)
    visitando.add(m.id)
    for (const d of m.depende) visita(porId.get(d)!)
    visitando.delete(m.id)
    pronto.push(m)
  }
  for (const m of [...lista].sort((a, b) => a.id.localeCompare(b.id))) visita(m)
  return pronto
}

/**
 * Descobre os módulos pela presença da pasta `src/modulos/<id>/` e os carrega na ordem das dependências.
 * `somente` e `raiz` servem aos testes: `somente` liga só esses módulos, e `raiz` aponta para outra pasta de projeto (com barra no fim) no lugar deste.
 */
export async function carregarModulos(somente?: string[], raiz: string = RAIZ): Promise<ModuloCarregado[]> {
  const pastaModulos = `${raiz}apps/server/src/modulos/`
  let ids: string[] = []
  try {
    ids = (await readdir(pastaModulos, { withFileTypes: true })).filter((d) => d.isDirectory()).map((d) => d.name)
    if (somente) ids = ids.filter((id) => somente.includes(id))
  } catch {
    return []
  }
  /** A versão de um módulo pelo manifesto dele. Nulo quando ele não está instalado nesta pasta (sem manifesto). */
  const versaoDoModulo = async (id: string): Promise<string | null> => {
    try {
      await access(`${raiz}modulos/${id}.json`)
    } catch {
      return null
    }
    return (await lerManifesto(raiz, id)).versao
  }
  const carregados: ModuloCarregado[] = []
  for (const id of ids) {
    const manifesto = await lerManifesto(raiz, id)
    // Antes de importar o código do módulo: núcleo mais velho que o exigido quebraria no import, com um erro difícil de entender.
    const nucleo = versaoDoNucleo(raiz)
    if (manifesto.nucleoMinimo && nucleo && compararVersoes(nucleo, manifesto.nucleoMinimo) < 0) {
      throw new ErroDeModulo(`O módulo "${id}" precisa do núcleo ${manifesto.nucleoMinimo} ou mais novo, e este projeto tem o ${nucleo}. Instale o pacote base novo (versão ${manifesto.nucleoMinimo} ou mais nova) antes.`)
    }
    // Idem para a dependência: a Pesquisa antiga não tem o arquivo que o Funil novo importa, e o servidor cairia no import.
    const versoes: Record<string, string | null> = {}
    for (const dep of Object.keys(manifesto.dependeVersoes ?? {})) versoes[dep] = await versaoDoModulo(dep)
    const abaixo = dependenciasAbaixoDoMinimo(manifesto.dependeVersoes, (dep) => versoes[dep] ?? null)[0]
    if (abaixo?.instalada === null) throw new ErroDeModulo(`O módulo "${id}" precisa do módulo "${abaixo.dep}", que não está instalado. Instale "${abaixo.dep}" primeiro.`)
    if (abaixo) {
      throw new ErroDeModulo(`O módulo "${id}" precisa do módulo "${abaixo.dep}" na versão ${abaixo.minimo} ou mais nova, e este projeto tem a ${abaixo.instalada}. Instale primeiro o zip novo do módulo "${abaixo.dep}" (versão ${abaixo.minimo} ou mais nova) e depois o do "${id}".`)
    }
    const importado = raiz === RAIZ ? await import(`./modulos/${id}/index`) : await import(/* @vite-ignore */ pathToFileURL(`${pastaModulos}${id}/index.ts`).href)
    const corpo = (importado as { modulo: ModuloServidor }).modulo
    if (corpo.mensagens) registrarMensagens(corpo.mensagens)
    carregados.push({ ...manifesto, ...corpo })
  }
  return ordenarPorDependencia(carregados)
}
