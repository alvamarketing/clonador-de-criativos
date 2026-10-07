CREATE TABLE "gosto_arquivos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"espaco_id" uuid NOT NULL,
	"nome" text NOT NULL,
	"tamanho_bytes" integer NOT NULL,
	"importado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"periodo_inicio" timestamp with time zone,
	"periodo_fim" timestamp with time zone,
	"itens_total" integer DEFAULT 0 NOT NULL,
	"itens_novos" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "gosto_contas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"espaco_id" uuid NOT NULL,
	"usuario" text NOT NULL,
	"nome" text,
	"seguidores" integer,
	"seguidores_em" timestamp with time zone,
	"seguidores_status" text,
	"empresa" boolean,
	"verificada" boolean,
	"privada" boolean,
	"categoria" text,
	"contagens" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"pontos" numeric(10, 2) DEFAULT '0' NOT NULL,
	"ultima_interacao" timestamp with time zone,
	"sugestao" text,
	"sugestao_motivos" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"decisao" text,
	"decidida_em" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "gosto_itens" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"espaco_id" uuid NOT NULL,
	"conta_id" uuid NOT NULL,
	"tipo" text NOT NULL,
	"formato" text NOT NULL,
	"url" text NOT NULL,
	"interagiu_em" timestamp with time zone NOT NULL,
	"legenda" text DEFAULT '' NOT NULL,
	"hashtags" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"classificacao" jsonb,
	"classificado_em" timestamp with time zone,
	"classificando_em" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "gosto_arquivos" ADD CONSTRAINT "gosto_arquivos_espaco_id_espacos_id_fk" FOREIGN KEY ("espaco_id") REFERENCES "public"."espacos"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "gosto_contas" ADD CONSTRAINT "gosto_contas_espaco_id_espacos_id_fk" FOREIGN KEY ("espaco_id") REFERENCES "public"."espacos"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "gosto_itens" ADD CONSTRAINT "gosto_itens_espaco_id_espacos_id_fk" FOREIGN KEY ("espaco_id") REFERENCES "public"."espacos"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "gosto_itens" ADD CONSTRAINT "gosto_itens_conta_id_gosto_contas_id_fk" FOREIGN KEY ("conta_id") REFERENCES "public"."gosto_contas"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "gosto_arquivos_espaco_idx" ON "gosto_arquivos" USING btree ("espaco_id","importado_em");
--> statement-breakpoint
CREATE UNIQUE INDEX "gosto_contas_usuario_unico" ON "gosto_contas" USING btree ("espaco_id","usuario");
--> statement-breakpoint
CREATE UNIQUE INDEX "gosto_itens_unico" ON "gosto_itens" USING btree ("espaco_id","tipo","url");
--> statement-breakpoint
CREATE INDEX "gosto_itens_conta_idx" ON "gosto_itens" USING btree ("conta_id");
