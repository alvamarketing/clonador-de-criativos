CREATE TABLE "clone_imagens" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"espaco_id" uuid NOT NULL,
	"clone_id" uuid NOT NULL,
	"lamina" integer NOT NULL,
	"status" text DEFAULT 'pendente' NOT NULL,
	"caminho" text,
	"texto" text DEFAULT '' NOT NULL,
	"modelo" text,
	"erro" text,
	"aprovada" boolean DEFAULT false NOT NULL,
	"usd" numeric(12, 6) DEFAULT '0' NOT NULL,
	"custo_unidade" text DEFAULT 'usd' NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "clone_imagens_unica" UNIQUE("clone_id","lamina")
);
--> statement-breakpoint
CREATE TABLE "clones" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"espaco_id" uuid NOT NULL,
	"publicacao_id" uuid NOT NULL,
	"marca_id" uuid NOT NULL,
	"status" text DEFAULT 'rascunho' NOT NULL,
	"gerador" text DEFAULT 'openrouter' NOT NULL,
	"qualidade" text DEFAULT 'padrao' NOT NULL,
	"proporcao" text DEFAULT '4:5' NOT NULL,
	"plano" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"erro" text,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "marcas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"espaco_id" uuid NOT NULL,
	"nome" text NOT NULL,
	"o_que_vende" text DEFAULT '' NOT NULL,
	"publico" text DEFAULT '' NOT NULL,
	"oferta" text DEFAULT '' NOT NULL,
	"tom" text DEFAULT '' NOT NULL,
	"cores" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "marcas_unica" UNIQUE("espaco_id","nome")
);
--> statement-breakpoint
CREATE TABLE "materiais" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"espaco_id" uuid NOT NULL,
	"marca_id" uuid NOT NULL,
	"nome" text NOT NULL,
	"tipo" text DEFAULT 'outro' NOT NULL,
	"caminho" text NOT NULL,
	"mime" text NOT NULL,
	"bytes" integer NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "clone_imagens" ADD CONSTRAINT "clone_imagens_espaco_id_espacos_id_fk" FOREIGN KEY ("espaco_id") REFERENCES "public"."espacos"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "clone_imagens" ADD CONSTRAINT "clone_imagens_clone_id_clones_id_fk" FOREIGN KEY ("clone_id") REFERENCES "public"."clones"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "clones" ADD CONSTRAINT "clones_espaco_id_espacos_id_fk" FOREIGN KEY ("espaco_id") REFERENCES "public"."espacos"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "clones" ADD CONSTRAINT "clones_publicacao_id_publicacoes_id_fk" FOREIGN KEY ("publicacao_id") REFERENCES "public"."publicacoes"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "clones" ADD CONSTRAINT "clones_marca_id_marcas_id_fk" FOREIGN KEY ("marca_id") REFERENCES "public"."marcas"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "marcas" ADD CONSTRAINT "marcas_espaco_id_espacos_id_fk" FOREIGN KEY ("espaco_id") REFERENCES "public"."espacos"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "materiais" ADD CONSTRAINT "materiais_espaco_id_espacos_id_fk" FOREIGN KEY ("espaco_id") REFERENCES "public"."espacos"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "materiais" ADD CONSTRAINT "materiais_marca_id_marcas_id_fk" FOREIGN KEY ("marca_id") REFERENCES "public"."marcas"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "clone_imagens_clone_idx" ON "clone_imagens" USING btree ("clone_id");
--> statement-breakpoint
CREATE INDEX "clones_publicacao_idx" ON "clones" USING btree ("publicacao_id");
--> statement-breakpoint
CREATE INDEX "materiais_marca_idx" ON "materiais" USING btree ("marca_id");
