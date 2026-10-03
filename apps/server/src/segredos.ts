import { and, eq } from "drizzle-orm"
import { cifrar, decifrar } from "./crypto"
import { db, ESPACO_PADRAO } from "./db"
import { segredos } from "./db/schema"

/** Serviços que pedem chave. `env` lista os nomes de variável de ambiente aceitos como alternativa. */
export const PROVEDORES = {
  openrouter: { nome: "OpenRouter", env: ["OPENROUTER_API_KEY"] },
  jev: { nome: "Jev", env: ["TYPESAFE_API_KEY", "JEV_API_KEY"] },
  apify: { nome: "Apify", env: ["APIFY_TOKEN"] },
  izi: { nome: "izi (Easy App)", env: ["IZI_API_KEY"] },
} as const

/**
 * Valores que acompanham uma chave e não aparecem como cartão próprio (hoje, o endereço do servidor do izi).
 * Ficam cifrados do mesmo jeito, mas só o cartão do serviço os mostra.
 */
export const COMPLEMENTOS = { izi_endereco: { nome: "Endereço do izi", env: ["IZI_MCP_URL"] } } as const
export type Complemento = keyof typeof COMPLEMENTOS

export type Provedor = keyof typeof PROVEDORES
export const NOMES_PROVEDORES = Object.keys(PROVEDORES) as [Provedor, ...Provedor[]]

function doAmbiente(provedor: Provedor | Complemento) {
  const lista = provedor in PROVEDORES ? PROVEDORES[provedor as Provedor].env : COMPLEMENTOS[provedor as Complemento].env
  for (const nome of lista) {
    const v = process.env[nome]
    if (v) return v
  }
  return null
}

/** Chave guardada pelo app vence a do ambiente. Devolve null se não houver nenhuma. */
export async function obterSegredo(provedor: Provedor | Complemento): Promise<string | null> {
  const [linha] = await db
    .select({ valorCifrado: segredos.valorCifrado })
    .from(segredos)
    .where(and(eq(segredos.espacoId, ESPACO_PADRAO), eq(segredos.provedor, provedor)))
  if (linha) return decifrar(linha.valorCifrado)
  return doAmbiente(provedor)
}

export async function guardarSegredo(provedor: Provedor | Complemento, valor: string) {
  const valorCifrado = cifrar(valor)
  await db
    .insert(segredos)
    .values({ espacoId: ESPACO_PADRAO, provedor, valorCifrado })
    .onConflictDoUpdate({
      target: [segredos.espacoId, segredos.provedor],
      set: { valorCifrado, atualizadoEm: new Date() },
    })
}

export async function removerSegredo(provedor: Provedor | Complemento) {
  await db.delete(segredos).where(and(eq(segredos.espacoId, ESPACO_PADRAO), eq(segredos.provedor, provedor)))
}

export interface StatusSegredo {
  provedor: Provedor
  nome: string
  configurada: boolean
  fonte: "app" | "ambiente" | null
  atualizadoEm: Date | null
}

/** Só diz se existe e de onde vem. O valor nunca sai daqui. */
export async function statusSegredos(): Promise<StatusSegredo[]> {
  const linhas = await db
    .select({ provedor: segredos.provedor, atualizadoEm: segredos.atualizadoEm })
    .from(segredos)
    .where(eq(segredos.espacoId, ESPACO_PADRAO))
  return NOMES_PROVEDORES.map((provedor) => {
    const guardada = linhas.find((l) => l.provedor === provedor)
    const fonte = guardada ? "app" : doAmbiente(provedor) ? "ambiente" : null
    return {
      provedor,
      nome: PROVEDORES[provedor].nome,
      configurada: fonte !== null,
      fonte,
      atualizadoEm: guardada?.atualizadoEm ?? null,
    }
  })
}
