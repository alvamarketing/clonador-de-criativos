import { mkdir, readFile, rm, writeFile } from "node:fs/promises"
import { and, eq } from "drizzle-orm"
import { db, ESPACO_PADRAO } from "./db"
import { ajustes } from "./db/schema"
import { tipoDaImagem } from "./imagem"
import { definirIdiomaDoApp, definirIdiomaDoConteudo, idiomaDoConteudoAtual, idiomaEscolhido, type IdiomaDoConteudo } from "./idioma"
import { t, type Idioma } from "./i18n"
import { caminhoSeguro } from "./midia"

/** Como o app se apresenta: o nome, a cor de destaque e o logo. Quem revende o app muda aqui, sem tocar no código. */
export const NOME_PADRAO = "Clonador"
export const LIMITE_LOGO = 2 * 1024 * 1024

const CHAVE = "aparencia"
const EXTENSAO = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" } as const
type Mime = keyof typeof EXTENSAO

interface Guardado {
  nome?: string
  /** Cor de destaque em #rrggbb. Sem ela, vale o azul do produto. */
  cor?: string | null
  /** Mudou a cada troca de logo: entra no endereço da imagem para o navegador buscar a nova. */
  logoVersao?: number | null
  logoTipo?: Mime | null
}

export interface AparenciaPublica {
  nome: string
  cor: string | null
  logoUrl: string | null
  /** Idioma que a pessoa escolheu para o app, ou null se ainda não escolheu (a tela parte do idioma do navegador). */
  idioma: Idioma | null
  /** Em que idioma a IA escreve: "app" (o mesmo do app), "referencia" ou um idioma. */
  idiomaConteudo: IdiomaDoConteudo
}

const COR = /^#[0-9a-fA-F]{6}$/

async function lerGuardado(): Promise<Guardado> {
  const [linha] = await db
    .select({ valor: ajustes.valor })
    .from(ajustes)
    .where(and(eq(ajustes.espacoId, ESPACO_PADRAO), eq(ajustes.chave, CHAVE)))
  if (!linha) return {}
  try {
    const g = JSON.parse(linha.valor) as Guardado
    return {
      nome: typeof g.nome === "string" && g.nome.trim() ? g.nome.trim().slice(0, 40) : undefined,
      cor: typeof g.cor === "string" && COR.test(g.cor) ? g.cor.toLowerCase() : null,
      logoVersao: typeof g.logoVersao === "number" ? g.logoVersao : null,
      logoTipo: g.logoTipo && g.logoTipo in EXTENSAO ? g.logoTipo : null,
    }
  } catch {
    return {}
  }
}

async function gravar(g: Guardado) {
  const valor = JSON.stringify(g)
  await db
    .insert(ajustes)
    .values({ espacoId: ESPACO_PADRAO, chave: CHAVE, valor })
    .onConflictDoUpdate({ target: [ajustes.espacoId, ajustes.chave], set: { valor, atualizadoEm: new Date() } })
}

export async function aparenciaAtual(): Promise<AparenciaPublica> {
  const g = await lerGuardado()
  return {
    nome: g.nome ?? NOME_PADRAO,
    cor: g.cor ?? null,
    logoUrl: g.logoVersao && g.logoTipo ? `/api/aparencia/logo?v=${g.logoVersao}` : null,
    idioma: await idiomaEscolhido(),
    idiomaConteudo: idiomaDoConteudoAtual(),
  }
}

/** Muda só o que veio. `cor: null` volta ao azul do produto. */
export async function definirAparencia(parcial: { nome?: string; cor?: string | null; idioma?: Idioma; idiomaConteudo?: IdiomaDoConteudo }) {
  if (parcial.idioma) await definirIdiomaDoApp(parcial.idioma)
  if (parcial.idiomaConteudo) await definirIdiomaDoConteudo(parcial.idiomaConteudo)
  const g = await lerGuardado()
  if (parcial.nome !== undefined) g.nome = parcial.nome.trim() === NOME_PADRAO ? undefined : parcial.nome.trim()
  if (parcial.cor !== undefined) g.cor = parcial.cor === null ? null : parcial.cor.toLowerCase()
  await gravar(g)
}

const arquivoDoLogo = (tipo: Mime) => caminhoSeguro(`aparencia/logo.${EXTENSAO[tipo]}`)

async function apagarArquivosDoLogo() {
  for (const tipo of Object.keys(EXTENSAO) as Mime[]) await rm(arquivoDoLogo(tipo), { force: true })
}

export class LogoInvalido extends Error {}

/** Guarda o logo. O tipo vem dos primeiros bytes, nunca do nome do arquivo. */
export async function guardarLogo(bytes: Buffer) {
  if (bytes.length === 0) throw new LogoInvalido(t("nucleo.aparencia.logoVazio"))
  if (bytes.length > LIMITE_LOGO) throw new LogoInvalido(t("nucleo.aparencia.logoGrande"))
  const tipo = tipoDaImagem(bytes)
  if (!tipo) throw new LogoInvalido(t("nucleo.aparencia.logoTipo"))
  await apagarArquivosDoLogo()
  await mkdir(caminhoSeguro("aparencia"), { recursive: true })
  await writeFile(arquivoDoLogo(tipo), bytes)
  const g = await lerGuardado()
  await gravar({ ...g, logoTipo: tipo, logoVersao: Date.now() })
}

export async function removerLogo() {
  await apagarArquivosDoLogo()
  const g = await lerGuardado()
  await gravar({ ...g, logoTipo: null, logoVersao: null })
}

export async function lerLogo(): Promise<{ bytes: Buffer; tipo: Mime } | null> {
  const g = await lerGuardado()
  if (!g.logoTipo) return null
  try {
    return { bytes: await readFile(arquivoDoLogo(g.logoTipo)), tipo: g.logoTipo }
  } catch {
    return null
  }
}

/** Volta ao padrão de fábrica: nome, cor e logo. O idioma não muda: ele é uma escolha da pessoa, não da marca. */
export async function restaurarAparencia() {
  await apagarArquivosDoLogo()
  await db.delete(ajustes).where(and(eq(ajustes.espacoId, ESPACO_PADRAO), eq(ajustes.chave, CHAVE)))
}
