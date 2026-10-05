import { sql } from "drizzle-orm"
import { index, integer, jsonb, numeric, pgTable, text, timestamp, unique, uniqueIndex, uuid } from "drizzle-orm/pg-core"
import { criadoEm, espacos } from "../../db/schema"
import type { AchadoDaSintese } from "../pesquisa/google-tipos"

/**
 * Em que ponto o funil está. `criado` espera o primeiro passo; `buscando`, `varrendo`, `lendo`, `anuncios` e `sintetizando` são as
 * etapas, na ordem; `pronto`, `falhou` e `cancelado` são o fim (`falhou` volta pelo "Continuar").
 */
export const ESTADOS_DO_FUNIL = ["criado", "buscando", "varrendo", "lendo", "anuncios", "sintetizando", "pronto", "falhou", "cancelado"] as const
export type EstadoDoFunil = (typeof ESTADOS_DO_FUNIL)[number]

/** As etapas, na ordem em que acontecem. */
export const ETAPAS_DO_FUNIL = ["buscando", "varrendo", "lendo", "anuncios", "sintetizando"] as const
export type EtapaDoFunil = (typeof ETAPAS_DO_FUNIL)[number]

/** `pulada`: a síntese nem começou, porque não havia concorrentes suficientes para comparar. */
export type StatusSinteseDoFunil = "nenhuma" | "gerando" | "pronta" | "falhou" | "pulada"

/** O que a pessoa escolheu ao criar o funil. As três últimas opções ligam e desligam etapas pagas. */
export interface OpcoesDoFunil {
  /** Quantos concorrentes mapear (de 1 a 8). */
  concorrentes: number
  /** Um pedido de anúncios por site da Meta para cada concorrente. */
  anuncios: boolean
  /** Quantos anúncios pedir por concorrente. */
  anunciosPorConcorrente: number
  /** Leitura funda (com o print) das páginas dos concorrentes. */
  lerPaginas: boolean
  /** Uma conclusão, pelo modelo forte, comparando os funis. */
  sintese: boolean
}

/** A comparação dos funis. Cada achado cita, em `paginas`, os NÚMEROS dos concorrentes (o `indice` de `concorrentes`) que o sustentam. */
export interface SinteseDoFunil {
  modelo: string
  geradaEm: string
  /** Quem é cada número citado (1, 2, 3...). Guardado aqui porque os concorrentes podem mudar depois. */
  concorrentes: { indice: number; dominio: string }[]
  /** O que se repete entre os funis. */
  padroes: AchadoDaSintese[]
  /** O que quase ninguém faz: hipótese, nunca prova. */
  diferenciais: AchadoDaSintese[]
  ressalvas: string[]
}

/**
 * O mapa do funil dos concorrentes de uma palavra. O desenho está em docs/superpowers/specs/2026-10-05-funil-design.md.
 * `busca_id` é da Pesquisa, sem chave estrangeira de propósito: o módulo pode ser instalado depois, e apagar a busca não apaga o funil.
 */
export const funis = pgTable(
  "funis",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    espacoId: uuid("espaco_id").notNull().references(() => espacos.id),
    termo: text("termo").notNull(),
    pais: text("pais").notNull(),
    opcoes: jsonb("opcoes").$type<OpcoesDoFunil>().notNull(),
    estado: text("estado").$type<EstadoDoFunil>().notNull().default("criado"),
    /** A última etapa em que o funil esteve. Quando ele falha ou é cancelado, é onde parou, e o "Continuar" volta para ela. */
    etapa: text("etapa").$type<EstadoDoFunil>(),
    erro: text("erro"),
    buscaId: uuid("busca_id"),
    estimativaUsd: numeric("estimativa_usd", { precision: 10, scale: 4 }),
    sintese: jsonb("sintese").$type<SinteseDoFunil>(),
    sinteseStatus: text("sintese_status").$type<StatusSinteseDoFunil>().notNull().default("nenhuma"),
    criadoEm: criadoEm(),
    atualizadoEm: timestamp("atualizado_em", { withTimezone: true }).notNull().defaultNow(),
    /** Quando o funil chegou ao fim (pronto, falhou ou cancelado). Num funil que falhou é a hora da falha. Volta a nulo no "Continuar". */
    concluidoEm: timestamp("concluido_em", { withTimezone: true }),
    /**
     * O que o app gastou ENTRE a falha e o clique em "Continuar" (outra atividade do projeto, que não é do funil). Soma a cada
     * "Continuar", e todo cálculo de gasto do funil o subtrai, para o teto não parar um funil por gasto que não é dele.
     */
    gastoForaUsd: numeric("gasto_fora_usd", { precision: 12, scale: 6 }).notNull().default("0"),
  },
  (t) => [index("funis_espaco_criado_idx").on(t.espacoId, t.criadoEm), uniqueIndex("funis_um_em_andamento").on(t.espacoId).where(sql`${t.estado} in ('criado', 'buscando', 'varrendo', 'lendo', 'anuncios', 'sintetizando')`)],
)

/**
 * Um concorrente do funil: um domínio, a página de venda escolhida entre as dele e o pedido de anúncios dele. `pagina_id` e `pedido_id`
 * são da Pesquisa, sem chave estrangeira (mesma razão da busca). O mapa de cada um é montado na leitura, sem copiar nada para cá.
 */
export const funilConcorrentes = pgTable(
  "funil_concorrentes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    funilId: uuid("funil_id").notNull().references(() => funis.id, { onDelete: "cascade" }),
    dominio: text("dominio").notNull(),
    /** A posição da página escolhida no Google. */
    posicao: integer("posicao").notNull(),
    paginaId: uuid("pagina_id"),
    /** Nulo até o pedido ser reivindicado: é o que impede dois passos de pedir os anúncios do mesmo concorrente. */
    pedidoId: uuid("pedido_id"),
    /** O número do concorrente (começa em 0; a tela e a síntese mostram ordem + 1). */
    ordem: integer("ordem").notNull(),
  },
  (t) => [
    unique("funil_concorrentes_dominio_unico").on(t.funilId, t.dominio),
    unique("funil_concorrentes_ordem_unica").on(t.funilId, t.ordem),
    index("funil_concorrentes_funil_idx").on(t.funilId),
  ],
)
