import {
  boolean,
  date,
  doublePrecision,
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

/**
 * Dating is a separate, explicit opt-in relationship surface. Birth dates are
 * private server-side inputs used only for adult eligibility and age filters.
 */
export const datingProfilesTable = pgTable(
  "dating_profiles",
  {
    uid: text("uid").primaryKey(),
    birthDate: date("birth_date", { mode: "string" }).notNull(),
    gender: text("gender").notNull(),
    interestedIn: text("interested_in").array().notNull(),
    minAge: integer("min_age").notNull().default(18),
    maxAge: integer("max_age").notNull().default(99),
    maxDistanceKm: integer("max_distance_km").notNull().default(50),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => ({
    activeIdx: index("dating_profiles_active_idx").on(table.isActive),
  }),
);

/**
 * Dating-only foreground location. Coordinates are rounded by the API before
 * storage and expire quickly; Ghost Mode / ordinary presence never controls it.
 */
export const datingPresenceTable = pgTable(
  "dating_presence",
  {
    uid: text("uid").primaryKey(),
    lat: doublePrecision("lat").notNull(),
    lng: doublePrecision("lng").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (table) => ({
    expiresIdx: index("dating_presence_expires_idx").on(table.expiresAt),
  }),
);

export const datingSwipesTable = pgTable(
  "dating_swipes",
  {
    id: serial("id").primaryKey(),
    actorUid: text("actor_uid").notNull(),
    targetUid: text("target_uid").notNull(),
    direction: text("direction").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => ({
    actorTargetUniq: uniqueIndex("dating_swipes_actor_target_uniq").on(
      table.actorUid,
      table.targetUid,
    ),
    actorIdx: index("dating_swipes_actor_idx").on(table.actorUid),
    targetIdx: index("dating_swipes_target_idx").on(table.targetUid),
  }),
);

/**
 * Server-owned audit events for paid Dating perks. The same table records
 * rewind usage and short-lived profile spotlights without trusting the client.
 */
export const datingEntitlementEventsTable = pgTable(
  "dating_entitlement_events",
  {
    id: serial("id").primaryKey(),
    userUid: text("user_uid").notNull(),
    eventType: text("event_type")
      .$type<"pass_rewind" | "spotlight">()
      .notNull(),
    targetUid: text("target_uid"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
  },
  (table) => ({
    userTypeCreatedIdx: index("dating_entitlement_user_type_created_idx").on(
      table.userUid,
      table.eventType,
      table.createdAt,
    ),
    spotlightExpiryIdx: index("dating_entitlement_spotlight_expiry_idx").on(
      table.eventType,
      table.expiresAt,
    ),
  }),
);

export const datingMatchesTable = pgTable(
  "dating_matches",
  {
    id: serial("id").primaryKey(),
    uidA: text("uid_a").notNull(),
    uidB: text("uid_b").notNull(),
    status: text("status").notNull().default("active"),
    matchedAt: timestamp("matched_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    endedAt: timestamp("ended_at", { withTimezone: true }),
  },
  (table) => ({
    pairUniq: uniqueIndex("dating_matches_pair_uniq").on(table.uidA, table.uidB),
    uidAStatusIdx: index("dating_matches_uid_a_status_idx").on(
      table.uidA,
      table.status,
    ),
    uidBStatusIdx: index("dating_matches_uid_b_status_idx").on(
      table.uidB,
      table.status,
    ),
  }),
);

export const datingBlocksTable = pgTable(
  "dating_blocks",
  {
    id: serial("id").primaryKey(),
    blockerUid: text("blocker_uid").notNull(),
    blockedUid: text("blocked_uid").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => ({
    pairUniq: uniqueIndex("dating_blocks_pair_uniq").on(
      table.blockerUid,
      table.blockedUid,
    ),
    blockedIdx: index("dating_blocks_blocked_idx").on(table.blockedUid),
  }),
);

export const insertDatingProfileSchema = createInsertSchema(
  datingProfilesTable,
).omit({
  createdAt: true,
  updatedAt: true,
});

export type InsertDatingProfile = z.infer<typeof insertDatingProfileSchema>;
export type DatingProfile = typeof datingProfilesTable.$inferSelect;
export type DatingPresence = typeof datingPresenceTable.$inferSelect;
export type DatingSwipe = typeof datingSwipesTable.$inferSelect;
export type DatingEntitlementEvent = typeof datingEntitlementEventsTable.$inferSelect;
export type DatingMatch = typeof datingMatchesTable.$inferSelect;
export type DatingBlock = typeof datingBlocksTable.$inferSelect;
