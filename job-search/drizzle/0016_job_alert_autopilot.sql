CREATE TYPE "public"."job_posting_status" AS ENUM('new', 'skipped', 'enriching', 'ready', 'drafted', 'sent', 'failed');--> statement-breakpoint
CREATE TABLE "autopilot_settings" (
	"user_id" text PRIMARY KEY NOT NULL,
	"enabled" boolean DEFAULT false NOT NULL,
	"mode" text DEFAULT 'review' NOT NULL,
	"portals" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"daily_cap" integer DEFAULT 10 NOT NULL,
	"min_score" integer DEFAULT 50 NOT NULL,
	"quiet_start" integer DEFAULT 22 NOT NULL,
	"quiet_end" integer DEFAULT 8 NOT NULL,
	"experience_years" integer,
	"salary_floor" integer,
	"locations" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "job_alert_sources" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"portal" text NOT NULL,
	"gmail_message_id" text NOT NULL,
	"jobs_found" integer DEFAULT 0 NOT NULL,
	"parsed_by" text DEFAULT 'none' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "job_postings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"source_id" uuid,
	"portal" text NOT NULL,
	"role" text NOT NULL,
	"company_name" text NOT NULL,
	"location" text DEFAULT '' NOT NULL,
	"salary_min" integer,
	"salary_max" integer,
	"salary_period" text,
	"experience_min" integer,
	"experience_max" integer,
	"job_url" text,
	"dedupe_hash" text NOT NULL,
	"status" "job_posting_status" DEFAULT 'new' NOT NULL,
	"status_reason" text,
	"match_score" integer DEFAULT 0 NOT NULL,
	"company_id" uuid,
	"email_id" uuid,
	"site_credit" text,
	"draft_credit" text,
	"processed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "autopilot_settings" ADD CONSTRAINT "autopilot_settings_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_alert_sources" ADD CONSTRAINT "job_alert_sources_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_postings" ADD CONSTRAINT "job_postings_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_postings" ADD CONSTRAINT "job_postings_source_id_job_alert_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."job_alert_sources"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_postings" ADD CONSTRAINT "job_postings_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_postings" ADD CONSTRAINT "job_postings_email_id_emails_id_fk" FOREIGN KEY ("email_id") REFERENCES "public"."emails"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "job_alert_sources_user_msg_uq" ON "job_alert_sources" USING btree ("user_id","gmail_message_id");--> statement-breakpoint
CREATE UNIQUE INDEX "job_postings_user_hash_uq" ON "job_postings" USING btree ("user_id","dedupe_hash");--> statement-breakpoint
CREATE INDEX "job_postings_user_status_idx" ON "job_postings" USING btree ("user_id","status","created_at");--> statement-breakpoint
CREATE INDEX "job_postings_user_processed_idx" ON "job_postings" USING btree ("user_id","processed_at");