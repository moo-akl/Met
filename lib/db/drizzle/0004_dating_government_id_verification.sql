CREATE TABLE IF NOT EXISTS "dating_government_id_verification_requests" (
  "id" serial PRIMARY KEY NOT NULL,
  "uid" text NOT NULL,
  "status" text DEFAULT 'pending' NOT NULL,
  "evidence_object_path" text,
  "profile_fingerprint" text NOT NULL,
  "decision_note" text,
  "decided_by" text,
  "submitted_at" timestamp with time zone DEFAULT now() NOT NULL,
  "decided_at" timestamp with time zone,
  "evidence_deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "dating_gov_id_uid_submitted_idx"
  ON "dating_government_id_verification_requests" USING btree ("uid", "submitted_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "dating_gov_id_status_submitted_idx"
  ON "dating_government_id_verification_requests" USING btree ("status", "submitted_at");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "dating_gov_id_one_pending_per_user"
  ON "dating_government_id_verification_requests" USING btree ("uid")
  WHERE "dating_government_id_verification_requests"."status" = 'pending';
