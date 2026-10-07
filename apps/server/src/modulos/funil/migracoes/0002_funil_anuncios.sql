-- Funil 1.1.0: o modo "anuncios" (o funil parte dos anúncios da Meta que a palavra encontra).
-- Escrita à mão e idempotente: rodar duas vezes dá no mesmo que rodar uma.
ALTER TABLE "funis" ADD COLUMN IF NOT EXISTS "pedido_id" uuid;
--> statement-breakpoint
ALTER TABLE "funis" ADD COLUMN IF NOT EXISTS "busca_cruzamento_id" uuid;
--> statement-breakpoint
ALTER TABLE "funil_concorrentes" ADD COLUMN IF NOT EXISTS "candidato_id" uuid;
--> statement-breakpoint
ALTER TABLE "funil_concorrentes" ADD COLUMN IF NOT EXISTS "google" jsonb;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "funil_candidatos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"funil_id" uuid NOT NULL,
	"posicao" integer NOT NULL,
	"anunciante_id" text NOT NULL,
	"nome" text NOT NULL,
	"page_url" text,
	"escolhido" boolean DEFAULT false NOT NULL,
	"metricas" jsonb NOT NULL,
	"entrada" jsonb NOT NULL,
	"outros_anunciantes" jsonb DEFAULT '[]'::jsonb NOT NULL,
	CONSTRAINT "funil_candidatos_posicao_unica" UNIQUE("funil_id","posicao"),
	CONSTRAINT "funil_candidatos_funil_id_funis_id_fk" FOREIGN KEY ("funil_id") REFERENCES "public"."funis"("id") ON DELETE cascade ON UPDATE no action
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "funil_candidatos_funil_idx" ON "funil_candidatos" USING btree ("funil_id");
--> statement-breakpoint
DROP INDEX IF EXISTS "funis_um_em_andamento";
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "funis_um_em_andamento" ON "funis" USING btree ("espaco_id") WHERE "estado" in ('criado', 'colhendo', 'escolhendo', 'aguardando', 'buscando', 'varrendo', 'lendo', 'anuncios', 'cruzando', 'sintetizando');
