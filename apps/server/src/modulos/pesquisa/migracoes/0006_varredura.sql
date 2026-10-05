ALTER TABLE "buscas_google" ADD COLUMN "tira_ruido" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
ALTER TABLE "paginas_google" ADD COLUMN "precos" jsonb DEFAULT '[]'::jsonb NOT NULL;
--> statement-breakpoint
ALTER TABLE "paginas_google" ADD COLUMN "sinal_de_compra" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
ALTER TABLE "paginas_google" ADD COLUMN "varrida_em" timestamp with time zone;
