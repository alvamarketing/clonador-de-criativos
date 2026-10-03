ALTER TABLE "clones" ALTER COLUMN "gerador" SET DEFAULT 'openrouter';--> statement-breakpoint
UPDATE "clones" SET "gerador" = 'openrouter' WHERE "gerador" = 'gemini';
