ALTER TABLE "emails" ADD COLUMN "ai_body" text;--> statement-breakpoint
ALTER TABLE "user_profiles" ADD COLUMN "email_style" jsonb;--> statement-breakpoint
ALTER TABLE "user_profiles" ADD COLUMN "style_learned" jsonb;