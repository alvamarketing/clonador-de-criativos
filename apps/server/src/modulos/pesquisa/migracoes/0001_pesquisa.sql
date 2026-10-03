CREATE TABLE "pedido_anuncios" (
	"pedido_id" uuid NOT NULL,
	"publicacao_id" uuid NOT NULL,
	"posicao" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "pedido_anuncios_pedido_id_publicacao_id_pk" PRIMARY KEY("pedido_id","publicacao_id")
);
--> statement-breakpoint
CREATE TABLE "pedidos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"espaco_id" uuid NOT NULL,
	"tipo" text NOT NULL,
	"termo" text NOT NULL,
	"limite" integer NOT NULL,
	"incluir_videos" boolean DEFAULT true NOT NULL,
	"apenas_ativos" boolean DEFAULT true NOT NULL,
	"marca_id" uuid,
	"status" text DEFAULT 'coletando' NOT NULL,
	"erro" text,
	"estimativa_usd" numeric(10, 4),
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "perfis" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"espaco_id" uuid NOT NULL,
	"plataforma" text DEFAULT 'instagram' NOT NULL,
	"usuario" text NOT NULL,
	"nome" text,
	"seguidores" integer,
	"coletado_em" timestamp with time zone,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "perfis_unico" UNIQUE("espaco_id","plataforma","usuario")
);
--> statement-breakpoint
CREATE TABLE "publicacoes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"espaco_id" uuid NOT NULL,
	"perfil_id" uuid NOT NULL,
	"externo_id" text NOT NULL,
	"formato" text NOT NULL,
	"url" text,
	"publicado_em" timestamp with time zone,
	"legenda" text,
	"curtidas" integer,
	"comentarios" integer,
	"alcance" integer,
	"duracao_seg" integer,
	"slides" integer,
	"midia_caminho" text,
	"capa_caminho" text,
	"laminas_caminhos" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"status_leitura" text DEFAULT 'pendente' NOT NULL,
	"leitura" jsonb,
	"nota" integer,
	"classificacao" jsonb,
	"rotulos" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"anuncio" jsonb,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "publicacoes_unica" UNIQUE("perfil_id","externo_id")
);
--> statement-breakpoint
ALTER TABLE "pedido_anuncios" ADD CONSTRAINT "pedido_anuncios_pedido_id_pedidos_id_fk" FOREIGN KEY ("pedido_id") REFERENCES "public"."pedidos"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "pedido_anuncios" ADD CONSTRAINT "pedido_anuncios_publicacao_id_publicacoes_id_fk" FOREIGN KEY ("publicacao_id") REFERENCES "public"."publicacoes"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "pedidos" ADD CONSTRAINT "pedidos_espaco_id_espacos_id_fk" FOREIGN KEY ("espaco_id") REFERENCES "public"."espacos"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "perfis" ADD CONSTRAINT "perfis_espaco_id_espacos_id_fk" FOREIGN KEY ("espaco_id") REFERENCES "public"."espacos"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "publicacoes" ADD CONSTRAINT "publicacoes_espaco_id_espacos_id_fk" FOREIGN KEY ("espaco_id") REFERENCES "public"."espacos"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "publicacoes" ADD CONSTRAINT "publicacoes_perfil_id_perfis_id_fk" FOREIGN KEY ("perfil_id") REFERENCES "public"."perfis"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "pedidos_criado_idx" ON "pedidos" USING btree ("criado_em");
--> statement-breakpoint
CREATE INDEX "publicacoes_perfil_idx" ON "publicacoes" USING btree ("perfil_id");
