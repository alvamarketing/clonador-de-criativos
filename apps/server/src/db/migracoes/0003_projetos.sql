ALTER TABLE "espacos" ADD COLUMN IF NOT EXISTS "arquivado_em" timestamp with time zone;
--> statement-breakpoint
UPDATE "espacos" SET "nome" = 'Meu primeiro projeto' WHERE "id" = '00000000-0000-0000-0000-000000000001' AND "nome" = 'Meu espaço';
