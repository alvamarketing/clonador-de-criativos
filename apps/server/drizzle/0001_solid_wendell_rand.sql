CREATE TABLE "segredos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"espaco_id" uuid NOT NULL,
	"provedor" text NOT NULL,
	"valor_cifrado" text NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "segredos_unico" UNIQUE("espaco_id","provedor")
);
--> statement-breakpoint
ALTER TABLE "publicacoes" ADD COLUMN "classificacao" jsonb;--> statement-breakpoint
ALTER TABLE "segredos" ADD CONSTRAINT "segredos_espaco_id_espacos_id_fk" FOREIGN KEY ("espaco_id") REFERENCES "public"."espacos"("id") ON DELETE no action ON UPDATE no action;