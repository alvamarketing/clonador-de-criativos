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

const criadoEm = () => timestamp("criado_em", { withTimezone: true }).notNull().defaultNow()

/** Todo registro pertence a um espaço. Na instalação própria existe um só. */
export const espacos = pgTable("espacos", {
  id: uuid("id").primaryKey().defaultRandom(),
  nome: text("nome").notNull(),
  criadoEm: criadoEm(),
})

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
    publicacaoId: uuid("publicacao_id").references(() => publicacoes.id, { onDelete: "set null" }),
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
    marcaId: uuid("marca_id").references(() => marcas.id, { onDelete: "set null" }),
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
