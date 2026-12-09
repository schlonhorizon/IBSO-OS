import type { SaveSnapshot, SaveStats } from "@ibso/shared/savegame";
import { sql } from "drizzle-orm";
import {
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
import { profiles } from "../../db/schema.ts";

export const saves = sqliteTable(
  "spielstand_saves",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    uploadedBy: integer("uploaded_by")
      .notNull()
      .references(() => profiles.id),
    uploadedAt: text("uploaded_at")
      .notNull()
      .default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`),
    savedAt: text("saved_at").notNull(),
    sessionName: text("session_name").notNull(),
    playDurationSeconds: integer("play_duration_seconds").notNull(),
    fileName: text("file_name").notNull(),
    fileHash: text("file_hash"),
    snapshot: text("snapshot", { mode: "json" })
      .$type<SaveSnapshot>()
      .notNull(),
    stats: text("stats", { mode: "json" }).$type<SaveStats>(),
  },
  (table) => [
    uniqueIndex("spielstand_saves_hash_unique").on(table.fileHash),
    index("spielstand_saves_saved_at").on(table.savedAt),
  ],
);
