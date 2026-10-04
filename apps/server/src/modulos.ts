import { readdir, readFile } from "node:fs/promises"
import { fileURLToPath } from "node:url"
import type { Hono } from "hono"
import { registrarMensagens, type Mensagens } from "./i18n"
import type { Handler } from "./queue"
import { compararVersoes, versaoDoNucleo } from "./versao"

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
  descricao: string
  /** Versão mínima do núcleo em que o módulo funciona (a do package.json da raiz). */
  nucleoMinimo?: string
}

export interface ModuloCarregado extends ModuloServidor, Manifesto {}

const RAIZ = fileURLToPath(new URL("../../../", import.meta.url))
const PASTA_MODULOS = fileURLToPath(new URL("./modulos/", import.meta.url))
const PASTA_MANIFESTOS = `${RAIZ}modulos/`

export class ErroDeModulo extends Error {}

async function lerManifesto(id: string): Promise<Manifesto> {
  let bruto: string
  try {
    bruto = await readFile(`${PASTA_MANIFESTOS}${id}.json`, "utf8")
  } catch {
    throw new ErroDeModulo(`O módulo "${id}" está sem o manifesto modulos/${id}.json. Descompacte o zip do módulo de novo, na raiz do projeto.`)
  }
  const m = JSON.parse(bruto) as Partial<Manifesto>
  if (m.id !== id || !m.nome || !m.versao) throw new ErroDeModulo(`O manifesto modulos/${id}.json está incompleto (precisa de id, nome e versao).`)
  return { id, nome: m.nome, versao: m.versao, depende: m.depende ?? [], descricao: m.descricao ?? "", nucleoMinimo: m.nucleoMinimo }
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

/** Descobre os módulos pela presença da pasta `src/modulos/<id>/` e os carrega na ordem das dependências. `somente` serve aos testes: liga só esses. */
export async function carregarModulos(somente?: string[]): Promise<ModuloCarregado[]> {
  let ids: string[] = []
  try {
    ids = (await readdir(PASTA_MODULOS, { withFileTypes: true })).filter((d) => d.isDirectory()).map((d) => d.name)
    if (somente) ids = ids.filter((id) => somente.includes(id))
  } catch {
    return []
  }
  const carregados: ModuloCarregado[] = []
  for (const id of ids) {
    const manifesto = await lerManifesto(id)
    // Antes de importar o código do módulo: núcleo mais velho que o exigido quebraria no import, com um erro difícil de entender.
    const nucleo = versaoDoNucleo(RAIZ)
    if (manifesto.nucleoMinimo && nucleo && compararVersoes(nucleo, manifesto.nucleoMinimo) < 0) {
      throw new ErroDeModulo(`O módulo "${id}" precisa do núcleo ${manifesto.nucleoMinimo} ou mais novo, e este projeto tem o ${nucleo}. Instale o pacote base novo (versão ${manifesto.nucleoMinimo} ou mais nova) antes.`)
    }
    const corpo = ((await import(`./modulos/${id}/index`)) as { modulo: ModuloServidor }).modulo
    if (corpo.mensagens) registrarMensagens(corpo.mensagens)
    carregados.push({ ...manifesto, ...corpo })
  }
  return ordenarPorDependencia(carregados)
}
