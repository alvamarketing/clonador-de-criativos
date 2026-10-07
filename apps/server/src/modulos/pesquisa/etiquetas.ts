import { and, asc, eq, exists, inArray, isNotNull, isNull, ne, notInArray, or, sql, type SQL } from "drizzle-orm"
import { alias } from "drizzle-orm/pg-core"
import { db } from "../../db"
import { tarefas } from "../../db/schema"
import { doProjeto, projetoAtual, rodarNoProjeto } from "../../projeto-atual"
import { listarProjetos } from "../../projetos"
import { enfileirar } from "../../queue"
import { servico } from "../../servicos"
import { acharEtiqueta, chaveDe, chavesDoNome, identificadorDeRede, marcaDoDominio, TAMANHO_MINIMO_DA_CHAVE, type EtiquetaConhecida } from "./etiquetas-chaves"
import { estrelaAposJuntar, ordemDaLista, ordemDosSelos } from "./etiquetas-favoritas"
import { ETIQUETAS_POR_LOTE } from "./etiquetas-tipo"
import {
  acompanhados,
  buscasGoogle,
  etiquetaChaves,
  etiquetas,
  paginasGoogle,
  pedidoAnuncios,
  pedidos,
  perfis,
  publicacoes,
  type TipoDeEtiqueta,
  type TipoPedido,
} from "./schema"

/*
 * Etiquetas: uma pessoa ou um negócio, por projeto. O desenho (decisões, API, algoritmo) está em
 * docs/superpowers/specs/2026-10-04-etiquetas-design.md (a estrela de favorito, em 2026-10-05-favoritos-design.md). Este arquivo
 * tem três partes: a fila por projeto, a sincronização (que cria e liga as etiquetas sozinha) e as consultas que as rotas usam
 * (contagens, selos, filtros e a junção).
 */

// ---- Fila por projeto ----

const filas = new Map<string, Promise<unknown>>()

/**
 * Roda `funcao` no projeto atual depois de tudo o que já está na fila dele. Sincronização e junção mexem nas mesmas linhas, e uma
 * junção no meio de uma sincronização deixaria esta ligar item a uma etiqueta que acabou de ser apagada. A fila é em memória:
 * entre processos, quem protege é a chave primária de `etiqueta_chaves`. Uma falha nunca trava quem vem depois.
 */
export function naFilaDoProjeto<T>(funcao: () => Promise<T>): Promise<T> {
  const projeto = projetoAtual()
  const antes = filas.get(projeto) ?? Promise.resolve()
  const minha = antes.catch(() => undefined).then(() => rodarNoProjeto(projeto, funcao))
  filas.set(projeto, minha)
  const soltar = () => {
    if (filas.get(projeto) === minha) filas.delete(projeto)
  }
  minha.then(soltar, soltar)
  return minha
}

// ---- Sincronização ----

/** Itens (por tabela) que passam a ter a etiqueta quando o grupo é resolvido. */
interface Itens {
  acompanhados: string[]
  perfis: string[]
  paginas: string[]
  pedidos: string[]
}

const semItens = (): Itens => ({ acompanhados: [], perfis: [], paginas: [], pedidos: [] })

/** Quem pede uma etiqueta: as chaves que o identificam e os itens que ficam ligados a ela. */
interface Grupo {
  /** Nome, usuário, domínio ou endereço de rede (e as chaves que o nome deriva). Só chave igual a de uma etiqueta liga o grupo a ela. */
  chaves: string[]
  /** O nome mostrado se o grupo criar a etiqueta, ou se o nome dele puder trocar o da etiqueta achada. */
  nomeMostrado: string
  /** 3 acompanhado, 2 anunciante da Meta, 1 domínio. */
  prioridade: 1 | 2 | 3
  /** Falso para endereço de rede social: ele só liga a uma etiqueta que já existe. */
  podeCriar: boolean
  /**
   * Quem se acompanha, quem anuncia e o site de um pedido não podem ficar escondidos: a etiqueta que o grupo cria nasce visível, e a que ele
   * acha oculta pelo app (nunca pela pessoa) volta a aparecer. Falso para página do Google e endereço de rede social: a etiqueta que só
   * veio de página nasce oculta, e ligar página nunca muda `oculta`.
   */
  visivel: boolean
  itens: Itens
}

interface EtiquetaEmMemoria extends EtiquetaConhecida {
  nome: string
  prioridade: number
  nomeManual: boolean
  oculta: boolean
  ocultaManual: boolean
}

const TAMANHO_DO_LOTE = 1000

async function emLotes(ids: string[], aplicar: (lote: string[]) => Promise<unknown>) {
  for (let i = 0; i < ids.length; i += TAMANHO_DO_LOTE) await aplicar(ids.slice(i, i + TAMANHO_DO_LOTE))
}

/** O estado das etiquetas do projeto durante uma rodada: lido uma vez e mantido em memória enquanto a rodada cria e liga. */
class Rodada {
  /** Da mais antiga para a mais nova: em empate, `acharEtiqueta` fica com a primeira. */
  private estado: EtiquetaEmMemoria[] = []
  private porId = new Map<string, EtiquetaEmMemoria>()
  private donoDaChave = new Map<string, string>()
  /** Etiquetas que nasceram nesta rodada e as que passaram a aparecer: são as que ganham o tipo (pessoa ou negócio) no fim dela. */
  readonly paraClassificar: string[] = []

  async carregar() {
    const linhas = await db.select().from(etiquetas).where(doProjeto(etiquetas.espacoId)).orderBy(asc(etiquetas.criadoEm), asc(etiquetas.id))
    const chaves = await db.select({ chave: etiquetaChaves.chave, etiquetaId: etiquetaChaves.etiquetaId }).from(etiquetaChaves).where(doProjeto(etiquetaChaves.espacoId))
    this.estado = linhas.map((l) => ({ id: l.id, chaves: [], nome: l.nome, prioridade: l.nomePrioridade, nomeManual: l.nomeManual, oculta: l.oculta, ocultaManual: l.ocultaManual }))
    this.porId = new Map(this.estado.map((e) => [e.id, e]))
    this.donoDaChave = new Map()
    for (const c of chaves) {
      this.porId.get(c.etiquetaId)?.chaves.push(c.chave)
      this.donoDaChave.set(c.chave, c.etiquetaId)
    }
  }

  /** Quem é o dono de cada chave que não coube (outro processo chegou antes): relê do banco para a memória não ficar errada. */
  private async lerDonos(chaves: string[]) {
    if (chaves.length === 0) return
    const linhas = await db.select({ chave: etiquetaChaves.chave, etiquetaId: etiquetaChaves.etiquetaId }).from(etiquetaChaves).where(and(doProjeto(etiquetaChaves.espacoId), inArray(etiquetaChaves.chave, chaves)))
    for (const l of linhas) this.donoDaChave.set(l.chave, l.etiquetaId)
  }

  /** A etiqueta aprende as chaves livres (as que nenhuma etiqueta tem). Chave de outra etiqueta nunca é movida. */
  async aprender(etiquetaId: string, chaves: string[]) {
    const etiqueta = this.porId.get(etiquetaId)
    if (!etiqueta) return
    const novas = [...new Set(chaves)].filter((c) => c.length >= TAMANHO_MINIMO_DA_CHAVE && !this.donoDaChave.has(c))
    if (novas.length === 0) return
    const gravadas = await db
      .insert(etiquetaChaves)
      .values(novas.map((chave) => ({ espacoId: projetoAtual(), chave, etiquetaId })))
      .onConflictDoNothing()
      .returning({ chave: etiquetaChaves.chave })
    for (const g of gravadas) {
      etiqueta.chaves.push(g.chave)
      this.donoDaChave.set(g.chave, etiquetaId)
    }
    // Quem chegou antes (outro processo) ficou com a chave: a memória passa a saber de quem ela é.
    await this.lerDonos(novas.filter((c) => !gravadas.some((g) => g.chave === c)))
  }

  /** Acha a etiqueta do grupo (ou cria, se ele pode) e devolve o id. Nulo quando não há como identificar o grupo. */
  async resolver(grupo: Grupo): Promise<string | null> {
    const chaves = [...new Set(grupo.chaves)].filter((c) => c.length >= TAMANHO_MINIMO_DA_CHAVE)
    if (chaves.length === 0) return null
    const achada = acharEtiqueta({ chaves }, this.estado)
    if (achada) {
      await this.absorver(achada, grupo, chaves)
      return achada
    }
    return grupo.podeCriar ? this.criar(grupo, chaves) : null
  }

  /**
   * O grupo é de uma etiqueta que já existe: ela aprende as chaves livres dele e, se o nome dele vale tanto ou mais e ninguém escreveu o
   * dela, ganha o nome. Se o grupo é de alguém que não pode ficar escondido e a etiqueta está oculta só pelo app, ela aparece.
   */
  private async absorver(id: string, grupo: Grupo, chaves: string[]) {
    const etiqueta = this.porId.get(id)!
    await this.aprender(id, chaves)
    // Só um nome de verdade troca o da etiqueta: o endereço de uma rede social (`podeCriar` falso) só liga.
    if (grupo.podeCriar && grupo.prioridade > etiqueta.prioridade && !etiqueta.nomeManual && grupo.nomeMostrado !== etiqueta.nome) {
      await db
        .update(etiquetas)
        .set({ nome: grupo.nomeMostrado, nomePrioridade: grupo.prioridade })
        .where(and(eq(etiquetas.id, id), doProjeto(etiquetas.espacoId), eq(etiquetas.nomeManual, false)))
      etiqueta.nome = grupo.nomeMostrado
      etiqueta.prioridade = grupo.prioridade
    }
    if (grupo.visivel && etiqueta.oculta && !etiqueta.ocultaManual) {
      await db
        .update(etiquetas)
        .set({ oculta: false })
        .where(and(eq(etiquetas.id, id), doProjeto(etiquetas.espacoId), eq(etiquetas.ocultaManual, false)))
      etiqueta.oculta = false
      this.paraClassificar.push(id)
    }
  }

  private async criar(grupo: Grupo, chaves: string[]): Promise<string | null> {
    const projeto = projetoAtual()
    const resultado = await db.transaction(async (tx) => {
      const [nova] = await tx.insert(etiquetas).values({ espacoId: projeto, nome: grupo.nomeMostrado, nomePrioridade: grupo.prioridade, oculta: !grupo.visivel }).returning()
      const gravadas = await tx
        .insert(etiquetaChaves)
        .values(chaves.map((chave) => ({ espacoId: projeto, chave, etiquetaId: nova!.id })))
        .onConflictDoNothing()
        .returning({ chave: etiquetaChaves.chave })
      if (gravadas.length > 0) return { nova: nova!, gravadas: gravadas.map((g) => g.chave) }
      // Todas as chaves já tinham dona (outro processo chegou antes): esta etiqueta não serve, o grupo vai para a dona delas.
      await tx.delete(etiquetas).where(eq(etiquetas.id, nova!.id))
      return null
    })

    if (!resultado) {
      await this.carregar()
      return acharEtiqueta({ chaves }, this.estado)
    }
    const { nova, gravadas } = resultado
    const etiqueta: EtiquetaEmMemoria = { id: nova.id, nome: nova.nome, chaves: gravadas, prioridade: grupo.prioridade, nomeManual: false, oculta: nova.oculta, ocultaManual: false }
    this.estado.push(etiqueta)
    this.porId.set(etiqueta.id, etiqueta)
    for (const chave of gravadas) this.donoDaChave.set(chave, etiqueta.id)
    await this.lerDonos(chaves.filter((c) => !gravadas.includes(c)))
    // O tipo (pessoa ou negócio) vem de uma chamada ao modelo de texto para todas as etiquetas da rodada juntas, fora dela.
    this.paraClassificar.push(nova.id)
    return nova.id
  }

  /**
   * A etiqueta de um acompanhado nasceu com o nome do @usuário (antes de a coleta trazer o nome de verdade). Quando o nome coletado chega,
   * ela o ganha, a não ser que a pessoa tenha escrito o nome à mão ou que o nome já tenha mudado (então não é mais o @usuário).
   */
  async trocarNomeDeUsuario(etiquetaId: string, nomeDeUsuario: string, nomeColetado: string) {
    const etiqueta = this.porId.get(etiquetaId)
    if (!etiqueta || etiqueta.nomeManual || etiqueta.nome !== nomeDeUsuario || etiqueta.nome === nomeColetado) return
    await db
      .update(etiquetas)
      .set({ nome: nomeColetado, nomePrioridade: 3 })
      .where(and(eq(etiquetas.id, etiqueta.id), doProjeto(etiquetas.espacoId), eq(etiquetas.nomeManual, false)))
    etiqueta.nome = nomeColetado
    etiqueta.prioridade = 3
  }
}

/**
 * Liga acompanhados à etiqueta. Quem se acompanha em Redes sociais é um favorito: a etiqueta em que um acompanhado entra passa a favorita,
 * a não ser que a pessoa tenha escolhido à mão (estrela marcada ou tirada). Ligar e favoritar numa transação só; o segundo comando é uma
 * linha só (a etiqueta do grupo) e não escreve nada quando ela já é favorita ou quando a escolha é da pessoa.
 */
async function ligarAcompanhados(ids: string[], etiquetaId: string) {
  if (ids.length === 0) return
  await db.transaction(async (tx) => {
    let ligados = 0
    for (let i = 0; i < ids.length; i += TAMANHO_DO_LOTE) {
      const feitos = await tx
        .update(acompanhados)
        .set({ etiquetaId })
        .where(and(inArray(acompanhados.id, ids.slice(i, i + TAMANHO_DO_LOTE)), doProjeto(acompanhados.espacoId), isNull(acompanhados.etiquetaId)))
        .returning({ id: acompanhados.id })
      ligados += feitos.length
    }
    if (ligados === 0) return
    await tx
      .update(etiquetas)
      .set({ favorita: true })
      .where(and(eq(etiquetas.id, etiquetaId), doProjeto(etiquetas.espacoId), eq(etiquetas.favoritaManual, false), eq(etiquetas.favorita, false)))
  })
}

/** Liga os itens do grupo à etiqueta. Só toca em item que ainda está sem etiqueta. */
async function ligar(itens: Itens, etiquetaId: string) {
  await ligarAcompanhados(itens.acompanhados, etiquetaId)
  await emLotes(itens.perfis, (ids) => db.update(perfis).set({ etiquetaId }).where(and(inArray(perfis.id, ids), doProjeto(perfis.espacoId), isNull(perfis.etiquetaId))))
  // As páginas não guardam o projeto: os ids vieram de uma consulta que já juntou com a busca do projeto.
  await emLotes(itens.paginas, (ids) => db.update(paginasGoogle).set({ etiquetaId }).where(and(inArray(paginasGoogle.id, ids), isNull(paginasGoogle.etiquetaId))))
  await emLotes(itens.pedidos, (ids) => db.update(pedidos).set({ etiquetaId }).where(and(inArray(pedidos.id, ids), doProjeto(pedidos.espacoId), isNull(pedidos.etiquetaId))))
}

interface ContaDoAcompanhado {
  acompanhadoId: string
  usuario: string
  /** O nome que a coleta trouxe. Logo ao criar a conta, o app grava o próprio @usuário aqui. */
  nome: string | null
}

/** As contas (de rede social) de cada acompanhado do projeto, da mais antiga para a mais nova. */
async function contasDosAcompanhados(): Promise<Map<string, ContaDoAcompanhado[]>> {
  const contas = await db
    .select({ acompanhadoId: perfis.acompanhadoId, usuario: perfis.usuario, nome: perfis.nome })
    .from(perfis)
    .where(and(doProjeto(perfis.espacoId), isNotNull(perfis.acompanhadoId), ne(perfis.plataforma, "meta_ads")))
    .orderBy(asc(perfis.criadoEm), asc(perfis.id))
  const porAcompanhado = new Map<string, ContaDoAcompanhado[]>()
  for (const c of contas) porAcompanhado.set(c.acompanhadoId!, [...(porAcompanhado.get(c.acompanhadoId!) ?? []), { acompanhadoId: c.acompanhadoId!, usuario: c.usuario, nome: c.nome }])
  return porAcompanhado
}

/**
 * Como um acompanhado se apresenta. O nome dele, os nomes que a coleta trouxe das contas (com as chaves que cada nome deriva) e o usuário
 * de cada conta são as chaves: qualquer uma delas, igual à de uma etiqueta, liga o acompanhado a ela. O nome do acompanhado pode ser só o
 * @usuário (é assim que nasce quando se adiciona uma conta): então o nome mostrado é o primeiro nome coletado, se houver
 * ("pedrosobral" vira "Pedro Sobral").
 */
function apresentacaoDoAcompanhado(nomeDoAcompanhado: string, contas: ContaDoAcompanhado[]) {
  const nome = nomeDoAcompanhado.trim()
  const usuarios = contas.map((c) => c.usuario.trim())
  // Um nome igual ao próprio usuário é o que o app grava antes da coleta: ainda não é um nome coletado.
  const coletados = contas.map((c) => c.nome?.trim() ?? "").filter((n) => n && !usuarios.includes(n))
  const chavesDosUsuarios = usuarios.map(chaveDe)
  const soUsuario = chavesDosUsuarios.includes(chaveDe(nome))
  const nomeColetado = coletados[0] ?? null
  return {
    nome,
    nomeMostrado: soUsuario && nomeColetado ? nomeColetado : nome,
    chaves: [...chavesDoNome(nome), ...coletados.flatMap(chavesDoNome), ...chavesDosUsuarios],
    soUsuario,
    nomeColetado,
  }
}

/** Acompanhados sem etiqueta: o nome e o usuário de cada conta identificam a pessoa (é o nome com a melhor prioridade). */
async function gruposDeAcompanhados(contas: Map<string, ContaDoAcompanhado[]>): Promise<Grupo[]> {
  const sem = await db
    .select({ id: acompanhados.id, nome: acompanhados.nome })
    .from(acompanhados)
    .where(and(doProjeto(acompanhados.espacoId), isNull(acompanhados.etiquetaId)))
    .orderBy(asc(acompanhados.criadoEm), asc(acompanhados.id))
  return sem.map((a) => {
    const quem = apresentacaoDoAcompanhado(a.nome, contas.get(a.id) ?? [])
    return { nomeMostrado: quem.nomeMostrado, chaves: quem.chaves, prioridade: 3, podeCriar: true, visivel: true, itens: { ...semItens(), acompanhados: [a.id] } }
  })
}

/** Anunciantes da Meta sem etiqueta e com nome. Várias páginas com o mesmo nome viram um grupo só. */
async function gruposDeAnunciantes(): Promise<Grupo[]> {
  const linhas = await db
    .select({ id: perfis.id, nome: perfis.nome })
    .from(perfis)
    .where(and(doProjeto(perfis.espacoId), eq(perfis.plataforma, "meta_ads"), isNull(perfis.etiquetaId), isNotNull(perfis.nome)))
    .orderBy(asc(perfis.criadoEm), asc(perfis.id))
  const grupos = new Map<string, Grupo>()
  for (const l of linhas) {
    const nome = (l.nome ?? "").trim()
    if (!nome) continue
    const chave = chaveDe(nome)
    const existente = grupos.get(chave || l.id)
    if (existente) existente.itens.perfis.push(l.id)
    else grupos.set(chave || l.id, { nomeMostrado: nome, chaves: chavesDoNome(nome), prioridade: 2, podeCriar: true, visivel: true, itens: { ...semItens(), perfis: [l.id] } })
  }
  return [...grupos.values()]
}

/** Páginas do Google de tipo permitido e pedidos por site, agrupados pelo nome do domínio. Página de rede social só liga (é o segundo resultado). */
async function gruposDeDominios(): Promise<{ dominios: Grupo[]; redes: Grupo[] }> {
  const paginas = await db
    .select({ id: paginasGoogle.id, url: paginasGoogle.url, dominio: paginasGoogle.dominio, tipo: paginasGoogle.tipo })
    .from(paginasGoogle)
    .innerJoin(buscasGoogle, eq(buscasGoogle.id, paginasGoogle.buscaId))
    .where(and(doProjeto(buscasGoogle.espacoId), isNull(paginasGoogle.etiquetaId), isNotNull(paginasGoogle.tipo), notInArray(paginasGoogle.tipo, ["marketplace", "fora_do_assunto"])))
    .orderBy(asc(buscasGoogle.criadoEm), asc(buscasGoogle.id), asc(paginasGoogle.posicao))
  const sites = await db
    .select({ id: pedidos.id, termo: pedidos.termo })
    .from(pedidos)
    .where(and(doProjeto(pedidos.espacoId), eq(pedidos.tipo, "site"), isNull(pedidos.etiquetaId)))
    .orderBy(asc(pedidos.criadoEm), asc(pedidos.id))

  const dominios = new Map<string, Grupo>()
  const grupoDoDominio = (dominio: string) => {
    const marca = marcaDoDominio(dominio)
    if (!marca) return null
    let grupo = dominios.get(marca.chave)
    if (!grupo) dominios.set(marca.chave, (grupo = { nomeMostrado: marca.nome, chaves: [marca.chave], prioridade: 1, podeCriar: true, visivel: false, itens: semItens() }))
    return grupo
  }
  const redes = new Map<string, Grupo>()
  for (const p of paginas) {
    if (p.tipo === "rede_social") {
      const conta = identificadorDeRede(p.url)
      if (!conta) continue
      let grupo = redes.get(conta)
      if (!grupo) redes.set(conta, (grupo = { nomeMostrado: conta, chaves: [conta], prioridade: 1, podeCriar: false, visivel: false, itens: semItens() }))
      grupo.itens.paginas.push(p.id)
    } else grupoDoDominio(p.dominio)?.itens.paginas.push(p.id)
  }
  for (const s of sites) {
    const grupo = grupoDoDominio(s.termo)
    if (!grupo) continue
    grupo.itens.pedidos.push(s.id)
    // O site que a pessoa pesquisou é um concorrente dela: a etiqueta não fica escondida, mesmo que as páginas do Google a tenham criado.
    grupo.visivel = true
  }
  return { dominios: [...dominios.values()], redes: [...redes.values()] }
}

async function executarSincronizacao() {
  const rodada = new Rodada()
  await rodada.carregar()
  try {
    const contas = await contasDosAcompanhados()
    // O resultado não pode depender de quando a sincronização rodou (antes ou depois da coleta, com a conta adicionada antes ou depois).
    // Por isso, ANTES de qualquer outra coisa, o acompanhado que já tem etiqueta ensina a ela as chaves livres dele (nome, nomes coletados
    // e usuários das contas, inclusive as contas que entraram depois), e SÓ ENTÃO ela troca o nome do @usuário pelo nome coletado.
    const comEtiqueta = await db
      .select({ nome: acompanhados.nome, id: acompanhados.id, etiquetaId: acompanhados.etiquetaId })
      .from(acompanhados)
      .where(and(doProjeto(acompanhados.espacoId), isNotNull(acompanhados.etiquetaId)))
      .orderBy(asc(acompanhados.criadoEm), asc(acompanhados.id))
    for (const a of comEtiqueta) {
      const quem = apresentacaoDoAcompanhado(a.nome, contas.get(a.id) ?? [])
      await rodada.aprender(a.etiquetaId!, quem.chaves)
      if (quem.soUsuario && quem.nomeColetado) await rodada.trocarNomeDeUsuario(a.etiquetaId!, quem.nome, quem.nomeColetado)
    }
    // A ordem importa: o nome mais confiável cria a etiqueta primeiro, e o resto chega nela pelas chaves. Rede social vai por último
    // porque só liga, e precisa das etiquetas que esta mesma rodada acabou de criar.
    const { dominios, redes } = await gruposDeDominios()
    const grupos = [...(await gruposDeAcompanhados(contas)), ...(await gruposDeAnunciantes()), ...dominios, ...redes]
    for (const grupo of grupos) {
      const id = await rodada.resolver(grupo)
      if (id) await ligar(grupo.itens, id)
    }
    // As contas de um acompanhado herdam a etiqueta dele (inclusive as que entraram depois que ele já tinha etiqueta).
    await db
      .update(perfis)
      .set({ etiquetaId: acompanhados.etiquetaId })
      .from(acompanhados)
      .where(and(doProjeto(perfis.espacoId), eq(perfis.acompanhadoId, acompanhados.id), isNotNull(acompanhados.etiquetaId), sql`${perfis.etiquetaId} is distinct from ${acompanhados.etiquetaId}`))
  } finally {
    // Uma tarefa só para tudo o que nasceu (ou apareceu) nesta rodada, mesmo que a rodada tenha parado no meio.
    await enfileirarTipos(rodada.paraClassificar).catch((e: unknown) => console.error("[etiquetas]", e instanceof Error ? e.message : e))
  }
}

/** Rodadas que ainda não começaram, por projeto: quem pede enquanto uma espera na fila aproveita a mesma, que verá tudo o que existe até lá. */
const rodadasNaFila = new Map<string, Promise<void>>()

/**
 * Cria e liga as etiquetas do projeto atual a partir do que o app já guarda. Idempotente (rodar de novo não muda nada) e
 * serializada por projeto: uma rodada de cada vez.
 */
export function sincronizarEtiquetas(): Promise<void> {
  const projeto = projetoAtual()
  const esperando = rodadasNaFila.get(projeto)
  if (esperando) return esperando
  const rodada = naFilaDoProjeto(async () => {
    rodadasNaFila.delete(projeto)
    await executarSincronizacao()
  })
  rodadasNaFila.set(projeto, rodada)
  return rodada
}

/** Para os gatilhos que não podem falhar: o fim de uma coleta nunca deve cair por causa de etiqueta. */
export async function sincronizarSemFalhar() {
  try {
    await sincronizarEtiquetas()
  } catch (e) {
    console.error("[etiquetas]", e instanceof Error ? e.message : e)
  }
}

/** Sincroniza cada projeto ativo, um depois do outro. Usado ao ligar o servidor. */
export async function sincronizarProjetosAtivos() {
  try {
    for (const projeto of (await listarProjetos()).filter((p) => !p.arquivadoEm)) await rodarNoProjeto(projeto.id, sincronizarSemFalhar)
  } catch (e) {
    console.error("[etiquetas]", e instanceof Error ? e.message : e)
  }
}

// ---- Tipo (pessoa ou negócio), em lote ----

/** Ids de etiqueta que já estão numa tarefa de tipo pendente ou rodando, no projeto atual. */
async function idsComTipoNaFila(): Promise<Set<string>> {
  const linhas = await db
    .select({ id: sql<string>`jsonb_array_elements_text(${tarefas.carga}->'etiquetaIds')` })
    .from(tarefas)
    .where(
      and(
        eq(tarefas.espacoId, projetoAtual()),
        eq(tarefas.tipo, "classificar_etiquetas"),
        inArray(tarefas.status, ["pendente", "rodando"]),
        sql`jsonb_typeof(${tarefas.carga}->'etiquetaIds') = 'array'`,
      ),
    )
  return new Set(linhas.map((l) => l.id))
}

/**
 * Põe na fila a classificação (pessoa ou negócio) das etiquetas dadas, ou de todas as do projeto atual se `ids` não vier: uma tarefa por
 * lote de 40, e uma chamada ao modelo por tarefa. Só entram as que aparecem (etiqueta oculta não é classificada), sem tipo, sem escolha
 * da pessoa e sem tarefa pendente ou rodando. Devolve quantas entraram na fila.
 */
export async function enfileirarTipos(ids?: string[]): Promise<number> {
  if (ids?.length === 0) return 0
  const candidatas = await db
    .select({ id: etiquetas.id })
    .from(etiquetas)
    .where(and(doProjeto(etiquetas.espacoId), eq(etiquetas.oculta, false), isNull(etiquetas.tipo), eq(etiquetas.tipoManual, false), ids && inArray(etiquetas.id, ids)))
    .orderBy(asc(etiquetas.criadoEm), asc(etiquetas.id))
  if (candidatas.length === 0) return 0
  const jaNaFila = await idsComTipoNaFila()
  const faltam = candidatas.map((e) => e.id).filter((id) => !jaNaFila.has(id))
  for (let i = 0; i < faltam.length; i += ETIQUETAS_POR_LOTE) {
    await enfileirar("classificar_etiquetas", { etiquetaIds: faltam.slice(i, i + ETIQUETAS_POR_LOTE) }, { maxTentativas: 2 })
  }
  return faltam.length
}

/**
 * Para quando a chave do OpenRouter é salva depois de já existirem etiquetas: as que ainda não têm tipo entram na fila de classificação,
 * em lotes, em todos os projetos ativos. Devolve quantas etiquetas entraram na fila.
 */
export async function enfileirarTiposPendentes(): Promise<number> {
  let total = 0
  for (const projeto of (await listarProjetos()).filter((p) => !p.arquivadoEm)) total += await rodarNoProjeto(projeto.id, () => enfileirarTipos())
  return total
}

// ---- Consultas: contagens, selos e filtros ----

export interface ContagensDaEtiqueta {
  organico: number
  anuncios: number
  concorrentes: number
  buscas: number
  paginas: number
  criativos: number
}

export interface EtiquetaPublica {
  id: string
  nome: string
  tipo: TipoDeEtiqueta | null
  oculta: boolean
  /** Estrela: quem se acompanha em Redes sociais nasce favorito; qualquer outra etiqueta a pessoa marca à mão. */
  favorita: boolean
  /** A foto do acompanhado ligado a ela, se houver (a mesma rota de foto de Redes sociais). Sem foto, a tela mostra as iniciais. */
  fotoUrl: string | null
  contagens: ContagensDaEtiqueta
}

/** A etiqueta como aparece no selo de um cartão. */
export interface EtiquetaResumo {
  id: string
  nome: string
  tipo: TipoDeEtiqueta | null
  favorita: boolean
}

/** O que cada lista mostra no cartão de um item: até 6 etiquetas (favoritas primeiro) e quantas ficaram de fora. */
export interface SelosDoItem {
  etiquetas: EtiquetaResumo[]
  etiquetasMais: number
}

export const SEM_SELOS: SelosDoItem = { etiquetas: [], etiquetasMais: 0 }
const MAXIMO_DE_SELOS = 6

const contagensZeradas = (): ContagensDaEtiqueta => ({ organico: 0, anuncios: 0, concorrentes: 0, buscas: 0, paginas: 0, criativos: 0 })

interface VinculoDePedido {
  pedidoId: string
  tipo: TipoPedido
  etiquetaId: string
  /** Quantos anúncios do pedido são de um anunciante da etiqueta. */
  anuncios: number
  /** A etiqueta é a do próprio pedido por site (o domínio pesquisado). */
  propria: boolean
}

/**
 * Pares (pedido, etiqueta) do projeto atual: a etiqueta do anunciante de cada anúncio do pedido e, nos pedidos por site, a etiqueta do
 * próprio domínio. Uma consulta para todos os pedidos da lista, nunca uma por pedido.
 */
async function vinculosDePedidos(filtro: { pedidoIds?: string[]; etiquetaIds?: string[] } = {}): Promise<VinculoDePedido[]> {
  const { pedidoIds, etiquetaIds } = filtro
  const dosAnuncios = await db
    .select({ pedidoId: pedidoAnuncios.pedidoId, tipo: pedidos.tipo, etiquetaId: perfis.etiquetaId, anuncios: sql<number>`count(*)::int` })
    .from(pedidoAnuncios)
    .innerJoin(pedidos, eq(pedidos.id, pedidoAnuncios.pedidoId))
    .innerJoin(publicacoes, eq(publicacoes.id, pedidoAnuncios.publicacaoId))
    .innerJoin(perfis, eq(perfis.id, publicacoes.perfilId))
    .where(and(doProjeto(pedidos.espacoId), isNotNull(perfis.etiquetaId), pedidoIds && inArray(pedidoAnuncios.pedidoId, pedidoIds), etiquetaIds && inArray(perfis.etiquetaId, etiquetaIds)))
    .groupBy(pedidoAnuncios.pedidoId, pedidos.tipo, perfis.etiquetaId)
  const proprios = await db
    .select({ pedidoId: pedidos.id, etiquetaId: pedidos.etiquetaId })
    .from(pedidos)
    .where(and(doProjeto(pedidos.espacoId), eq(pedidos.tipo, "site"), isNotNull(pedidos.etiquetaId), pedidoIds && inArray(pedidos.id, pedidoIds), etiquetaIds && inArray(pedidos.etiquetaId, etiquetaIds)))

  const juntos = new Map<string, VinculoDePedido>()
  for (const l of dosAnuncios) juntos.set(`${l.pedidoId}:${l.etiquetaId}`, { pedidoId: l.pedidoId, tipo: l.tipo, etiquetaId: l.etiquetaId!, anuncios: l.anuncios, propria: false })
  for (const l of proprios) {
    const chave = `${l.pedidoId}:${l.etiquetaId}`
    const existente = juntos.get(chave)
    if (existente) existente.propria = true
    else juntos.set(chave, { pedidoId: l.pedidoId, tipo: "site", etiquetaId: l.etiquetaId!, anuncios: 0, propria: true })
  }
  return [...juntos.values()]
}

/** `ids` vazio quer dizer "nenhuma etiqueta"; sem `ids`, todas as do projeto. */
export async function contagensDasEtiquetas(ids?: string[]): Promise<Map<string, ContagensDaEtiqueta>> {
  const mapa = new Map<string, ContagensDaEtiqueta>()
  if (ids?.length === 0) return mapa
  const de = (id: string) => {
    let c = mapa.get(id)
    if (!c) mapa.set(id, (c = contagensZeradas()))
    return c
  }

  const organico = await db
    .select({ etiquetaId: acompanhados.etiquetaId, n: sql<number>`count(*)::int` })
    .from(acompanhados)
    .where(and(doProjeto(acompanhados.espacoId), isNotNull(acompanhados.etiquetaId), ids && inArray(acompanhados.etiquetaId, ids)))
    .groupBy(acompanhados.etiquetaId)
  for (const l of organico) de(l.etiquetaId!).organico = l.n

  // Anúncios: pedidos por palavra. Concorrentes: pedidos por site. Cada pedido conta uma vez por etiqueta.
  for (const v of await vinculosDePedidos({ etiquetaIds: ids })) {
    if (v.tipo === "site") de(v.etiquetaId).concorrentes++
    else de(v.etiquetaId).anuncios++
  }

  const paginas = await db
    .select({ etiquetaId: paginasGoogle.etiquetaId, paginas: sql<number>`count(*)::int`, buscas: sql<number>`count(distinct ${paginasGoogle.buscaId})::int` })
    .from(paginasGoogle)
    .innerJoin(buscasGoogle, eq(buscasGoogle.id, paginasGoogle.buscaId))
    .where(and(doProjeto(buscasGoogle.espacoId), isNotNull(paginasGoogle.etiquetaId), ids && inArray(paginasGoogle.etiquetaId, ids)))
    .groupBy(paginasGoogle.etiquetaId)
  for (const l of paginas) {
    de(l.etiquetaId!).paginas = l.paginas
    de(l.etiquetaId!).buscas = l.buscas
  }

  // Os criativos são do módulo Criação. Sem ele instalado, ficam em 0.
  const criativos = (await servico("etiquetas.criativosPorEtiqueta")?.()) ?? {}
  for (const [id, n] of Object.entries(criativos)) if (!ids || ids.includes(id)) de(id).criativos = n
  return mapa
}

/** Favoritas primeiro. Em cada grupo, mais cheias primeiro (a soma de tudo que a etiqueta reúne) e depois por nome, e o id desempata. */
function ordenarPorEncheio(lista: EtiquetaPublica[]): EtiquetaPublica[] {
  const total = (e: EtiquetaPublica) => Object.values(e.contagens).reduce((soma, n) => soma + n, 0)
  return lista
    .map((e) => ({ e, ordem: { id: e.id, nome: e.nome, favorita: e.favorita, total: total(e) } }))
    .sort((a, b) => ordemDaLista(a.ordem, b.ordem))
    .map(({ e }) => e)
}

/** A foto de cada etiqueta que tem um acompanhado com foto guardada: a do mais antigo, para não mudar a cada coleta. */
async function fotosDasEtiquetas(ids: string[]): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map()
  const linhas = await db
    .select({ etiquetaId: acompanhados.etiquetaId, id: acompanhados.id })
    .from(acompanhados)
    .where(and(doProjeto(acompanhados.espacoId), inArray(acompanhados.etiquetaId, ids), isNotNull(acompanhados.fotoCaminho)))
    .orderBy(asc(acompanhados.criadoEm), asc(acompanhados.id))
  const fotos = new Map<string, string>()
  for (const l of linhas) if (l.etiquetaId && !fotos.has(l.etiquetaId)) fotos.set(l.etiquetaId, `/api/acompanhados/${l.id}/foto`)
  return fotos
}

async function comContagens(linhas: (typeof etiquetas.$inferSelect)[]): Promise<EtiquetaPublica[]> {
  const ids = linhas.map((l) => l.id)
  const contagens = await contagensDasEtiquetas(ids)
  const fotos = await fotosDasEtiquetas(ids)
  return linhas.map((l) => ({
    id: l.id,
    nome: l.nome,
    tipo: l.tipo,
    oculta: l.oculta,
    favorita: l.favorita,
    fotoUrl: fotos.get(l.id) ?? null,
    contagens: contagens.get(l.id) ?? contagensZeradas(),
  }))
}

/** As etiquetas do projeto atual, favoritas primeiro e depois as mais cheias. As ocultas só vêm quando pedidas. */
export async function listarEtiquetas(opcoes: { ocultas?: boolean } = {}): Promise<EtiquetaPublica[]> {
  const linhas = await db
    .select()
    .from(etiquetas)
    .where(and(doProjeto(etiquetas.espacoId), opcoes.ocultas ? undefined : eq(etiquetas.oculta, false)))
  return ordenarPorEncheio(await comContagens(linhas))
}

/** Uma etiqueta do projeto atual (oculta ou não). Etiqueta de outro projeto vale como inexistente. */
export async function obterEtiqueta(id: string): Promise<EtiquetaPublica | null> {
  const [linha] = await db.select().from(etiquetas).where(and(eq(etiquetas.id, id), doProjeto(etiquetas.espacoId)))
  return linha ? ((await comContagens([linha]))[0] ?? null) : null
}

interface Ocorrencia {
  etiquetaId: string
  /** Quantas vezes a etiqueta aparece no item. As mais frequentes vêm primeiro. */
  peso: number
  /** Vem antes de qualquer outra (a etiqueta do próprio pedido por site). */
  primeira?: boolean
}

const candidatoAoSelo = (visiveis: Map<string, EtiquetaResumo>, o: Ocorrencia) => {
  const e = visiveis.get(o.etiquetaId)!
  return { id: e.id, nome: e.nome, favorita: e.favorita, peso: o.peso, primeira: o.primeira }
}

/** Transforma as ocorrências de cada item nos selos do cartão: sem ocultas, até 6, favoritas primeiro e depois as mais frequentes. Uma consulta para todos os itens. */
async function montarSelos(ocorrencias: Map<string, Ocorrencia[]>): Promise<Map<string, SelosDoItem>> {
  const ids = [...new Set([...ocorrencias.values()].flatMap((lista) => lista.map((o) => o.etiquetaId)))]
  const selos = new Map<string, SelosDoItem>()
  if (ids.length === 0) return selos
  const visiveis = new Map<string, EtiquetaResumo>(
    (
      await db
        .select({ id: etiquetas.id, nome: etiquetas.nome, tipo: etiquetas.tipo, favorita: etiquetas.favorita })
        .from(etiquetas)
        .where(and(doProjeto(etiquetas.espacoId), inArray(etiquetas.id, ids), eq(etiquetas.oculta, false)))
    ).map((e) => [e.id, e]),
  )
  for (const [item, lista] of ocorrencias) {
    const doItem = lista
      .filter((o) => visiveis.has(o.etiquetaId))
      .sort((a, b) => ordemDosSelos(candidatoAoSelo(visiveis, a), candidatoAoSelo(visiveis, b)))
    if (doItem.length === 0) continue
    selos.set(item, { etiquetas: doItem.slice(0, MAXIMO_DE_SELOS).map((o) => visiveis.get(o.etiquetaId)!), etiquetasMais: Math.max(0, doItem.length - MAXIMO_DE_SELOS) })
  }
  return selos
}

function agrupar<T>(linhas: T[], item: (l: T) => string, ocorrencia: (l: T) => Ocorrencia): Map<string, Ocorrencia[]> {
  const mapa = new Map<string, Ocorrencia[]>()
  for (const l of linhas) {
    const chave = item(l)
    mapa.set(chave, [...(mapa.get(chave) ?? []), ocorrencia(l)])
  }
  return mapa
}

/** Selos de uma lista de pedidos: as etiquetas dos anunciantes dos anúncios e, nos pedidos por site, a do domínio pesquisado (essa vem primeiro). */
export async function selosDePedidos(pedidoIds: string[]): Promise<Map<string, SelosDoItem>> {
  if (pedidoIds.length === 0) return new Map()
  const vinculos = await vinculosDePedidos({ pedidoIds })
  return montarSelos(agrupar(vinculos, (v) => v.pedidoId, (v) => ({ etiquetaId: v.etiquetaId, peso: v.anuncios, primeira: v.propria })))
}

/** Selos de uma lista de buscas do Google: as etiquetas das páginas de cada busca, pela quantidade de páginas. */
export async function selosDeBuscas(buscaIds: string[]): Promise<Map<string, SelosDoItem>> {
  if (buscaIds.length === 0) return new Map()
  const linhas = await db
    .select({ buscaId: paginasGoogle.buscaId, etiquetaId: paginasGoogle.etiquetaId, paginas: sql<number>`count(*)::int` })
    .from(paginasGoogle)
    .where(and(inArray(paginasGoogle.buscaId, buscaIds), isNotNull(paginasGoogle.etiquetaId)))
    .groupBy(paginasGoogle.buscaId, paginasGoogle.etiquetaId)
  return montarSelos(agrupar(linhas, (l) => l.buscaId, (l) => ({ etiquetaId: l.etiquetaId!, peso: l.paginas })))
}

/** Selos de itens que têm no máximo uma etiqueta (acompanhados, e os criativos pela conta da referência). */
export async function selosDeEtiquetaUnica(itens: { id: string; etiquetaId: string | null }[]): Promise<Map<string, SelosDoItem>> {
  const comEtiqueta = itens.filter((i): i is { id: string; etiquetaId: string } => i.etiquetaId !== null)
  return montarSelos(agrupar(comEtiqueta, (i) => i.id, (i) => ({ etiquetaId: i.etiquetaId, peso: 1 })))
}

/** Filtro de `GET /pedidos`: o pedido tem anúncio de um anunciante da etiqueta, ou é o pedido por site do domínio dela. */
export function pedidoDaEtiqueta(etiquetaId: string): SQL {
  const pa = alias(pedidoAnuncios, "etq_pa")
  const pub = alias(publicacoes, "etq_pub")
  const pf = alias(perfis, "etq_pf")
  const temAnuncio = exists(
    db
      .select({ um: sql`1` })
      .from(pa)
      .innerJoin(pub, eq(pub.id, pa.publicacaoId))
      .innerJoin(pf, eq(pf.id, pub.perfilId))
      .where(and(eq(pa.pedidoId, pedidos.id), eq(pf.etiquetaId, etiquetaId))),
  )
  return or(and(eq(pedidos.tipo, "site"), eq(pedidos.etiquetaId, etiquetaId)), temAnuncio)!
}

/** Filtro de `GET /buscas-google`: a busca tem uma página da etiqueta. */
export function buscaDaEtiqueta(etiquetaId: string): SQL {
  const pg = alias(paginasGoogle, "etq_pg")
  return exists(
    db
      .select({ um: sql`1` })
      .from(pg)
      .where(and(eq(pg.buscaId, buscasGoogle.id), eq(pg.etiquetaId, etiquetaId))),
  )
}

// ---- Junção ----

/**
 * Junta `origemId` DENTRO de `destinoId`: as chaves e os vínculos nas quatro tabelas passam para o destino, a origem é apagada, e o
 * nome, o tipo e a ocultação do destino ficam como estavam. Exceções: destino oculto só pelo app, com uma origem visível dentro, passa a
 * aparecer; destino sem tipo e sem escolha da pessoa herda o tipo (e a escolha) da origem; e a prioridade do nome vira a maior das duas. A estrela
 * segue a mesma ideia: o destino fica favorito se a origem ou o destino eram, a não ser que ele tenha escolha da pessoa (então vale a dele), e a
 * escolha da pessoa vale se um dos dois a tinha. Tudo numa transação, e na fila do projeto (nunca no meio de uma sincronização).
 * `nao_encontrada` vale se qualquer uma das duas não for do projeto atual.
 */
export function juntarEtiquetas(origemId: string, destinoId: string): Promise<"ok" | "mesma" | "nao_encontrada"> {
  return naFilaDoProjeto(async () => {
    const achadas = await db
      .select()
      .from(etiquetas)
      .where(and(doProjeto(etiquetas.espacoId), inArray(etiquetas.id, [origemId, destinoId])))
    const origem = achadas.find((a) => a.id === origemId)
    const destino = achadas.find((a) => a.id === destinoId)
    if (!origem || !destino) return "nao_encontrada"
    if (origemId === destinoId) return "mesma"
    const destinoAparece = destino.oculta && !destino.ocultaManual && !origem.oculta
    // O destino sem tipo e sem escolha da pessoa herda o tipo (e a escolha) da origem; o nome mais confiável dos dois fica valendo.
    const herdaOTipo = destino.tipo === null && !destino.tipoManual
    const estrela = estrelaAposJuntar(destino, origem)
    await db.transaction(async (tx) => {
      await tx
        .update(etiquetas)
        .set({
          nomePrioridade: Math.max(destino.nomePrioridade, origem.nomePrioridade),
          ...(destinoAparece ? { oculta: false } : {}),
          ...(herdaOTipo ? { tipo: origem.tipo, tipoManual: origem.tipoManual } : {}),
          ...estrela,
        })
        .where(eq(etiquetas.id, destinoId))
      await tx.update(etiquetaChaves).set({ etiquetaId: destinoId }).where(eq(etiquetaChaves.etiquetaId, origemId))
      await tx.update(acompanhados).set({ etiquetaId: destinoId }).where(eq(acompanhados.etiquetaId, origemId))
      await tx.update(perfis).set({ etiquetaId: destinoId }).where(eq(perfis.etiquetaId, origemId))
      await tx.update(paginasGoogle).set({ etiquetaId: destinoId }).where(eq(paginasGoogle.etiquetaId, origemId))
      await tx.update(pedidos).set({ etiquetaId: destinoId }).where(eq(pedidos.etiquetaId, origemId))
      await tx.delete(etiquetas).where(and(eq(etiquetas.id, origemId), doProjeto(etiquetas.espacoId)))
    })
    if (destinoAparece) await enfileirarTipos([destinoId])
    return "ok"
  })
}
