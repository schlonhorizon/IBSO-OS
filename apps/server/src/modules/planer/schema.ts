import type {
  LegacyPlanInput,
  PlanInput,
  PlanTotals,
  Progress,
  ProgressCategory,
  ProgressSource,
} from "@ibso/shared/planer";
import type { SaveSnapshot } from "@ibso/shared/savegame";
import { sql } from "drizzle-orm";
import {
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
import { profiles } from "../../db/schema.ts";

const utcNow = sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`;

export const gameProgress = sqliteTable(
  "game_progress",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    category: text("category").$type<ProgressCategory>().notNull(),
    entryKey: text("entry_key").notNull(),
    gameId: text("game_id"),
    enabled: integer("enabled", { mode: "boolean" }).notNull(),
    source: text("source").$type<ProgressSource>().notNull(),
    updatedBy: integer("updated_by")
      .notNull()
      .references(() => profiles.id),
    updatedAt: text("updated_at").notNull().default(utcNow),
  },
  (table) => [
    uniqueIndex("game_progress_entry_unique").on(
      table.category,
      table.entryKey,
    ),
  ],
);

export const saveState = sqliteTable("planer_save_state", {
  id: integer("id").primaryKey(),
  archiveId: integer("archive_id").notNull(),
  uploadedBy: integer("uploaded_by")
    .notNull()
    .references(() => profiles.id),
  uploadedAt: text("uploaded_at").notNull(),
  savedAt: text("saved_at").notNull(),
  snapshot: text("snapshot", { mode: "json" }).$type<SaveSnapshot>().notNull(),
});

export const plans = sqliteTable("plans", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  createdBy: integer("created_by")
    .notNull()
    .references(() => profiles.id),
  createdAt: text("created_at").notNull().default(utcNow),
  input: text("input", { mode: "json" })
    .$type<PlanInput | LegacyPlanInput>()
    .notNull(),
  progress: text("progress", { mode: "json" }).$type<Progress>().notNull(),
  totals: text("totals", { mode: "json" }).$type<PlanTotals>().notNull(),
});
