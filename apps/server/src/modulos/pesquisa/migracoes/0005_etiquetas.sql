CREATE TABLE "etiquetas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"espaco_id" uuid NOT NULL,
	"nome" text NOT NULL,
	"nome_prioridade" smallint DEFAULT 1 NOT NULL,
	"nome_manual" boolean DEFAULT false NOT NULL,
	"tipo" text,
	"tipo_manual" boolean DEFAULT false NOT NULL,
	"oculta" boolean DEFAULT false NOT NULL,
	"oculta_manual" boolean DEFAULT false NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "etiquetas" ADD CONSTRAINT "etiquetas_espaco_id_espacos_id_fk" FOREIGN KEY ("espaco_id") REFERENCES "public"."espacos"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "etiquetas_espaco_idx" ON "etiquetas" USING btree ("espaco_id");
--> statement-breakpoint
CREATE TABLE "etiqueta_chaves" (
	"espaco_id" uuid NOT NULL,
	"chave" text NOT NULL,
	"etiqueta_id" uuid NOT NULL,
	CONSTRAINT "etiqueta_chaves_espaco_id_chave_pk" PRIMARY KEY("espaco_id","chave")
);
--> statement-breakpoint
ALTER TABLE "etiqueta_chaves" ADD CONSTRAINT "etiqueta_chaves_espaco_id_espacos_id_fk" FOREIGN KEY ("espaco_id") REFERENCES "public"."espacos"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "etiqueta_chaves" ADD CONSTRAINT "etiqueta_chaves_etiqueta_id_etiquetas_id_fk" FOREIGN KEY ("etiqueta_id") REFERENCES "public"."etiquetas"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "etiqueta_chaves_etiqueta_idx" ON "etiqueta_chaves" USING btree ("etiqueta_id");
--> statement-breakpoint
ALTER TABLE "acompanhados" ADD COLUMN "etiqueta_id" uuid;
--> statement-breakpoint
ALTER TABLE "acompanhados" ADD CONSTRAINT "acompanhados_etiqueta_id_etiquetas_id_fk" FOREIGN KEY ("etiqueta_id") REFERENCES "public"."etiquetas"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "acompanhados_etiqueta_idx" ON "acompanhados" USING btree ("etiqueta_id");
--> statement-breakpoint
ALTER TABLE "perfis" ADD COLUMN "etiqueta_id" uuid;
--> statement-breakpoint
ALTER TABLE "perfis" ADD CONSTRAINT "perfis_etiqueta_id_etiquetas_id_fk" FOREIGN KEY ("etiqueta_id") REFERENCES "public"."etiquetas"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "perfis_etiqueta_idx" ON "perfis" USING btree ("etiqueta_id");
--> statement-breakpoint
ALTER TABLE "paginas_google" ADD COLUMN "etiqueta_id" uuid;
--> statement-breakpoint
ALTER TABLE "paginas_google" ADD CONSTRAINT "paginas_google_etiqueta_id_etiquetas_id_fk" FOREIGN KEY ("etiqueta_id") REFERENCES "public"."etiquetas"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "paginas_google_etiqueta_idx" ON "paginas_google" USING btree ("etiqueta_id");
--> statement-breakpoint
ALTER TABLE "pedidos" ADD COLUMN "etiqueta_id" uuid;
--> statement-breakpoint
ALTER TABLE "pedidos" ADD CONSTRAINT "pedidos_etiqueta_id_etiquetas_id_fk" FOREIGN KEY ("etiqueta_id") REFERENCES "public"."etiquetas"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "pedidos_etiqueta_idx" ON "pedidos" USING btree ("etiqueta_id");
