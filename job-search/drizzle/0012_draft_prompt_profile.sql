ALTER TABLE "emails" ADD COLUMN "used_facts" jsonb;--> statement-breakpoint
ALTER TABLE "emails" ADD COLUMN "skipped_because_missing" jsonb;--> statement-breakpoint
ALTER TABLE "user_profiles" ADD COLUMN "phone" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "user_profiles" ADD COLUMN "city" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "user_profiles" ADD COLUMN "current_job" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "user_profiles" ADD COLUMN "portfolio_url" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "user_profiles" ADD COLUMN "skills" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "user_profiles" ADD COLUMN "candidate_type" text DEFAULT '' NOT NULL;