ALTER TABLE "emails" ADD COLUMN "regenerations" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "entitlements" ADD COLUMN "extra_draft" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "entitlements" ADD COLUMN "extra_scan" integer DEFAULT 0 NOT NULL;