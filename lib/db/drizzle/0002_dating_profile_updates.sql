ALTER TABLE "dating_profiles"
  ADD COLUMN IF NOT EXISTS "prompts" jsonb DEFAULT '[]'::jsonb NOT NULL;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "dating_profile_photos" (
  "id" text PRIMARY KEY NOT NULL,
  "uid" text NOT NULL,
  "photo_url" text NOT NULL,
  "object_path" text NOT NULL,
  "position" integer DEFAULT 0 NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "dating_profile_photos_uid_idx"
  ON "dating_profile_photos" USING btree ("uid");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "dating_profile_photos_uid_position_uniq"
  ON "dating_profile_photos" USING btree ("uid", "position");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "dating_nearby_notices" (
  "uid_a" text NOT NULL,
  "uid_b" text NOT NULL,
  "last_sent_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "dating_nearby_notices_pair_uniq"
  ON "dating_nearby_notices" USING btree ("uid_a", "uid_b");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "dating_nearby_notices_uid_a_idx"
  ON "dating_nearby_notices" USING btree ("uid_a");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "dating_nearby_notices_uid_b_idx"
  ON "dating_nearby_notices" USING btree ("uid_b");
