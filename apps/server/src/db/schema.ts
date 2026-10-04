import { sql } from "drizzle-orm"
import {
  boolean,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core"

export const criadoEm = () => timestamp("criado_em", { withTimezone: true }).notNull().defaultNow()

/**
 * Todo registro pertence a um espaço. Na tela e na API o espaço se chama **projeto** (Projeto A, B, C): o nome da tabela fica porque
 * as migrações dos módulos a referenciam. Projeto arquivado some do seletor e não aceita pedidos; os dados ficam guardados.
 */
export const espacos = pgTable("espacos", {
  id: uuid("id").primaryKey().defaultRandom(),
  nome: text("nome").notNull(),
  arquivadoEm: timestamp("arquivado_em", { withTimezone: true }),
  criadoEm: criadoEm(),
})

export type StatusTarefa = "pendente" | "rodando" | "concluida" | "falhou"

/** Fila de trabalhos. É só uma tabela: o operário pega uma linha por vez, sem travar os outros. */
export const tarefas = pgTable(
  "tarefas",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    espacoId: uuid("espaco_id").notNull().references(() => espacos.id),
    tipo: text("tipo").notNull(),
    carga: jsonb("carga").$type<Record<string, unknown>>().notNull().default(sql`'{}'::jsonb`),
    status: text("status").$type<StatusTarefa>().notNull().default("pendente"),
    tentativas: integer("tentativas").notNull().default(0),
    maxTentativas: integer("max_tentativas").notNull().default(5),
    rodarApos: timestamp("rodar_apos", { withTimezone: true }).notNull().defaultNow(),
    erro: text("erro"),
    criadoEm: criadoEm(),
    atualizadoEm: timestamp("atualizado_em", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("tarefas_fila_idx").on(t.status, t.rodarApos)],
)

/** Livro de custos: cada chamada paga a um provedor vira uma linha. Base dos créditos. */
export const custos = pgTable(
  "custos",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    espacoId: uuid("espaco_id").notNull().references(() => espacos.id),
    provedor: text("provedor").notNull(),
    modelo: text("modelo"),
    operacao: text("operacao").notNull(),
    tokensEntrada: integer("tokens_entrada"),
    tokensSaida: integer("tokens_saida"),
    /** Dólares. É o custo que o OpenRouter informou em cada chamada. No izi fica 0. */
    usd: numeric("usd", { precision: 12, scale: 6 }).notNull(),
    /** Créditos do izi, quando o gasto foi lá. */
    creditos: numeric("creditos", { precision: 12, scale: 2 }),
    // Sem chave estrangeira de propósito: o núcleo não conhece as tabelas dos módulos.
    publicacaoId: uuid("publicacao_id"),
    criadoEm: criadoEm(),
  },
  (t) => [index("custos_data_idx").on(t.criadoEm)],
)

/** Chaves de API que a pessoa cola em Configurações. Guardadas cifradas; nunca saem do servidor. */
export const segredos = pgTable(
  "segredos",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    espacoId: uuid("espaco_id").notNull().references(() => espacos.id),
    provedor: text("provedor").notNull(),
    /** Formato v1:<iv>:<tag>:<texto cifrado>, tudo em base64. */
    valorCifrado: text("valor_cifrado").notNull(),
    criadoEm: criadoEm(),
    atualizadoEm: timestamp("atualizado_em", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique("segredos_unico").on(t.espacoId, t.provedor)],
)

/** Ajustes que a pessoa muda pelo app (hoje, o limite de gasto por dia). Quem não mudou usa o valor padrão do ambiente. */
export const ajustes = pgTable(
  "ajustes",
  {
    espacoId: uuid("espaco_id").notNull().references(() => espacos.id),
    chave: text("chave").notNull(),
    valor: text("valor").notNull(),
    atualizadoEm: timestamp("atualizado_em", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.espacoId, t.chave] })],
)
