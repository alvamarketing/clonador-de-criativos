import { chamar, type ExecucaoApify } from "../../../providers/apify"

/** O mesmo ator de perfil que a Pesquisa usa (`apify~instagram-profile-scraper`), aqui no modo em lote: vários @ por execução. */
const ATOR_PERFIL = "apify~instagram-profile-scraper"

/** Começa a leitura dos perfis. `tetoUsd` é o limite de gasto da execução: o Apify para sozinho quando chega nele. */
export async function iniciarPerfis(usuarios: string[], tetoUsd: number): Promise<ExecucaoApify> {
  const r = await chamar<{ data: ExecucaoApify }>(`/v2/acts/${ATOR_PERFIL}/runs?maxTotalChargeUsd=${tetoUsd}`, {
    method: "POST",
    body: JSON.stringify({ usernames: usuarios }),
  })
  return r.data
}

export interface PerfilLido {
  usuario: string
  nome: string | null
  seguidores: number | null
  empresa: boolean | null
  verificada: boolean | null
  privada: boolean | null
  categoria: string | null
}

const texto = (v: unknown): string | null => (typeof v === "string" && v.trim() !== "" ? v.trim() : null)
const booleano = (v: unknown): boolean | null => (typeof v === "boolean" ? v : null)
const contagem = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.round(v) : null)

export interface PerfisLidos {
  /** Os perfis que vieram, por @ em minúsculo. */
  perfis: Map<string, PerfilLido>
  /** Os @ de linhas que vieram com `error`: a conta não foi lida, mas isso NÃO quer dizer que não exista. */
  comErro: Set<string>
  /** Linhas com `error` que nem dizem de qual @ são: sem saber quem, nenhuma ausente pode ser dada como não encontrada. */
  erroSemUsuario: number
}

/**
 * Os perfis que o ator devolveu. Os campos são os que o README do ator publica (`followersCount`, `fullName`, `isBusinessAccount`,
 * `verified`, `private`, `businessCategoryName`); o formato real do resultado ainda não foi conferido ao vivo neste módulo. Uma linha
 * com `error` é uma conta que o ator não conseguiu ler (limite, bloqueio, falha passageira): vai para `comErro`, nunca para `perfis`.
 */
export function lerPerfis(itens: unknown[]): PerfisLidos {
  const lidos: PerfisLidos = { perfis: new Map(), comErro: new Set(), erroSemUsuario: 0 }
  for (const bruto of itens) {
    if (typeof bruto !== "object" || bruto === null) continue
    const r = bruto as Record<string, unknown>
    const usuario = texto(r.username)?.toLowerCase()
    if (r.error) {
      if (usuario) lidos.comErro.add(usuario)
      else lidos.erroSemUsuario += 1
      continue
    }
    if (!usuario) continue
    lidos.perfis.set(usuario, {
      usuario,
      nome: texto(r.fullName),
      seguidores: contagem(r.followersCount),
      empresa: booleano(r.isBusinessAccount),
      verificada: booleano(r.verified),
      privada: booleano(r.private),
      categoria: texto(r.businessCategoryName),
    })
  }
  return lidos
}
