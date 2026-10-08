import { sql } from "drizzle-orm"
import { boolean, index, integer, jsonb, numeric, pgTable, text, timestamp, unique, uniqueIndex, uuid } from "drizzle-orm/pg-core"
import { criadoEm, espacos } from "../../db/schema"
import type { AchadoDaSintese, Confianca } from "../pesquisa/google-tipos"

/**
 * Em que ponto o funil está. `criado` espera o primeiro passo. No modo `google` as etapas são `buscando`, `varrendo`, `lendo`,
 * `anuncios` e `sintetizando`; nos modos `anuncios` e `pessoa` são `colhendo`, `escolhendo`, `aguardando` (a pausa em que a pessoa
 * escolhe quem ou o que entra), `varrendo`, `lendo`, `cruzando` (só no `anuncios`) e `sintetizando`. `pronto`, `falhou` e `cancelado`
 * são o fim (`falhou` volta pelo "Continuar").
 */
export const ESTADOS_DO_FUNIL = [
  "criado",
  "colhendo",
  "escolhendo",
  "aguardando",
  "buscando",
  "varrendo",
  "lendo",
  "anuncios",
  "cruzando",
  "sintetizando",
  "pronto",
  "falhou",
  "cancelado",
] as const
export type EstadoDoFunil = (typeof ESTADOS_DO_FUNIL)[number]

/** Os estados em que o funil ainda anda (ou espera a pessoa). Só um funil por projeto pode estar em um deles. */
export const EM_ANDAMENTO: readonly EstadoDoFunil[] = ESTADOS_DO_FUNIL.filter((e) => e !== "pronto" && e !== "falhou" && e !== "cancelado")

/**
 * `google`: o funil parte da busca no Google (o de sempre). `anuncios`: parte dos anúncios da Meta que a palavra encontra e os agrupa por
 * anunciante. `pessoa`: parte de UMA página da Meta (a pessoa ou empresa que se quer entender) e agrupa os anúncios dela pelo destino:
 * cada página de venda ou de entrada é uma oferta.
 */
export type ModoDoFunil = "anuncios" | "google" | "pessoa"
/** O modo de um funil. Funil criado antes de existir o modo anuncios não o guarda: vale `google`. */
export const modoDoFunil = (opcoes: Pick<OpcoesDoFunil, "modo">): ModoDoFunil => opcoes.modo ?? "google"
/** Os modos que partem dos anúncios da Meta, param em `aguardando` para a pessoa escolher e só depois abrem as páginas. */
export const partePorAnuncios = (modo: ModoDoFunil) => modo === "anuncios" || modo === "pessoa"

/** As etapas do modo `google`, na ordem em que acontecem. */
export const ETAPAS_DO_FUNIL = ["buscando", "varrendo", "lendo", "anuncios", "sintetizando"] as const
/** Toda etapa que aparece no andamento, de qualquer modo. */
export type EtapaDoFunil = "buscando" | "varrendo" | "lendo" | "anuncios" | "sintetizando" | "colhendo" | "aguardando" | "cruzando"
/**
 * As etapas de cada modo, na ordem. No modo `anuncios`, `escolhendo` (só código, sem custo) não é uma etapa à parte: faz parte de
 * `colhendo`, porque a pessoa só vê que o ranking ficou pronto quando o funil para em `aguardando`.
 */
export const ETAPAS_DO_MODO: Record<ModoDoFunil, readonly EtapaDoFunil[]> = {
  google: ETAPAS_DO_FUNIL,
  anuncios: ["colhendo", "aguardando", "varrendo", "lendo", "cruzando", "sintetizando"],
  // No modo `pessoa`, `cruzando` consulta o Transparency Center do Google pelo domínio de cada oferta (e fica desligada se a pessoa quiser).
  pessoa: ["colhendo", "aguardando", "varrendo", "lendo", "cruzando", "sintetizando"],
}

/** `pulada`: a síntese nem começou, porque não havia concorrentes suficientes para comparar. */
export type StatusSinteseDoFunil = "nenhuma" | "gerando" | "pronta" | "falhou" | "pulada"

/** O que a pessoa escolheu ao criar o funil. As três últimas opções ligam e desligam etapas pagas. */
export interface OpcoesDoFunil {
  /** Ausente vale `google` (os funis criados antes do modo existir). */
  modo?: ModoDoFunil
  /** Quantos concorrentes mapear (de 1 a 20). No modo `anuncios`, é quantos vêm marcados na pausa, e o máximo que a pessoa pode confirmar. */
  concorrentes: number
  /** Modo `google`: um pedido de anúncios por site da Meta para cada concorrente. Sem efeito no modo `anuncios`. */
  anuncios: boolean
  /** Modo `google`: quantos anúncios pedir por concorrente. Sem efeito no modo `anuncios`. */
  anunciosPorConcorrente: number
  /** Leitura funda (com o print) das páginas dos concorrentes. */
  lerPaginas: boolean
  /** Uma conclusão, pelo modelo forte, comparando os funis. */
  sintese: boolean
  /** Modo `anuncios`: quantos anúncios pedir à Meta pela palavra (50, 100 ou 200; padrão 100). Modo `pessoa`: quantos puxar da página (30, 50 ou 100; padrão 50). */
  anunciosNaBusca?: number
  /**
   * Modo `anuncios`: depois de escolhidos, marca quem aparece no Google (anúncio pago e posição) com uma busca da mesma palavra. Padrão ligado.
   * Modo `pessoa`: consulta o Transparency Center do Google pelo domínio de cada oferta. Só vale ligado de propósito (`true`): um funil criado
   * antes de existir esta etapa não a tem, e continua sem ela.
   */
  cruzarComGoogle?: boolean
  /** Só no modo `pessoa` (e obrigatório nele): a página da Meta cujo funil se mapeia. `id` é o número dela (só dígitos, de 5 a 25), e `nome` o que a tela mostra. */
  anunciante?: { id: string; nome: string }
  /** Só no modo `pessoa`: estuda os anúncios das ofertas (baixa a mídia, lê a imagem ou o vídeo por IA e classifica), pelas mesmas tarefas da página Anúncios. Padrão ligado. */
  estudarAnuncios?: boolean
  /** Só no modo `pessoa`: quantos anúncios estudar por oferta, os mais antigos primeiro (3, 6 ou 10; padrão 6). */
  anunciosPorOferta?: number
}

/** O que se sabe de um anunciante pelos anúncios dele que estão no ar. Tudo calculado por código, a partir do pedido de anúncios. */
export interface MetricasDoAnunciante {
  /** Criativos distintos ativos (cópias do mesmo criativo contam uma vez). */
  criativosAtivos: number
  /** A soma, sobre os criativos ativos, dos dias no ar, com teto de 365 dias por criativo. */
  criativoDias: number
  /** Criativos ativos com 90 dias ou mais. */
  sustentados90: number
  maisAntigoDias: number | null
  /** Soma das cópias EXTRAS dos criativos ativos (`duplicados` menos 1): cópias do mesmo criativo para públicos diferentes. Zero quando nenhum tem cópia. */
  copias: number
  distribuicao: { ate30: number; de31a90: number; de91a180: number; de181a365: number; acima365: number }
  formatos: { video: number; imagem: number; carrossel: number }
  /** Só no modo `pessoa`: até 10 anúncios da oferta, os mais antigos primeiro. Ausente nos outros modos. */
  amostra?: AnuncioDaAmostra[]
}

/** Um anúncio da amostra de uma oferta: o que a Meta devolveu, já cortado (título em 160 caracteres, texto em 400). */
export interface AnuncioDaAmostra {
  /** O id do anúncio na Biblioteca de Anúncios. */
  id: string
  /** `https://www.facebook.com/ads/library/?id=<id>`. */
  url: string
  formato: "video" | "imagem" | "carrossel"
  diasNoAr: number | null
  titulo: string
  texto: string
  cta: string
  /** O que a leitura por IA da página Anúncios (imagem, vídeo e classificação) tirou deste anúncio. Só aparece depois do estudo, e nunca fica guardado aqui: é lido do anúncio a cada pedido. */
  estudo?: EstudoDoAnuncio
}

/** O estudo de um anúncio, resumido para a tela e para o resumo executivo. Texto de terceiros: tudo é dado. */
export interface EstudoDoAnuncio {
  status: "lida" | "falhou" | "pendente" | "lendo" | "sem_leitor"
  resumo: string
  gancho: string
  fala: string
  textoNaTela: string
  descricaoVisual: string
  cta: string
  rotulos: string[]
}

/** Para onde os anúncios do anunciante levam. `checkout` só é registrado: nunca é aberto. */
export type EntradaDoFunil =
  | { tipo: "pagina"; url: string; dominio: string }
  | { tipo: "whatsapp"; url: string }
  | { tipo: "checkout"; url: string; plataforma: string | null }

/**
 * O que o Transparency Center do Google mostrou para o domínio de uma oferta (modo `pessoa`). É do DOMÍNIO, não da página exata, e o
 * ator só devolve quem anuncia, o formato e as datas (nunca o texto do anúncio). `falhou` quer dizer "não consultado", nunca "sem anúncios".
 */
export interface TransparenciaDoGoogle {
  status: "ok" | "sem_anuncios" | "falhou"
  /** O domínio consultado (o registrável da página da oferta). */
  dominio: string
  /** Quantos anúncios o Google mostrou, até o teto da consulta (20 por domínio). */
  anuncios: number
  /** Há quantos dias o anúncio mais antigo aparece, ou nulo quando o Google não disse. */
  maisAntigoDias: number | null
  formatos: { texto: number; imagem: number; video: number; outros: number }
  /** Quem anuncia para este domínio, os que mais aparecem primeiro. Texto de terceiros. */
  anunciantes: { nome: string; anuncios: number }[]
  /** A página do Transparency Center para o domínio: só um link para conferir. */
  url: string
}

/** O que o cruzamento com o Google achou de um concorrente. */
export interface GoogleDoConcorrente {
  /** O domínio da entrada aparece nos anúncios pagos que o Google mostrou para a palavra. Sem sentido no modo `pessoa` (fica falso). */
  anunciosPagos: boolean
  /** A melhor posição do domínio entre os resultados do Google, ou nulo quando não aparece. Sem sentido no modo `pessoa` (fica nulo). */
  posicao: number | null
  /** Só no modo `pessoa`: o que o Transparency Center mostrou para o domínio da oferta. */
  transparencia?: TransparenciaDoGoogle
}

/** A etapa em que um estado do funil está. No modo `anuncios`, `escolhendo` (só código, sem custo) faz parte de `colhendo`. Nulo para o que não é etapa do modo. */
export function etapaDoEstado(modo: ModoDoFunil, estado: EstadoDoFunil | null): EtapaDoFunil | null {
  const etapa = estado === "escolhendo" ? "colhendo" : estado
  return etapa !== null && (ETAPAS_DO_MODO[modo] as readonly string[]).includes(etapa) ? (etapa as EtapaDoFunil) : null
}

/** O funil consulta o Google depois de escolhidas as ofertas? No modo `anuncios` é o padrão; no `pessoa`, só quando foi pedido. */
export function cruzaComGoogle(opcoes: OpcoesDoFunil): boolean {
  return modoDoFunil(opcoes) === "pessoa" ? opcoes.cruzarComGoogle === true : (opcoes.cruzarComGoogle ?? true)
}

/** Quais etapas do modo a pessoa deixou ligadas. `varrendo` e a busca do Google (modo `google`) não se desligam. */
export function etapasLigadas(modo: ModoDoFunil, opcoes: OpcoesDoFunil): Partial<Record<EtapaDoFunil, boolean>> {
  // No modo `pessoa` a etapa `lendo` também estuda os anúncios; ligada se qualquer das duas leituras estiver.
  if (modo === "pessoa") return { colhendo: true, aguardando: true, varrendo: true, lendo: opcoes.lerPaginas || opcoes.estudarAnuncios !== false, cruzando: cruzaComGoogle(opcoes), sintetizando: opcoes.sintese }
  return modo === "anuncios"
    ? { colhendo: true, aguardando: true, varrendo: true, lendo: opcoes.lerPaginas, cruzando: opcoes.cruzarComGoogle ?? true, sintetizando: opcoes.sintese }
    : { buscando: true, varrendo: true, lendo: opcoes.lerPaginas, anuncios: opcoes.anuncios, sintetizando: opcoes.sintese }
}

/**
 * O resumo executivo do funil de uma pessoa (modo `pessoa`): quem é o lead e os pontos do funil, cada um citando em `paginas` os números das
 * ofertas (o `indice` dos concorrentes) que o sustentam, conferidos em código.
 */
export interface ResumoExecutivo {
  lead: { quem: string; nivel: string; consciencia: string; dor: string; confianca: Confianca; ofertas: number[] }
  argumentos: AchadoDaSintese[]
  objecoes: AchadoDaSintese[]
  estruturasDeAnuncio: AchadoDaSintese[]
  estruturasDePagina: AchadoDaSintese[]
  caminho: AchadoDaSintese[]
}

/** A comparação dos funis. Cada achado cita, em `paginas`, os NÚMEROS dos concorrentes (o `indice` de `concorrentes`) que o sustentam. */
export interface SinteseDoFunil {
  modelo: string
  geradaEm: string
  /** Quem é cada número citado (1, 2, 3...). Guardado aqui porque os concorrentes podem mudar depois. `nome` é o do anunciante (modo `anuncios`) ou o destino da oferta (modo `pessoa`). */
  concorrentes: { indice: number; dominio: string; nome?: string }[]
  /** Só no modo `pessoa`. */
  resumo?: ResumoExecutivo
  /** O que se repete entre os funis. */
  padroes: AchadoDaSintese[]
  /** O que quase ninguém faz: hipótese, nunca prova. */
  diferenciais: AchadoDaSintese[]
  ressalvas: string[]
}

/**
 * O mapa do funil dos concorrentes de uma palavra. O desenho está em docs/superpowers/specs/2026-10-05-funil-design.md (modo `google`)
 * e em docs/superpowers/specs/2026-10-06-funil-pelos-anuncios-design.md (modo `anuncios`).
 * `busca_id` é da Pesquisa, sem chave estrangeira de propósito: o módulo pode ser instalado depois, e apagar a busca não apaga o funil.
 * No modo `anuncios`, `busca_id` é a "busca de páginas" criada na confirmação (as páginas de entrada escolhidas).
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
    /** Modo `anuncios`: o pedido de anúncios da Meta pela palavra. É da Pesquisa, sem chave estrangeira (mesma razão da busca). */
    pedidoId: uuid("pedido_id"),
    /** Modo `anuncios`: a busca no Google da mesma palavra, feita só para cruzar. Também da Pesquisa, sem chave estrangeira. */
    buscaCruzamentoId: uuid("busca_cruzamento_id"),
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
  (t) => [index("funis_espaco_criado_idx").on(t.espacoId, t.criadoEm), uniqueIndex("funis_um_em_andamento").on(t.espacoId).where(sql`${t.estado} in ('criado', 'colhendo', 'escolhendo', 'aguardando', 'buscando', 'varrendo', 'lendo', 'anuncios', 'cruzando', 'sintetizando')`)],
)

/**
 * Um concorrente do funil: um domínio, a página de venda escolhida entre as dele e o pedido de anúncios dele. `pagina_id` e `pedido_id`
 * são da Pesquisa, sem chave estrangeira (mesma razão da busca). O mapa de cada um é montado na leitura, sem copiar nada para cá.
 * No modo `anuncios`, `dominio` é o domínio da entrada (ou, quando a entrada é WhatsApp ou checkout, o endereço sem protocolo e sem
 * parâmetros, que é único por negócio), `posicao` é a do candidato no ranking, e `pedido_id` fica nulo: o pedido é um só, do funil.
 * No modo `pessoa` o concorrente é uma oferta: `dominio` é o destino dela (`host/caminho`, único por funil).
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
    /** Modo `anuncios`: de qual candidato do ranking este concorrente veio. Sem chave estrangeira: apagar o candidato não apaga o funil. */
    candidatoId: uuid("candidato_id"),
    /** Modo `anuncios`: o que o cruzamento com o Google achou. Nulo antes do cruzamento, ou quando ele está desligado. */
    google: jsonb("google").$type<GoogleDoConcorrente>(),
  },
  (t) => [
    unique("funil_concorrentes_dominio_unico").on(t.funilId, t.dominio),
    unique("funil_concorrentes_ordem_unica").on(t.funilId, t.ordem),
    index("funil_concorrentes_funil_idx").on(t.funilId),
  ],
)

/**
 * Modos `anuncios` e `pessoa`: o ranking dos anunciantes que a palavra encontrou (ou, no modo `pessoa`, das ofertas da página escolhida),
 * gravado quando o funil para em `aguardando`. A pessoa marca quem entra no funil (`escolhido`) e confirma; os marcados viram
 * `funil_concorrentes`. No modo `pessoa`, `anunciante_id` é o número da página (igual para todos), `nome` é o destino em linguagem
 * simples (`host/caminho`) e `page_url` leva à Biblioteca de Anúncios da página.
 */
export const funilCandidatos = pgTable(
  "funil_candidatos",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    funilId: uuid("funil_id").notNull().references(() => funis.id, { onDelete: "cascade" }),
    /** 1 é o primeiro do ranking. */
    posicao: integer("posicao").notNull(),
    /** O `pageId` da página que anuncia (modo `pessoa`: o da página escolhida, o mesmo em todos os candidatos). */
    anuncianteId: text("anunciante_id").notNull(),
    nome: text("nome").notNull(),
    pageUrl: text("page_url"),
    escolhido: boolean("escolhido").notNull().default(false),
    metricas: jsonb("metricas").$type<MetricasDoAnunciante>().notNull(),
    entrada: jsonb("entrada").$type<EntradaDoFunil>().notNull(),
    /** Os `pageId` que foram juntados a este por levarem ao mesmo domínio. */
    outrosAnunciantes: jsonb("outros_anunciantes").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
  },
  (t) => [unique("funil_candidatos_posicao_unica").on(t.funilId, t.posicao), index("funil_candidatos_funil_idx").on(t.funilId)],
)
