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
ALTER TABLE "publicacoes" ADD COLUMN "anuncio" jsonb;--> statement-breakpoint
ALTER TABLE "pedido_anuncios" ADD CONSTRAINT "pedido_anuncios_pedido_id_pedidos_id_fk" FOREIGN KEY ("pedido_id") REFERENCES "public"."pedidos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pedido_anuncios" ADD CONSTRAINT "pedido_anuncios_publicacao_id_publicacoes_id_fk" FOREIGN KEY ("publicacao_id") REFERENCES "public"."publicacoes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pedidos" ADD CONSTRAINT "pedidos_espaco_id_espacos_id_fk" FOREIGN KEY ("espaco_id") REFERENCES "public"."espacos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pedidos" ADD CONSTRAINT "pedidos_marca_id_marcas_id_fk" FOREIGN KEY ("marca_id") REFERENCES "public"."marcas"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "pedidos_criado_idx" ON "pedidos" USING btree ("criado_em");