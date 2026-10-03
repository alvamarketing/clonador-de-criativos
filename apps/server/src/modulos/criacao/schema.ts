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
import { criadoEm, espacos } from "../../db/schema"
import { publicacoes } from "../pesquisa/schema"

/** Marca de quem vai usar o clone. Fica salva e se escolhe numa lista da próxima vez. */
export const marcas = pgTable(
  "marcas",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    espacoId: uuid("espaco_id").notNull().references(() => espacos.id),
    nome: text("nome").notNull(),
    oQueVende: text("o_que_vende").notNull().default(""),
    publico: text("publico").notNull().default(""),
    oferta: text("oferta").notNull().default(""),
    tom: text("tom").notNull().default(""),
    /** Cores em hexadecimal, por exemplo "#B5532F". */
    cores: jsonb("cores").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    criadoEm: criadoEm(),
    atualizadoEm: timestamp("atualizado_em", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique("marcas_unica").on(t.espacoId, t.nome)],
)

export type TipoMaterial = "logo" | "foto" | "produto" | "outro"

/** Arquivos da marca que entram nas imagens: logo, foto do produto. Ficam em storage/, nunca saem da máquina. */
export const materiais = pgTable(
  "materiais",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    espacoId: uuid("espaco_id").notNull().references(() => espacos.id),
    marcaId: uuid("marca_id").notNull().references(() => marcas.id, { onDelete: "cascade" }),
    nome: text("nome").notNull(),
    tipo: text("tipo").$type<TipoMaterial>().notNull().default("outro"),
    caminho: text("caminho").notNull(),
    mime: text("mime").notNull(),
    bytes: integer("bytes").notNull(),
    criadoEm: criadoEm(),
  },
  (t) => [index("materiais_marca_idx").on(t.marcaId)],
)

export type StatusClone = "rascunho" | "gerando" | "pronto" | "erro"
/** Nível de qualidade. Os valores dependem do gerador (ex.: "economico" no OpenRouter, "rapido" no izi). */
export type Qualidade = string
export type IdGerador = "openrouter" | "izi"

export interface TextoDaLamina {
  /** Número da lâmina na referência, a partir de 1. */
  n: number
  /** Texto original da lâmina, para comparar. */
  original: string
  /** O que vai escrito na imagem nova. */
  texto: string
  incluir: boolean
  /** Aviso informativo sobre a lâmina. Nunca trava nada. */
  alerta?: string
}

/** Um pedido de clone: uma publicação de referência, uma marca e o plano de textos. */
export const clones = pgTable(
  "clones",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    espacoId: uuid("espaco_id").notNull().references(() => espacos.id),
    publicacaoId: uuid("publicacao_id").notNull().references(() => publicacoes.id, { onDelete: "cascade" }),
    marcaId: uuid("marca_id").notNull().references(() => marcas.id),
    status: text("status").$type<StatusClone>().notNull().default("rascunho"),
    gerador: text("gerador").$type<IdGerador>().notNull().default("openrouter"),
    qualidade: text("qualidade").$type<Qualidade>().notNull().default("padrao"),
    proporcao: text("proporcao").notNull().default("4:5"),
    plano: jsonb("plano").$type<TextoDaLamina[]>().notNull().default(sql`'[]'::jsonb`),
    erro: text("erro"),
    criadoEm: criadoEm(),
    atualizadoEm: timestamp("atualizado_em", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("clones_publicacao_idx").on(t.publicacaoId)],
)

export type StatusImagem = "pendente" | "gerando" | "pronta" | "falhou"

export const cloneImagens = pgTable(
  "clone_imagens",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    espacoId: uuid("espaco_id").notNull().references(() => espacos.id),
    cloneId: uuid("clone_id").notNull().references(() => clones.id, { onDelete: "cascade" }),
    /** Lâmina da referência que esta imagem reproduz. */
    lamina: integer("lamina").notNull(),
    status: text("status").$type<StatusImagem>().notNull().default("pendente"),
    caminho: text("caminho"),
    /** Texto usado na geração, guardado para o histórico mesmo que o plano mude depois. */
    texto: text("texto").notNull().default(""),
    modelo: text("modelo"),
    erro: text("erro"),
    aprovada: boolean("aprovada").notNull().default(false),
    /** Custo na unidade do gerador (dólares no OpenRouter, créditos no izi). */
    usd: numeric("usd", { precision: 12, scale: 6 }).notNull().default("0"),
    custoUnidade: text("custo_unidade").notNull().default("usd"),
    criadoEm: criadoEm(),
    atualizadoEm: timestamp("atualizado_em", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique("clone_imagens_unica").on(t.cloneId, t.lamina), index("clone_imagens_clone_idx").on(t.cloneId)],
)
