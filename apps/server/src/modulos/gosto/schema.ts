import { sql } from "drizzle-orm"
import { boolean, index, integer, jsonb, numeric, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core"
import { espacos } from "../../db/schema"
import type { Classe, Classificacao, Contagens, Formato, MotivoSugestao, StatusDeSeguidores, Sugestao, TipoInteracao } from "./tipos"

/** Uma importação: o histórico do que foi enviado. O zip nunca é guardado, só estes números. */
export const gostoArquivos = pgTable(
  "gosto_arquivos",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    espacoId: uuid("espaco_id").notNull().references(() => espacos.id),
    nome: text("nome").notNull(),
    tamanhoBytes: integer("tamanho_bytes").notNull(),
    importadoEm: timestamp("importado_em", { withTimezone: true }).notNull().defaultNow(),
    periodoInicio: timestamp("periodo_inicio", { withTimezone: true }),
    periodoFim: timestamp("periodo_fim", { withTimezone: true }),
    itensTotal: integer("itens_total").notNull().default(0),
    itensNovos: integer("itens_novos").notNull().default(0),
  },
  (t) => [index("gosto_arquivos_espaco_idx").on(t.espacoId, t.importadoEm)],
)

/** Uma conta do Instagram com a qual a pessoa interagiu, por projeto. `usuario` é minúsculo e sem @. */
export const gostoContas = pgTable(
  "gosto_contas",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    espacoId: uuid("espaco_id").notNull().references(() => espacos.id),
    usuario: text("usuario").notNull(),
    nome: text("nome"),
    seguidores: integer("seguidores"),
    seguidoresEm: timestamp("seguidores_em", { withTimezone: true }),
    seguidoresStatus: text("seguidores_status").$type<StatusDeSeguidores>(),
    empresa: boolean("empresa"),
    verificada: boolean("verificada"),
    privada: boolean("privada"),
    categoria: text("categoria"),
    contagens: jsonb("contagens").$type<Contagens>().notNull().default(sql`'{}'::jsonb`),
    pontos: numeric("pontos", { precision: 10, scale: 2 }).notNull().default("0"),
    ultimaInteracao: timestamp("ultima_interacao", { withTimezone: true }),
    sugestao: text("sugestao").$type<Sugestao>(),
    sugestaoMotivos: jsonb("sugestao_motivos").$type<MotivoSugestao[]>().notNull().default(sql`'[]'::jsonb`),
    decisao: text("decisao").$type<Classe>(),
    decididaEm: timestamp("decidida_em", { withTimezone: true }),
  },
  (t) => [uniqueIndex("gosto_contas_usuario_unico").on(t.espacoId, t.usuario)],
)

/** Uma interação (curtida, salvo, story, visto ou comentário). O texto de um comentário nunca é guardado. */
export const gostoItens = pgTable(
  "gosto_itens",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    espacoId: uuid("espaco_id").notNull().references(() => espacos.id),
    contaId: uuid("conta_id").notNull().references(() => gostoContas.id, { onDelete: "cascade" }),
    tipo: text("tipo").$type<TipoInteracao>().notNull(),
    formato: text("formato").$type<Formato>().notNull(),
    /** O link da publicação. Num comentário é `comentario:<timestamp>:<hash curto do texto>`. */
    url: text("url").notNull(),
    interagiuEm: timestamp("interagiu_em", { withTimezone: true }).notNull(),
    legenda: text("legenda").notNull().default(""),
    hashtags: jsonb("hashtags").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    classificacao: jsonb("classificacao").$type<Classificacao>(),
    classificadoEm: timestamp("classificado_em", { withTimezone: true }),
    /** Carimbo de "na fila para classificar": vale 20 minutos, para um segundo clique não pagar duas vezes. */
    classificandoEm: timestamp("classificando_em", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("gosto_itens_unico").on(t.espacoId, t.tipo, t.url),
    index("gosto_itens_conta_idx").on(t.contaId),
  ],
)
