ALTER TABLE "buscas_google" ADD COLUMN "modelo" jsonb;
--> statement-breakpoint
ALTER TABLE "buscas_google" ADD COLUMN "modelo_status" text DEFAULT 'nenhum' NOT NULL;
--> statement-breakpoint
ALTER TABLE "buscas_google" ADD COLUMN "modelo_erro" text;
