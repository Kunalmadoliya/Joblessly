ALTER TYPE "public"."resume_status" ADD VALUE 'checking';--> statement-breakpoint
ALTER TYPE "public"."resume_status" ADD VALUE 'invalid_file';--> statement-breakpoint
ALTER TYPE "public"."resume_status" ADD VALUE 'no_text';--> statement-breakpoint
ALTER TYPE "public"."resume_status" ADD VALUE 'not_resume';--> statement-breakpoint
ALTER TYPE "public"."resume_status" ADD VALUE 'needs_confirmation';--> statement-breakpoint
ALTER TABLE "resumes" ADD COLUMN "doc_type" text;--> statement-breakpoint
ALTER TABLE "resumes" ADD COLUMN "gate_confidence" real;--> statement-breakpoint
ALTER TABLE "resumes" ADD COLUMN "gate_reason" text;--> statement-breakpoint
ALTER TABLE "resumes" ADD COLUMN "override_used" boolean DEFAULT false NOT NULL;