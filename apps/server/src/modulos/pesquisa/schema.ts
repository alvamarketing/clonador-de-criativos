import { sql } from "drizzle-orm"
import {
  boolean,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  real,
  smallint,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core"
import { criadoEm, espacos } from "../../db/schema"
import type {
  AnuncioPagoGoogle,
  DescricaoPagina,
  LinksDaPagina,
  ModeloDePagina,
  PrecoDaPagina,
  SinteseGoogle,
  StatusBuscaGoogle,
  StatusLeituraPagina,
  StatusModelo,
  StatusSintese,
  TipoDePagina,
} from "./google-tipos"

export type TipoDeEtiqueta = "pessoa" | "negocio"

/**
 * Uma pessoa ou um negócio, por projeto. Nasce sozinha dos nomes que o app já guarda (quem se acompanha, quem anuncia, o domínio de
 * uma página) e reúne tudo o que é dela em qualquer tela. O vínculo é uma coluna `etiqueta_id` nas tabelas abaixo, nunca uma cópia.
 * O desenho está em docs/superpowers/specs/2026-10-04-etiquetas-design.md.
 */
export const etiquetas = pgTable(
  "etiquetas",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    espacoId: uuid("espaco_id").notNull().references(() => espacos.id),
    nome: text("nome").notNull(),
    /** De onde veio o nome: 3 acompanhado, 2 anunciante da Meta, 1 domínio. Um nome melhor troca um pior, se ninguém o escreveu à mão. */
    nomePrioridade: smallint("nome_prioridade").notNull().default(1),
    /** A pessoa escreveu o nome: o app nunca mais o troca. */
    nomeManual: boolean("nome_manual").notNull().default(false),
    tipo: text("tipo").$type<TipoDeEtiqueta>(),
    /** A pessoa escolheu o tipo (ou o apagou): a tarefa que o adivinha nunca o refaz. */
    tipoManual: boolean("tipo_manual").notNull().default(false),
    /** Some das barras, da lista e dos selos; os vínculos ficam. Não existe apagar etiqueta. Nasce oculta a etiqueta que só veio de uma página do Google. */
    oculta: boolean("oculta").notNull().default(false),
    /** A pessoa ocultou ou desocultou: o app nunca mais muda `oculta` sozinho. */
    ocultaManual: boolean("oculta_manual").notNull().default(false),
    /** Pessoa ou negócio que importa: vem primeiro nas listas, nas barras e nos selos. Quem se acompanha em Redes sociais nasce favorito. */
    favorita: boolean("favorita").notNull().default(false),
    /** A pessoa marcou ou tirou a estrela à mão: o app nunca mais muda `favorita` sozinho. */
    favoritaManual: boolean("favorita_manual").notNull().default(false),
    criadoEm: criadoEm(),
  },
  (t) => [index("etiquetas_espaco_idx").on(t.espacoId)],
)

/** Os nomes que levam a uma etiqueta (`pedrosobral`), sem acento e sem pontuação. Cada chave é de uma etiqueta só dentro do projeto. */
export const etiquetaChaves = pgTable(
  "etiqueta_chaves",
  {
    espacoId: uuid("espaco_id").notNull().references(() => espacos.id),
    chave: text("chave").notNull(),
    etiquetaId: uuid("etiqueta_id").notNull().references(() => etiquetas.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.espacoId, t.chave] }), index("etiqueta_chaves_etiqueta_idx").on(t.etiquetaId)],
)

/** Uma marca ou criador que a pessoa acompanha. Tem uma conta em cada rede (os `perfis` abaixo) e, se quiser, uma agenda de atualização. */
export const acompanhados = pgTable(
  "acompanhados",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    espacoId: uuid("espaco_id").notNull().references(() => espacos.id),
    nome: text("nome").notNull(),
    /** Foto de perfil guardada na máquina (caminho relativo à pasta de armazenamento). */
    fotoCaminho: text("foto_caminho"),
    etiquetaId: uuid("etiqueta_id").references(() => etiquetas.id, { onDelete: "set null" }),
    criadoEm: criadoEm(),
  },
  (t) => [index("acompanhados_etiqueta_idx").on(t.etiquetaId)],
)

/** instagram, tiktok, facebook e youtube são contas de redes sociais; meta_ads é um anunciante da Ad Library. */
export const perfis = pgTable(
  "perfis",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    espacoId: uuid("espaco_id").notNull().references(() => espacos.id),
    /** A quem esta conta pertence. Anunciantes da Ad Library (meta_ads) não têm. */
    acompanhadoId: uuid("acompanhado_id").references(() => acompanhados.id, { onDelete: "cascade" }),
    plataforma: text("plataforma").notNull().default("instagram"),
    usuario: text("usuario").notNull(),
    nome: text("nome"),
    seguidores: integer("seguidores"),
    /** Quando o número de seguidores foi lido. */
    seguidoresEm: timestamp("seguidores_em", { withTimezone: true }),
    fotoCaminho: text("foto_caminho"),
    coletadoEm: timestamp("coletado_em", { withTimezone: true }),
    /** As contas de um acompanhado herdam a etiqueta dele; o anunciante da Meta ganha a própria. */
    etiquetaId: uuid("etiqueta_id").references(() => etiquetas.id, { onDelete: "set null" }),
    criadoEm: criadoEm(),
  },
  (t) => [
    unique("perfis_unico").on(t.espacoId, t.plataforma, t.usuario),
    index("perfis_acompanhado_idx").on(t.acompanhadoId),
    index("perfis_etiqueta_idx").on(t.etiquetaId),
  ],
)

/** Atualização automática de um acompanhado, de tantos em tantos dias. Só roda enquanto o servidor está ligado. */
export const agendas = pgTable("agendas", {
  acompanhadoId: uuid("acompanhado_id").primaryKey().references(() => acompanhados.id, { onDelete: "cascade" }),
  intervaloDias: integer("intervalo_dias").notNull(),
  /** Quantas publicações no máximo pedir por conta a cada atualização. */
  limitePorConta: integer("limite_por_conta").notNull().default(10),
  ativa: boolean("ativa").notNull().default(true),
  proximaEm: timestamp("proxima_em", { withTimezone: true }).notNull(),
  ultimaEm: timestamp("ultima_em", { withTimezone: true }),
  criadoEm: criadoEm(),
})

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
    /** Seguidores da conta na hora em que os números desta publicação foram coletados. Base da taxa de engajamento. */
    seguidoresNaColeta: integer("seguidores_na_coleta"),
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

/**
 * `palavra`: busca por palavra. `site`: busca pelo domínio do concorrente (filtrada depois). `pagina`: todos os anúncios de UMA página da Meta,
 * pelo número dela (o termo guarda só os dígitos); é o que o funil por pessoa usa.
 */
export type TipoPedido = "palavra" | "site" | "pagina"
/** `coletando` enquanto o Apify busca; `coletado` quando os anúncios entraram (a leitura segue na fila); `falhou` se a busca não deu certo. */
export type StatusPedido = "coletando" | "coletado" | "falhou"

/** Uma busca de anúncios na Meta Ad Library, por palavra-chave, pelo site de um concorrente ou pela página de quem anuncia. */
export const pedidos = pgTable(
  "pedidos",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    espacoId: uuid("espaco_id").notNull().references(() => espacos.id),
    tipo: text("tipo").$type<TipoPedido>().notNull(),
    /** Palavras separadas por vírgula, o domínio do concorrente ou o número da página (só dígitos). */
    termo: text("termo").notNull(),
    limite: integer("limite").notNull(),
    incluirVideos: boolean("incluir_videos").notNull().default(true),
    apenasAtivos: boolean("apenas_ativos").notNull().default(true),
    /** País da busca na Ad Library, em minúsculas e entre os de `PAISES_BUSCA` (os mesmos da busca no Google). Nulo vale Brasil: os pedidos de antes não tinham país. */
    pais: text("pais"),
    /** Para qual marca é o pedido (o "cliente"). Só serve para já escolher a marca ao clonar. */
    // Sem chave estrangeira de propósito: a marca pertence ao módulo Criação, que pode não estar instalado.
    marcaId: uuid("marca_id"),
    /** Só guarda o que a Meta devolve: a coleta pula a baixa da mídia e a leitura por IA de cada anúncio. Quem pede assim é o módulo Funil. */
    semLeitura: boolean("sem_leitura").notNull().default(false),
    status: text("status").$type<StatusPedido>().notNull().default("coletando"),
    erro: text("erro"),
    estimativaUsd: numeric("estimativa_usd", { precision: 10, scale: 4 }),
    /** Só no pedido por site: o negócio dono do domínio pesquisado. Os anúncios chegam à etiqueta pelo anunciante, não por aqui. */
    etiquetaId: uuid("etiqueta_id").references(() => etiquetas.id, { onDelete: "set null" }),
    criadoEm: criadoEm(),
    atualizadoEm: timestamp("atualizado_em", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("pedidos_criado_idx").on(t.criadoEm), index("pedidos_etiqueta_idx").on(t.etiquetaId)],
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

/** Uma busca por palavra no Google: as páginas que aparecem, o que a pessoa escolheu ler e a síntese do que elas têm em comum. */
export const buscasGoogle = pgTable(
  "buscas_google",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    espacoId: uuid("espaco_id").notNull().references(() => espacos.id),
    termo: text("termo").notNull(),
    /** Código do país da busca (br, us, pt...) e idioma da página do Google. */
    pais: text("pais").notNull(),
    idioma: text("idioma").notNull(),
    /** Quantos resultados orgânicos foram pedidos (a busca vem de 10 em 10). */
    resultados: integer("resultados").notNull(),
    comAnuncios: boolean("com_anuncios").notNull().default(true),
    /** Mandou `-site:gov.br -site:edu.br -site:jus.br` junto ao Google. O `termo` guardado continua o digitado. */
    tiraRuido: boolean("tira_ruido").notNull().default(false),
    /** Para qual marca é a busca. Sem chave estrangeira de propósito: a marca é do módulo Criação. */
    marcaId: uuid("marca_id"),
    status: text("status").$type<StatusBuscaGoogle>().notNull().default("buscando"),
    erro: text("erro"),
    estimativaUsd: numeric("estimativa_usd", { precision: 10, scale: 4 }),
    /** Anúncios pagos que o Google mostrou para a palavra, na hora da busca. */
    anunciosPagos: jsonb("anuncios_pagos").$type<AnuncioPagoGoogle[]>().notNull().default(sql`'[]'::jsonb`),
    sinteseStatus: text("sintese_status").$type<StatusSintese>().notNull().default("nenhuma"),
    sintese: jsonb("sintese").$type<SinteseGoogle>(),
    sinteseErro: text("sintese_erro"),
    /** O Modelo de página (o roteiro de uma landing nova), uma saída à parte da síntese. Só nasce com o clique da pessoa. */
    modeloStatus: text("modelo_status").$type<StatusModelo>().notNull().default("nenhum"),
    modelo: jsonb("modelo").$type<ModeloDePagina>(),
    modeloErro: text("modelo_erro"),
    criadoEm: criadoEm(),
    atualizadoEm: timestamp("atualizado_em", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("buscas_google_criado_idx").on(t.criadoEm)],
)

/** Uma página que o Google listou para a busca. A posição é a do Google e só vale como indício, nunca como resultado de venda. */
export const paginasGoogle = pgTable(
  "paginas_google",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    buscaId: uuid("busca_id").notNull().references(() => buscasGoogle.id, { onDelete: "cascade" }),
    posicao: integer("posicao").notNull(),
    url: text("url").notNull(),
    dominio: text("dominio").notNull(),
    titulo: text("titulo").notNull().default(""),
    /** O trecho que o Google mostra abaixo do título. */
    trecho: text("trecho").notNull().default(""),
    tipo: text("tipo").$type<TipoDePagina>(),
    tipoConfianca: real("tipo_confianca"),
    escolhida: boolean("escolhida").notNull().default(false),
    statusLeitura: text("status_leitura").$type<StatusLeituraPagina>().notNull().default("nao_lida"),
    erro: text("erro"),
    /** Texto da página, cortado em um tamanho que cabe no modelo. */
    texto: text("texto"),
    /** O print da página inteira, em `storage/` (caminho relativo, como `paginas/<id>.jpg`). Nulo quando não veio ou não pôde ser baixado. Nunca sai pela API: só `temCaptura`. */
    capturaCaminho: text("captura_caminho"),
    links: jsonb("links").$type<LinksDaPagina>().notNull().default(sql`'{}'::jsonb`),
    /** Preços e sinal de compra lidos do texto por código, na varredura ou na leitura funda. */
    precos: jsonb("precos").$type<PrecoDaPagina[]>().notNull().default(sql`'[]'::jsonb`),
    sinalDeCompra: boolean("sinal_de_compra").notNull().default(false),
    /** Quando a varredura barata abriu a página. Só ela grava; a leitura funda nunca preenche. */
    varridaEm: timestamp("varrida_em", { withTimezone: true }),
    leitura: jsonb("leitura").$type<DescricaoPagina>(),
    classificacao: jsonb("classificacao").$type<Record<string, unknown>>(),
    rotulos: jsonb("rotulos").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    /** O negócio (ou a pessoa) dono do domínio da página. Páginas de rede social só entram numa etiqueta que já existe. */
    etiquetaId: uuid("etiqueta_id").references(() => etiquetas.id, { onDelete: "set null" }),
    criadoEm: criadoEm(),
  },
  (t) => [
    unique("paginas_google_unica").on(t.buscaId, t.url),
    index("paginas_google_busca_idx").on(t.buscaId),
    index("paginas_google_etiqueta_idx").on(t.etiquetaId),
  ],
)
