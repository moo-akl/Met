import { pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

/** Durable workspace-wide app metadata such as the current store listing title. */
export const appMetadataTable = pgTable("app_metadata", {
  key: text("metadata_key").primaryKey(),
  value: text("metadata_value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

export const insertAppMetadataSchema = createInsertSchema(appMetadataTable).omit({
  updatedAt: true,
});

export type InsertAppMetadata = z.infer<typeof insertAppMetadataSchema>;
export type AppMetadata = typeof appMetadataTable.$inferSelect;
