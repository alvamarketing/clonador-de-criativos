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

export const perfis = pgTable(
  "perfis",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    espacoId: uuid("espaco_id").notNull().references(() => espacos.id),
    plataforma: text("plataforma").notNull().default("instagram"),
    usuario: text("usuario").notNull(),
    nome: text("nome"),
    seguidores: integer("seguidores"),
    coletadoEm: timestamp("coletado_em", { withTimezone: true }),
    criadoEm: criadoEm(),
  },
  (t) => [unique("perfis_unico").on(t.espacoId, t.plataforma, t.usuario)],
)

export type Formato = "video" | "imagem" | "carrossel"

/** O que só um anúncio da Meta Ad Library tem. Fica junto da publicação, que passa pela mesma leitura e classificação. */
export interface DadosAnuncio {
  pageId: string
  pageName: string | null
  pageUrl: string | null
  /** ISO. Início da veiculação. */
  inicio: string | null
  /** ISO. Fim da veiculação; para anúncio ativo é só a última data informada. */
  fim: string | null
  ativo: boolean
  plataformas: string[]
  /** Endereço de destino já sem o redirecionador da Meta. */
  destino: string | null
  /** Domínio do destino, sem "www". */
  dominio: string | null
  /** Domínio que a Meta mostra no anúncio (campo caption), quando o destino não veio. */
  dominioExibido: string | null
  titulo: string
  texto: string
  cta: string
  formatoMeta: string | null
  /** Quantas variações iguais o mesmo anúncio tem (collationCount). */
  duplicados: number
  /** Identificador do grupo de variações iguais. */
  grupoId: string | null
}
/** `sem_leitor`: o formato ainda não tem leitura (por enquanto só vídeo é lido). */
export type StatusLeitura = "pendente" | "lendo" | "lida" | "falhou" | "sem_leitor"

export const publicacoes = pgTable(
  "publicacoes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    espacoId: uuid("espaco_id").notNull().references(() => espacos.id),
    perfilId: uuid("perfil_id").notNull().references(() => perfis.id, { onDelete: "cascade" }),
    /** Identificador na plataforma de origem (no Instagram, o shortcode). */
    externoId: text("externo_id").notNull(),
    formato: text("formato").$type<Formato>().notNull(),
    url: text("url"),
    publicadoEm: timestamp("publicado_em", { withTimezone: true }),
    legenda: text("legenda"),
    curtidas: integer("curtidas"),
    comentarios: integer("comentarios"),
    alcance: integer("alcance"),
    duracaoSeg: integer("duracao_seg"),
    slides: integer("slides"),
    /** Caminhos relativos à pasta de armazenamento. Mídia de terceiros nunca sai da máquina. */
    midiaCaminho: text("midia_caminho"),
    capaCaminho: text("capa_caminho"),
    /** Lâminas do carrossel, em ordem, relativas à pasta de armazenamento. */
    laminasCaminhos: jsonb("laminas_caminhos").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    statusLeitura: text("status_leitura").$type<StatusLeitura>().notNull().default("pendente"),
    /** Saída bruta da leitura pelo modelo: fala, texto na tela, descrição visual, anatomia. */
    leitura: jsonb("leitura").$type<Record<string, unknown>>(),
    nota: integer("nota"),
    /** Saída do classificador: rótulos com confiança e o papel de cada trecho do roteiro. */
    classificacao: jsonb("classificacao").$type<Record<string, unknown>>(),
    rotulos: jsonb("rotulos").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    /** Só em anúncios (perfil da plataforma "meta_ads"). Publicação orgânica fica sem isto. */
    anuncio: jsonb("anuncio").$type<DadosAnuncio>(),
    criadoEm: criadoEm(),
  },
  (t) => [
    unique("publicacoes_unica").on(t.perfilId, t.externoId),
    index("publicacoes_perfil_idx").on(t.perfilId),
  ],
)

export type TipoPedido = "palavra" | "site"
/** `coletando` enquanto o Apify busca; `coletado` quando os anúncios entraram (a leitura segue na fila); `falhou` se a busca não deu certo. */
export type StatusPedido = "coletando" | "coletado" | "falhou"

/** Uma busca de anúncios na Meta Ad Library, por palavra-chave ou pelo site de um concorrente. */
export const pedidos = pgTable(
  "pedidos",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    espacoId: uuid("espaco_id").notNull().references(() => espacos.id),
    tipo: text("tipo").$type<TipoPedido>().notNull(),
    /** Palavras separadas por vírgula, ou o domínio do concorrente. */
    termo: text("termo").notNull(),
    limite: integer("limite").notNull(),
    incluirVideos: boolean("incluir_videos").notNull().default(true),
    apenasAtivos: boolean("apenas_ativos").notNull().default(true),
    /** Para qual marca é o pedido (o "cliente"). Só serve para já escolher a marca ao clonar. */
    // Sem chave estrangeira de propósito: a marca pertence ao módulo Criação, que pode não estar instalado.
    marcaId: uuid("marca_id"),
    status: text("status").$type<StatusPedido>().notNull().default("coletando"),
    erro: text("erro"),
    estimativaUsd: numeric("estimativa_usd", { precision: 10, scale: 4 }),
    criadoEm: criadoEm(),
    atualizadoEm: timestamp("atualizado_em", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("pedidos_criado_idx").on(t.criadoEm)],
)

/** Quais anúncios apareceram em cada pedido. O mesmo anúncio pode aparecer em mais de um. */
export const pedidoAnuncios = pgTable(
  "pedido_anuncios",
  {
    pedidoId: uuid("pedido_id").notNull().references(() => pedidos.id, { onDelete: "cascade" }),
    publicacaoId: uuid("publicacao_id").notNull().references(() => publicacoes.id, { onDelete: "cascade" }),
    posicao: integer("posicao").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.pedidoId, t.publicacaoId] })],
)
