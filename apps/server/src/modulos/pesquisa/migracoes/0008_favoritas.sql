ALTER TABLE "etiquetas" ADD COLUMN "favorita" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
ALTER TABLE "etiquetas" ADD COLUMN "favorita_manual" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
UPDATE "etiquetas" SET "favorita" = true WHERE EXISTS (SELECT 1 FROM "acompanhados" WHERE "acompanhados"."etiqueta_id" = "etiquetas"."id");
