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

export const datingGovernmentIdVerificationRequestsTable = pgTable(
  "dating_government_id_verification_requests",
  {
    id: serial("id").primaryKey(),
    uid: text("uid").notNull(),
    status: text("status")
      .$type<"pending" | "approved" | "rejected" | "cancelled" | "stale">()
      .notNull()
      .default("pending"),
    evidenceObjectPath: text("evidence_object_path"),
    profileFingerprint: text("profile_fingerprint").notNull(),
    decisionNote: text("decision_note"),
    decidedBy: text("decided_by"),
    submittedAt: timestamp("submitted_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    evidenceDeletedAt: timestamp("evidence_deleted_at", { withTimezone: true }),
  },
  (table) => ({
    uidSubmittedIdx: index("dating_gov_id_uid_submitted_idx").on(
      table.uid,
      table.submittedAt,
    ),
    statusSubmittedIdx: index("dating_gov_id_status_submitted_idx").on(
      table.status,
      table.submittedAt,
    ),
    onePendingRequestPerUser: uniqueIndex("dating_gov_id_one_pending_per_user")
      .on(table.uid)
      .where(sql`${table.status} = 'pending'`),
  }),
);

export const insertDatingGovernmentIdVerificationRequestSchema =
  createInsertSchema(datingGovernmentIdVerificationRequestsTable).omit({
    id: true,
    submittedAt: true,
    decidedAt: true,
    evidenceDeletedAt: true,
  });

export type DatingGovernmentIdVerificationRequest =
  typeof datingGovernmentIdVerificationRequestsTable.$inferSelect;
export type InsertDatingGovernmentIdVerificationRequest =
  typeof datingGovernmentIdVerificationRequestsTable.$inferInsert;
