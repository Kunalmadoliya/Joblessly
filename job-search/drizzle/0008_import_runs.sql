ALTER TYPE "public"."run_kind" ADD VALUE 'import';--> statement-breakpoint
ALTER TABLE "crawl_jobs" ADD COLUMN "idempotency_key" text;--> statement-breakpoint
ALTER TABLE "crawl_jobs" ADD COLUMN "credit_key" text;--> statement-breakpoint
ALTER TABLE "crawl_jobs" ADD CONSTRAINT "crawl_jobs_idempotency_key_unique" UNIQUE("idempotency_key");