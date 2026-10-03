ALTER TABLE "clone_imagens" ADD COLUMN "custo_unidade" text DEFAULT 'usd' NOT NULL;--> statement-breakpoint
ALTER TABLE "clones" ADD COLUMN "gerador" text DEFAULT 'gemini' NOT NULL;--> statement-breakpoint
ALTER TABLE "custos" ADD COLUMN "creditos" numeric(12, 2);