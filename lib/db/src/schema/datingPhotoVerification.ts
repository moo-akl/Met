import { sql } from "drizzle-orm";
import { createInsertSchema } from "drizzle-zod";
import {
  index,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

export const datingPhotoVerificationRequestsTable = pgTable(
  "dating_photo_verification_requests",
  {
    id: serial("id").primaryKey(),
    uid: text("uid").notNull(),
    status: text("status")
      .$type<"pending" | "approved" | "rejected" | "cancelled" | "stale">()
      .notNull()
      .default("pending"),
    evidenceObjectPath: text("evidence_object_path"),
    photoFingerprint: text("photo_fingerprint").notNull(),
    decisionNote: text("decision_note"),
    decidedBy: text("decided_by"),
    submittedAt: timestamp("submitted_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    evidenceDeletedAt: timestamp("evidence_deleted_at", { withTimezone: true }),
  },
  (table) => ({
    uidSubmittedIdx: index("dating_photo_verification_uid_submitted_idx").on(
      table.uid,
      table.submittedAt,
    ),
    statusSubmittedIdx: index(
      "dating_photo_verification_status_submitted_idx",
    ).on(table.status, table.submittedAt),
    onePendingRequestPerUser: uniqueIndex(
      "dating_photo_verification_one_pending_per_user",
    )
      .on(table.uid)
      .where(sql`${table.status} = 'pending'`),
  }),
);

export const insertDatingPhotoVerificationRequestSchema = createInsertSchema(
  datingPhotoVerificationRequestsTable,
).omit({ id: true, submittedAt: true, decidedAt: true, evidenceDeletedAt: true });

export type DatingPhotoVerificationRequest =
  typeof datingPhotoVerificationRequestsTable.$inferSelect;
export type InsertDatingPhotoVerificationRequest =
  typeof datingPhotoVerificationRequestsTable.$inferInsert;
