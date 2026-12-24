CREATE TABLE IF NOT EXISTS "dating_photo_verification_requests" (
	"id" serial PRIMARY KEY NOT NULL,
	"uid" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"evidence_object_path" text,
	"photo_fingerprint" text NOT NULL,
	"decision_note" text,
	"decided_by" text,
	"submitted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"decided_at" timestamp with time zone,
	"evidence_deleted_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "dating_profiles" ADD COLUMN IF NOT EXISTS "bio" text;--> statement-breakpoint
ALTER TABLE "reviews" ADD COLUMN IF NOT EXISTS "reviewer_trust_score" integer DEFAULT 100 NOT NULL;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "dating_photo_verification_uid_submitted_idx" ON "dating_photo_verification_requests" USING btree ("uid","submitted_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "dating_photo_verification_status_submitted_idx" ON "dating_photo_verification_requests" USING btree ("status","submitted_at");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "dating_photo_verification_one_pending_per_user" ON "dating_photo_verification_requests" USING btree ("uid") WHERE "dating_photo_verification_requests"."status" = 'pending';