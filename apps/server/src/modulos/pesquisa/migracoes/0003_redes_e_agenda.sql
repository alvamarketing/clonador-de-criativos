CREATE TABLE "acompanhados" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"espaco_id" uuid NOT NULL,
	"nome" text NOT NULL,
	"foto_caminho" text,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "acompanhados" ADD CONSTRAINT "acompanhados_espaco_id_espacos_id_fk" FOREIGN KEY ("espaco_id") REFERENCES "public"."espacos"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "perfis" ADD COLUMN "acompanhado_id" uuid;
--> statement-breakpoint
ALTER TABLE "perfis" ADD COLUMN "foto_caminho" text;
--> statement-breakpoint
ALTER TABLE "perfis" ADD COLUMN "seguidores_em" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "perfis" ADD CONSTRAINT "perfis_acompanhado_id_acompanhados_id_fk" FOREIGN KEY ("acompanhado_id") REFERENCES "public"."acompanhados"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "perfis_acompanhado_idx" ON "perfis" USING btree ("acompanhado_id");
--> statement-breakpoint
ALTER TABLE "publicacoes" ADD COLUMN "seguidores_na_coleta" integer;
--> statement-breakpoint
CREATE TABLE "agendas" (
	"acompanhado_id" uuid PRIMARY KEY NOT NULL,
	"intervalo_dias" integer NOT NULL,
	"limite_por_conta" integer DEFAULT 10 NOT NULL,
	"ativa" boolean DEFAULT true NOT NULL,
	"proxima_em" timestamp with time zone NOT NULL,
	"ultima_em" timestamp with time zone,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "agendas" ADD CONSTRAINT "agendas_acompanhado_id_acompanhados_id_fk" FOREIGN KEY ("acompanhado_id") REFERENCES "public"."acompanhados"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
INSERT INTO "acompanhados" ("id", "espaco_id", "nome", "criado_em") SELECT "id", "espaco_id", coalesce("nome", "usuario"), "criado_em" FROM "perfis" WHERE "plataforma" <> 'meta_ads';
--> statement-breakpoint
UPDATE "perfis" SET "acompanhado_id" = "id" WHERE "plataforma" <> 'meta_ads';
