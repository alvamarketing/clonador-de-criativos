CREATE TABLE "buscas_google" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"espaco_id" uuid NOT NULL,
	"termo" text NOT NULL,
	"pais" text NOT NULL,
	"idioma" text NOT NULL,
	"resultados" integer NOT NULL,
	"com_anuncios" boolean DEFAULT true NOT NULL,
	"marca_id" uuid,
	"status" text DEFAULT 'buscando' NOT NULL,
	"erro" text,
	"estimativa_usd" numeric(10, 4),
	"anuncios_pagos" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"sintese_status" text DEFAULT 'nenhuma' NOT NULL,
	"sintese" jsonb,
	"sintese_erro" text,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "buscas_google" ADD CONSTRAINT "buscas_google_espaco_id_espacos_id_fk" FOREIGN KEY ("espaco_id") REFERENCES "public"."espacos"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "buscas_google_criado_idx" ON "buscas_google" USING btree ("criado_em");
--> statement-breakpoint
CREATE TABLE "paginas_google" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"busca_id" uuid NOT NULL,
	"posicao" integer NOT NULL,
	"url" text NOT NULL,
	"dominio" text NOT NULL,
	"titulo" text DEFAULT '' NOT NULL,
	"trecho" text DEFAULT '' NOT NULL,
	"tipo" text,
	"tipo_confianca" real,
	"escolhida" boolean DEFAULT false NOT NULL,
	"status_leitura" text DEFAULT 'nao_lida' NOT NULL,
	"erro" text,
	"texto" text,
	"links" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"leitura" jsonb,
	"classificacao" jsonb,
	"rotulos" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "paginas_google" ADD CONSTRAINT "paginas_google_busca_id_buscas_google_id_fk" FOREIGN KEY ("busca_id") REFERENCES "public"."buscas_google"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "paginas_google" ADD CONSTRAINT "paginas_google_unica" UNIQUE ("busca_id", "url");
--> statement-breakpoint
CREATE INDEX "paginas_google_busca_idx" ON "paginas_google" USING btree ("busca_id");
