CREATE TABLE "funil_concorrentes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"funil_id" uuid NOT NULL,
	"dominio" text NOT NULL,
	"posicao" integer NOT NULL,
	"pagina_id" uuid,
	"pedido_id" uuid,
	"ordem" integer NOT NULL,
	CONSTRAINT "funil_concorrentes_dominio_unico" UNIQUE("funil_id","dominio"),
	CONSTRAINT "funil_concorrentes_ordem_unica" UNIQUE("funil_id","ordem")
);
--> statement-breakpoint
CREATE TABLE "funis" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"espaco_id" uuid NOT NULL,
	"termo" text NOT NULL,
	"pais" text NOT NULL,
	"opcoes" jsonb NOT NULL,
	"estado" text DEFAULT 'criado' NOT NULL,
	"etapa" text,
	"erro" text,
	"busca_id" uuid,
	"estimativa_usd" numeric(10, 4),
	"sintese" jsonb,
	"sintese_status" text DEFAULT 'nenhuma' NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"concluido_em" timestamp with time zone,
	"gasto_fora_usd" numeric(12, 6) DEFAULT '0' NOT NULL
);
--> statement-breakpoint
ALTER TABLE "funil_concorrentes" ADD CONSTRAINT "funil_concorrentes_funil_id_funis_id_fk" FOREIGN KEY ("funil_id") REFERENCES "public"."funis"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "funis" ADD CONSTRAINT "funis_espaco_id_espacos_id_fk" FOREIGN KEY ("espaco_id") REFERENCES "public"."espacos"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "funil_concorrentes_funil_idx" ON "funil_concorrentes" USING btree ("funil_id");
--> statement-breakpoint
CREATE INDEX "funis_espaco_criado_idx" ON "funis" USING btree ("espaco_id","criado_em");
--> statement-breakpoint
CREATE UNIQUE INDEX "funis_um_em_andamento" ON "funis" USING btree ("espaco_id") WHERE "estado" in ('criado', 'buscando', 'varrendo', 'lendo', 'anuncios', 'sintetizando');
