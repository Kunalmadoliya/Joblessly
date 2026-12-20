CREATE TABLE "contact_outreach_log" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"address" text NOT NULL,
	"contact_id" uuid,
	"user_id" text NOT NULL,
	"email_id" uuid,
	"sent_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "suppression_list" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"email" text NOT NULL,
	"reason" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "emails" ADD COLUMN "kind" text DEFAULT 'manual' NOT NULL;--> statement-breakpoint
ALTER TABLE "emails" ADD COLUMN "bounced_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "user_profiles" ADD COLUMN "automation_paused_until" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "user_profiles" ADD COLUMN "automation_pause_reason" text;--> statement-breakpoint
ALTER TABLE "user_profiles" ADD COLUMN "next_automated_send_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "contact_outreach_log" ADD CONSTRAINT "contact_outreach_log_contact_id_contacts_id_fk" FOREIGN KEY ("contact_id") REFERENCES "public"."contacts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contact_outreach_log" ADD CONSTRAINT "contact_outreach_log_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contact_outreach_log" ADD CONSTRAINT "contact_outreach_log_email_id_emails_id_fk" FOREIGN KEY ("email_id") REFERENCES "public"."emails"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "suppression_list" ADD CONSTRAINT "suppression_list_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "outreach_log_address_idx" ON "contact_outreach_log" USING btree ("address","sent_at");--> statement-breakpoint
CREATE UNIQUE INDEX "outreach_log_email_uq" ON "contact_outreach_log" USING btree ("email_id");--> statement-breakpoint
CREATE UNIQUE INDEX "suppression_user_email_uq" ON "suppression_list" USING btree ("user_id","email");