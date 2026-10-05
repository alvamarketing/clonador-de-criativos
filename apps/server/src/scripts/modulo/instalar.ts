import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmdirSync, rmSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { dependenciasAbaixoDoMinimo, versaoDoNucleo } from "../../versao"
import {
  caminhosDoInstalar,
  compararVersoes,
  donoDoCaminho,
  ehInstalarGerado,
  interpretarManifesto,
  lerLista,
  lerManifesto,
  listaCurta,
  modulosInstalados,
  sha256,
  type ListaDeArquivos,
  type ManifestoDoModulo,
} from "./arquivos"
import { t } from "./mensagens"
import { caminhoSeguro, lerZip, type EntradaZip } from "./zip"

export class ErroDeInstalacao extends Error {}

export interface Conferencia {
  ok: boolean
  /** Linhas de "✓ ..." e "✗ ..." para mostrar a quem instala. */
  linhas: string[]
  faltando: string[]
  alterados: string[]
}

function lerListaDoZip(entradas: EntradaZip[], id: string): ListaDeArquivos {
  const e = entradas.find((x) => x.nome === `modulos/arquivos/${id}.json`)
  if (!e) throw new ErroDeInstalacao(t("cli.instalar.zipSemLista", { id }))
  return JSON.parse(e.dados.toString("utf8")) as ListaDeArquivos
}

/** A versão de um módulo instalado nesta raiz, ou nulo se ele não está instalado ou o manifesto dele está ilegível (quem chama já avisa isso por outro caminho). */
function versaoInstalada(raiz: string, id: string): string | null {
  try {
    return lerManifesto(raiz, id).versao
  } catch {
    return null
  }
}

/** Confere um módulo já instalado: manifesto, dependências (e a versão mínima delas), arquivos (por impressão digital), migrações e pastas. */
export function conferirModulo(raiz: string, id: string): Conferencia {
  const linhas: string[] = []
  const faltando: string[] = []
  const alterados: string[] = []
  let ok = true
  const bom = (texto: string) => linhas.push(`  ✓ ${texto}`)
  const ruim = (texto: string) => {
    ok = false
    linhas.push(`  ✗ ${texto}`)
  }

  let manifesto: ManifestoDoModulo
  try {
    manifesto = lerManifesto(raiz, id)
    bom(t("cli.conferir.manifesto", { id, nome: manifesto.nome, versao: manifesto.versao }))
  } catch (e) {
    ruim((e as Error).message)
    return { ok, linhas, faltando, alterados }
  }

  const instalados = new Set(modulosInstalados(raiz))
  for (const d of manifesto.depende) {
    if (instalados.has(d)) bom(t("cli.conferir.dependeOk", { dep: d }))
    else ruim(t("cli.conferir.dependeFalta", { dep: d }))
  }
  // Versão mínima de cada dependência. Dependência que nem está instalada já saiu como ✗ acima, então não ganha uma segunda linha.
  const abaixo = new Map(dependenciasAbaixoDoMinimo(manifesto.dependeVersoes, (d) => versaoInstalada(raiz, d)).map((a) => [a.dep, a]))
  for (const [dep, minimo] of Object.entries(manifesto.dependeVersoes ?? {})) {
    const a = abaixo.get(dep)
    if (!a) bom(t("cli.conferir.dependeVersaoOk", { dep, minimo }))
    else if (a.instalada !== null) ruim(t("cli.conferir.dependeVersaoAntiga", { dep, minimo, instalada: a.instalada }))
  }
  if (manifesto.nucleoMinimo) {
    const nucleo = versaoDoNucleo(raiz)
    if (nucleo && compararVersoes(nucleo, manifesto.nucleoMinimo) < 0) ruim(t("cli.conferir.nucleoAntigo", { minimo: manifesto.nucleoMinimo, nucleo }))
    else bom(t("cli.conferir.nucleoOk", { minimo: manifesto.nucleoMinimo }))
  }

  const lista = lerLista(raiz, id)
  if (!lista) {
    ruim(t("cli.conferir.semLista", { id }))
  } else {
    for (const a of lista.arquivos) {
      const caminho = join(raiz, a.caminho)
      if (!existsSync(caminho)) faltando.push(a.caminho)
      else if (sha256(readFileSync(caminho)) !== a.sha256) alterados.push(a.caminho)
    }
    if (faltando.length === 0) bom(t("cli.conferir.arquivosNoLugar", { n: String(lista.arquivos.length) }))
    else ruim(t("cli.conferir.arquivosFaltando", { n: String(faltando.length), lista: listaCurta(faltando) }))
    if (alterados.length > 0) linhas.push(`  ! ${t("cli.conferir.arquivosEditados", { n: String(alterados.length), lista: listaCurta(alterados) })}`)
  }

  const servidor = join(raiz, "apps/server/src/modulos", id)
  if (existsSync(join(servidor, "index.ts"))) bom(t("cli.conferir.servidorOk"))
  else ruim(t("cli.conferir.servidorFalta", { id }))
  const migracoes = join(servidor, "migracoes")
  const sqls = existsSync(migracoes) ? readdirSync(migracoes).filter((n) => n.endsWith(".sql")).sort() : []
  if (sqls.length === 0) ruim(t("cli.conferir.bancoSemMigracao", { id }))
  else if (sqls.some((n, i) => !n.startsWith(String(i + 1).padStart(4, "0") + "_"))) ruim(t("cli.conferir.bancoSequencia", { lista: sqls.join(", ") }))
  else bom(t("cli.conferir.bancoOk", { n: String(sqls.length), lista: sqls.join(", ") }))

  const temTela = lista?.arquivos.some((a) => a.caminho.startsWith(`apps/web/src/modulos/${id}/`)) ?? existsSync(join(raiz, "apps/web/src/modulos", id))
  if (temTela) {
    if (existsSync(join(raiz, "apps/web/src/modulos", id, "index.tsx"))) bom(t("cli.conferir.telaOk"))
    else ruim(t("cli.conferir.telaFalta", { id }))
  }
  return { ok, linhas, faltando, alterados }
}

export interface PlanoDeInstalacao {
  ids: string[]
  gravar: EntradaZip[]
  iguais: string[]
  atualizar: string[]
  conflitos: string[]
  apagar: string[]
  manter: string[]
}

/** Decide o que fazer com cada arquivo do zip, sem escrever nada. */
export function planejarInstalacao(raiz: string, zip: Buffer): PlanoDeInstalacao {
  const entradas = lerZip(zip)
  const ruins = entradas.filter((e) => !caminhoSeguro(e.nome))
  if (ruins.length > 0) throw new ErroDeInstalacao(t("cli.instalar.caminhosPerigosos", { caminho: ruins[0]!.nome }))
  if (entradas.some((e) => e.nome === "package.json")) throw new ErroDeInstalacao(t("cli.instalar.ehBase"))

  const ids = entradas.map((e) => /^modulos\/([a-z][a-z0-9-]*)\.json$/.exec(e.nome)?.[1]).filter((x): x is string => Boolean(x)).sort()
  if (ids.length === 0) throw new ErroDeInstalacao(t("cli.instalar.semModulo"))

  const doZip = new Map(entradas.map((e) => [e.nome, e.dados]))
  // Os manifestos do zip são lidos todos antes de qualquer outra conferência: um módulo do pedido pode ser a dependência de outro.
  const manifestosDoZip = new Map(ids.map((id) => [id, interpretarManifesto(doZip.get(`modulos/${id}.json`)!.toString("utf8"), id)]))
  const jaInstalados = new Set(modulosInstalados(raiz))
  const plano: PlanoDeInstalacao = { ids, gravar: [], iguais: [], atualizar: [], conflitos: [], apagar: [], manter: [] }
  const esperados = new Set<string>()

  for (const id of ids) {
    const manifesto = manifestosDoZip.get(id)!
    for (const d of manifesto.depende) {
      if (!jaInstalados.has(d) && !ids.includes(d)) {
        throw new ErroDeInstalacao(t("cli.instalar.precisaDe", { id, dep: d }))
      }
    }
    // O módulo usa o que a dependência só passou a ter numa versão mais nova: ligar assim derrubaria o servidor. Vale a versão que vem no mesmo pedido, se houver, e senão a já instalada.
    const abaixo = dependenciasAbaixoDoMinimo(manifesto.dependeVersoes, (d) => manifestosDoZip.get(d)?.versao ?? lerManifesto(raiz, d).versao)[0]
    if (abaixo) throw new ErroDeInstalacao(t("cli.instalar.dependeVersaoAntiga", { id, dep: abaixo.dep, minimo: abaixo.minimo, instalada: abaixo.instalada ?? "?" }))
    // O módulo usa funções do núcleo que só existem a partir de certa versão: núcleo mais velho quebraria ao ligar.
    const nucleo = versaoDoNucleo(raiz)
    if (manifesto.nucleoMinimo && nucleo && compararVersoes(nucleo, manifesto.nucleoMinimo) < 0) {
      throw new ErroDeInstalacao(t("cli.instalar.nucleoAntigo", { id, minimo: manifesto.nucleoMinimo, nucleo }))
    }
    const jaTem = jaInstalados.has(id) ? lerManifesto(raiz, id) : null
    if (jaTem && compararVersoes(manifesto.versao, jaTem.versao) < 0) {
      throw new ErroDeInstalacao(t("cli.instalar.versaoMaisNova", { id, instalada: jaTem.versao, zip: manifesto.versao }))
    }

    const lista = lerListaDoZip(entradas, id)
    // O zip só pode mexer em arquivos do próprio módulo: é isso que garante que o núcleo não muda ao instalar.
    for (const a of lista.arquivos) {
      if (donoDoCaminho(a.caminho) !== id) throw new ErroDeInstalacao(t("cli.instalar.foraDoModulo", { caminho: a.caminho }))
      const dados = doZip.get(a.caminho)
      if (!dados) throw new ErroDeInstalacao(t("cli.instalar.faltaNoZip", { caminho: a.caminho }))
      if (sha256(dados) !== a.sha256) throw new ErroDeInstalacao(t("cli.instalar.naoConfere", { caminho: a.caminho }))
    }
    const listados = new Set(lista.arquivos.map((a) => a.caminho))
    for (const c of [...listados, `modulos/arquivos/${id}.json`]) esperados.add(c)

    const antiga = lerLista(raiz, id)
    const antigas = new Map((antiga?.arquivos ?? []).map((a) => [a.caminho, a.sha256]))
    const paraGravar = [...lista.arquivos.map((a) => a.caminho), `modulos/arquivos/${id}.json`, `modulos/${id}.json`, ...caminhosDoInstalar(id)]
    for (const caminho of new Set(paraGravar)) {
      const dados = doZip.get(caminho)
      if (!dados) continue
      const destino = join(raiz, caminho)
      if (!existsSync(destino)) {
        plano.gravar.push({ nome: caminho, dados })
        continue
      }
      const atual = sha256(readFileSync(destino))
      if (atual === sha256(dados)) plano.iguais.push(caminho)
      else if (antigas.get(caminho) === atual || caminho === `modulos/arquivos/${id}.json` || caminho === `modulos/${id}.json` || ehInstalarGerado(caminho)) {
        // O arquivo está como a instalação anterior deixou (ou é um arquivo gerado): a atualização pode trocá-lo.
        plano.atualizar.push(caminho)
        plano.gravar.push({ nome: caminho, dados })
      } else {
        plano.conflitos.push(caminho)
        plano.gravar.push({ nome: caminho, dados })
      }
    }
    for (const [caminho, hash] of antigas) {
      if (listados.has(caminho) || !existsSync(join(raiz, caminho))) continue
      if (sha256(readFileSync(join(raiz, caminho))) === hash) plano.apagar.push(caminho)
      else plano.manter.push(caminho)
    }
  }
  const alheio = entradas.find((e) => !esperados.has(e.nome))
  if (alheio) throw new ErroDeInstalacao(t("cli.instalar.alheio", { caminho: alheio.nome }))
  return plano
}

export interface ResultadoDaInstalacao {
  plano: PlanoDeInstalacao
  conferencias: Record<string, Conferencia>
  backup: string | null
}

/** Instala (ou atualiza) os módulos de um zip. Conflitos com arquivos editados à mão só passam com `sobrescrever`, e viram backup. */
export function instalarZip(raiz: string, zip: Buffer, opcoes: { sobrescrever?: boolean; agora?: Date } = {}): ResultadoDaInstalacao {
  const plano = planejarInstalacao(raiz, zip)
  if (plano.conflitos.length > 0 && !opcoes.sobrescrever) {
    throw new ErroDeInstalacao(t("cli.instalar.conflitos", { lista: plano.conflitos.map((c) => `  - ${c}`).join("\n") }))
  }
  let backup: string | null = null
  if (plano.conflitos.length > 0) {
    backup = join(raiz, ".clonador-backup", (opcoes.agora ?? new Date()).toISOString().replace(/[:.]/g, "-"))
    for (const c of plano.conflitos) {
      const destino = join(backup, c)
      mkdirSync(dirname(destino), { recursive: true })
      cpSync(join(raiz, c), destino)
    }
  }
  for (const { nome, dados } of plano.gravar) {
    const destino = join(raiz, nome)
    mkdirSync(dirname(destino), { recursive: true })
    writeFileSync(destino, dados)
  }
  for (const c of plano.apagar) rmSync(join(raiz, c))
  podarPastasVazias(raiz, plano.apagar)
  const conferencias = Object.fromEntries(plano.ids.map((id) => [id, conferirModulo(raiz, id)]))
  return { plano, conferencias, backup }
}

function podarPastasVazias(raiz: string, arquivosApagados: string[]) {
  for (const c of arquivosApagados) {
    let pasta = dirname(join(raiz, c))
    while (pasta.length > raiz.length && existsSync(pasta) && readdirSync(pasta).length === 0) {
      rmdirSync(pasta)
      pasta = dirname(pasta)
    }
  }
}

export interface ResultadoDaRemocao {
  apagados: string[]
  mantidos: string[]
}

/** Tira um módulo do projeto. Só apaga o que ainda está como foi instalado; o que alguém editou fica, e o banco não é tocado. */
export function removerModulo(raiz: string, id: string): ResultadoDaRemocao {
  const instalados = modulosInstalados(raiz)
  if (!instalados.includes(id)) throw new ErroDeInstalacao(t("cli.remover.naoInstalado", { id }))
  const dependentes = instalados.filter((o) => o !== id && lerManifesto(raiz, o).depende.includes(id))
  if (dependentes.length > 0) {
    throw new ErroDeInstalacao(t("cli.remover.dependentes", { id, lista: dependentes.map((d) => `"${d}"`).join(", "), count: dependentes.length }))
  }
  const lista = lerLista(raiz, id)
  if (!lista) throw new ErroDeInstalacao(t("cli.remover.semLista", { id }))
  const apagados: string[] = []
  const mantidos: string[] = []
  for (const a of lista.arquivos) {
    const destino = join(raiz, a.caminho)
    if (!existsSync(destino)) continue
    if (sha256(readFileSync(destino)) === a.sha256) {
      rmSync(destino)
      apagados.push(a.caminho)
    } else mantidos.push(a.caminho)
  }
  for (const extra of [`modulos/${id}.json`, `modulos/arquivos/${id}.json`, ...caminhosDoInstalar(id)]) {
    if (existsSync(join(raiz, extra))) {
      rmSync(join(raiz, extra))
      apagados.push(extra)
    }
  }
  podarPastasVazias(raiz, apagados)
  return { apagados, mantidos }
}
